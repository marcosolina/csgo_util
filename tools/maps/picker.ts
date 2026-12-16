// The CS2 server page's map list (ADR-007): which maps go in, under which name and picture, and the checks on the
// Workshop items. Pure functions, so that the tests need neither the game nor Steam; extract-maps.ts does the rest.

/** One tile of the page: sent as `host_workshop_map <workshop_id>` when it has one, else as `map <map>` */
export interface PickerEntry {
  name: string;
  map: string;
  workshop_id?: string;
  picture: string;
}

/** One line of workshop-maps.json: the item, the map name its demos give, and a name when the game has none */
export interface WorkshopMap {
  id: string;
  map: string;
  name?: string;
}

/** The fields we read from Steam's public item details (ISteamRemoteStorage/GetPublishedFileDetails) */
export interface ItemDetails {
  publishedfileid: string;
  result: number;
  title?: string;
  consumer_app_id?: number;
  visibility?: number;
  banned?: number | boolean;
  tags?: Array<{ tag: string }>;
  preview_url?: string;
}

/** Map packages of the install that are not maps to play on our server, with the reason */
export const SKIP: Readonly<Record<string, string>> = {
  rush_001: "Complex, a map of the 3v3 Rush mode (towers, 8 rounds), not for our 5v5 games",
  lobby_mapveto: "the lobby of the game's own map vote, not a map",
};

/** Names for official maps when the game's would clash or mislead (the game calls both Ancients "Ancient") */
export const NAME_OVERRIDES: Readonly<Record<string, string>> = {
  de_ancient_night: "Ancient (night)",
};

/** The screenshot folder the official maps' pictures come from: 640 by 360 pixels */
export const SCREENSHOTS = "panorama/images/map_icons/screenshots/360p/";
export const PICTURE_WIDTH = 640;
export const PICTURE_HEIGHT = 360;

/**
 * The official maps for the page: every map package of the install (vanity packages left out) that the game
 * has a screenshot for, which leaves out the editor's and the preview packages, less SKIP.
 */
export function officialMaps(packages: string[], screenshots: string[]): { maps: string[]; skipped: Array<[string, string]> } {
  const shots = new Set(screenshots.map((p) => /([^/]+)_png\.vtex_c$/.exec(p)?.[1]).filter((m): m is string => !!m));
  const maps: string[] = [];
  const skipped: Array<[string, string]> = [];
  for (const map of [...new Set(packages)].filter((p) => !p.endsWith("_vanity")).sort()) {
    if (SKIP[map]) skipped.push([map, SKIP[map]]);
    else if (shots.has(map)) maps.push(map);
  }
  return { maps, skipped };
}

/** What is wrong with workshop-maps.json itself: ids, maps, the same item twice */
export function listProblems(list: WorkshopMap[]): string[] {
  const problems: string[] = [];
  const seen = new Set<string>();
  for (const w of list) {
    if (!/^\d+$/.test(String(w.id))) problems.push(`"${w.id}" is not a Workshop id`);
    if (!w.map || !/^[a-z0-9_]+$/.test(w.map)) problems.push(`item ${w.id}: "${w.map}" is not a map name`);
    if (seen.has(w.id)) problems.push(`item ${w.id} is listed twice`);
    seen.add(w.id);
  }
  return problems;
}

/** Why each item cannot go in the list: not found, not CS2, not public, banned. Empty when all are fine */
export function refusals(list: WorkshopMap[], details: ItemDetails[]): string[] {
  const byId = new Map(details.map((d) => [String(d.publishedfileid), d]));
  const out: string[] = [];
  for (const w of list) {
    const d = byId.get(w.id);
    const what = `item ${w.id} (${w.map})`;
    if (!d || d.result !== 1) out.push(`${what}: not found in Steam (result ${d?.result ?? "missing"})`);
    else if (d.consumer_app_id !== undefined && d.consumer_app_id !== 730) out.push(`${what}: not a Counter-Strike item (app ${d.consumer_app_id})`);
    else if (!(d.tags ?? []).some((t) => t.tag.toLowerCase() === "cs2")) out.push(`${what}: not tagged CS2 (a CS:GO item that CS2 cannot load)`);
    else if (d.visibility !== undefined && d.visibility !== 0) out.push(`${what}: not public (visibility ${d.visibility})`);
    else if (d.banned === true || d.banned === 1) out.push(`${what}: banned`);
  }
  return out;
}

