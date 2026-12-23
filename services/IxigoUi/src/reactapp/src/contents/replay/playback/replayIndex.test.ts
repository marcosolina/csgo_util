import { IReplay, IReplayKill, IReplayPlayer, IReplayShot } from "../../../services/dem-manager";
import { TEAM_CT, TEAM_T } from "../../../services/dem-manager/replayInterfaces";
import { between, lerpAngle, ReplayIndex } from "./replayIndex";
import { NO_PANEL_TRACKS } from "./testTracks";

const player = (id: number, values: Partial<IReplayPlayer>): IReplayPlayer => ({
  id,
  name: `p${id}`,
  steamId: "0",
  isBot: true,
  x: [],
  y: [],
  z: [],
  yaw: [],
  pitch: [],
  health: [],
  alive: [],
  team: [],
  weapon: [],
  ...NO_PANEL_TRACKS,
  ...values,
});

// 6 frames, 8 ticks apart, from tick 1000; two rounds
const replay = (players: IReplayPlayer[], events: Partial<Pick<IReplay, "shots" | "hits" | "kills">> = {}): IReplay => ({
  format: 2,
  demo: { file: "auto-test.dem", map: "de_test", patch: 1, addons: null, tickRate: 64 },
  sampleEvery: 8,
  firstTick: 1000,
  frameCount: 6,
  rounds: [
    { number: 1, startTick: 1000, freezeEndTick: 1008, endTick: 1016, officialEndTick: 1024, winner: "CT", reason: "t_killed", scoreCT: 1, scoreT: 0, timeLimits: [] },
    { number: 2, startTick: 1024, freezeEndTick: 1032, endTick: 1040, officialEndTick: null, winner: "T", reason: "ct_killed", scoreCT: 1, scoreT: 1, timeLimits: [] },
  ],
  players,
  grenadeSets: [],
  shots: [],
  hits: [],
  kills: [],
  grenades: [],
  blinds: [],
  bombCarrier: [],
  bombEvents: [],
  ...events,
});

const walker = player(1, {
  x: [0, 100, 200, 300, 2000, 2100],
  y: [0, 0, 0, 0, 0, 0],
  yaw: [170, -170, 0, 0, 0, 0],
  health: [100, 100, 100, 100, 100, 100],
  alive: [1, 1, 1, 1, 1, 1],
  team: [TEAM_CT, TEAM_CT, TEAM_CT, TEAM_CT, TEAM_CT, TEAM_CT],
});

describe("ReplayIndex", () => {
  it("places a player between two frames", () => {
    const index = new ReplayIndex(replay([walker]));
    const [sample] = index.samplesAt(1004);
    expect(sample.x).toBeCloseTo(50);
    expect(sample.yaw).toBeCloseTo(180);
  });

  it("does not glide across a teleport", () => {
    // Within one round: at a round's start everybody is where the round puts them
    const one = replay([walker]);
    const index = new ReplayIndex({ ...one, rounds: one.rounds.slice(0, 1) });
    expect(index.samplesAt(1028)[0].x).toBe(300);
  });

  it("clamps ticks outside the replay to its first and last frame", () => {
    const index = new ReplayIndex(replay([walker]));
    expect(index.samplesAt(0)[0].x).toBe(0);
    expect(index.samplesAt(99999)[0].x).toBe(2100);
    expect(index.lastTick).toBe(1040);
  });

  it("leaves out dead players, players not in the game and spectators", () => {
    const dead = player(2, { x: [5, 5, 5, 5, 5, 5], y: [5, 5, 5, 5, 5, 5], alive: [0, 0, 0, 0, 0, 0], team: [TEAM_T, TEAM_T, TEAM_T, TEAM_T, TEAM_T, TEAM_T] });
    const away = player(3, { x: [null, null, null, null, null, null], y: [null, null, null, null, null, null], alive: [null, null, null, null, null, null], team: [null, null, null, null, null, null] });
    const spectator = player(4, { x: [1, 1, 1, 1, 1, 1], y: [1, 1, 1, 1, 1, 1], alive: [1, 1, 1, 1, 1, 1], team: [1, 1, 1, 1, 1, 1] });
    const index = new ReplayIndex(replay([walker, dead, away, spectator]));
    expect(index.samplesAt(1000).map((s) => s.id)).toEqual([1]);
  });

  it("finds the round of a tick and its span", () => {
    const index = new ReplayIndex(replay([walker]));
    expect(index.roundIndexAt(999)).toBe(-1);
    expect(index.roundIndexAt(1000)).toBe(0);
    expect(index.roundIndexAt(1023)).toBe(0);
    expect(index.roundIndexAt(1024)).toBe(1);
    expect(index.roundSpan(0)).toEqual({ start: 1000, end: 1024 });
    expect(index.roundSpan(1)).toEqual({ start: 1024, end: 1040 });
  });

  it("without kills in the replay, marks a death where the player was last alive, until the round ends", () => {
    const victim = player(5, {
      x: [10, 20, 30, 40, 50, 60],
      y: [0, 0, 0, 0, 0, 0],
      alive: [1, 1, 0, 0, 1, 1],
      team: [TEAM_T, TEAM_T, TEAM_T, TEAM_T, TEAM_T, TEAM_T],
    });
    const index = new ReplayIndex(replay([victim]));
    expect(index.deathsAt(1015)).toEqual([]);
    expect(index.deathsAt(1016)).toMatchObject([{ playerId: 5, name: "p5", team: TEAM_T, tick: 1016, x: 20, y: 0, yaw: 0 }]);
    // The next round starts at 1024: the mark goes
    expect(index.deathsAt(1030)).toEqual([]);
  });
});

