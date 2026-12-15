import { GRENADE_PATH_EVERY, GrenadeType, ReplayGrenade } from "./format";

/** The events of the grenades layer (the blinds are in events.ts). */
export const GRENADE_EVENT_NAMES = [
  "hegrenade_detonate",
  "flashbang_detonate",
  "smokegrenade_detonate",
  "smokegrenade_expired",
  "inferno_startburn",
  "inferno_expire",
  "decoy_started",
  "decoy_detonate",
];

/** The extra projectile field read with parseGrenades: a molotov and an incendiary share one class. */
export const GRENADE_EXTRA_FIELDS = ["m_bIsIncGrenade"];

/** One row of parseGrenades(path, GRENADE_EXTRA_FIELDS, false): one projectile at one tick. */
export interface GrenadeRow {
  grenade_entity_id: number;
  grenade_type: string;
  tick: number;
  name?: string | null;
  steamid?: string | null;
  x: number | null;
  y: number | null;
  z: number | null;
  m_bIsIncGrenade?: boolean | null;
}

/** The fields of a grenade event this module reads (with the thrower's properties, as `user_*`). */
export interface GrenadeEvent {
  event_name: string;
  tick: number;
  entityid?: number | null;
  x?: number | null;
  y?: number | null;
  z?: number | null;
  user_user_id?: number | null;
}

type BaseType = "he" | "flash" | "smoke" | "fire" | "decoy" | "unknown";

/** The projectile classes; the October 2023 patch has a generic class for HE and flash grenades. */
const CLASS_TYPES: Record<string, BaseType> = {
  CHEGrenadeProjectile: "he",
  CFlashbangProjectile: "flash",
  CSmokeGrenadeProjectile: "smoke",
  CMolotovProjectile: "fire",
  CDecoyProjectile: "decoy",
  CBaseCSGrenadeProjectile: "unknown",
};

/** The event that marks a projectile's burst, matched by the projectile's entity id. */
const BURST_EVENTS: Partial<Record<BaseType, string>> = {
  he: "hegrenade_detonate",
  flash: "flashbang_detonate",
  smoke: "smokegrenade_detonate",
  decoy: "decoy_started",
};

/** The event that ends an effect, matched by the entity id of the burst event. */
const END_EVENTS: Partial<Record<BaseType, string>> = {
  smoke: "smokegrenade_expired",
  fire: "inferno_expire",
  decoy: "decoy_detonate",
};

/**
 * An effect's end event comes at most this long after its burst (smokes last about 20 s, fires 7 s, decoys
 * 15 s): a later one of the same entity id belongs to a later grenade that reused the id.
 */
const MAX_EFFECT_TICKS: Partial<Record<BaseType, number>> = {
  smoke: 25 * 64,
  fire: 10 * 64,
  decoy: 20 * 64,
};

/** A pause longer than this inside one entity's rows means the entity id was reused by a new grenade. */
const NEW_FLIGHT_GAP_TICKS = 16;

/** A fire starts burning a few ticks after its bottle's last row (1 measured, IX-034). */
const FIRE_START_WITHIN_TICKS = 4;

export interface ThrowerLookup {
  /** user id to player index */
  byUserId: Map<number, number>;
  /** Steam ID (humans) or name (bots, Steam ID 0) to player index, for a grenade whose events name no thrower */
  bySteamId: Map<string, number>;
  byName: Map<string, number>;
}

/**
 * Every grenade thrown from `firstTick` to `lastTick`: its type, thrower, flight (cut at its burst), burst
 * point and effect times. `rows` are the projectiles of parseGrenades (without the carried grenades),
 * `events` the grenade events with the thrower's properties, sorted by tick.
 */
export function buildGrenades(rows: GrenadeRow[], events: GrenadeEvent[], firstTick: number, lastTick: number, throwers: ThrowerLookup): ReplayGrenade[] {
  const byName = new Map<string, GrenadeEvent[]>();
  for (const e of events) {
    if (!GRENADE_EVENT_NAMES.includes(e.event_name)) continue;
    const list = byName.get(e.event_name);
    if (list) list.push(e);
    else byName.set(e.event_name, [e]);
  }
  const usedFires = new Set<GrenadeEvent>();
  const grenades: ReplayGrenade[] = [];
  for (const flight of flights(rows)) {
    const throwTick = flight[0].tick;
    if (throwTick < firstTick || throwTick > lastTick) continue;
    const grenade = buildGrenade(flight, byName, usedFires, throwers);
    if (grenade) grenades.push(grenade);
  }
  return grenades.sort((a, b) => a.throwTick - b.throwTick);
}

/** The rows grouped by projectile and split where an entity id was reused, each sorted by tick, with a position. */
export function flights(rows: GrenadeRow[]): GrenadeRow[][] {
  const byEntity = new Map<number, GrenadeRow[]>();
  for (const row of rows) {
    if (row.x === null || row.y === null || row.x === undefined || row.y === undefined) continue;
    const list = byEntity.get(row.grenade_entity_id);
    if (list) list.push(row);
    else byEntity.set(row.grenade_entity_id, [row]);
  }
  const result: GrenadeRow[][] = [];
  for (const entityRows of byEntity.values()) {
    entityRows.sort((a, b) => a.tick - b.tick);
    let current: GrenadeRow[] = [];
    for (const row of entityRows) {
      const last = current[current.length - 1];
      if (last && (row.tick - last.tick > NEW_FLIGHT_GAP_TICKS || row.grenade_type !== current[0].grenade_type)) {
        result.push(current);
        current = [];
      }
      current.push(row);
    }
    if (current.length > 0) result.push(current);
  }
  return result;
}