/**
 * The page's list, sorted by name. An official map is named by NAME_OVERRIDES, else the game, else its map
 * name; a Workshop map by its line's name, else the game's name for its map, else the item's title. A name
 * given twice is an error: two tiles must never look the same.
 */
export function buildEntries(
  official: string[],
  workshop: WorkshopMap[],
  details: ItemDetails[],
  gameName: (map: string) => string | undefined,
): PickerEntry[] {
  const titles = new Map(details.map((d) => [String(d.publishedfileid), d.title]));
  const entries: PickerEntry[] = [
    ...official.map((map) => ({ name: NAME_OVERRIDES[map] ?? gameName(map) ?? map, map, picture: `${map}.jpeg` })),
    ...workshop.map((w) => ({
      name: w.name ?? gameName(w.map) ?? titles.get(w.id) ?? w.map,
      map: w.map,
      workshop_id: w.id,
      picture: `${w.id}.jpeg`,
    })),
  ];
  const byName = new Map<string, PickerEntry[]>();
  for (const e of entries) byName.set(e.name.toLowerCase(), [...(byName.get(e.name.toLowerCase()) ?? []), e]);
  const clashes = [...byName.values()].filter((l) => l.length > 1);
  if (clashes.length) {
    const list = clashes.map((l) => `"${l[0].name}" for ${l.map((e) => e.workshop_id ?? e.map).join(" and ")}`).join("; ");
    throw new Error(`two maps would have the same name: ${list}; give one a "name" in workshop-maps.json or NAME_OVERRIDES`);
  }
  return entries.sort(compareEntries);
}

export function compareEntries(a: PickerEntry, b: PickerEntry): number {
  return a.name.localeCompare(b.name, "en", { sensitivity: "base" }) || a.map.localeCompare(b.map);
}

/**
 * The files a picture can be made from, the first that exists winning: the entry's own picture, then, for a
 * Workshop item, the one it had as an official map (a map Valve removed keeps its screenshot when it moves to its
 * Workshop item). An official map has only its own: a Workshop map Valve makes official takes the game's screenshot.
 */
export function pictureSources(e: PickerEntry): string[] {
  return e.workshop_id ? [`${e.workshop_id}.jpeg`, `${e.map}.jpeg`] : [`${e.map}.jpeg`];
}

/** True when a picture is larger than the page needs, so it is made smaller */
export const tooLarge = (width: number, height: number): boolean => width > PICTURE_WIDTH || height > PICTURE_HEIGHT;

/** What changes between two lists, one line each, for --check and the run's report */
export function differences(before: PickerEntry[], after: PickerEntry[]): string[] {
  const keyOf = (e: PickerEntry) => e.workshop_id ?? e.map;
  const describe = (e: PickerEntry) => `${e.name} (${e.workshop_id ? `host_workshop_map ${e.workshop_id}` : `map ${e.map}`})`;
  const old = new Map(before.map((e) => [keyOf(e), e]));
  const now = new Map(after.map((e) => [keyOf(e), e]));
  const out: string[] = [];
  for (const [k, e] of now) {
    const o = old.get(k);
    if (!o) out.push(`new: ${describe(e)}`);
    else if (o.name !== e.name || o.map !== e.map || o.picture !== e.picture) out.push(`changed: ${describe(o)} -> ${describe(e)}, picture ${e.picture}`);
  }
  for (const [k, e] of old) if (!now.has(k)) out.push(`gone: ${describe(e)}`);
  return out;
}