describe("ReplayIndex with the events of format 2", () => {
  const kill = (values: Partial<IReplayKill>): IReplayKill => ({
    tick: 1012,
    attacker: 0,
    victim: 1,
    assister: null,
    weapon: "ak47",
    headshot: false,
    wallbang: false,
    noscope: false,
    throughSmoke: false,
    inAir: false,
    x: 33,
    y: 4,
    z: 0,
    ...values,
  });
  const shooter = player(1, { ...walker, weapon: [7, 7, 61, 61, 61, 61] });
  const victim = player(2, {
    x: [10, 20, 30, 40, 50, 60],
    y: [0, 0, 0, 0, 0, 0],
    alive: [1, 1, 0, 0, 1, 1],
    team: [TEAM_T, TEAM_T, TEAM_T, TEAM_T, TEAM_T, TEAM_T],
    weapon: [4, 4, null, null, 4, 4],
  });

  it("gives each sample its index and the weapon in hand of the frame at or before the moment", () => {
    const index = new ReplayIndex(replay([shooter, victim]));
    const samples = index.samplesAt(1012);
    expect(samples.map((s) => [s.id, s.index, s.weapon])).toEqual([
      [1, 0, 7],
      [2, 1, 4],
    ]);
    expect(index.samplesAt(1016)[0].weapon).toBe(61);
  });

  it("marks a death at the kill's tick and where the demo says the victim died", () => {
    const index = new ReplayIndex(replay([shooter, victim], { kills: [kill({})] }));
    expect(index.deathsAt(1011)).toEqual([]);
    expect(index.deathsAt(1012)).toEqual([{ playerId: 2, index: 1, name: "p2", team: TEAM_T, tick: 1012, x: 33, y: 4, z: 0, yaw: 0 }]);
  });

  it("removes the victim's dot from the kill's tick, not from the next frame", () => {
    const index = new ReplayIndex(replay([shooter, victim], { kills: [kill({})] }));
    expect(index.samplesAt(1011).map((s) => s.id)).toEqual([1, 2]);
    expect(index.samplesAt(1012).map((s) => s.id)).toEqual([1]);
  });

  it("places any player, dead or alive, between two frames", () => {
    const climbing = shooter.x.map((_, i) => i * 16);
    const index = new ReplayIndex(replay([{ ...shooter, z: climbing }, { ...victim, z: climbing }]));
    expect(index.positionAt(1, 1020)).toEqual({ x: 35, y: 0, z: 40 });
    expect(index.positionAt(0, 1036)).toEqual({ x: 2050, y: 0, z: 72 });
    // A teleport between two frames: no gliding, in height neither
    expect(index.positionAt(0, 1028)).toEqual({ x: 300, y: 0, z: 48 });
    expect(index.positionAt(7, 1000)).toBeNull();
  });

  it("finds the events in a span of ticks", () => {
    const shot = (tick: number): IReplayShot => ({ tick, player: 0, item: 7, yaw: 0, pitch: 0 });
    const shots = [shot(1001), shot(1005), shot(1005), shot(1009), shot(1030)];
    expect(between(shots, 1005, 1009).map((s) => s.tick)).toEqual([1005, 1005, 1009]);
    expect(between(shots, 1010, 1029)).toEqual([]);
    expect(between(shots, 1031, 1040)).toEqual([]);
    expect(between(shots, 9, 1)).toEqual([]);
    const index = new ReplayIndex(replay([shooter], { shots }));
    expect(index.shotsBetween(0, 1001).map((s) => s.tick)).toEqual([1001]);
  });

  it("gives the start of the round at a tick, or the replay's start before the first round", () => {
    const index = new ReplayIndex({ ...replay([shooter]), firstTick: 990 });
    expect(index.roundStartAt(995)).toBe(990);
    expect(index.roundStartAt(1030)).toBe(1024);
  });
});

describe("lerpAngle", () => {
  it("turns the short way", () => {
    expect(lerpAngle(170, -170, 0.5)).toBeCloseTo(180);
    expect(lerpAngle(-170, 170, 0.5)).toBeCloseTo(-180);
    expect(lerpAngle(10, 30, 0.5)).toBeCloseTo(20);
  });
});
