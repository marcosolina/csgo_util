import { BombEventKind, ReplayBombEvent, ReplayPlayer, Track } from "./format";
import { FrameColumns } from "./players";

/** The bomb's events, as the game names them, and their kind in the replay. bomb_abortplant and bomb_abortdefuse never fire (IX-034). */
const KINDS: Record<string, BombEventKind> = {
  bomb_pickup: "pickup",
  bomb_dropped: "drop",
  bomb_beginplant: "plant_start",
  bomb_planted: "plant",
  bomb_begindefuse: "defuse_start",
  bomb_defused: "defuse",
  bomb_exploded: "explode",
};
export const BOMB_EVENT_NAMES = Object.keys(KINDS);

/** The C4's item definition index, in a player's inventory while carrying it. */
export const C4_ITEM = 49;

/**
 * Where a dropped bomb lies is read every 16 ticks from 16 to 192 ticks after the drop, and before the next
 * pickup: the latest read where the bomb is found wins. A bomb thrown far is still falling 64 ticks after
 * the drop and at rest by 128 (IX-011 evaluation); the earlier reads serve a bomb picked up sooner, a drop
 * in the demo's last seconds and the demos that lack ticks (October 2023, up to 7 ticks apart).
 */
export const DROP_READ_AFTER_TICKS = Array.from({ length: 12 }, (_, i) => 16 * (i + 1));

/** The fields of a bomb event this module reads (with the player's properties, as `user_*`). */
export interface BombEvent {
  event_name: string;
  tick: number;
  entindex?: number | null;
  haskit?: boolean | null;
  user_user_id?: number | null;
  user_X?: number | null;
  user_Y?: number | null;
  user_Z?: number | null;
  user_last_place_name?: string | null;
}

/** One row of parseWeapons: a weapon lying on the ground at a tick. */
export interface WeaponRow {
  entity_id?: number | null;
  weapon?: string | null;
  tick: number;
  x: number | null;
  y: number | null;
  z: number | null;
}

/** The ticks parseWeapons must read to find where each dropped bomb landed, sorted. */
export function dropLandingTicks(events: BombEvent[]): number[] {
  const ticks = new Set<number>();
  for (const e of events) if (e.event_name === "bomb_dropped") readTicksOf(e, events).forEach((t) => ticks.add(t));
  return [...ticks].sort((a, b) => a - b);
}

/** The ticks a drop's landing is read at: DROP_READ_AFTER_TICKS after it, never at or after the next pickup */
function readTicksOf(drop: BombEvent, events: BombEvent[]): number[] {
  let pickup = Infinity;
  for (const e of events) if (e.event_name === "bomb_pickup" && e.tick > drop.tick && e.tick < pickup) pickup = e.tick;
  const ticks = DROP_READ_AFTER_TICKS.map((after) => Math.min(drop.tick + after, pickup - 1)).filter((t) => t > drop.tick);
  return [...new Set(ticks)];
}

/**
 * The bomb's events from `firstTick` to `lastTick`, sorted by tick. A drop lies where parseWeapons finds
 * the bomb's entity (any C4 when the event names none) at the latest of its read ticks, else at the dropper's feet; an explosion
 * lies where the bomb was planted.
 */
export function buildBombEvents(events: BombEvent[], weapons: WeaponRow[], index: Map<number, number>, firstTick: number, lastTick: number): ReplayBombEvent[] {
  const result: ReplayBombEvent[] = [];
  let planted: ReplayBombEvent | null = null;
  for (const e of events) {
    const kind = KINDS[e.event_name];
    if (!kind || e.tick < firstTick || e.tick > lastTick) continue;
    const player = e.user_user_id === null || e.user_user_id === undefined ? null : index.get(e.user_user_id) ?? null;
    const at = { x: whole(e.user_X), y: whole(e.user_Y), z: whole(e.user_Z) };
    const event: ReplayBombEvent = { kind, tick: e.tick, player, ...at };
    if (kind === "drop") {
      const landing = landingOf(e, readTicksOf(e, events), weapons);
      Object.assign(event, landing ?? at, { fromX: at.x, fromY: at.y, fromZ: at.z });
    }
    if (kind === "plant_start" || kind === "plant") event.site = siteOf(e.user_last_place_name);
    if (kind === "defuse_start") event.kit = e.haskit === null || e.haskit === undefined ? null : e.haskit;
    if (kind === "plant") planted = event;
    if (kind === "explode" && planted) Object.assign(event, { x: planted.x, y: planted.y, z: planted.z });
    result.push(event);
  }
  return result.sort((a, b) => a.tick - b.tick);
}

function landingOf(drop: BombEvent, ticks: number[], weapons: WeaponRow[]): { x: number | null; y: number | null; z: number | null } | null {
  for (const tick of [...ticks].sort((a, b) => b - a)) {
    const at = weapons.filter((w) => w.tick === tick && w.x !== null && w.y !== null);
    // The dropped bomb's own entity; any C4 only when the event does not name it (after a round restart
    // another round's bomb can lie on the ground in the read window)
    const known = drop.entindex !== null && drop.entindex !== undefined;
    const row = known ? at.find((w) => w.entity_id === drop.entindex) : at.find((w) => w.weapon === "C4 Explosive");
    if (row) return { x: whole(row.x), y: whole(row.y), z: whole(row.z) };
  }
  return null;
}

