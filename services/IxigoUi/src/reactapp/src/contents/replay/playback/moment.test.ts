import { IReplay, IReplayPlayer } from "../../../services/dem-manager";
import { TEAM_CT, TEAM_T } from "../../../services/dem-manager/replayInterfaces";
import { MISS_LENGTH_UNITS, momentAt, visibleTicks } from "./moment";
import { ReplayIndex } from "./replayIndex";
import { NO_PANEL_TRACKS } from "./testTracks";

const FRAMES = 40;
const fill = <T,>(value: T) => new Array<T>(FRAMES).fill(value);
const player = (id: number, team: number, x: number, values: Partial<IReplayPlayer> = {}): IReplayPlayer => ({
  id,
  name: `p${id}`,
  steamId: "0",
  isBot: true,
  x: fill(x),
  y: fill(0),
  z: fill(0),
  yaw: fill(0),
  pitch: fill(0),
  health: fill(100),
  alive: fill(1),
  team: fill(team),
  weapon: fill(7),
  ...NO_PANEL_TRACKS,
  ...values,
});

// Ticks 1000 to 1312; round 1 from 1000, round 2 from 1250. Player 0 (CT) at x 0, player 1 (T) at x 500
const index = new ReplayIndex({
  format: 2,
  demo: { file: "auto-test.dem", map: "de_test", patch: 1, addons: null, tickRate: 64 },
  sampleEvery: 8,
  firstTick: 1000,
  frameCount: FRAMES,
  rounds: [
    { number: 1, startTick: 1000, freezeEndTick: 1000, endTick: 1200, officialEndTick: 1250, winner: "CT", reason: "t_killed", scoreCT: 1, scoreT: 0, timeLimits: [] },
    { number: 2, startTick: 1250, freezeEndTick: 1250, endTick: 1312, officialEndTick: null, winner: null, reason: null, scoreCT: null, scoreT: null, timeLimits: [] },
  ],
  players: [player(1, TEAM_CT, 0), player(2, TEAM_T, 500), player(3, TEAM_T, 900, { y: fill(300) })],
  grenadeSets: [],
  shots: [
    { tick: 1100, player: 0, item: 7, yaw: 0.4, pitch: 1 },
    { tick: 1180, player: 0, item: 25, yaw: 0, pitch: 0 },
    { tick: 1240, player: 0, item: 7, yaw: 90, pitch: 0 },
    { tick: 1252, player: 1, item: 4, yaw: 180, pitch: 0 },
  ],
  hits: [
    { tick: 1100, attacker: 0, victim: 1, damage: 100, health: 0, hitgroup: "head", weapon: "ak47", item: 7 },
    { tick: 1180, attacker: 0, victim: 1, damage: 20, health: 80, hitgroup: "chest", weapon: "xm1014", item: 25 },
    { tick: 1180, attacker: 0, victim: 2, damage: 15, health: 85, hitgroup: "stomach", weapon: "xm1014", item: 25 },
    { tick: 1300, attacker: 1, victim: 2, damage: 100, health: 0, hitgroup: "chest", weapon: "knife", item: null },
  ],
  kills: [
    { tick: 1100, attacker: 0, victim: 1, assister: null, weapon: "ak47", headshot: true, wallbang: false, noscope: false, throughSmoke: false, inAir: false, x: 500, y: 0, z: 0 },
    { tick: 1150, attacker: 1, victim: 0, assister: null, weapon: "hegrenade", headshot: false, wallbang: false, noscope: false, throughSmoke: false, inAir: false, x: 0, y: 0, z: 0 },
    { tick: 1300, attacker: 1, victim: 2, assister: null, weapon: "knife_t", headshot: false, wallbang: false, noscope: false, throughSmoke: false, inAir: false, x: 900, y: 300, z: 0 },
  ],
  grenades: [],
  blinds: [],
  bombCarrier: [],
  bombEvents: [],
} as IReplay);

describe("visibleTicks", () => {
  it("lasts an eighth of a second paused or at 1x, and 120 ms of real time at higher speeds", () => {
    expect(visibleTicks(8, 120, 8, 64, false)).toBe(8);
    expect(visibleTicks(8, 120, 1, 64, true)).toBe(8);
    expect(visibleTicks(8, 120, 8, 64, true)).toBeCloseTo(61.44);
  });
});

