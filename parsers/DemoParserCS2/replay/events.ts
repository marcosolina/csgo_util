import { ReplayBlind, ReplayHit, ReplayKill, ReplayShot } from "./format";

/** The events of the shots, hits, kills and blinds layers. */
export const LAYER_EVENT_NAMES = ["fire_bullets", "player_hurt", "player_death", "player_blind"];

/**
 * Player properties requested with every event: demoparser2 adds them per player the event names,
 * prefixed (user_X, attacker_item_def_idx, assister_user_id, ...), at the event's own tick.
 */
export const EVENT_PLAYER_PROPS = ["user_id", "X", "Y", "Z", "item_def_idx", "last_place_name"];

/** The fields of a layer event this module reads (demoparser2 returns plain objects). */
export interface LayerEvent {
  event_name: string;
  tick: number;
  user_user_id?: number | null;
  attacker_user_id?: number | null;
  assister_user_id?: number | null;
  user_X?: number | null;
  user_Y?: number | null;
  user_Z?: number | null;
  attacker_item_def_idx?: number | null;
  // fire_bullets
  item_def_index?: number | null;
  angles_x?: number | null;
  angles_y?: number | null;
  // player_hurt, player_death
  weapon?: string | null;
  hitgroup?: string | number | null;
  dmg_health?: number | null;
  health?: number | null;
  headshot?: boolean | null;
  penetrated?: number | null;
  noscope?: boolean | null;
  thrusmoke?: boolean | null;
  attackerinair?: boolean | null;
  // player_blind
  blind_duration?: number | null;
}

/**
 * Damage the held item does not tell right: grenades, fire, the bomb and the world (a grenade thrown,
 * then a pistol drawn), and knives, whose hit can land on the tick the attacker already holds a pistol.
 * The event's own weapon name tells these.
 */
const NOT_BY_HELD_ITEM = new Set(["hegrenade", "inferno", "molotov", "incgrenade", "flashbang", "smokegrenade", "decoy", "planted_c4", "c4", "world", "bayonet", ""]);

function byHeldItem(weapon: string): boolean {
  return !NOT_BY_HELD_ITEM.has(weapon) && !weapon.startsWith("knife");
}

/** The game's hit groups, for demos that give the number instead of the name. */
const HITGROUPS: Record<number, string> = { 0: "generic", 1: "head", 2: "chest", 3: "stomach", 4: "left_arm", 5: "right_arm", 6: "left_leg", 7: "right_leg", 8: "neck", 10: "gear" };

/** Every bullet (fire_bullets) of a player in the replay. Events must be sorted by tick and cut to the replay's ticks. */
export function buildShots(events: LayerEvent[], index: Map<number, number>): ReplayShot[] {
  const shots: ReplayShot[] = [];
  for (const e of events) {
    if (e.event_name !== "fire_bullets") continue;
    const player = lookUp(index, e.user_user_id);
    const yaw = finite(e.angles_y);
    const pitch = finite(e.angles_x);
    // Without a direction there is no line to draw: better no shot than one along +X
    if (player === null || yaw === null || pitch === null) continue;
    shots.push({ tick: e.tick, player, item: e.item_def_index ?? null, yaw: tenth(wrapDegrees(yaw)), pitch: tenth(pitch) });
  }
  return shots;
}

/** Every damage (player_hurt) to a player in the replay. */
export function buildHits(events: LayerEvent[], index: Map<number, number>): ReplayHit[] {
  const hits: ReplayHit[] = [];
  for (const e of events) {
    if (e.event_name !== "player_hurt") continue;
    const victim = lookUp(index, e.user_user_id);
    if (victim === null) continue;
    const attacker = lookUp(index, e.attacker_user_id);
    const weapon = e.weapon ?? "";
    hits.push({
      tick: e.tick,
      attacker,
      victim,
      damage: e.dmg_health ?? 0,
      health: e.health ?? 0,
      hitgroup: hitgroupName(e.hitgroup),
      weapon,
      item: attacker !== null && byHeldItem(weapon) ? e.attacker_item_def_idx ?? null : null,
    });
  }
  return hits;
}

/** Every death (player_death) of a player in the replay. attackerblind and assistedflash are left out: never set in our demos. */
export function buildKills(events: LayerEvent[], index: Map<number, number>): ReplayKill[] {
  const kills: ReplayKill[] = [];
  for (const e of events) {
    if (e.event_name !== "player_death") continue;
    const victim = lookUp(index, e.user_user_id);
    if (victim === null) continue;
    kills.push({
      tick: e.tick,
      attacker: lookUp(index, e.attacker_user_id),
      victim,
      assister: lookUp(index, e.assister_user_id),
      weapon: e.weapon ?? "",
      headshot: e.headshot === true,
      wallbang: (e.penetrated ?? 0) > 0,
      noscope: e.noscope === true,
      throughSmoke: e.thrusmoke === true,
      inAir: e.attackerinair === undefined || e.attackerinair === null ? null : e.attackerinair,
      x: whole(e.user_X),
      y: whole(e.user_Y),
      z: whole(e.user_Z),
    });
  }
  return kills;
}

/** Every player in the replay blinded by a flash (player_blind), with how long, to a hundredth of a second. */
export function buildBlinds(events: LayerEvent[], index: Map<number, number>): ReplayBlind[] {
  const blinds: ReplayBlind[] = [];
  for (const e of events) {
    if (e.event_name !== "player_blind") continue;
    const player = lookUp(index, e.user_user_id);
    const duration = e.blind_duration;
    if (player === null || duration === null || duration === undefined || !Number.isFinite(duration) || duration <= 0) continue;
    blinds.push({ tick: e.tick, player, thrower: lookUp(index, e.attacker_user_id), duration: Math.round(duration * 100) / 100 });
  }
  return blinds;
}

function lookUp(index: Map<number, number>, userId: number | null | undefined): number | null {
  return userId === null || userId === undefined ? null : index.get(userId) ?? null;
}

function hitgroupName(hitgroup: string | number | null | undefined): string {
  if (typeof hitgroup === "number") return HITGROUPS[hitgroup] ?? `other_${hitgroup}`;
  return hitgroup ?? "generic";
}

function finite(value: number | null | undefined): number | null {
  return value === null || value === undefined || !Number.isFinite(value) ? null : value;
}

/** Into -180 to 180, as the players' yaw (a bullet's yaw can pass 180 by the recoil) */
function wrapDegrees(degrees: number): number {
  const wrapped = ((((degrees + 180) % 360) + 360) % 360) - 180;
  return wrapped === -180 ? 180 : wrapped;
}

function tenth(value: number): number {
  return Math.round(value * 10) / 10;
}

function whole(value: number | null | undefined): number | null {
  return value === null || value === undefined || Number.isNaN(value) ? null : Math.round(value);
}
