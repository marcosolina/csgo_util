// The list our CS2 plugin takes the maps of the vote from (ADR-013): the CS2 server page's own, with the name each map has
// in the game's map group. The game writes that name on the map's tile, and looks for its picture under it.

import { ALIASES } from "../lib/maps.ts";
import type { PickerEntry } from "./picker.ts";

/** One map of the vote, in the order of the map group */
export interface VoteMap {
  /** Its name in the map group: what the game knows it by, or plain words for a map the game does not know */
  tile: string;
  /** What the server calls it once it is loaded, by which the plugin knows that it was played */
  map: string;
  workshop_id?: string;
}

/**
 * Workshop maps that the game does not know by their own name, but under an older one with the right words: the tile then
 * has those, and room for a picture, which a name the game does not know never has. Only for a Workshop map, which our
 * plugin loads by its item; an official one is loaded by the game, by the name in the group.
 */
export const KNOWN_AS: Readonly<Record<string, string>> = {
  cs_museum_d: "cs_museum",
  cs_rush_d_prefab: "cs_rush",
  de_aztec_hr: "de_aztec",
  de_cbble_csgo: "gd_cbble",
  de_dust_hr: "de_dust",
  de_guard_s2: "de_guard",
};

/** The site names a map as our games do; an item whose map was renamed since has its new name on the server */
const nameOnServer = (e: PickerEntry): string => ALIASES.find((a) => a.workshopId === e.workshop_id && a.alias === e.map)?.map ?? e.map;

/** The maps of the vote. `known` are the maps of the game's own gamemodes.txt, which every player's game has */
export function voteMaps(entries: PickerEntry[], known: ReadonlySet<string>): VoteMap[] {
  const maps = entries.map((e): VoteMap => {
    const old = e.workshop_id ? KNOWN_AS[e.map] : undefined;
    const tile = !e.workshop_id || known.has(e.map) ? e.map : old && known.has(old) ? old : e.name;
    return e.workshop_id ? { tile, map: nameOnServer(e), workshop_id: e.workshop_id } : { tile, map: e.map };
  });
  for (const m of maps) if (!/^[\w .()'-]+$/.test(m.tile)) throw new Error(`"${m.tile}" cannot be a name in the map group: give ${m.map} a plain "name" in workshop-maps.json`);
  const twice = maps.filter((m, i) => maps.findIndex((o) => o.tile.toLowerCase() === m.tile.toLowerCase()) !== i);
  if (twice.length) throw new Error(`two maps of the vote would have the same name: ${twice.map((m) => `"${m.tile}" (${m.map})`).join(", ")}`);
  return maps;
}

/**
 * Whether an add-on can bring the picture of a map's tile, and has to: a Workshop map under a name the game knows, which
 * is never the plain words of the others
 */
export const needsPicture = (m: VoteMap): boolean => m.workshop_id !== undefined && /^[a-z0-9]+_[a-z0-9_]+$/.test(m.tile);
