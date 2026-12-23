import { IReplay } from "../../../services/dem-manager";
import { addressFloor, addressIsThree, addressStart } from "./addressStart";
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

describe("the floor an address asks for", () => {
  it("is the main one without the parameter, else the one named", () => {
    expect(addressFloor("?round=2", [-1, 0])).toEqual({ floor: 0, warning: null });
    expect(addressFloor("?round=2&t=3&floor=-1", [-1, 0])).toEqual({ floor: -1, warning: null });
    expect(addressFloor("?floor=2", [0, 1, 2])).toEqual({ floor: 2, warning: null });
  });

  it("falls back to the main one, with a warning, for a floor the map lacks", () => {
    for (const asked of ["3", "-2", "", "up", "1.5", "1e0"]) {
      expect(addressFloor(`?floor=${asked}`, [-1, 0])).toEqual({ floor: 0, warning: { key: "badFloor", values: { floor: asked, floors: "\u22121, 0" } } });
    }
  });

  it("takes the minus sign the page writes, too", () => {
    expect(addressFloor("?floor=%E2%88%921", [-1, 0])).toEqual({ floor: -1, warning: null });
  });

  it("says so on a map with one floor, unless the main one is asked for", () => {
    expect(addressFloor("?floor=-1", [])).toEqual({ floor: 0, warning: { key: "noFloors", values: { floor: "-1" } } });
    expect(addressFloor("?floor=x", [])).toEqual({ floor: 0, warning: { key: "noFloors", values: { floor: "x" } } });
    expect(addressFloor("?floor=0", [])).toEqual({ floor: 0, warning: null });
    expect(addressFloor("?round=2", [])).toEqual({ floor: 0, warning: null });
  });

  it("says nothing while the map's floors are not known", () => {
    expect(addressFloor("?floor=-1", null)).toEqual({ floor: 0, warning: null });
  });
});

describe("the view an address asks for", () => {
  it("is the 3D one with view=3d alone", () => {
    expect(["?view=3d", "?round=2&t=3&view=3D"].map(addressIsThree)).toEqual([true, true]);
    expect(["", "?view=", "?view=2d", "?view=33d", "?round=3"].map(addressIsThree)).toEqual([false, false, false, false, false]);
  });
});
