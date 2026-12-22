import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPlayers, columnsFromRows, concatColumns, FrameRow, GrenadeSets, missingFrameTicks, playerIndex, toColumns } from "../players";
import { TEAM_CT, TEAM_T } from "../format";

const FIRST = 1000;
const EVERY = 8;

/** A living player on a side at a tick, with the position given. */
function row(tick: number, user_id: number, x: number, extra: Partial<FrameRow> = {}): FrameRow {
  return { tick, user_id, name: `p${user_id}`, steamid: `7656${user_id}`, X: x, Y: x + 0.4, Z: 10, yaw: 90.6, pitch: -2.2, health: 100, is_alive: true, team_num: TEAM_T, item_def_idx: 7, ...extra };
}

test("rows at the frame ticks become one entry per frame, rounded to whole units", () => {
  const players = buildPlayers(columnsFromRows([row(FIRST, 1, 5.6), row(FIRST + 8, 1, 7.2), row(FIRST + 16, 1, 9)]), FIRST, EVERY, 3);
  assert.equal(players.length, 1);
  assert.deepEqual(players[0].x, [6, 7, 9]);
  assert.deepEqual(players[0].y, [6, 8, 9]);
  assert.deepEqual(players[0].yaw, [91, 91, 91]);
  assert.deepEqual(players[0].pitch, [-2, -2, -2]);
  assert.deepEqual(players[0].weapon, [7, 7, 7]);
});

test("a tick just before a frame belongs to that frame, and the newest row of the window wins", () => {
  const rows = [row(FIRST, 1, 0), row(FIRST + 3, 1, 30), row(FIRST + 7, 1, 70), row(FIRST + 5, 1, 50)];
  const players = buildPlayers(columnsFromRows(rows), FIRST, EVERY, 2);
  assert.deepEqual(players[0].x, [0, 70]);
});

test("a frame tick the demo lacks holds the previous frame; a player gone while others are there stays null", () => {
  // Frame 1 (tick 1008) is missing for everyone; at frame 2 player 2 has left
  const rows = [row(FIRST, 1, 1), row(FIRST, 2, 2), row(FIRST + 16, 1, 3), row(FIRST + 16, 2, 9, { X: null, Y: null })];
  const columns = columnsFromRows(rows);
  assert.deepEqual(missingFrameTicks(columns, FIRST, EVERY, 3), [FIRST + 8]);
  const [p1, p2] = buildPlayers(columns, FIRST, EVERY, 3);
  assert.deepEqual(p1.x, [1, 1, 3]);
  assert.deepEqual(p1.weapon, [7, 7, 7]);
  assert.deepEqual(p1.alive, [1, 1, 1]);
  assert.deepEqual(p2.x, [2, 2, null]);
  assert.deepEqual(p2.health, [100, 100, null]);
});

test("a held frame after the player's death shows them dead, where they were", () => {
  // Frame 1 (tick 1008) is missing; player 1 died at tick 1005, player 2 at tick 1000 (before frame 1's window)
  const rows = [row(FIRST, 1, 1), row(FIRST, 2, 2), row(FIRST + 16, 1, 1, { is_alive: false, health: 0 }), row(FIRST + 16, 2, 2)];
  const deaths = [
    { userId: 1, tick: FIRST + 5 },
    { userId: 2, tick: FIRST },
  ];
  const [p1, p2] = buildPlayers(columnsFromRows(rows), FIRST, EVERY, 3, deaths);
  assert.deepEqual(p1.x, [1, 1, 1]);
  assert.deepEqual(p1.alive, [1, 0, 0]);
  assert.deepEqual(p1.weapon, [7, null, null]);
  assert.deepEqual(p1.health, [100, 0, 0]);
  assert.deepEqual(p2.alive, [1, 1, 1]);
});

test("frames past the demo's last row are not held: the demo has ended", () => {
  const players = buildPlayers(columnsFromRows([row(FIRST, 1, 1), row(FIRST + 8, 1, 2)]), FIRST, EVERY, 4);
  assert.deepEqual(players[0].x, [1, 2, null, null]);
});

test("a dead player holds no weapon", () => {
  const rows = [row(FIRST, 1, 0), row(FIRST + 8, 1, 0, { is_alive: false, health: 0, item_def_idx: 7 })];
  const [player] = buildPlayers(columnsFromRows(rows), FIRST, EVERY, 2);
  assert.deepEqual(player.alive, [1, 0]);
  assert.deepEqual(player.weapon, [7, null]);
});

test("armor, helmet, kit, money, kills, deaths and assists at each frame; null when the demo does not say", () => {
  const full = { armor_value: 87, has_helmet: true, has_defuser: false, balance: 3550, kills_total: 5, deaths_total: 2, assists_total: 1 };
  const [player] = buildPlayers(columnsFromRows([row(FIRST, 1, 0, full), row(FIRST + 8, 1, 0)]), FIRST, EVERY, 2);
  assert.deepEqual([player.armor, player.helmet, player.kit, player.money], [[87, null], [1, null], [0, null], [3550, null]]);
  assert.deepEqual([player.kills, player.deaths, player.assists], [[5, null], [2, null], [1, null]]);
});