/** "BombsiteA" or "BombsiteB" in the planter's place name; null for any other place. */
export function siteOf(place: string | null | undefined): string | null {
  if (!place) return null;
  if (/bombsite\s*a/i.test(place)) return "A";
  if (/bombsite\s*b/i.test(place)) return "B";
  return null;
}

/**
 * Who carries the bomb on each frame: the living player whose inventory holds the C4, as an index into
 * `players`, or null. A frame takes the newest row of its window, as the players' frames do, and a frame
 * the demo lacks (no row at its tick) keeps the frame before.
 */
export function buildBombCarrier(columns: FrameColumns, players: ReplayPlayer[], firstTick: number, sampleEvery: number, frameCount: number): Track {
  const index = new Map(players.map((p, i) => [p.id, i]));
  const carrier: Track = new Array<number | null>(frameCount).fill(null);
  const frameOf = (tick: number) => Math.ceil((tick - firstTick) / sampleEvery);
  // The newest tick each frame has rows at: the bomb's state at that tick is the frame's
  const newestTick = new Float64Array(frameCount).fill(-Infinity);
  for (const tick of columns.tick) {
    const frame = frameOf(tick);
    if (frame >= 0 && frame < frameCount && tick > newestTick[frame]) newestTick[frame] = tick;
  }
  for (let i = 0; i < columns.tick.length; i++) {
    const tick = columns.tick[i];
    const frame = frameOf(tick);
    if (frame < 0 || frame >= frameCount || tick !== newestTick[frame]) continue;
    const playerIndex = index.get(columns.user_id[i] ?? -1);
    const items = columns.inventory_as_ids[i];
    if (playerIndex !== undefined && columns.is_alive[i] && Array.isArray(items) && items.includes(C4_ITEM)) carrier[frame] = playerIndex;
  }
  // A frame with no row at all (the demo lacks its ticks) keeps the frame before
  for (let frame = 1; frame < frameCount; frame++) {
    if (newestTick[frame] === -Infinity) carrier[frame] = carrier[frame - 1];
  }
  return carrier;
}

/** A plant lasts 200 ticks (3.125 s), a defuse 320 with a kit and 640 without */
const PLANT_TICKS = 200;
const DEFUSE_KIT_TICKS = 320;
const DEFUSE_TICKS = 640;
/** The end event of a plant or defuse comes this late at most after its time (the plant event: 1 tick) */
const END_SLACK_TICKS = 64;
/** A planter cannot move: this far from where the plant started, it has stopped (and a defuser too, on a demo without is_defusing) */
const PLANT_MOVE_UNITS = 16;
const DEFUSE_MOVE_UNITS = 24;
/** The state right at a start can lag a tick or two behind its event */
const STOP_LAG_TICKS = 2;

/**
 * Sets `stopTick` on each plant_start and defuse_start that stops short (no plant, or no defuse or
 * explosion, before the next start of the same kind and within its time): the first frame row of the
 * player after the start where a defuser is no longer defusing (`is_defusing`; on a demo without it, has
 * moved away), or a planter no longer holds the C4 or has moved, or the player is dead.
 */
export function addBombStops(events: ReplayBombEvent[], columns: FrameColumns, players: ReplayPlayer[]): void {
  const rowsOf = new Map<number, number[]>();
  for (let i = 0; i < columns.tick.length; i++) {
    const id = columns.user_id[i];
    if (id === null || id === undefined) continue;
    const rows = rowsOf.get(id);
    if (rows) rows.push(i);
    else rowsOf.set(id, [i]);
  }
  rowsOf.forEach((rows) => rows.sort((a, b) => columns.tick[a] - columns.tick[b]));

  events.forEach((start, k) => {
    if ((start.kind !== "plant_start" && start.kind !== "defuse_start") || start.player === null) return;
    const planting = start.kind === "plant_start";
    const lasts = planting ? PLANT_TICKS : start.kit ? DEFUSE_KIT_TICKS : DEFUSE_TICKS;
    const ends: string[] = planting ? ["plant"] : ["defuse", "explode"];
    let until = start.tick + lasts;
    for (let j = k + 1; j < events.length && events[j].tick <= start.tick + lasts + END_SLACK_TICKS; j++) {
      if (ends.includes(events[j].kind)) return;
      if (events[j].kind === start.kind) {
        until = Math.min(until, events[j].tick);
        break;
      }
    }
    const rows = rowsOf.get(players[start.player]?.id ?? -1) ?? [];
    for (const i of rows) {
      const tick = columns.tick[i];
      if (tick <= start.tick + STOP_LAG_TICKS) continue;
      if (tick > until) break;
      const x = columns.X[i];
      const y = columns.Y[i];
      const moved = (units: number) => x !== null && y !== null && start.x !== null && start.y !== null && Math.hypot(x - start.x, y - start.y) > units;
      const defusing = columns.is_defusing[i];
      const stopped =
        columns.is_alive[i] === false ||
        (planting ? (columns.item_def_idx[i] !== null && columns.item_def_idx[i] !== C4_ITEM) || moved(PLANT_MOVE_UNITS) : defusing === false || (defusing === null && moved(DEFUSE_MOVE_UNITS)));
      if (stopped) {
        start.stopTick = tick;
        return;
      }
    }
  });
}

function whole(value: number | null | undefined): number | null {
  return value === null || value === undefined || Number.isNaN(value) ? null : Math.round(value);
}
