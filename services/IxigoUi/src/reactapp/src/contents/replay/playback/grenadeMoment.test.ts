import { IReplay, IReplayGrenade } from "../../../services/dem-manager";
import { grenadeMomentAt, positionOnPath } from "./grenadeMoment";
import { ReplayIndex } from "./replayIndex";

const grenade = (values: Partial<IReplayGrenade>): IReplayGrenade => ({
  type: "he",
  thrower: 0,
  throwTick: 1100,
  landTick: 1110,
  detonateTick: 1110,
  endTick: 1110,
  x: 100,
  y: 0,
  z: 0,
  // points at 1100, 1104, 1108, then the last at 1110
  path: [0, 0, 0, 40, 0, 0, 80, 0, 0, 100, 0, 0],
  ...values,
});

// Round 1 from 1000 to 1500, round 2 from 1500
const replayWith = (grenades: IReplayGrenade[], blinds: IReplay["blinds"] = []): IReplay =>
  ({
    format: 2,
    demo: { file: "auto-test.dem", map: "de_test", patch: 1, addons: null, tickRate: 64 },
    sampleEvery: 8,
    firstTick: 1000,
    frameCount: 200,
    rounds: [
      { number: 1, startTick: 1000, freezeEndTick: 1000, endTick: 1450, officialEndTick: 1500, winner: "CT", reason: "t_killed", scoreCT: 1, scoreT: 0, timeLimits: [] },
      { number: 2, startTick: 1500, freezeEndTick: 1500, endTick: 2500, officialEndTick: null, winner: null, reason: null, scoreCT: null, scoreT: null, timeLimits: [] },
    ],
    players: [],
    grenadeSets: [],
    shots: [],
    hits: [],
    kills: [],
    grenades,
    blinds,
    bombCarrier: [],
    bombEvents: [],
  } as IReplay);

describe("positionOnPath", () => {
  it("places the grenade between two points of its path, the last one closer than a step", () => {
    const g = grenade({});
    expect(positionOnPath(g, 1100)).toEqual({ x: 0, y: 0, z: 0 });
    expect(positionOnPath(g, 1102)).toEqual({ x: 20, y: 0, z: 0 });
    expect(positionOnPath(g, 1109)).toEqual({ x: 90, y: 0, z: 0 });
    expect(positionOnPath(g, 1110)).toEqual({ x: 100, y: 0, z: 0 });
    expect(positionOnPath(g, 1099)).toBeNull();
    expect(positionOnPath(g, 1111)).toBeNull();
  });
});

describe("grenadeMomentAt", () => {
  it("a grenade in the air with its trail, then its burst for a moment", () => {
    const index = new ReplayIndex(replayWith([grenade({})]));
    const flying = grenadeMomentAt(index, 1106, 1, false);
    expect(flying.flights).toHaveLength(1);
    expect(flying.flights[0].at).toEqual({ x: 60, y: 0, z: 0 });
    expect(flying.flights[0].trail[0]).toEqual({ x: 0, y: 0, z: 0 });
    expect(flying.bursts).toEqual([]);
    const burst = grenadeMomentAt(index, 1112, 1, false);
    expect(burst.flights).toEqual([]);
    expect(burst.bursts.map((b) => b.at)).toEqual([{ x: 100, y: 0, z: 0 }]);
    expect(grenadeMomentAt(index, 1140, 1, false).bursts).toEqual([]);
  });

  it("a smoke at work from its burst to its end, or to the round's end when it has none", () => {
    const smoke = grenade({ type: "smoke", landTick: 1110, detonateTick: 1110, endTick: 1300 });
    const longSmoke = grenade({ type: "smoke", throwTick: 1200, landTick: 1210, detonateTick: 1210, endTick: null, path: [0, 0, 0, 100, 0, 0] });
    const index = new ReplayIndex(replayWith([smoke, longSmoke]));
    expect(grenadeMomentAt(index, 1250, 1, false).smokes.map((s) => [s.elapsed, s.duration])).toEqual([
      [140, 190],
      [40, 290],
    ]);
    expect(grenadeMomentAt(index, 1300, 1, false).smokes).toHaveLength(1);
    expect(grenadeMomentAt(index, 1500, 1, false).smokes).toEqual([]);
  });

  it("a molotov flies until the bottle breaks, then burns", () => {
    const fire = grenade({ type: "molotov", landTick: 1110, detonateTick: 1111, endTick: 1559 });
    const index = new ReplayIndex(replayWith([fire]));
    expect(grenadeMomentAt(index, 1110, 1, false).flights).toHaveLength(1);
    const burning = grenadeMomentAt(index, 1111, 1, false);
    expect(burning.flights).toEqual([]);
    expect(burning.fires).toHaveLength(1);
    expect(grenadeMomentAt(index, 1499, 1, false).fires).toHaveLength(1);
  });

  it("a fire's scorch mark stays 4 s after the fire, never past its round's end", () => {
    const early = grenade({ type: "molotov", landTick: 1110, detonateTick: 1111, endTick: 1200 });
    const late = grenade({ type: "incendiary", throwTick: 1300, landTick: 1310, detonateTick: 1311, endTick: 1400 });
    const index = new ReplayIndex(replayWith([early, late]));
    expect(grenadeMomentAt(index, 1199, 1, false).scorches).toEqual([]);
    const after = grenadeMomentAt(index, 1200, 1, false);
    expect(after.fires).toEqual([]);
    expect(after.scorches.map((s) => [s.elapsed, s.duration])).toEqual([[89, 89]]);
    // 4 s at 64 ticks a second
    expect(grenadeMomentAt(index, 1455, 1, false).scorches.map((s) => s.grenade)).toEqual([early, late]);
    expect(grenadeMomentAt(index, 1456, 1, false).scorches.map((s) => s.grenade)).toEqual([late]);
    expect(grenadeMomentAt(index, 1499, 1, false).scorches.map((s) => s.grenade)).toEqual([late]);
    expect(grenadeMomentAt(index, 1500, 1, false).scorches).toEqual([]);
  });

  it("the blinded players for as long as their blindness lasts, nothing of the round before", () => {
    const index = new ReplayIndex(replayWith([], [
      { tick: 1100, player: 2, thrower: 0, duration: 1 },
      { tick: 1490, player: 3, thrower: 0, duration: 2 },
    ]));
    expect(grenadeMomentAt(index, 1132, 1, false).blinded).toEqual([{ player: 2, left: 0.5 }]);
    expect(grenadeMomentAt(index, 1164, 1, false).blinded).toEqual([]);
    expect(grenadeMomentAt(index, 1495, 1, false).blinded.map((b) => b.player)).toEqual([3]);
    expect(grenadeMomentAt(index, 1510, 1, false).blinded).toEqual([]);
  });
});
