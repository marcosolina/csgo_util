import { IReplay } from "../../../services/dem-manager";
import { addressStart } from "./addressStart";
import { ReplayIndex } from "./replayIndex";

// From tick 900 at 64 ticks a second, the last frame at 8892: round 1's timeline is 1000 to 5448 (69.5 s), round 2's
// 5448 to the last tick (53.8 s)
const replayWith = (rounds: IReplay["rounds"]): ReplayIndex =>
  new ReplayIndex({
    format: 2,
    demo: { file: "auto-test.dem", map: "de_test", patch: 1, addons: null, tickRate: 64 },
    sampleEvery: 8,
    firstTick: 900,
    frameCount: 1000,
    rounds,
    players: [],
    grenadeSets: [],
    shots: [],
    hits: [],
    kills: [],
    grenades: [],
    blinds: [],
    bombCarrier: [],
    bombEvents: [],
  } as IReplay);

const index = replayWith([
  { number: 1, startTick: 1000, freezeEndTick: 1640, endTick: 5000, officialEndTick: 5448, winner: "CT", reason: "t_killed", scoreCT: 1, scoreT: 0, timeLimits: [] },
  { number: 2, startTick: 5448, freezeEndTick: 6408, endTick: 8000, officialEndTick: null, winner: "T", reason: "ct_killed", scoreCT: 1, scoreT: 1, timeLimits: [] },
]);

describe("addressStart", () => {
  it("opens at the replay's first tick without a round or a time", () => {
    expect(addressStart(index, "")).toEqual({ tick: 900, warning: null });
    expect(addressStart(index, "?other=1")).toEqual({ tick: 900, warning: null });
  });

  it("opens a round at the start of its timeline, freeze time included", () => {
    expect(addressStart(index, "?round=2")).toEqual({ tick: 5448, warning: null });
    expect(addressStart(index, "?round=1")).toEqual({ tick: 1000, warning: null });
  });

  it("adds the time in seconds from the round's start, not from its freeze end", () => {
    expect(addressStart(index, "?round=2&t=20")).toEqual({ tick: 5448 + 20 * 64, warning: null });
    expect(addressStart(index, "?round=1&t=0")).toEqual({ tick: 1000, warning: null });
    expect(addressStart(index, "?round=1&t=2.5")).toEqual({ tick: 1160, warning: null });
  });

  it("counts a time without a round in round 1", () => {
    expect(addressStart(index, "?t=10")).toEqual({ tick: 1640, warning: null });
  });

  it("keeps the tick below the end of the round's timeline, which is the next round's first tick", () => {
    expect(addressStart(index, "?round=1&t=69.4").warning).toBeNull();
    expect(addressStart(index, "?round=1&t=69.5")).toEqual({ tick: 1000, warning: { key: "badTime", values: { time: "69.5", round: 1, length: "1:09" } } });
  });

  it("falls back to round 1 from its start for a round the replay does not have", () => {
    for (const round of ["0", "3", "-1", "1.5", "abc", "", " 2"]) {
      expect(addressStart(index, `?round=${encodeURIComponent(round)}&t=5`)).toEqual({ tick: 1000, warning: { key: "badRound", values: { round, count: 2 } } });
    }
  });

  it("falls back to the round's start for a time outside it", () => {
    for (const time of ["-1", "1000", "abc", "", "Infinity", "NaN"]) {
      expect(addressStart(index, `?round=2&t=${encodeURIComponent(time)}`)).toEqual({ tick: 5448, warning: { key: "badTime", values: { time, round: 2, length: "0:53" } } });
    }
  });

  it("says so when the replay has no rounds, and opens at its start", () => {
    expect(addressStart(replayWith([]), "?round=1&t=3")).toEqual({ tick: 900, warning: { key: "noRounds", values: {} } });
  });
});
