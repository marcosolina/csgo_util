import { addressStart } from "../playback/addressStart";
import { IReplay } from "../../../services/dem-manager";
import { ReplayIndex } from "../playback/replayIndex";
import { momentLink, momentOf, replayLink } from "./shareLinks";

// Ticks 900 to 8892 at 64 a second: a warmup, round 1 from 1000 to 5448, round 2 from 5448 to the end
const replayWith = (rounds: IReplay["rounds"]) =>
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

describe("the moment to share", () => {
  it("is the tick shown, in seconds from the round's start", () => {
    expect(momentOf(index, 5448 + 64 * 30)).toEqual({ round: 2, seconds: 30, tick: 5448 + 64 * 30 });
    expect(momentOf(index, 1000 + 64 * 3)).toEqual({ round: 1, seconds: 3, tick: 1000 + 64 * 3 });
    expect(momentOf(index, 5448)).toEqual({ round: 2, seconds: 0, tick: 5448 });
  });

  it("opens less than a tick away from any tick, between two ticks too", () => {
    for (const tick of [1000, 1001, 1037.4, 3333, 5447, 5449.9, 7999, 8891]) {
      const moment = momentOf(index, tick)!;
      const opened = addressStart(index, `?round=${moment.round}&t=${moment.seconds}`);
      expect(opened.warning).toBeNull();
      expect(Math.abs(opened.tick - tick)).toBeLessThan(1);
    }
  });

  it("is round 1 from its start during the warmup", () => {
    expect(momentOf(index, 950)).toEqual({ round: 1, seconds: 0, tick: 1000 });
  });

  it("stays inside the round when the demo records on after its last round's official end", () => {
    // Round 2 officially ends at 7000; the demo goes on to 8892 (the last tick)
    const recordsOn = replayWith([
      { number: 1, startTick: 1000, freezeEndTick: 1640, endTick: 5000, officialEndTick: 5448, winner: "CT", reason: "t_killed", scoreCT: 1, scoreT: 0, timeLimits: [] },
      { number: 2, startTick: 5448, freezeEndTick: 6408, endTick: 6500, officialEndTick: 7000, winner: "T", reason: "ct_killed", scoreCT: 1, scoreT: 1, timeLimits: [] },
    ]);
    // 1551 ticks (24.23 s) from the start at most
    expect(momentOf(recordsOn, 8892)).toEqual({ round: 2, seconds: 24.23, tick: 5448 + 64 * 24.23 });
    expect(momentOf(recordsOn, 7000)).toEqual({ round: 2, seconds: 24.23, tick: 5448 + 64 * 24.23 });
  });

  it("does not exist in a replay with no rounds", () => {
    expect(momentOf(replayWith([]), 950)).toBeNull();
  });
});

describe("the links", () => {
  it("are whole addresses: the replay's, and the moment's with its round and time", () => {
    expect(replayLink("https://marco.selfip.net", "auto-a b.dem")).toBe("https://marco.selfip.net/replay/auto-a%20b.dem");
    expect(momentLink("http://192.168.1.10:8086", "auto-x.dem", { round: 7, seconds: 78, tick: 0 }, { floor: 0, isThree: false })).toBe("http://192.168.1.10:8086/replay/auto-x.dem?round=7&t=78");
    expect(momentLink("https://h", "a.dem", { round: 2, seconds: 30.55, tick: 0 }, { floor: -1, isThree: false })).toBe("https://h/replay/a.dem?round=2&t=30.55&floor=-1");
    // The 3D view shows every floor: the one chosen on the flat map is not in its link
    expect(momentLink("https://h", "a.dem", { round: 2, seconds: 30.55, tick: 0 }, { floor: -1, isThree: true })).toBe("https://h/replay/a.dem?round=2&t=30.55&view=3d");
  });
});
