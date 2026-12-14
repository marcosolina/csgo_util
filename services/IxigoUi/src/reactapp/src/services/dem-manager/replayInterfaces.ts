/**
 * The replay of a CS2 demo, as dem-manager builds it (format version 2).
 * Mirrors parsers/DemoParserCS2/replay/format.ts and FORMAT.md: change them together.
 */

/** The format this page draws; a replay of another format is refused (the page is older than the server) */
export const REPLAY_FORMAT_VERSION = 2;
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
  /** Events refer to a player by its index in this list */
  players: IReplayPlayer[];
  /** Sorted by tick, from firstTick to the last frame. A layer the server does not send yet is empty here */
  shots: IReplayShot[];
  hits: IReplayHit[];
  kills: IReplayKill[];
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
  /** The weapon in hand, as the game's item definition index (public/weapons/weapons.json names it); null while dead */
  weapon: ReplayTrack;
}

/** One bullet of a firearm: knife swings and grenade throws are not shots */
export interface IReplayShot {
  tick: number;
  /** Index into players */
  player: number;
  item: number | null;
  /** The bullet's direction, recoil included, in the players' yaw and pitch convention */
  yaw: number;
  pitch: number;
}

/** Damage to a player; a bullet's hit falls on the same tick as one of the attacker's shots */
export interface IReplayHit {
  tick: number;
  /** Index into players; null for the world */
  attacker: number | null;
  victim: number;
  damage: number;
  health: number;
  /** generic (grenades, fire, falls), head, neck, chest, stomach, left_arm, right_arm, left_leg, right_leg */
  hitgroup: string;
  /** As the event names it: hkp2000, knife, hegrenade, inferno, world, ... */
  weapon: string;
  /** For a bullet, the attacker's item definition index */
  item: number | null;
}

/** A death */
export interface IReplayKill {
  tick: number;
  /** Index into players; null for the world; the victim for a suicide */
  attacker: number | null;
  victim: number;
  assister: number | null;
  /** The kill feed's name: ak47, usp_silencer, hegrenade, inferno, planted_c4, world, ... */
  weapon: string;
  headshot: boolean;
  wallbang: boolean;
  noscope: boolean;
  throughSmoke: boolean;
  inAir: boolean | null;
  /** Where the victim died */
  x: number | null;
  y: number | null;
  z: number | null;
}

export type ReplayResult = { status: "building" } | { status: "ready"; replay: IReplay };

/** dem-manager refused the replay: the HTTP status and its error code (DEM0009 not found, DEM0011 not CS2, ...) */
export class ReplayError extends Error {
  constructor(readonly httpStatus: number, readonly errorCode?: string) {
    super(`Replay request failed with ${httpStatus}${errorCode ? ` (${errorCode})` : ""}`);
  }
}
