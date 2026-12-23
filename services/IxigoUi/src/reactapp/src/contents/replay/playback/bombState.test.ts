import { IReplay, IReplayBombEvent, IReplayPlayer } from "../../../services/dem-manager";
import { TEAM_CT, TEAM_T } from "../../../services/dem-manager/replayInterfaces";
import { bombStateAt } from "./bombState";
import { ReplayIndex } from "./replayIndex";
import { NO_PANEL_TRACKS } from "./testTracks";

const FRAMES = 400;
const fill = <T,>(value: T) => new Array<T>(FRAMES).fill(value);
const player = (id: number, team: number, values: Partial<IReplayPlayer> = {}): IReplayPlayer => ({
  id,
  name: `p${id}`,
  steamId: "0",
  isBot: true,
  x: fill(0),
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
const event = (kind: IReplayBombEvent["kind"], tick: number, values: Partial<IReplayBombEvent> = {}): IReplayBombEvent => ({ kind, tick, player: 0, x: 500, y: 600, z: 0, ...values });

// 64 ticks a second, frames every 8 ticks from 1000; round 1 from 1000 to 3000, round 2 from 3000
const replay = (players: IReplayPlayer[], bombEvents: IReplayBombEvent[], bombCarrier: Array<number | null> = fill(null)): IReplay =>
  ({
    format: 2,
    demo: { file: "auto-test.dem", map: "de_test", patch: 1, addons: null, tickRate: 64 },
    sampleEvery: 8,
    firstTick: 1000,
    frameCount: FRAMES,
    rounds: [
      { number: 1, startTick: 1000, freezeEndTick: 1000, endTick: 2900, officialEndTick: 3000, winner: "T", reason: "bomb_exploded", scoreCT: 0, scoreT: 1, timeLimits: [] },
      { number: 2, startTick: 3000, freezeEndTick: 3000, endTick: 4000, officialEndTick: null, winner: null, reason: null, scoreCT: null, scoreT: null, timeLimits: [] },
    ],
    players,
    grenadeSets: [],
    shots: [],
    hits: [],
    kills: [],
    grenades: [],
    blinds: [],
    bombCarrier,
    bombEvents,
  } as IReplay);

describe("bombStateAt", () => {
  it("the carrier from the replay's frames", () => {
    const carrier = fill<number | null>(null).map((_, f) => (f < 10 ? 0 : null));
    const index = new ReplayIndex(replay([player(1, TEAM_T)], [], carrier));
    expect(bombStateAt(index, 1040).carrier).toBe(0);
    expect(bombStateAt(index, 1100).carrier).toBeNull();
  });

  it("a dropped bomb falls from the dropper to its spot in a second, and lies there until picked up", () => {
    const events = [event("drop", 1100, { x: 164, y: 0, fromX: 100, fromY: 0 }), event("pickup", 1400, { player: 0 })];
    const index = new ReplayIndex(replay([player(1, TEAM_T)], events));
    expect(bombStateAt(index, 1132).dropped).toEqual({ x: 132, y: 0, z: 0 });
    expect(bombStateAt(index, 1300).dropped).toEqual({ x: 164, y: 0, z: 0 });
    expect(bombStateAt(index, 1400).dropped).toBeNull();
  });

  it("a plant's progress, then the planted bomb with its timer, defused with a kit", () => {
    const planter = player(1, TEAM_T, { weapon: fill(49) });
    const events = [
      event("plant_start", 1100),
      event("plant", 1300, { site: "B" }),
      event("defuse_start", 1500, { player: 1, kit: true }),
      event("defuse", 1820, { player: 1 }),
    ];
    const index = new ReplayIndex(replay([planter, player(2, TEAM_CT)], events));
    expect(bombStateAt(index, 1200).planting).toEqual({ player: 0, progress: 0.5, stopped: false });
    const defusing = bombStateAt(index, 1660);
    expect(defusing.planting).toBeNull();
    expect(defusing.defusing).toEqual({ player: 1, progress: 0.5, stopped: false, kit: true });
    expect(bombStateAt(index, 1300 + 64 * 10).planted).toEqual({ x: 500, y: 600, z: 0, site: "B", secondsLeft: 31 });
    expect(bombStateAt(index, 1830).defused).toBe(true);
    expect(bombStateAt(index, 1830).defusing).toBeNull();
  });

  it("a plant stopped short shows frozen where the planter stopped holding the C4, then goes", () => {
    // the planter holds the C4 until frame 15 (tick 1120), then the knife
    const planter = player(1, TEAM_T, { weapon: fill(49).map((w, f) => (f < 15 ? w : 42)) });
    const index = new ReplayIndex(replay([planter], [event("plant_start", 1100)]));
    expect(bombStateAt(index, 1110).planting).toEqual({ player: 0, progress: 0.05, stopped: false });
    expect(bombStateAt(index, 1150).planting).toEqual({ player: 0, progress: 0.1, stopped: true });
    expect(bombStateAt(index, 1300).planting).toBeNull();
  });

  it("a defuse stopped short when the defuser moves away", () => {
    const defuser = player(2, TEAM_CT, { x: fill(0).map((_, f) => (f < 70 ? 500 : 600)), y: fill(600) });
    const events = [event("plant", 1100), event("defuse_start", 1500, { player: 1, kit: false })];
    const index = new ReplayIndex(replay([player(1, TEAM_T), defuser], events));
    expect(bombStateAt(index, 1540).defusing).toEqual({ player: 1, progress: 0.0625, stopped: false, kit: false });
    expect(bombStateAt(index, 1580).defusing).toEqual({ player: 1, progress: 60 / 640, stopped: true, kit: false });
  });

  it("where the replay says a plant or defuse stopped: a tap on defuse standing still, a planter pushed away holding the C4", () => {
    const defuser = player(2, TEAM_CT, { x: fill(500), y: fill(600) });
    const events = [event("plant", 1100), event("defuse_start", 1500, { player: 1, kit: true, stopTick: 1512 })];
    const index = new ReplayIndex(replay([player(1, TEAM_T), defuser], events));
    expect(bombStateAt(index, 1508).defusing).toEqual({ player: 1, progress: 8 / 320, stopped: false, kit: true });
    expect(bombStateAt(index, 1540).defusing).toEqual({ player: 1, progress: 12 / 320, stopped: true, kit: true });
    expect(bombStateAt(index, 1600).defusing).toBeNull();

    const planter = player(1, TEAM_T, { weapon: fill(49) });
    const planted = new ReplayIndex(replay([planter], [event("plant_start", 1100, { stopTick: 1180 })]));
    expect(bombStateAt(planted, 1200).planting).toEqual({ player: 0, progress: 0.4, stopped: true });
  });

  it("on an older replay, a planter who moves while holding the C4 has stopped", () => {
    const planter = player(1, TEAM_T, { weapon: fill(49), x: fill(0).map((_, f) => (f < 20 ? 0 : 200)) });
    const index = new ReplayIndex(replay([planter], [event("plant_start", 1100)]));
    expect(bombStateAt(index, 1150).planting).toEqual({ player: 0, progress: 0.25, stopped: false });
    expect(bombStateAt(index, 1170).planting).toEqual({ player: 0, progress: 0.3, stopped: true });
  });

  it("an explosion, and nothing of the bomb in the next round", () => {
    const events = [event("plant", 1100), event("explode", 1100 + 64 * 40)];
    const index = new ReplayIndex(replay([player(1, TEAM_T)], events));
    expect(bombStateAt(index, 1100 + 64 * 41).exploded).toBe(1);
    const next = bombStateAt(index, 3100);
    expect([next.planted, next.exploded, next.dropped]).toEqual([null, null, null]);
  });
});
