// The replay format read by the 2D viewer of the IxiGo UI. Documented in FORMAT.md beside this file:
// change both together, and raise REPLAY_FORMAT_VERSION when a reader would misread the new shape.

export const REPLAY_FORMAT_VERSION = 1;

/** Team numbers as the game stores them. */
export const TEAM_T = 2;
export const TEAM_CT = 3;

export interface Replay {
  format: number;
  demo: ReplayDemo;
  /** Ticks between two frames: frame i is at tick firstTick + i * sampleEvery. */
  sampleEvery: number;
  firstTick: number;
  frameCount: number;
  rounds: ReplayRound[];
  players: ReplayPlayer[];
}

export interface ReplayDemo {
  /** The .dem file name the replay was built from. */
  file: string;
  /** From the demo's header: the file name can name another map. */
  map: string;
  patch: number | null;
  tickRate: number;
}

export interface ReplayRound {
  /** 1 for the first round after the warmup. */
  number: number;
  /** round_start: the buy time and the freeze time begin. */
  startTick: number;
  /** round_freeze_end: players can move. Null if the demo has none. */
  freezeEndTick: number | null;
  /** round_end: the winner is decided. */
  endTick: number;
  /** round_officially_ended: the next round starts. Null for the last round when the demo stops first. */
  officialEndTick: number | null;
  winner: "CT" | "T" | null;
  /** t_killed, ct_killed, bomb_exploded, bomb_defused, target_saved, other names as the game gives them, or other_<number>. */
  reason: string | null;
  /** Score of each side right after this round, from team_rounds_total. */
  scoreCT: number | null;
  scoreT: number | null;
}

/** One value per frame; null while the player is not in the game. */
export type Track = Array<number | null>;

export interface ReplayPlayer {
  /** The demo's user id: unique in the demo, bots included (they all have Steam ID 0). */
  id: number;
  name: string;
  steamId: string;
  isBot: boolean;
  /** World coordinates, whole units. */
  x: Track;
  y: Track;
  z: Track;
  /** Where the player looks: degrees, yaw from the X axis counter-clockwise, pitch down positive. */
  yaw: Track;
  pitch: Track;
  health: Track;
  /** 1 alive, 0 dead. */
  alive: Track;
  /** TEAM_T, TEAM_CT, or another team number (spectator) as the game gives it. */
  team: Track;
}