describe("a bullet that hit no one", () => {
  const missed = (pitch: number) => {
    const shots = [{ tick: 1100, player: 0, item: 7, yaw: 90, pitch }];
    return momentAt(new ReplayIndex({ ...index.replay, shots, hits: [], kills: [] }), 1100, 1, false).tracers[0].to;
  };

  it("ends higher or lower as it was aimed, never steeper than 45 degrees", () => {
    expect(missed(0).z).toBeCloseTo(0);
    // A positive pitch looks down
    expect(missed(30).z).toBeCloseTo(-MISS_LENGTH_UNITS * Math.tan(Math.PI / 6));
    expect(missed(-30).z).toBeCloseTo(MISS_LENGTH_UNITS * Math.tan(Math.PI / 6));
    expect(missed(89).z).toBeCloseTo(-MISS_LENGTH_UNITS);
    // On the flat map nothing changes with the aim
    expect([missed(89).x, missed(89).y]).toEqual([missed(0).x, missed(0).y]);
  });
});

describe("momentAt", () => {
  it("paused a few ticks after a shot that hit: the flash, the line to the victim, the red ring", () => {
    const moment = momentAt(index, 1104, 1, false);
    expect(Array.from(moment.shooting.entries())).toEqual([[0, 0.4]]);
    expect(moment.tracers).toHaveLength(1);
    // The heights of both, for the 3D view
    expect([moment.tracers[0].from.z, moment.tracers[0].to.z, moment.kills[0].to.z]).toEqual([0, 0, 0]);
    expect(moment.tracers[0]).toMatchObject({ from: { x: 0, y: 0 }, to: { x: 500, y: 0 }, victim: 1 });
    expect(moment.tracers[0].fade).toBeCloseTo(0.5);
    expect(moment.hits.map((h) => h.victim)).toEqual([1]);
  });

  it("paused more than an eighth of a second after the shot: no flash, no line, no ring", () => {
    const moment = momentAt(index, 1109, 1, false);
    expect(moment.shooting.size).toBe(0);
    expect(moment.tracers).toEqual([]);
    expect(moment.hits).toEqual([]);
  });

  it("at 8x the same shot is still drawn 50 ticks later, so it is seen", () => {
    expect(momentAt(index, 1150, 8, true).tracers).toHaveLength(1);
    expect(momentAt(index, 1150, 1, true).tracers).toHaveLength(0);
  });

  it("a bullet that hit no one is drawn a fixed length along its direction", () => {
    const [tracer] = momentAt(index, 1242, 1, false).tracers;
    expect(tracer.victim).toBeNull();
    expect(tracer.to.x).toBeCloseTo(0);
    expect(tracer.to.y).toBeCloseTo(MISS_LENGTH_UNITS);
  });

  it("never shows a shot of the round before", () => {
    const moment = momentAt(index, 1255, 8, true);
    expect(moment.tracers.map((t) => t.from.x)).toEqual([500]);
    expect(Array.from(moment.shooting.keys())).toEqual([1]);
  });

  it("a kill: a line from the killer in the killer's colour, and the headshot's ring", () => {
    const moment = momentAt(index, 1130, 1, false);
    expect(moment.kills).toHaveLength(1);
    expect(moment.kills[0]).toMatchObject({ from: { x: 0, y: 0 }, to: { x: 500, y: 0 }, team: TEAM_CT, headshot: true });
  });

  it("a shotgun shell that hit two players draws a line to each", () => {
    const moment = momentAt(index, 1182, 1, false);
    expect(moment.tracers.map((t) => [t.to.x, t.to.y, t.victim])).toEqual([
      [500, 0, 1],
      [900, 300, 2],
    ]);
    expect(moment.hits.map((h) => h.victim)).toEqual([1, 2]);
  });

  it("a knife kill has a line from the killer, without a shot", () => {
    const moment = momentAt(index, 1302, 1, false);
    expect(moment.tracers).toEqual([]);
    expect(moment.kills[0]).toMatchObject({ from: { x: 500, y: 0 }, to: { x: 900, y: 300 }, team: TEAM_T });
  });

  it("a death by a grenade has no line", () => {
    // 70 ticks after the first kill (gone), 20 after the grenade's
    const moment = momentAt(index, 1170, 1, false);
    expect(moment.kills).toHaveLength(1);
    expect(moment.kills[0]).toMatchObject({ from: null, to: { x: 0, y: 0 }, headshot: false });
  });
});
