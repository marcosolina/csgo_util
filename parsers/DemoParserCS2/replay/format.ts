// The replay format read by the 2D viewer of the IxiGo UI. Documented in FORMAT.md beside this file:
// change both together, and raise REPLAY_FORMAT_VERSION when a reader would misread the new shape.

export const REPLAY_FORMAT_VERSION = 2;

/** Team numbers as the game stores them. */
export const TEAM_T = 2;
export const TEAM_CT = 3;

export interface Replay {
  format: number;
  demo: ReplayDemo;
  /** Ticks between two frames: frame i is at tick firstTick + i * sampleEvery. */
  sampleEvery: number;
  /** Ticks between two looks of the players' aimYaw and aimPitch. */
  aimEvery: number;
  firstTick: number;
  frameCount: number;
  rounds: ReplayRound[];
  players: ReplayPlayer[];
  /** The sets of grenades carried in the game, each a sorted list of item definition indexes; the players' `grenades` name them. */
  grenadeSets: number[][];
  /** Every bullet fired after the match start, by tick. */
  shots: ReplayShot[];
  /** Every damage a player took after the match start, by tick. */
  hits: ReplayHit[];
  /** Every death after the match start, by tick. */
  kills: ReplayKill[];
  /** Every grenade thrown after the match start, by throw tick. */
  grenades: ReplayGrenade[];
  /** Every player blinded by a flash, by tick. */
  blinds: ReplayBlind[];
  /** Who carries the bomb on each frame: an index into players, or null (dropped, planted, or no bomb). */
  bombCarrier: Track;
  /** The bomb's events, by tick. */
  bombEvents: ReplayBombEvent[];
}

export interface ReplayDemo {
  /** The .dem file name the replay was built from. */
  file: string;
  /** From the demo's header: the file name can name another map. */
  map: string;
  patch: number | null;
  /**
   * From the demo's header: the Workshop item the server loaded (an id), a map name for a few community maps,
   * or null. Not always the map's own item. Came after the first release of version 2.
   */
  addons: string | null;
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
  /**
   * How long the round may last after its freeze time: the first from the round's start, then one for each change (a
   * hostage taken adds a minute). Empty when the demo does not say.
   */
  timeLimits: ReplayTimeLimit[];
}

export interface ReplayTimeLimit {
  /** The frame's tick the limit holds from. */
  tick: number;
  seconds: number;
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
  /** The item definition index of the weapon in hand (61 USP-S, 49 C4, ...); null while dead. */
  weapon: Track;
  /** The bullets left in the magazine of the gun in hand; null for anything else, and while dead. */
  bullets: Track;
  /** The grenades carried: an index into the replay's grenadeSets; null while dead. */
  grenades: Track;
  armor: Track;
  /** 1 with, 0 without. */
  helmet: Track;
  /** The defuse kit: 1 with, 0 without. */
  kit: Track;
  /** Dollars. */
  money: Track;
  /** So far in the match, as the game counts them. */
  kills: Track;
  deaths: Track;
  assists: Track;
  /** How far down the player crouches, in tenths: 0 standing, 10 all the way; null while dead. */
  crouch: Track;
  /** The angle seen through a scope, in degrees; null without one (90), and while dead. */
  fov: Track;
  /**
   * Where the player looks, every aimEvery ticks from the first tick: tenths of a degree, each as its difference from the
   * one before (the first from 0; yaw the short way round). The same direction goes on while the demo does not say.
   */
  aimYaw: number[];
  aimPitch: number[];
}

/** One bullet of a firearm (fire_bullets): a shotgun shell counts once, knife swings and throws never. */
export interface ReplayShot {
  tick: number;
  /** Index into players. */
  player: number;
  /** Item definition index of the weapon fired. */
  item: number | null;
  /** The bullet's direction, recoil included: degrees, one decimal, as the players' yaw and pitch. */
  yaw: number;
  pitch: number;
}

