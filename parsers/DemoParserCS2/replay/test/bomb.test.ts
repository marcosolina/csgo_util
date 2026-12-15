import { test } from "node:test";
import assert from "node:assert/strict";
import { addBombStops, BombEvent, buildBombCarrier, buildBombEvents, dropLandingTicks, siteOf, WeaponRow } from "../bomb";
import { buildPlayers, columnsFromRows, FrameRow } from "../players";
import { TEAM_T } from "../format";

const index = new Map([[3, 0], [4, 1]]);
const ev = (event_name: string, tick: number, extra: Partial<BombEvent> = {}): BombEvent => ({ event_name, tick, user_user_id: 3, user_X: 10.4, user_Y: 20, user_Z: 0, ...extra });

test("the bomb's events in order, with the player, the site letter, the kit, and nothing outside the replay", () => {
  const events = [
    ev("bomb_pickup", 100),
    ev("bomb_beginplant", 200, { user_last_place_name: "BombsiteB" }),
    ev("bomb_planted", 400, { user_last_place_name: "BombsiteB" }),
    ev("bomb_begindefuse", 500, { user_user_id: 4, haskit: true }),
    ev("bomb_defused", 820, { user_user_id: 4 }),
    ev("bomb_pickup", 9000),
  ];
  const result = buildBombEvents(events, [], index, 50, 5000);
  assert.deepEqual(result.map((e) => [e.kind, e.tick, e.player, e.site ?? null, e.kit ?? null, e.x]), [
    ["pickup", 100, 0, null, null, 10],
    ["plant_start", 200, 0, "B", null, 10],
    ["plant", 400, 0, "B", null, 10],
    ["defuse_start", 500, 1, null, true, 10],
    ["defuse", 820, 1, null, null, 10],
  ]);
});

test("a drop lies where parseWeapons last finds the bomb's entity, up to 3 s later and before the pickup, else at the dropper's feet", () => {
  const events = [
    ev("bomb_dropped", 100, { entindex: 201 }),
    ev("bomb_pickup", 200),
    ev("bomb_dropped", 300, { entindex: 202 }),
    ev("bomb_pickup", 2000),
    ev("bomb_dropped", 3000, { entindex: 203 }),
    ev("bomb_pickup", 3007),
  ];
  assert.deepEqual(dropLandingTicks(events), [
    116, 132, 148, 164, 180, 196, 199,
    316, 332, 348, 364, 380, 396, 412, 428, 444, 460, 476, 492,
    3006,
  ]);
  const weapons: WeaponRow[] = [
    { entity_id: 150, weapon: "AK-47", tick: 164, x: 999, y: 999, z: 0 },
    // still falling at 64 ticks, at rest just before the pickup; the demo lacks tick 196
    { entity_id: 201, weapon: "C4 Explosive", tick: 164, x: 130.2, y: 25, z: 60 },
    { entity_id: 201, weapon: "C4 Explosive", tick: 180, x: 150, y: 25, z: -3 },
    // the demo ends before 3 s: the latest read that finds it
    { entity_id: 203, weapon: "C4 Explosive", tick: 3006, x: 40, y: 41, z: 0 },
  ];
  const [first, , notFound, , picked] = buildBombEvents(events, weapons, index, 0, 5000);
  assert.deepEqual([first.x, first.y, first.z, first.fromX, first.fromY], [150, 25, -3, 10, 20]);
  assert.deepEqual([notFound.x, notFound.y, notFound.fromX], [10, 20, 10]);
  assert.deepEqual([picked.x, picked.y], [40, 41]);
});

test("an explosion lies where the bomb was planted", () => {
  const events = [ev("bomb_planted", 400, { user_X: 77, user_Y: 88, user_last_place_name: "BombsiteA" }), ev("bomb_exploded", 2960, { user_X: 0, user_Y: 0 })];
  const [, boom] = buildBombEvents(events, [], index, 0, 5000);
  assert.deepEqual([boom.kind, boom.x, boom.y], ["explode", 77, 88]);
});

test("the site letter from the planter's place name", () => {
  assert.equal(siteOf("BombsiteA"), "A");
  assert.equal(siteOf("BombsiteB"), "B");
  assert.equal(siteOf("Banana"), null);
  assert.equal(siteOf(null), null);
});

test("the carrier: the living player holding the C4 in the frame's newest rows; a frame the demo lacks keeps the one before", () => {
  const row = (tick: number, user_id: number, items: number[], extra: Partial<FrameRow> = {}): FrameRow => ({ tick, user_id, name: `p${user_id}`, X: 0, Y: 0, is_alive: true, team_num: TEAM_T, inventory_as_ids: items, ...extra });
  const rows = [
    row(1000, 3, [42, 49]),
    row(1000, 4, [42]),
    // frame 1 (1008): the demo lacks it
    row(1016, 3, [42]),
    row(1016, 4, [42, 49]),
    // frame 3 (1024): an older row in the window says player 3, the newest says nobody (dropped)
    row(1021, 3, [42, 49]),
    row(1024, 3, [42]),
    row(1024, 4, [42]),
    // frame 4: a dead player's inventory does not count
    row(1032, 3, [42, 49], { is_alive: false }),
    row(1032, 4, [42]),
  ];
  const columns = columnsFromRows(rows);
  const players = buildPlayers(columns, 1000, 8, 5);
  assert.deepEqual(buildBombCarrier(columns, players, 1000, 8, 5), [0, 0, 1, null, null]);
});

test("a plant or defuse that stops short gets the tick it stopped: no longer defusing, the C4 out of hand, moved, or dead", () => {
  const row = (tick: number, user_id: number, extra: Partial<FrameRow> = {}): FrameRow => ({ tick, user_id, name: `p${user_id}`, X: 10, Y: 20, is_alive: true, team_num: TEAM_T, item_def_idx: 49, is_defusing: false, ...extra });
  const rows = [
    // player 3 plants at 100 and keeps the C4 in hand but is pushed away at 140
    row(104, 3), row(112, 3), row(120, 3), row(128, 3), row(136, 3), row(144, 3, { X: 60 }),
    // player 4 taps defuse at 300 and lets go at once, standing still
    row(296, 4, { item_def_idx: 42 }), row(304, 4, { item_def_idx: 42, is_defusing: true }), row(312, 4, { item_def_idx: 42, is_defusing: false }),
    // player 4 defuses again at 400 and finishes
    row(408, 4, { item_def_idx: 42, is_defusing: true }),
    // player 3 plants at 900 and switches weapon at 920
    row(904, 3), row(912, 3), row(920, 3, { item_def_idx: 7 }),
  ];
  const columns = columnsFromRows(rows);
  const players = buildPlayers(columns, 100, 8, 120);
  const events = buildBombEvents(
    [
      ev("bomb_beginplant", 100),
      ev("bomb_begindefuse", 300, { user_user_id: 4, haskit: true }),
      ev("bomb_begindefuse", 400, { user_user_id: 4, haskit: true }),
      ev("bomb_defused", 720, { user_user_id: 4 }),
      ev("bomb_beginplant", 900),
    ],
    [],
    index,
    0,
    5000
  );
  addBombStops(events, columns, players);
  assert.deepEqual(events.map((e) => [e.kind, e.tick, e.stopTick ?? null]), [
    ["plant_start", 100, 144],
    ["defuse_start", 300, 312],
    ["defuse_start", 400, null],
    ["defuse", 720, null],
    ["plant_start", 900, 920],
  ]);
});
