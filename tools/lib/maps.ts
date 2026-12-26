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

/** A storey of a map: its name as the game names a map's floors (`default` is the main one) and its ground's heights */
export interface DrawnStorey {
  name: string;
  from: number;
  to: number;
  /** What the radar's picture already shows: it keeps that picture, and none is drawn for it */
  onRadar?: boolean;
  /** On a map whose radar shows the highest storey: not this one, whatever is under it (Assault's roof) */
  notOnRadar?: boolean;
}

type Box = readonly [left: number, top: number, right: number, bottom: number];

/** A map with several storeys whose radar is one picture */
export interface DrawnMap {
  map: string;
  /** Its Workshop item; none for the game's own map */
  workshopId?: string;
  /** The building the storeys are of, in pixels of the radar: the rest of the map is one ground. None when they are all over the map. In fours, the squares the viewer compares the storeys by (keepApart in draw-floors.ts) */
  walls?: Box;
  /** The bomb site, in pixels too: on the main storey it stays as the radar draws it */
  site?: Box;
  /**
   * The radar shows the highest storey wherever there are several: that one keeps the radar's picture there, and only
   * the others are drawn. Without it the storeys are drawn whole, inside `walls`
   */
  radarShowsHighest?: boolean;
  /** But not everywhere: the places, in pixels too, where it shows another storey by name, as a room drawn without its roof */
  radarShows?: ReadonlyArray<{ within: Box; storey: string }>;
  /** Drawn before the storeys were kept apart square by square (iteration 23), where it changes next to nothing: its pictures stay as they were */
  asBefore?: boolean;
  /** From the lowest up */
  storeys: readonly DrawnStorey[];
  reason: string;
}

