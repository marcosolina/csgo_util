// The entry rules both extraction tools share (ADR-006). Run with npm test in tools/ (Node's own runner).

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { DRAWN_FLOORS, addAliases, entryKeyOf, type Index, type IndexEntry, keepDrawnFloors, keysOf, moveDisplaced, type Origin, plainOwner, RADAR_FIXES } from "./maps.ts";

const official: Origin = { source: "official" };
const item = (workshopId: string): Origin => ({ source: "workshop", workshopId });
const entry = (workshopId?: string, extra: Record<string, unknown> = {}): IndexEntry =>
  workshopId ? { source: "workshop", workshop_id: workshopId, ...extra } : { source: "official", ...extra };
const none = new Set<string>();

test("an official name belongs to the official map, even without an official candidate in the run", () => {
  assert.deepEqual(plainOwner("de_nuke", [official, item("3070612859")], [], new Set(["de_nuke"])), official);
  // de_debris: the game ships a mesh but no radar, so the radar run has only the Workshop item
  const owner = plainOwner("de_debris", [item("111")], [], new Set(["de_debris"]));
  assert.deepEqual(owner, official);
  assert.deepEqual(keysOf("de_debris", [item("111")], owner), ["de_debris@111"]);
});

test("otherwise the item already under the plain entry keeps it, even when the run does not extract it", () => {
  const radars: Index = { de_lake: entry("3219506727") };
  const owner = plainOwner("de_lake", [item("3070563536")], [radars], none);
  assert.deepEqual(owner, item("3219506727"));
  assert.deepEqual(keysOf("de_lake", [item("3070563536")], owner), ["de_lake@3070563536"]);
});

test("the first index that has the map decides: a mesh follows its radar", () => {
  const radars: Index = { de_lake: entry("3219506727") };
  const meshes: Index = { de_lake: entry("3070563536") };
  assert.deepEqual(plainOwner("de_lake", [item("3070563536"), item("3219506727")], [radars, meshes], none), item("3219506727"));
});

test("with no entry yet, the newest item owns the plain entry and the others get <map>@<item>", () => {
  const list = [item("3070563536"), item("3219506727")];
  const owner = plainOwner("de_lake", list, [{}], none);
  assert.deepEqual(owner, item("3219506727"));
  assert.deepEqual(keysOf("de_lake", list, owner), ["de_lake@3070563536", "de_lake"]);
});

test("a displaced Workshop item moves to <map>@<item> with its files, unless the run extracts it again", () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), "maps-test-"));
  try {
    for (const f of ["de_thera.png", "de_thera_lower.png"]) fs.writeFileSync(path.join(out, f), f);
    const index: Index = { de_thera: entry("3121217565", { image: "de_thera.png", floors: [{ name: "lower", image: "de_thera_lower.png" }] }) };
    const filesOf = (e: IndexEntry) => [String(e.image), ...((e.floors as Array<{ image: string }>) ?? []).map((f) => f.image)];
    const renamed = (e: IndexEntry, from: string, to: string): IndexEntry => ({
      ...e,
      image: to + String(e.image).slice(from.length),
      floors: (e.floors as Array<{ name: string; image: string }>).map((f) => ({ ...f, image: to + f.image.slice(from.length) })),
    });
    // Extracted again in this run: nothing moves, the run writes it under its new key
    assert.deepEqual(moveDisplaced("de_thera", official, [official, item("3121217565")], index, out, filesOf, renamed), []);
    assert.ok(index.de_thera);
    // Not in the run: it moves
    const moves = moveDisplaced("de_thera", official, [official], index, out, filesOf, renamed);
    assert.deepEqual(moves, ["de_thera.png -> de_thera@3121217565.png", "de_thera_lower.png -> de_thera@3121217565_lower.png"]);
    assert.equal(index.de_thera, undefined);
    assert.equal(index["de_thera@3121217565"].image, "de_thera@3121217565.png");
    assert.deepEqual(fs.readdirSync(out).sort(), ["de_thera@3121217565.png", "de_thera@3121217565_lower.png"]);
    // The owner itself, or an official entry, never moves
    const own: Index = { de_lake: entry("3219506727", { image: "de_lake.png" }) };
    assert.deepEqual(moveDisplaced("de_lake", item("3219506727"), [], own, out, filesOf, renamed), []);
  } finally {
    fs.rmSync(out, { recursive: true, force: true });
  }
});

test("an alias copies its item's entry, plain or <map>@<item>, and only for that item", () => {
  const alias = { alias: "cs_rush_d_prefab", map: "cs_rush_d", workshopId: "3077752384", reason: "test" };
  const plain: Index = { cs_rush_d: entry("3077752384", { image: "cs_rush_d.png" }) };
  assert.deepEqual(addAliases(plain, [alias]), ["cs_rush_d_prefab -> cs_rush_d"]);
  assert.deepEqual(plain.cs_rush_d_prefab, { ...plain.cs_rush_d, alias_of: "cs_rush_d" });
  const second: Index = { cs_rush_d: entry("999"), "cs_rush_d@3077752384": entry("3077752384") };
  assert.equal(entryKeyOf(second, alias), "cs_rush_d@3077752384");
  const other: Index = { cs_rush_d: entry("999") };
  assert.deepEqual(addAliases(other, [alias]), []);
  assert.equal(other.cs_rush_d_prefab, undefined);
});

