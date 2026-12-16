// The CS2 server page's map list (ADR-007). Run with npm test in tools/ (Node's own runner).

import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildEntries,
  differences,
  type ItemDetails,
  listProblems,
  officialMaps,
  type PickerEntry,
  pictureSources,
  refusals,
  SCREENSHOTS,
  tooLarge,
  type WorkshopMap,
} from "./picker.ts";

const shot = (map: string) => `${SCREENSHOTS}${map}_png.vtex_c`;
const cs2Item = (id: string, extra: Partial<ItemDetails> = {}): ItemDetails => ({
  publishedfileid: id,
  result: 1,
  title: `Title ${id}`,
  consumer_app_id: 730,
  visibility: 0,
  banned: 0,
  tags: [{ tag: "Cs2" }, { tag: "Map" }],
  preview_url: `https://images.example/${id}`,
  ...extra,
});
const GAME_NAMES: Record<string, string> = { de_dust2: "Dust II", de_ancient: "Ancient", de_ancient_night: "Ancient", de_palais: "Palais" };
const gameName = (map: string) => GAME_NAMES[map];

test("the official maps are the packages the game has a screenshot for, less the skip list and the vanity packages", () => {
  const packages = ["de_dust2", "de_dust2_vanity", "rush_001", "lobby_mapveto", "graphics_settings", "workshop_preview_dust2", "cs_italy"];
  const screenshots = [shot("de_dust2"), shot("rush_001"), shot("lobby_mapveto"), shot("cs_italy"), shot("de_dust"), `${SCREENSHOTS}random_png.vtex_c`];
  const { maps, skipped } = officialMaps(packages, screenshots);
  assert.deepEqual(maps, ["cs_italy", "de_dust2"]);
  assert.deepEqual(
    skipped.map(([m]) => m),
    ["lobby_mapveto", "rush_001"],
  );
});

test("names: the game's for official maps with the overrides; for items the line's name, the game's, then the title", () => {
  const list: WorkshopMap[] = [
    { id: "3257582863", map: "de_palais" },
    { id: "3077752384", map: "cs_rush_d_prefab", name: "Rush" },
    { id: "3071899764", map: "de_vandal" },
  ];
  const details = list.map((w) => cs2Item(w.id));
  const entries = buildEntries(["de_dust2", "de_ancient", "de_ancient_night", "de_poseidon"], list, details, gameName);
  const byKey = Object.fromEntries(entries.map((e) => [e.workshop_id ?? e.map, e.name]));
  assert.deepEqual(byKey, {
    de_dust2: "Dust II",
    de_ancient: "Ancient",
    de_ancient_night: "Ancient (night)",
    de_poseidon: "de_poseidon",
    "3257582863": "Palais",
    "3077752384": "Rush",
    "3071899764": "Title 3071899764",
  });
});

test("entries are sorted by name, ignoring case, with the picture named by map or item", () => {
  const list: WorkshopMap[] = [{ id: "3257582863", map: "de_palais" }];
  const entries = buildEntries(["de_dust2", "ar_baggage"], list, [cs2Item("3257582863")], (m) => ({ ar_baggage: "baggage", ...GAME_NAMES })[m]);
  assert.deepEqual(entries, [
    { name: "baggage", map: "ar_baggage", picture: "ar_baggage.jpeg" },
    { name: "Dust II", map: "de_dust2", picture: "de_dust2.jpeg" },
    { name: "Palais", map: "de_palais", workshop_id: "3257582863", picture: "3257582863.jpeg" },
  ]);
});

test("two maps with the same name are refused, so that no two tiles look the same", () => {
  const list: WorkshopMap[] = [{ id: "3070293560", map: "de_cbble_csgo" }];
  const names = (m: string) => ({ de_cbble: "Cobblestone", de_cbble_csgo: "Cobblestone" })[m];
  assert.throws(() => buildEntries(["de_cbble"], list, [cs2Item("3070293560")], names), /same name: "Cobblestone" for de_cbble and 3070293560/);
  const named = buildEntries(["de_cbble"], [{ ...list[0], name: "Cobblestone (CS:GO)" }], [cs2Item("3070293560")], names);
  assert.deepEqual(
    named.map((e) => e.name),
    ["Cobblestone", "Cobblestone (CS:GO)"],
  );
});

test("an item missing, of CS:GO, not public, banned or of another game is refused with the reason", () => {
  const list: WorkshopMap[] = ["1", "2", "3", "4", "5", "6"].map((id) => ({ id, map: `de_m${id}` }));
  const details = [
    cs2Item("1"),
    { publishedfileid: "2", result: 9 },
    cs2Item("3", { tags: [{ tag: "Classic" }, { tag: "Map" }] }),
    cs2Item("4", { visibility: 2 }),
    cs2Item("5", { banned: true }),
    cs2Item("6", { consumer_app_id: 440 }),
  ];
  const r = refusals(list, details);
  assert.equal(r.length, 5);
  assert.match(r[0], /item 2 \(de_m2\): not found in Steam \(result 9\)/);
  assert.match(r[1], /item 3 .*not tagged CS2/);
  assert.match(r[2], /item 4 .*not public/);
  assert.match(r[3], /item 5 .*banned/);
  assert.match(r[4], /item 6 .*not a Counter-Strike item/);
  assert.deepEqual(refusals([{ id: "7", map: "de_x" }], []), ["item 7 (de_x): not found in Steam (result missing)"]);
});

test("the list itself: ids, map names and an item listed twice", () => {
  assert.deepEqual(listProblems([{ id: "3257582863", map: "de_palais" }]), []);
  assert.deepEqual(listProblems([{ id: "abc", map: "de_x" }, { id: "1", map: "De Palais" }, { id: "1", map: "de_y" }]), [
    `"abc" is not a Workshop id`,
    `item 1: "De Palais" is not a map name`,
    "item 1 is listed twice",
  ]);
});

test("a picture comes from its own file, else from the file of the map's other name", () => {
  assert.deepEqual(pictureSources({ name: "Palais", map: "de_palais", workshop_id: "3257582863", picture: "3257582863.jpeg" }), ["3257582863.jpeg", "de_palais.jpeg"]);
  assert.deepEqual(pictureSources({ name: "Italy", map: "cs_italy", picture: "cs_italy.jpeg" }), ["cs_italy.jpeg"]);
  assert.equal(tooLarge(640, 360), false);
  assert.equal(tooLarge(637, 358), false);
  assert.equal(tooLarge(1920, 1080), true);
  assert.equal(tooLarge(640, 640), true);
});

test("differences: a new map, a map gone, a map that moved from the game to its Workshop item", () => {
  const italy: PickerEntry = { name: "Italy", map: "cs_italy", picture: "cs_italy.jpeg" };
  const palaisByName: PickerEntry = { name: "Palais", map: "de_palais", picture: "de_palais.jpeg" };
  const palaisByItem: PickerEntry = { name: "Palais", map: "de_palais", workshop_id: "3257582863", picture: "3257582863.jpeg" };
  const dust2: PickerEntry = { name: "Dust II", map: "de_dust2", picture: "de_dust2.jpeg" };
  assert.deepEqual(differences([palaisByName, dust2], [italy, palaisByItem, { ...dust2, name: "Dust 2" }]), [
    "new: Italy (map cs_italy)",
    "new: Palais (host_workshop_map 3257582863)",
    "changed: Dust II (map de_dust2) -> Dust 2 (map de_dust2), picture de_dust2.jpeg",
    "gone: Palais (map de_palais)",
  ]);
  assert.deepEqual(differences([italy], [italy]), []);
});