/** The maps radars/draw-floors.ts draws a picture of each storey for, from the navigation mesh */
export const DRAWN_FLOORS: readonly DrawnMap[] = [
  ...["3219506727", "3070563536"].map((workshopId) => ({
    map: "de_lake",
    workshopId,
    walls: [419, 592, 565, 785] as const,
    site: [460, 636, 524, 715] as const,
    asBefore: true,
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
    asBefore: true,
    storeys: [
      { name: "default", from: -200, to: 80, onRadar: true },
      { name: "higher1", from: 80, to: 400 },
    ],
    reason: "the bank: its roof (123 and up) over the inside, which the radar shows, at the street's height; in nine of our games 29% of the positions are in or on it, and a third of those on the roof (IX-115)",
  },
  {
    map: "cs_museum_d",
    workshopId: "3276538015",
    walls: [400, 324, 684, 564],
    storeys: [
      { name: "default", from: -400, to: 64 },
      { name: "higher1", from: 64, to: 400 },
    ],
    reason: "the museum: the gallery round the hall (144 and up) over the ground floor (-64 to 0), with the station north of it (-300 to -190); the radar is too dark there to tell them apart; 64% of the positions of a game are in it, over half of those in the gallery (IX-139)",
  },
  {
    map: "de_safehouse",
    workshopId: "3070550406",
    walls: [368, 464, 648, 708],
    storeys: [
      { name: "default", from: 0, to: 330, onRadar: true },
      { name: "higher1", from: 330, to: 480 },
    ],
    reason: "the house: upstairs with its verandas and the garage's roof (330 and up) over the rooms the radar shows; 56% of the positions of a game are in it, two thirds of those upstairs (IX-139)",
  },
  {
    map: "cs_assault",
    workshopId: "3070594412",
    radarShowsHighest: true,
    storeys: [
      { name: "default", from: -1000, to: -700 },
      { name: "higher1", from: -700, to: -500 },
      { name: "higher2", from: -500, to: -300, notOnRadar: true },
    ],
    reason: "the warehouse and the street, the gangways, the offices and the road bridge over them, and the warehouse's roof, which the radar leaves out; a game's positions: 56%, 31% and 13% (IX-139)",
  },
  {
    map: "cs_agency",
    workshopId: "3070584943",
    radarShowsHighest: true,
    storeys: [
      { name: "default", from: 200, to: 450 },
      { name: "higher1", from: 450, to: 600 },
    ],
    reason: "the lower level, and the offices with the gallery over it; a game's positions: 39% and 61% (IX-139)",
  },
  {
    map: "de_westwood",
    workshopId: "3108198185",
    radarShowsHighest: true,
    storeys: [
      { name: "default", from: 0, to: 130 },
      { name: "higher1", from: 130, to: 420 },
    ],
    reason: "the street and the inside of the houses, and the balconies, the upper rooms and the roofs, which are what the radar shows; a game's positions: 59% and 41% (IX-139)",
  },
  {
    map: "cs_minecraft_landscape",
    workshopId: "3095875614",
    radarShowsHighest: true,
    storeys: [
      { name: "lower", from: 300, to: 495 },
      { name: "default", from: 495, to: 1100 },
    ],
    reason: "the tunnels, of which the radar shows nothing, under the land; 11% of a game's positions are in them (IX-139)",
  },
  {
    map: "de_overpass",
    walls: [400, 12, 608, 280],
    radarShowsHighest: true,
    storeys: [
      { name: "lower", from: -50, to: 380 },
      { name: "default", from: 380, to: 600 },
    ],
    reason: "bomb site A over the way under it; Valve's radar shows both levels, tinted; 22% of a game's positions are inside these walls, two thirds of those under the site (IX-139)",
  },
  {
    map: "ar_dizzy",
    workshopId: "3070553020",
    radarShowsHighest: true,
    storeys: [
      { name: "default", from: 7900, to: 8140 },
      { name: "higher1", from: 8140, to: 8500 },
    ],
    reason: "the lower ground with the passages (7980 to 8130), and the platform (8190) and the two roofs (8330 to 8400) over them; two positions in three of a game are on the lower one, and 8% have the other over them (IX-139)",
  },
  {
    map: "gd_rialto",
    workshopId: "3085490518",
    radarShowsHighest: true,
    storeys: [
      { name: "default", from: 0, to: 340 },
      { name: "higher1", from: 340, to: 700 },
    ],
    reason: "the streets and the rooms, and the roofs (360 and 500) over the two rows of houses; 5% of a game's positions are in the rooms under them, 4% on them (IX-139)",
  },
  {
    map: "cs_rush_d",
    workshopId: "3077752384",
    radarShowsHighest: true,
    storeys: [
      { name: "default", from: -200, to: 40 },
      { name: "higher1", from: 40, to: 260 },
    ],
    reason: "the ground and the lower rooms, and the upper rooms, the balconies and the roofs (60 to 200); a game's positions: 80% and 20% (IX-139)",
  },
  {
    map: "de_stmarc",
    workshopId: "3070562370",
    walls: [700, 588, 852, 732],
    storeys: [
      { name: "default", from: 0, to: 120, onRadar: true },
      { name: "higher1", from: 120, to: 260 },
    ],
    reason: "the house with the lorry in it, whose inside the radar shows (20 to 40), and its upstairs (180 to 200); in a game half of the positions in it are upstairs (IX-139)",
  },
  {
    map: "de_highland",
    workshopId: "3150246494",
    walls: [208, 140, 320, 252],
    storeys: [
      { name: "lower", from: 300, to: 480 },
      { name: "default", from: 480, to: 780, onRadar: true },
      { name: "higher1", from: 780, to: 1030 },
    ],
    reason: "the temple: the passages (440) under its platform (680), which the radar shows, and a pagoda's roof (980); a game's positions in it: 13%, 70% and 17% (IX-139)",
  },
  {
    map: "de_codewise_cs2",
    workshopId: "3100864853",
    radarShowsHighest: true,
    // The room with the northern bomb site (36), under flat roofs one can walk on (303 to 413)
    radarShows: [{ within: [401, 485, 722, 573], storey: "lower" }],
    // Part of the mesh is a flat sheet at 964 that ends in a straight line across the map, where nobody ever is: no ground of any storey. The tower on the roof ends at 912
    // -380: the lift's lowest stop (-400) and a jump in the tunnel (-448) are under it, the street (-372) over it
    storeys: [
      { name: "lower3", from: -530, to: -380 },
      { name: "lower2", from: -380, to: -140 },
      { name: "lower", from: -140, to: 100 },
      { name: "default", from: 100, to: 400 },
      { name: "higher1", from: 400, to: 940, notOnRadar: true },
    ],
    reason: "a tower: the tunnel (-448) under everything, the street (-360), which goes on under the building as a passage (-256), the rooms with the northern bomb site over that (36), the main storey (340), which the radar shows, and its pitched roof (420 at the edge to 640), which it does not; a game's positions: 3%, 41%, 4%, 26% and 26% (IX-139)",
  },
];

/**
 * The floors of our own (DRAWN_FLOORS) in the entry a map had go into its new one, until they are drawn again on the new
 * picture. A map the game has come to ship with floors keeps the game's. Returns what there is to do, for whoever extracts.
 */
export function keepDrawnFloors(map: string, entry: IndexEntry, old: IndexEntry | undefined, drawn = DRAWN_FLOORS): string[] {
  if (!drawn.some((d) => d.map === map && d.workshopId === entry.workshop_id)) return [];
  if (entry.floors) return ["has floors from the game now: take it out of DRAWN_FLOORS (tools/lib/maps.ts)"];
  if (old?.floors && old.workshop_id === entry.workshop_id) {
    entry.floors = old.floors;
    if (old.floors_within) entry.floors_within = old.floors_within;
  }
  return ["has floors of our own: run radars/draw-floors.ts again"];
}

/** The entry of a map: its item's, plain or `<map>@<item>`, or without an item the official map's; never an alias's copy, undefined when it is not there */
export function entryKeyOf(index: Index, { map, workshopId }: { map: string; workshopId?: string }): string | undefined {
  const keys = workshopId === undefined ? [map] : [map, itemKey(map, workshopId)];
  return keys.find((key) => index[key] !== undefined && index[key].workshop_id === workshopId && index[key].alias_of === undefined);
}

/** Writes each alias whose item's entry is in the index; returns the aliases written */
export function addAliases(index: Index, aliases = ALIASES): string[] {
  const written: string[] = [];
  for (const a of aliases) {
    const target = entryKeyOf(index, a);
    if (!target) continue;
    const existing = index[a.alias];
    if (existing && existing.alias_of === undefined && originOf(existing).source === "official") continue;
    const { alias_of: _ignored, ...entry } = index[target];
    index[a.alias] = { ...entry, alias_of: target };
    written.push(`${a.alias} -> ${target}`);
  }
  return written;
}
