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
  firstTick: number;
  frameCount: number;
  rounds: ReplayRound[];
  players: ReplayPlayer[];
  /** Every bullet fired after the match start, by tick. */
  shots: ReplayShot[];
  /** Every damage a player took after the match start, by tick. */
  hits: ReplayHit[];
  /** Every death after the match start, by tick. */
  kills: ReplayKill[];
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
  /** The item definition index of the weapon in hand (61 USP-S, 49 C4, ...); null while dead. */
  weapon: Track;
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