test("the bullets are those of a gun in hand: none for a knife, a grenade, the C4, the Zeus, nor for the dead", () => {
  const held = (tick: number, item_def_idx: number, extra: Partial<FrameRow> = {}) => row(tick, 1, 0, { item_def_idx, active_weapon_ammo: 0, ...extra });
  const items = [7, 42, 507, 44, 49, 31, 64];
  const rows = [...items.map((item, i) => held(FIRST + 8 * i, item)), held(FIRST + 56, 7, { active_weapon_ammo: 12, is_alive: false })];
  const [player] = buildPlayers(columnsFromRows(rows), FIRST, EVERY, 8);
  assert.deepEqual(player.bullets, [0, null, null, null, null, null, 0, null]);
});

test("the grenades carried name a set of the game's: the same ones in any order are one set, two flashes count twice", () => {
  const rows = [
    row(FIRST, 1, 0, { inventory_as_ids: [42, 7, 45, 43] }),
    row(FIRST, 2, 0, { inventory_as_ids: [59, 43, 45] }),
    row(FIRST + 8, 1, 0, { inventory_as_ids: [42, 7, 43, 43] }),
    row(FIRST + 8, 2, 0, { inventory_as_ids: [59], is_alive: false }),
    row(FIRST + 16, 1, 0, { inventory_as_ids: [42, 7] }),
  ];
  const grenadeSets = new GrenadeSets();
  const [p1, p2] = buildPlayers(columnsFromRows(rows), FIRST, EVERY, 3, [], grenadeSets);
  assert.deepEqual(grenadeSets.sets, [[43, 45], [43, 43], []]);
  assert.deepEqual(p1.grenades, [0, 1, 2]);
  assert.deepEqual(p2.grenades, [0, null, null]);
});

test("a held frame keeps the panels' values, and a death in it takes the weapon, the grenades and the armor", () => {
  const values = { armor_value: 100, has_helmet: true, has_defuser: true, balance: 900, active_weapon_ammo: 21, inventory_as_ids: [7, 44] };
  const rows = [row(FIRST, 1, 1, values), row(FIRST, 2, 2, values), row(FIRST + 16, 1, 1, values), row(FIRST + 16, 2, 2, values)];
  const [p1, p2] = buildPlayers(columnsFromRows(rows), FIRST, EVERY, 3, [{ userId: 1, tick: FIRST + 5 }]);
  const at1 = (player: typeof p1) => [player.bullets[1], player.grenades[1], player.armor[1], player.helmet[1], player.kit[1], player.money[1]];
  assert.deepEqual(at1(p1), [null, null, 0, 0, 0, 900]);
  assert.deepEqual(at1(p2), [21, 0, 100, 1, 1, 900]);
});

test("a renamed player keeps the newest name, even when an older fill row comes later", () => {
  const frames = columnsFromRows([row(FIRST, 1, 0), row(FIRST + 8, 1, 0, { name: "New name" })]);
  const fill = columnsFromRows([row(FIRST + 6, 1, 0, { name: "Old name" })]);
  const [player] = buildPlayers(concatColumns(frames, fill), FIRST, EVERY, 2);
  assert.equal(player.name, "New name");
});

test("players never on CT or T are left out; bots have Steam ID 0; players are sorted by user id", () => {
  const rows = [
    row(FIRST, 9, 0, { team_num: 1 }),
    row(FIRST, 5, 0, { team_num: TEAM_CT, steamid: null, name: "BOT Jaques" }),
    row(FIRST, 3, 0),
    row(FIRST + 8, 9, 0, { team_num: 0 }),
  ];
  const players = buildPlayers(columnsFromRows(rows), FIRST, EVERY, 2);
  assert.deepEqual(players.map((p) => p.id), [3, 5]);
  assert.equal(players[1].isBot, true);
  assert.equal(players[1].steamId, "0");
  assert.deepEqual([...playerIndex(players).entries()], [[3, 0], [5, 1]]);
});

test("rows outside the replay's frames are ignored", () => {
  const players = buildPlayers(columnsFromRows([row(FIRST - 8, 1, 5), row(FIRST, 1, 6), row(FIRST + 8, 1, 7), row(FIRST + 20, 1, 8)]), FIRST, EVERY, 2);
  assert.deepEqual(players[0].x, [6, 7]);
});

test("toColumns fills the columns demoparser2 did not return", () => {
  const columns = toColumns({ tick: [1, 2], X: [5, null], user_id: [1, 1] });
  assert.deepEqual(columns.X, [5, null]);
  assert.deepEqual(columns.item_def_idx, [null, null]);
  assert.deepEqual(columns.name, [null, null]);
  assert.deepEqual(toColumns(undefined).tick, []);
  assert.deepEqual(toColumns({}).X, []);
});
