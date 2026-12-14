import { IReplay, IReplayPlayer } from "../../../services/dem-manager";
import { TEAM_CT, TEAM_T } from "../../../services/dem-manager/replayInterfaces";
import { lerpAngle, ReplayIndex } from "./replayIndex";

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
  ...values,
});

// 6 frames, 8 ticks apart, from tick 1000; two rounds
const replay = (players: IReplayPlayer[]): IReplay => ({
  format: 1,
  demo: { file: "auto-test.dem", map: "de_test", patch: 1, tickRate: 64 },
  sampleEvery: 8,
  firstTick: 1000,
  frameCount: 6,
  rounds: [
    { number: 1, startTick: 1000, freezeEndTick: 1008, endTick: 1016, officialEndTick: 1024, winner: "CT", reason: "t_killed", scoreCT: 1, scoreT: 0 },
    { number: 2, startTick: 1024, freezeEndTick: 1032, endTick: 1040, officialEndTick: null, winner: "T", reason: "ct_killed", scoreCT: 1, scoreT: 1 },
  ],
  players,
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
    const index = new ReplayIndex(replay([walker]));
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

  it("marks a death where the player was last alive, until the round ends", () => {
    const victim = player(5, {
      x: [10, 20, 30, 40, 50, 60],
      y: [0, 0, 0, 0, 0, 0],
      alive: [1, 1, 0, 0, 1, 1],
      team: [TEAM_T, TEAM_T, TEAM_T, TEAM_T, TEAM_T, TEAM_T],
    });
    const index = new ReplayIndex(replay([victim]));
    expect(index.deathsAt(1015)).toEqual([]);
    expect(index.deathsAt(1016)).toEqual([{ playerId: 5, name: "p5", team: TEAM_T, tick: 1016, x: 20, y: 0 }]);
    // The next round starts at 1024: the mark goes
    expect(index.deathsAt(1030)).toEqual([]);
  });
});

describe("lerpAngle", () => {
  it("turns the short way", () => {
    expect(lerpAngle(170, -170, 0.5)).toBeCloseTo(180);
    expect(lerpAngle(-170, 170, 0.5)).toBeCloseTo(-180);
    expect(lerpAngle(10, 30, 0.5)).toBeCloseTo(20);
  });
});
