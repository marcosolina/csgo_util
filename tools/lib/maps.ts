// Which entry of radars.json and navmeshes.json a map's files go under (ADR-006), and the few fixes made by
// hand. The radar and mesh tools both use these rules, so a map's radar and mesh always come from the same item.

import fs from "node:fs";
import path from "node:path";

/** Where a radar or a mesh was read from */
export interface Origin {
  source: "official" | "workshop";
  /** The Workshop item, for source "workshop" */
  workshopId?: string;
}

/** The fields every entry of radars.json and navmeshes.json has */
export interface IndexEntry {
  source: string;
  workshop_id?: string;
  [field: string]: unknown;
}

export type Index = Record<string, IndexEntry>;

/** The entry of a second Workshop item with the same map name: `de_lake@3070563536` */
export const itemKey = (map: string, workshopId: string): string => `${map}@${workshopId}`;

const sameOrigin = (a: Origin, b: Origin): boolean => a.source === b.source && a.workshopId === b.workshopId;

/** Where an index entry came from */
export const originOf = (entry: IndexEntry): Origin =>
  entry.workshop_id !== undefined ? { source: "workshop", workshopId: entry.workshop_id } : { source: "official" };

/**
 * The map names of the CS2 install (`game/csgo/maps/<map>.vpk`), whether or not this run extracts them: a
 * name the install has is official, and its plain entry belongs to the official map in both tools, even when
 * the game ships a mesh but no radar for it.
 */
export function officialNamesOf(cs2: string): Set<string> {
  const dir = path.join(cs2, "maps");
  if (!fs.existsSync(dir)) return new Set();
  return new Set(fs.readdirSync(dir).filter((f) => f.endsWith(".vpk")).map((f) => path.basename(f, ".vpk")));
}

/**
 * Who owns the plain entry `<map>`: the official map when the install has the name; otherwise the item already
 * under `<map>` in the first of `indexes` that has the map (the meshes pass radars.json first, so a mesh follows
 * its radar), even when that item is not among this run's candidates; otherwise the newest item (the highest id).
 */
export function plainOwner(map: string, candidates: Origin[], indexes: Index[], officialNames: Set<string>): Origin {
  if (officialNames.has(map)) return { source: "official" };
  const entry = indexes.map((index) => index[map]).find((e) => e !== undefined);
  if (entry) return originOf(entry);
  if (!candidates.length) throw new Error(`${map}: no candidate`);
  return candidates.reduce((newest, c) => (Number(c.workshopId ?? 0) > Number(newest.workshopId ?? 0) ? c : newest));
}

/** The entry each candidate of one map name goes under, in the candidates' order: `<map>` for the owner, `<map>@<item>` for the others */
export function keysOf(map: string, candidates: Origin[], owner: Origin): string[] {
  return candidates.map((c) => {
    if (sameOrigin(c, owner)) return map;
    if (c.workshopId === undefined) throw new Error(`${map}: an official map cannot go under an item's entry`);
    return itemKey(map, c.workshopId);
  });
}

/**
 * When the plain entry `<map>` of `index` belongs to a Workshop item that is no longer its owner (a map Valve
 * made official, or another item named on the command line now owns it) and this run does not extract that item
 * again, its entry moves to `<map>@<item>` and its files are renamed the same way, so it is not overwritten.
 * Returns the moves made, as "from -> to".
 */
export function moveDisplaced(
  map: string,
  owner: Origin,
  candidates: Origin[],
  index: Index,
  out: string,
  filesOf: (entry: IndexEntry) => string[],
  rename: (entry: IndexEntry, from: string, to: string) => IndexEntry,
): string[] {
  const entry = index[map];
  // An alias is a copy written under a name the item does not own: its files belong to the entry it copies
  if (!entry || entry.alias_of !== undefined) return [];
  const previous = originOf(entry);
  if (sameOrigin(previous, owner) || previous.workshopId === undefined) return [];
  if (candidates.some((c) => sameOrigin(c, previous))) return []; // extracted again in this run, under its new key
  const to = itemKey(map, previous.workshopId);
  const moves: string[] = [];
  for (const file of filesOf(entry)) {
    const target = to + file.slice(map.length);
    if (!file.startsWith(map) || !fs.existsSync(path.join(out, file))) continue;
    fs.renameSync(path.join(out, file), path.join(out, target));
    moves.push(`${file} -> ${target}`);
  }
  index[to] = rename(entry, map, to);
  delete index[map];
  return moves;
}

/**
 * Map names our demos give that the item's map no longer has, or that the official map leaves without a radar:
 * the entry is written under the alias too, with the same files. The Workshop item must match, so another map
 * with the alias's name is never affected, and an entry of the official map itself is never replaced.
 */
