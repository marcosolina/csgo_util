import { IReplay, IReplayBombEvent } from "../../../services/dem-manager";
import { clockLabelAt, formatSeconds } from "./clockLabel";
import { ReplayIndex } from "./replayIndex";

const SECOND = 64;
const bomb = (kind: IReplayBombEvent["kind"], tick: number): IReplayBombEvent => ({ kind, tick, player: null, x: 0, y: 0, z: 0 });

// From tick 1000 at 64 ticks a second: round 1 buys until 1640 (10 s) and ends at 7400 (90 s in), round 2 has no freeze
// end and ends at 12000
const ROUND_2 = 7848;
const replayWith = (timeLimits: IReplay["rounds"][0]["timeLimits"], bombEvents: IReplayBombEvent[] = []) =>
  new ReplayIndex({
    format: 2,
    demo: { file: "auto-test.dem", map: "de_test", patch: 1, addons: null, tickRate: SECOND },
    sampleEvery: 8,
    firstTick: 900,
    frameCount: 1500,
    rounds: [
      { number: 1, startTick: 1000, freezeEndTick: 1640, endTick: 7400, officialEndTick: ROUND_2, winner: "CT", reason: "t_killed", scoreCT: 1, scoreT: 0, timeLimits },
      { number: 2, startTick: ROUND_2, freezeEndTick: null, endTick: 12000, officialEndTick: null, winner: "T", reason: "ct_killed", scoreCT: 1, scoreT: 1, timeLimits: [] },
    ],
    players: [],
    grenadeSets: [],
    shots: [],
    hits: [],
    kills: [],
    grenades: [],
    blinds: [],
    bombCarrier: [],
    bombEvents,
  } as IReplay);

const index = replayWith([{ tick: 1000, seconds: 100 }]);

describe("formatSeconds", () => {
  it("writes minutes and two-digit seconds, never negative", () => {
    expect(formatSeconds(0)).toBe("0:00");
    expect(formatSeconds(9.9)).toBe("0:09");
    expect(formatSeconds(75)).toBe("1:15");
    expect(formatSeconds(-3)).toBe("0:00");
  });
});

describe("clockLabelAt", () => {
  it("counts the freeze time down to the play", () => {
    expect(clockLabelAt(index, 1000)).toEqual({ phase: "freeze", time: "0:10" });
    expect(clockLabelAt(index, 1000 + SECOND * 7)).toEqual({ phase: "freeze", time: "0:03" });
    expect(clockLabelAt(index, 1639)).toEqual({ phase: "freeze", time: "0:01" });
  });

  it("then counts the round down from the limit the demo gives", () => {
    expect(clockLabelAt(index, 1640)).toEqual({ phase: "round", time: "1:40" });
    expect(clockLabelAt(index, 1640 + SECOND * 45)).toEqual({ phase: "round", time: "0:55" });
    // A second is shown until it has passed whole
    expect(clockLabelAt(index, 1640 + SECOND * 45 + 1)).toEqual({ phase: "round", time: "0:55" });
  });

  it("follows a limit that changes in the round, as a hostage taken adds a minute", () => {
    const changing = replayWith([{ tick: 1000, seconds: 115 }, { tick: 1640 + SECOND * 30, seconds: 175 }]);
    expect(clockLabelAt(changing, 1640 + SECOND * 29).time).toBe("1:26");
    expect(clockLabelAt(changing, 1640 + SECOND * 30).time).toBe("2:25");
  });

  it("counts from 1:55, from the round's start, when the replay says neither the limit nor the freeze time's end", () => {
    expect(clockLabelAt(index, ROUND_2 + SECOND * 5)).toEqual({ phase: "round", time: "1:50" });
  });

  it("counts the bomb's 40 seconds from the plant, which start a second after it", () => {
    const plant = 1640 + SECOND * 20;
    const planted = replayWith([{ tick: 1000, seconds: 100 }], [bomb("plant_start", plant - 200), bomb("plant", plant)]);
    expect(clockLabelAt(planted, plant - 1).phase).toBe("round");
    expect(clockLabelAt(planted, plant)).toEqual({ phase: "bomb", time: "0:40" });
    expect(clockLabelAt(planted, plant + SECOND * 11)).toEqual({ phase: "bomb", time: "0:30" });
  });

  it("stands still once the round is decided", () => {
    expect(clockLabelAt(index, 7400)).toEqual({ phase: "round", time: "0:10" });
    expect(clockLabelAt(index, 7400 + SECOND * 5)).toEqual({ phase: "round", time: "0:10" });
  });

  it("counts a bomb still ticking on after the round is decided, until it goes off, and forgets it at the next round", () => {
    const plant = 7400 - SECOND * 37;
    const planted = replayWith([{ tick: 1000, seconds: 100 }], [bomb("plant", plant), bomb("explode", plant + SECOND * 41)]);
    expect(clockLabelAt(planted, 7400)).toEqual({ phase: "bomb", time: "0:04" });
    expect(clockLabelAt(planted, 7400 + SECOND * 2)).toEqual({ phase: "bomb", time: "0:02" });
    expect(clockLabelAt(planted, 7400 + SECOND * 6)).toEqual({ phase: "bomb", time: "0:00" });
    expect(clockLabelAt(planted, ROUND_2).phase).toBe("round");
  });

  it("stops at the time left as the bomb is defused", () => {
    const planted = replayWith([{ tick: 1000, seconds: 100 }], [bomb("plant", 7400 - SECOND * 11), bomb("defuse", 7400)]);
    expect(clockLabelAt(planted, 7400 + SECOND * 5)).toEqual({ phase: "bomb", time: "0:30" });
  });

  it("before the first round, counts the time since the replay's start", () => {
    expect(clockLabelAt(index, 900 + SECOND)).toEqual({ phase: "warmup", time: "0:01" });
  });
});
