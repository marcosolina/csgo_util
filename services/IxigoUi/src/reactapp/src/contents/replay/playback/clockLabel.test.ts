import { IReplay } from "../../../services/dem-manager";
import { clockLabelAt, formatSeconds } from "./clockLabel";
import { ReplayIndex } from "./replayIndex";

// From tick 1000 at 64 ticks a second: round 1 buys until 1640 (10 s), round 2 has no freeze end
const index = new ReplayIndex({
  format: 2,
  demo: { file: "auto-test.dem", map: "de_test", patch: 1, addons: null, tickRate: 64 },
  sampleEvery: 8,
  firstTick: 900,
  frameCount: 1000,
  rounds: [
    { number: 1, startTick: 1000, freezeEndTick: 1640, endTick: 5000, officialEndTick: 5448, winner: "CT", reason: "t_killed", scoreCT: 1, scoreT: 0 },
    { number: 2, startTick: 5448, freezeEndTick: null, endTick: 8000, officialEndTick: null, winner: "T", reason: "ct_killed", scoreCT: 1, scoreT: 1 },
  ],
  players: [],
  shots: [],
  hits: [],
  kills: [],
  grenades: [],
  blinds: [],
  bombCarrier: [],
  bombEvents: [],
} as IReplay);

describe("formatSeconds", () => {
  it("writes minutes and two-digit seconds, never negative", () => {
    expect(formatSeconds(0)).toBe("0:00");
    expect(formatSeconds(9.9)).toBe("0:09");
    expect(formatSeconds(75)).toBe("1:15");
    expect(formatSeconds(-3)).toBe("0:00");
  });
});

describe("clockLabelAt", () => {
  it("counts the buy time up from the round's start until the freeze time ends", () => {
    expect(clockLabelAt(index, 1000)).toEqual({ freezeTime: true, time: "0:00" });
    expect(clockLabelAt(index, 1000 + 64 * 7)).toEqual({ freezeTime: true, time: "0:07" });
  });

  it("then counts the time played in the round", () => {
    expect(clockLabelAt(index, 1640)).toEqual({ freezeTime: false, time: "0:00" });
    expect(clockLabelAt(index, 1640 + 64 * 45)).toEqual({ freezeTime: false, time: "0:45" });
  });

  it("counts from the round's start when the round has no freeze end", () => {
    expect(clockLabelAt(index, 5448 + 64 * 5)).toEqual({ freezeTime: false, time: "0:05" });
  });

  it("before the first round, counts from the replay's start", () => {
    expect(clockLabelAt(index, 900 + 64)).toEqual({ freezeTime: false, time: "0:01" });
  });
});