export const ALIASES: ReadonlyArray<{ alias: string; map: string; workshopId: string; reason: string }> = [
  {
    alias: "cs_rush_d_prefab",
    map: "cs_rush_d",
    workshopId: "3077752384",
    reason: "the item's map was renamed cs_rush_d after our games, which name it cs_rush_d_prefab (IX-042)",
  },
  {
    alias: "de_debris",
    map: "de_debris",
    workshopId: "3539217452",
    reason: "the official de_debris ships no radar, and our games name it without the item; the item is the same map (the same navigation mesh as the official one, 99.9% of our 2026-07-20 game on its radar's floor), so its radar serves the plain name; the official mesh keeps its own entry",
  },
];

/**
 * Radar numbers measured on our games, for an item whose overview file has them wrong. Applied only to that
 * map of that item; without workshopId, to the official map's own radar.
 */
export const RADAR_FIXES: ReadonlyArray<{ map: string; workshopId?: string; pos_x: number; pos_y: number; scale: number; reason: string }> = [
  {
    map: "de_chalice",
    workshopId: "3070852091",
    pos_x: -1512,
    pos_y: 1585,
    scale: 3.091,
    reason: "the item's overview scale (6.22) is about twice too big for its picture; fitted on two of our games and checked on a third, 97 to 99% of the positions on the floor (IX-042)",
  },
  {
    map: "de_dogtown",
    workshopId: "3414036782",
    pos_x: -1681.765,
    pos_y: 3235.842,
    scale: 3.9489104,
    reason: "the item's overview scale (1.974) is half what its 1024 pixel picture needs, so its edges are kept and the scale doubled: fitting the picture to the map's navigation mesh gives the same numbers (99.9% of the mesh on the drawn floor, 98.4% of the floor covered), and our only game, 2025-05-12, has 99.4% of its positions on the floor (IX-041 task 04b)",
  },
];

/** A storey of a building: its name as the game names a map's floors (`default` is the main one) and its ground's heights */
export interface DrawnStorey {
  name: string;
  from: number;
  to: number;
  onRadar?: boolean;
}

/**
 * Buildings with several storeys on a map whose radar is one picture: radars/draw-floors.ts draws a picture for each
 * storey from the navigation mesh, inside `walls` (left, top, right, bottom, in pixels of the radar). The storeys go
 * from the lowest up; `site`, in pixels too, keeps the bomb site as the radar draws it, on the main one. A storey that
 * is `onRadar` is what the radar's picture already shows: it keeps that picture, and none is drawn for it.
 */
export const DRAWN_FLOORS: ReadonlyArray<{ map: string; workshopId: string; walls: readonly [number, number, number, number]; site?: readonly [number, number, number, number]; storeys: readonly DrawnStorey[]; reason: string }> = [
  ...["3219506727", "3070563536"].map((workshopId) => ({
    map: "de_lake",
    workshopId,
    walls: [419, 592, 565, 785] as const,
    site: [460, 636, 524, 715] as const,
    storeys: [
      { name: "lower", from: -400, to: -150 },
      { name: "default", from: -150, to: 20 },
      { name: "higher1", from: 20, to: 150 },
    ],
    reason: "the house: the boathouse at the water's height (-240), the ground floor with the bomb site (-72) and upstairs (80); two players in five are in it in our games, a fifth of them upstairs (IX-105)",
  })),
  {
    map: "de_bank",
    workshopId: "3070581293",
    // The roof takes 325, 411, 556, 630: a little more, since the 3D view draws the ground 48 units (12 pixels) wider
    walls: [310, 396, 572, 646],
    storeys: [
      { name: "default", from: -200, to: 80, onRadar: true },
      { name: "higher1", from: 80, to: 400 },
    ],
    reason: "the bank: its roof (123 and up) over the inside, which the radar shows, at the street's height; in nine of our games 29% of the positions are in or on it, and a third of those on the roof (IX-115)",
  },
];

/** The entry an alias copies: the item's entry, plain or `<map>@<item>`, never a copy; undefined when it is not there */
export function aliasTarget(index: Index, alias: { map: string; workshopId: string }): string | undefined {
  for (const key of [alias.map, itemKey(alias.map, alias.workshopId)]) {
    if (index[key]?.workshop_id === alias.workshopId && index[key].alias_of === undefined) return key;
  }
  return undefined;
}

/** Writes each alias whose item's entry is in the index; returns the aliases written */
export function addAliases(index: Index, aliases = ALIASES): string[] {
  const written: string[] = [];
  for (const a of aliases) {
    const target = aliasTarget(index, a);
    if (!target) continue;
    const existing = index[a.alias];
    if (existing && existing.alias_of === undefined && originOf(existing).source === "official") continue;
    const { alias_of: _ignored, ...entry } = index[target];
    index[a.alias] = { ...entry, alias_of: target };
    written.push(`${a.alias} -> ${target}`);
  }
  return written;
}