function buildGrenade(flight: GrenadeRow[], events: Map<string, GrenadeEvent[]>, usedFires: Set<GrenadeEvent>, throwers: ThrowerLookup): ReplayGrenade | null {
  const first = flight[0];
  const last = flight[flight.length - 1];
  const id = first.grenade_entity_id;
  let base = CLASS_TYPES[first.grenade_type] ?? "unknown";
  const ofEntity = (name: string) => (events.get(name) ?? []).find((e) => e.entityid === id && e.tick >= first.tick && e.tick <= last.tick + 2);

  let burst: GrenadeEvent | null = null;
  if (base === "unknown") {
    // The generic class of the October 2023 patch: its burst event says which grenade it was
    const he = ofEntity("hegrenade_detonate");
    const flash = ofEntity("flashbang_detonate");
    burst = he ?? flash ?? null;
    base = he ? "he" : flash ? "flash" : "unknown";
  } else if (base === "fire") {
    burst = fireStart(events.get("inferno_startburn") ?? [], first, last, usedFires, throwers);
  } else {
    const name = BURST_EVENTS[base];
    burst = name ? ofEntity(name) ?? null : null;
  }
  if (base === "unknown") return null;

  const type: GrenadeType = base === "fire" ? (flight.some((r) => r.m_bIsIncGrenade === true) ? "incendiary" : "molotov") : base;
  // The projectile lives on after an HE's or a smoke's burst (5 s, 22 s): the flight ends at the burst
  const landTick = burst && base !== "fire" ? Math.min(burst.tick, last.tick) : last.tick;
  const endName = END_EVENTS[base];
  const endBy = burst ? burst.tick + (MAX_EFFECT_TICKS[base] ?? 0) : 0;
  const end = burst && endName ? (events.get(endName) ?? []).find((e) => e.entityid === burst?.entityid && e.tick > (burst?.tick ?? 0) && e.tick <= endBy) : null;
  const endTick = !burst ? null : base === "he" || base === "flash" ? burst.tick : end ? end.tick : null;

  return {
    type,
    thrower: thrower(burst, first, throwers),
    throwTick: first.tick,
    landTick,
    detonateTick: burst ? burst.tick : null,
    endTick,
    x: burst ? whole(burst.x) : null,
    y: burst ? whole(burst.y) : null,
    z: burst ? whole(burst.z) : null,
    path: path(flight, landTick),
  };
}

/**
 * The fire a bottle started: an unused inferno_startburn just after its last row, started by the bottle's
 * thrower when one is, the nearest one if several.
 */
function fireStart(starts: GrenadeEvent[], first: GrenadeRow, last: GrenadeRow, used: Set<GrenadeEvent>, throwers: ThrowerLookup): GrenadeEvent | null {
  const candidates = starts.filter((e) => !used.has(e) && e.tick >= last.tick && e.tick <= last.tick + FIRE_START_WITHIN_TICKS);
  if (candidates.length === 0) return null;
  const own = throwerOfRows(first, throwers);
  const byOwn = own === null ? [] : candidates.filter((e) => e.user_user_id !== null && e.user_user_id !== undefined && throwers.byUserId.get(e.user_user_id) === own);
  const pool = byOwn.length > 0 ? byOwn : candidates;
  const distance = (e: GrenadeEvent) => Math.hypot((e.x ?? 0) - (last.x ?? 0), (e.y ?? 0) - (last.y ?? 0));
  const best = pool.reduce((a, b) => (distance(b) < distance(a) ? b : a));
  used.add(best);
  return best;
}

function thrower(burst: GrenadeEvent | null, first: GrenadeRow, throwers: ThrowerLookup): number | null {
  const fromEvent = burst?.user_user_id;
  if (fromEvent !== null && fromEvent !== undefined && throwers.byUserId.has(fromEvent)) return throwers.byUserId.get(fromEvent) ?? null;
  return throwerOfRows(first, throwers);
}

/** The thrower the projectile's rows name: by Steam ID for a human, by name for a bot */
function throwerOfRows(first: GrenadeRow, throwers: ThrowerLookup): number | null {
  if (first.steamid && first.steamid !== "0" && throwers.bySteamId.has(first.steamid)) return throwers.bySteamId.get(first.steamid) ?? null;
  if (first.name && throwers.byName.has(first.name)) return throwers.byName.get(first.name) ?? null;
  return null;
}

/**
 * The flight as one point every GRENADE_PATH_EVERY ticks from the throw (the newest row at or before each
 * of those ticks, so a demo lacking ticks still gives regular steps), the last point at landTick.
 */
export function path(flight: GrenadeRow[], landTick: number): number[] {
  const rows = flight.filter((r) => r.tick <= landTick);
  if (rows.length === 0) return [];
  const points: number[] = [];
  const push = (r: GrenadeRow) => points.push(whole(r.x) ?? 0, whole(r.y) ?? 0, whole(r.z) ?? 0);
  let i = 0;
  for (let tick = rows[0].tick; tick < landTick; tick += GRENADE_PATH_EVERY) {
    while (i + 1 < rows.length && rows[i + 1].tick <= tick) i++;
    push(rows[i]);
  }
  push(rows[rows.length - 1]);
  return points;
}

function whole(value: number | null | undefined): number | null {
  return value === null || value === undefined || Number.isNaN(value) ? null : Math.round(value);
}