test("an alias fills a name the official map leaves empty, and never replaces the official map's own entry", () => {
  const alias = { alias: "de_debris", map: "de_debris", workshopId: "3539217452", reason: "test" };
  // radars.json: the official map ships no radar, so only the item's entry is there
  const radars: Index = { "de_debris@3539217452": entry("3539217452", { image: "de_debris@3539217452.png" }) };
  assert.deepEqual(addAliases(radars, [alias]), ["de_debris -> de_debris@3539217452"]);
  assert.equal(radars.de_debris.image, "de_debris@3539217452.png");
  assert.equal(radars.de_debris.alias_of, "de_debris@3539217452");
  // navmeshes.json: the official map has its own mesh, which stays
  const meshes: Index = { de_debris: entry(undefined, { file: "de_debris.json.gz" }), "de_debris@3539217452": entry("3539217452") };
  assert.deepEqual(addAliases(meshes, [alias]), []);
  assert.deepEqual(meshes.de_debris, entry(undefined, { file: "de_debris.json.gz" }));
  // written again on a later run over its own copy
  assert.deepEqual(addAliases(radars, [alias]), ["de_debris -> de_debris@3539217452"]);
});

test("an alias copy is never moved as a displaced item, nor are its files", () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), "maps-test-"));
  try {
    fs.writeFileSync(path.join(out, "de_debris@3539217452.png"), "x");
    const index: Index = {
      "de_debris@3539217452": entry("3539217452", { image: "de_debris@3539217452.png" }),
      de_debris: entry("3539217452", { image: "de_debris@3539217452.png", alias_of: "de_debris@3539217452" }),
    };
    const filesOf = (e: IndexEntry) => [String(e.image)];
    const renamed = (e: IndexEntry): IndexEntry => e;
    // A run that names only the official de_debris: the plain name's owner is official, the item is not in the run
    assert.deepEqual(moveDisplaced("de_debris", official, [official], index, out, filesOf, renamed), []);
    assert.ok(index.de_debris);
    assert.deepEqual(fs.readdirSync(out), ["de_debris@3539217452.png"]);
  } finally {
    fs.rmSync(out, { recursive: true, force: true });
  }
});

test("every corrected radar names its map, its item and the reason", () => {
  for (const fix of RADAR_FIXES) {
    if (fix.workshopId !== undefined) assert.match(fix.workshopId, /^\d+$/);
    assert.ok(fix.scale > 0 && fix.reason.length > 20, fix.map);
  }
});

test("the entry of an official map is the one without an item, and only its own", () => {
  const index: Index = { de_overpass: entry(undefined), de_cache: entry("3070000000") };
  assert.equal(entryKeyOf(index, { map: "de_overpass" }), "de_overpass");
  assert.equal(entryKeyOf(index, { map: "de_cache" }), undefined, "an item's entry is not the official map's");
  assert.equal(entryKeyOf(index, { map: "de_vertigo" }), undefined);
  assert.equal(entryKeyOf(index, { map: "de_overpass", workshopId: "3070000001" }), undefined);
});

test("a map extracted again keeps the floors we drew, and the game's own floors win", () => {
  const drawn = [
    { map: "de_overpass", storeys: [], reason: "test" },
    { map: "de_lake", workshopId: "3219506727", storeys: [], reason: "test" },
  ];
  const [ours, games] = [[{ name: "lower", image: "ours.png" }], [{ name: "lower", image: "games.png" }]];
  const official = entry(undefined);
  assert.match(keepDrawnFloors("de_overpass", official, entry(undefined, { floors: ours }), drawn)[0], /draw-floors/);
  assert.equal(official.floors, ours);
  assert.ok(!("floors_within" in official), "storeys all over the map have no walls");
  const lake = entry("3219506727");
  keepDrawnFloors("de_lake", lake, entry("3219506727", { floors: ours, floors_within: [1, 2, 3, 4] }), drawn);
  assert.deepEqual(lake.floors_within, [1, 2, 3, 4]);
  const shipped = entry(undefined, { floors: games });
  assert.match(keepDrawnFloors("de_overpass", shipped, entry(undefined, { floors: ours }), drawn)[0], /DRAWN_FLOORS/);
  assert.equal(shipped.floors, games);
  // Another item of the same name is another map
  const other = entry("3070563536");
  assert.deepEqual(keepDrawnFloors("de_lake", other, entry("3219506727", { floors: ours }), drawn), []);
  assert.equal(other.floors, undefined);
});

test("a drawn map's storeys follow each other from the lowest up, with one main storey", () => {
  for (const { map, walls, site, radarShowsHighest, radarShows, asBefore, storeys, reason } of DRAWN_FLOORS) {
    assert.deepEqual(storeys.filter((s) => s.name === "default").length, 1, map);
    for (const [i, s] of storeys.entries()) assert.ok(s.from < s.to && (i === 0 || s.from === storeys[i - 1].to), `${map}: ${s.name}`);
    // What the radar shows is one storey, and the one the replay opens on
    assert.ok(storeys.filter((s) => s.onRadar).every((s) => s.name === "default"), map);
    assert.ok(!walls || (walls[0] < walls[2] && walls[1] < walls[3]), map);
    // The viewer compares the storeys by squares of four pixels: walls through the middle of one leave it half outside
    assert.ok(!walls || asBefore || walls.every((edge) => edge % 4 === 0), map);
    // The two ways of drawing a storey each have their own marks, and one drawn whole needs its walls
    if (radarShowsHighest) assert.ok(!site && storeys.every((s) => !s.onRadar), map);
    else assert.ok(walls && !radarShows && storeys.every((s) => !s.notOnRadar), map);
    for (const { within, storey } of radarShows ?? []) assert.ok(within[0] < within[2] && within[1] < within[3] && storeys.some((s) => s.name === storey), map);
    assert.ok(reason.length > 20, map);
  }
});
