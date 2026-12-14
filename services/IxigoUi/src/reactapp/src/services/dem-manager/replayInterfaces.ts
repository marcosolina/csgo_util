/**
 * The replay of a CS2 demo, as dem-manager builds it (format version 1).
 * Mirrors parsers/DemoParserCS2/replay/format.ts and FORMAT.md: change them together.
 */

/** The format this page draws; a replay of another format is refused (the page is older than the server) */
export const REPLAY_FORMAT_VERSION = 1;
/** team_num in the tracks, as in the demo */
export const TEAM_T = 2;
export const TEAM_CT = 3;
/** ReplayError's code for a replay whose format this page does not know */
export const REPLAY_FORMAT_UNKNOWN = "REPLAY_FORMAT";

export interface IReplay {
  format: number;
  demo: IReplayDemo;
  /** Ticks between two frames: frame i is at tick firstTick + i * sampleEvery */
  sampleEvery: number;
  firstTick: number;
  frameCount: number;
  rounds: IReplayRound[];
  players: IReplayPlayer[];
}

export interface IReplayDemo {
  file: string;
  /** From the demo's header */
  map: string;
  patch: number | null;
  tickRate: number;
}

export interface IReplayRound {
  number: number;
  startTick: number;
  freezeEndTick: number | null;
  endTick: number;
  officialEndTick: number | null;
  winner: "CT" | "T" | null;
  reason: string | null;
  scoreCT: number | null;
  scoreT: number | null;
}

/** One value per frame; null while the player is not in the game */
export type ReplayTrack = Array<number | null>;

export interface IReplayPlayer {
  id: number;
  name: string;
  steamId: string;
  isBot: boolean;
  x: ReplayTrack;
  y: ReplayTrack;
  z: ReplayTrack;
  /** Degrees: 0 along +X, 90 along +Y */
  yaw: ReplayTrack;
  pitch: ReplayTrack;
  health: ReplayTrack;
  /** 1 alive, 0 dead */
  alive: ReplayTrack;
  /** 2 T, 3 CT */
  team: ReplayTrack;
}

export type ReplayResult = { status: "building" } | { status: "ready"; replay: IReplay };

/** dem-manager refused the replay: the HTTP status and its error code (DEM0009 not found, DEM0011 not CS2, ...) */
export class ReplayError extends Error {
  constructor(readonly httpStatus: number, readonly errorCode?: string) {
    super(`Replay request failed with ${httpStatus}${errorCode ? ` (${errorCode})` : ""}`);
  }
}
