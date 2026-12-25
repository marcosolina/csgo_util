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
  /** Ticks between two looks of the players' aimYaw and aimPitch */
  aimEvery?: number;
  firstTick: number;
  frameCount: number;
  rounds: IReplayRound[];
  /** Events refer to a player by its index in this list */
  players: IReplayPlayer[];
  /** The sets of grenades carried in the game (item definition indexes, two flashes listed twice): a player's `grenades` names one */
  grenadeSets: number[][];
  /** Sorted by tick, from firstTick to the last frame. A layer the server does not send yet is empty here */
  shots: IReplayShot[];
  hits: IReplayHit[];
  kills: IReplayKill[];
  /** Sorted by throw tick */
  grenades: IReplayGrenade[];
  blinds: IReplayBlind[];
  /** One entry per frame: the index into players of the living player carrying the bomb, or null */
  bombCarrier: ReplayTrack;
  bombEvents: IReplayBombEvent[];
}

export interface IReplayDemo {
  file: string;
  /** From the demo's header */
  map: string;
  patch: number | null;
  /**
   * From the demo's header: the Workshop item the server loaded (an id), a map name for a few community maps,
   * or null (also for a replay built before the field existed). Not always the map's own item.
   */
  addons: string | null;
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
  /** How long the round may last after its freeze time: from its start, then one for each change (a hostage taken) */
  timeLimits: IReplayTimeLimit[];
}

export interface IReplayTimeLimit {
  tick: number;
  seconds: number;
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
  /** What the players' panels show; every value null on a replay that lacks the track */
  /** The bullets left in the magazine of the gun in hand; null for anything else, and while dead */
  bullets: ReplayTrack;
  /** Index into the replay's grenadeSets; null while dead */
  grenades: ReplayTrack;
  armor: ReplayTrack;
  /** 1 with, 0 without */
  helmet: ReplayTrack;
  kit: ReplayTrack;
  /** Dollars */
  money: ReplayTrack;
  /** So far in the match, as the game counts them */
  kills: ReplayTrack;
  deaths: ReplayTrack;
  assists: ReplayTrack;
  /** How far down the player crouches, in tenths: 0 standing, 10 all the way; null while dead */
  crouch?: ReplayTrack;
  /** The angle seen through a scope, in degrees of a picture of 4 to 3; null without one (90) and while dead */
  fov?: ReplayTrack;
  /** Where the player looks every aimEvery ticks: tenths of a degree, each as its difference from the one before */
  aimYaw?: number[];
  aimPitch?: number[];
}

/** The players' tracks that came after the first release of version 2 */
export const LATER_TRACKS = ["weapon", "bullets", "grenades", "armor", "helmet", "kit", "money", "kills", "deaths", "assists"] as const;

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

export type GrenadeType = "he" | "flash" | "smoke" | "molotov" | "incendiary" | "decoy";

/** Ticks between two points of a grenade's path */
export const GRENADE_PATH_EVERY = 4;

/** A grenade from its throw to the end of its effect (FORMAT.md, Grenades) */
export interface IReplayGrenade {
  type: GrenadeType;
  thrower: number | null;
  throwTick: number;
  /** The tick of the path's last point: the burst, or the end of a flight that never burst */
  landTick: number;
  detonateTick: number | null;
  /** The end of its effect; null: the round's end */
  endTick: number | null;
  /** Where it burst (a fire: where it started burning) */
  x: number | null;
  y: number | null;
  z: number | null;
  /** x, y, z, ...: a point every GRENADE_PATH_EVERY ticks from throwTick, the last at landTick */
  path: number[];
}

/** A player blinded by a flash */
export interface IReplayBlind {
  tick: number;
  player: number;
  thrower: number | null;
  /** Seconds */
  duration: number;
}

export type BombEventKind = "pickup" | "drop" | "plant_start" | "plant" | "defuse_start" | "defuse" | "explode";

/** One of the bomb's events; a start without its end is an abort (the game records none) */
export interface IReplayBombEvent {
  kind: BombEventKind;
  tick: number;
  player: number | null;
  /** The player's position; a drop: where the bomb landed; an explosion: where it was planted */
  x: number | null;
  y: number | null;
  z: number | null;
  /** A drop: where the dropper stood */
  fromX?: number | null;
  fromY?: number | null;
  fromZ?: number | null;
  site?: string | null;
  kit?: boolean | null;
  /** plant_start and defuse_start that stopped short: the frame tick where it stopped (absent on older replays) */
  stopTick?: number;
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
