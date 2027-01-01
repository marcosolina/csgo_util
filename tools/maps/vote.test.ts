// The list of the maps in the vote (ADR-013). Run with npm test in tools/ (Node's own runner).

import assert from "node:assert/strict";
import { test } from "node:test";
import type { PickerEntry } from "./picker.ts";
import { needsPicture, voteMaps } from "./vote.ts";

const known = new Set(["de_dust2", "cs_assault", "cs_museum"]);
const entry = (name: string, map: string, workshop_id?: string): PickerEntry => ({ name, map, picture: "x.jpeg", ...(workshop_id && { workshop_id }) });

test("a tile has the map's own name when the game knows it, an older name of it, or plain words", () => {
  const maps = voteMaps([entry("Assault", "cs_assault", "1"), entry("Dust II", "de_dust2"), entry("Lost Coast", "a_test_map", "2"), entry("Museum", "cs_museum_d", "3")], known);
  assert.deepEqual(maps, [
    { tile: "cs_assault", map: "cs_assault", workshop_id: "1" },
    { tile: "de_dust2", map: "de_dust2" },
    { tile: "Lost Coast", map: "a_test_map", workshop_id: "2" },
    { tile: "cs_museum", map: "cs_museum_d", workshop_id: "3" },
  ]);
  assert.deepEqual(maps.map(needsPicture), [true, false, false, true]);
});

test("an older name the game has forgotten is not used, and an official map keeps its name, known or not", () => {
  const maps = voteMaps([entry("Museum", "cs_museum_d", "3"), entry("New one", "de_new")], new Set());
  assert.deepEqual(maps.map((m) => m.tile), ["Museum", "de_new"]);
});

test("a map renamed in its item has the name the server gives it, not our games'", () => {
  assert.deepEqual(voteMaps([entry("Rush", "cs_rush_d_prefab", "3077752384")], new Set(["cs_rush"])), [{ tile: "cs_rush", map: "cs_rush_d", workshop_id: "3077752384" }]);
});

test("a name that would break the map group, or that two maps share, is refused", () => {
  assert.throws(() => voteMaps([entry('The "Bank"', "bank_x", "1")], known), /cannot be a name/);
  assert.throws(() => voteMaps([entry("Museum", "cs_museum", "1"), entry("Museum 2", "cs_museum_d", "2")], known), /the same name: "cs_museum" \(cs_museum_d\)/);
});