/** Damage to a player (player_hurt). */
export interface ReplayHit {
  tick: number;
  /** Index into players; null when the game names no attacker (a fall, the bomb) or the attacker is not in the replay. */
  attacker: number | null;
  victim: number;
  /** Health taken, and the victim's health after it. */
  damage: number;
  health: number;
  /** generic (grenades, fire, falls, the bomb), head, neck, chest, stomach, left_arm, right_arm, left_leg, right_leg. */
  hitgroup: string;
  /** The attacker's weapon as the event names it: the base weapon (hkp2000 for a USP-S), knife, hegrenade, inferno, ...; empty for the bomb and a fall. */
  weapon: string;
  /** For a bullet, the attacker's item definition index at that tick (the event names only the base weapon); null for grenades, fire, the bomb, the world and knives, which `weapon` names. */
  item: number | null;
}

export type GrenadeType = "he" | "flash" | "smoke" | "molotov" | "incendiary" | "decoy";

/** Ticks between two points of a grenade's path. */
export const GRENADE_PATH_EVERY = 4;

/** A grenade, from the throw to the end of its effect. */
export interface ReplayGrenade {
  type: GrenadeType;
  /** Index into players; null if the thrower is not in the replay. */
  thrower: number | null;
  /** The first tick of its flight. */
  throwTick: number;
  /** The tick of the last point of the path: the burst, or the flight's end when it never burst. */
  landTick: number;
  /** When it burst (an HE or flash going off, a smoke starting, a fire starting to burn, a decoy starting); null if it never did. */
  detonateTick: number | null;
  /** When its effect ended: a smoke expiring, a fire going out, a decoy ending; the burst for an HE or flash; null for the round's end. */
  endTick: number | null;
  /** Where it burst (a fire: where the fire started, on the ground), whole units; null if it never did. */
  x: number | null;
  y: number | null;
  z: number | null;
  /** The flight: x, y, z, x, y, z, ... whole units, one point every GRENADE_PATH_EVERY ticks from throwTick, the last at landTick. */
  path: number[];
}

/** A player blinded by a flash (player_blind). */
export interface ReplayBlind {
  tick: number;
  /** Index into players. */
  player: number;
  /** Index into players; null if not in the replay. */
  thrower: number | null;
  /** Seconds, two decimals. */
  duration: number;
}

export type BombEventKind = "pickup" | "drop" | "plant_start" | "plant" | "defuse_start" | "defuse" | "explode";

/**
 * One of the bomb's events. The game records no abort: a plant_start or defuse_start without its plant or
 * defuse before the next start or the round's end is one.
 */
export interface ReplayBombEvent {
  kind: BombEventKind;
  tick: number;
  /** Index into players; null when the game names nobody (some drops and pickups at a round's start). */
  player: number | null;
  /** The player's position; for a drop, where the bomb landed (fromX, fromY, fromZ: the dropper). Whole units. */
  x: number | null;
  y: number | null;
  z: number | null;
  /** A drop only: where the dropper stood. */
  fromX?: number | null;
  fromY?: number | null;
  fromZ?: number | null;
  /** Plant and plant_start: "A", "B", or null when the planter's place names neither. */
  site?: string | null;
  /** defuse_start: whether the defuser has a kit (5 s instead of 10 s). */
  kit?: boolean | null;
  /**
   * plant_start and defuse_start that stopped short: the first frame tick where the defuser is no longer
   * defusing, the planter no longer holds the C4 or has moved, or either is dead. Absent when the plant or
   * defuse ended, or when the demo does not show the stop.
   */
  stopTick?: number;
}

/** A death (player_death). */
export interface ReplayKill {
  tick: number;
  /** Index into players: the victim for a fall or a suicide (weapon world); null when the game names no attacker or the attacker is not in the replay. */
  attacker: number | null;
  victim: number;
  assister: number | null;
  /** The kill feed's weapon name: ak47, usp_silencer, hegrenade, inferno, planted_c4, world, ... */
  weapon: string;
  headshot: boolean;
  /** The bullet went through a wall. */
  wallbang: boolean;
  noscope: boolean;
  throughSmoke: boolean;
  /** The attacker was in the air; null on demos that do not record it (October 2023). */
  inAir: boolean | null;
  /** Where the victim died, whole units (null if the demo does not say). */
  x: number | null;
  y: number | null;
  z: number | null;
}
