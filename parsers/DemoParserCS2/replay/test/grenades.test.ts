import { test } from "node:test";
import assert from "node:assert/strict";
import { buildGrenades, flights, GrenadeEvent, GrenadeRow, path } from "../grenades";

const throwers = { byUserId: new Map([[7, 0], [8, 1]]), bySteamId: new Map([["765611", 0]]), byName: new Map([["BOT Kim", 1]]) };

/** A projectile's rows, one per tick, moving 10 units a tick along x. */
function flight(id: number, type: string, from: number, to: number, extra: Partial<GrenadeRow> = {}): GrenadeRow[] {
  const rows: GrenadeRow[] = [];
  for (let tick = from; tick <= to; tick++) rows.push({ grenade_entity_id: id, grenade_type: type, tick, x: (tick - from) * 10, y: 0, z: 5, name: "Marco", steamid: "765611", ...extra });
  return rows;
}
const ev = (event_name: string, tick: number, extra: Partial<GrenadeEvent> = {}): GrenadeEvent => ({ event_name, tick, ...extra });

test("a smoke: its flight cut at the burst (the projectile lives on 22 s), the burst point, its end", () => {
  const rows = flight(50, "CSmokeGrenadeProjectile", 100, 400);
  const events = [ev("smokegrenade_detonate", 150, { entityid: 50, x: 500.4, y: 0, z: 5, user_user_id: 7 }), ev("smokegrenade_expired", 1564, { entityid: 50 })];
  const [smoke] = buildGrenades(rows, events, 0, 5000, throwers);
  assert.deepEqual(
    { type: smoke.type, thrower: smoke.thrower, throwTick: smoke.throwTick, landTick: smoke.landTick, detonateTick: smoke.detonateTick, endTick: smoke.endTick, x: smoke.x },
    { type: "smoke", thrower: 0, throwTick: 100, landTick: 150, detonateTick: 150, endTick: 1564, x: 500 }
  );
  // a point every 4 ticks from 100 to 148, then the last at 150
  assert.equal(smoke.path.length / 3, 14);
  assert.deepEqual(smoke.path.slice(-6), [480, 0, 5, 500, 0, 5]);
});

test("a smoke whose round ends first has no end tick (the viewer ends it with the round)", () => {
  const [smoke] = buildGrenades(flight(50, "CSmokeGrenadeProjectile", 100, 300), [ev("smokegrenade_detonate", 150, { entityid: 50, x: 0, y: 0, z: 0 })], 0, 5000, throwers);
  assert.equal(smoke.endTick, null);
});

test("an HE and a flash end at their burst; the generic class of October 2023 takes its type from the burst event", () => {
  const rows = [...flight(60, "CHEGrenadeProjectile", 100, 500), ...flight(61, "CBaseCSGrenadeProjectile", 200, 260), ...flight(62, "CBaseCSGrenadeProjectile", 300, 360)];
  const events = [
    ev("hegrenade_detonate", 204, { entityid: 60, x: 1, y: 2, z: 3 }),
    ev("flashbang_detonate", 250, { entityid: 61, x: 1, y: 2, z: 3 }),
    ev("hegrenade_detonate", 340, { entityid: 62, x: 1, y: 2, z: 3 }),
  ];
  const grenades = buildGrenades(rows, events, 0, 5000, throwers);
  assert.deepEqual(grenades.map((g) => [g.type, g.detonateTick, g.endTick, g.landTick]), [
    ["he", 204, 204, 204],
    ["flash", 250, 250, 250],
    ["he", 340, 340, 340],
  ]);
});

test("a molotov and an incendiary: the fire starting just after the bottle's last row, its end, the type from m_bIsIncGrenade", () => {
  const rows = [...flight(70, "CMolotovProjectile", 100, 160), ...flight(71, "CMolotovProjectile", 300, 340, { m_bIsIncGrenade: true })];
  const events = [
    ev("inferno_startburn", 161, { entityid: 900, x: 605, y: 0, z: 0, user_user_id: 8 }),
    ev("inferno_expire", 609, { entityid: 900 }),
    ev("inferno_startburn", 341, { entityid: 901, x: 400, y: 0, z: 0 }),
    ev("inferno_expire", 693, { entityid: 901 }),
  ];
  const grenades = buildGrenades(rows, events, 0, 5000, throwers);
  assert.deepEqual(grenades.map((g) => [g.type, g.thrower, g.landTick, g.detonateTick, g.endTick, g.x]), [
    ["molotov", 1, 160, 161, 609, 605],
    ["incendiary", 0, 340, 341, 693, 400],
  ]);
});

test("an end event of a later grenade that reused the entity id is not this smoke's or fire's end", () => {
  const rows = [...flight(50, "CSmokeGrenadeProjectile", 100, 300), ...flight(70, "CMolotovProjectile", 400, 440)];
  const events = [
    ev("smokegrenade_detonate", 150, { entityid: 50, x: 0, y: 0, z: 0 }),
    ev("inferno_startburn", 441, { entityid: 900, x: 0, y: 0, z: 0 }),
    // a later round: the same ids again
    ev("smokegrenade_expired", 4464, { entityid: 50 }),
    ev("inferno_expire", 3509, { entityid: 900 }),
  ];
  const grenades = buildGrenades(rows, events, 0, 5000, throwers);
  assert.deepEqual(grenades.map((g) => [g.type, g.endTick]), [
    ["smoke", null],
    ["molotov", null],
  ]);
});

test("two fires starting together go to their own throwers' bottles, not to the nearest", () => {
  // Marco's bottle at x 0..400, Kim's at x 100..500; each fire lands 70 units towards the other bottle
  const rows = [...flight(70, "CMolotovProjectile", 100, 140), ...flight(71, "CMolotovProjectile", 100, 140, { name: "BOT Kim", steamid: "0" }).map((r) => ({ ...r, x: (r.x ?? 0) + 100 }))];
  const events = [
    ev("inferno_startburn", 141, { entityid: 900, x: 330, y: 0, z: 0, user_user_id: 8 }),
    ev("inferno_startburn", 141, { entityid: 901, x: 570, y: 0, z: 0, user_user_id: 7 }),
  ];
  const grenades = buildGrenades(rows, events, 0, 5000, throwers);
  assert.deepEqual(grenades.map((g) => [g.thrower, g.x]).sort(), [
    [0, 570],
    [1, 330],
  ]);
});

test("a grenade that never burst keeps its whole flight; grenades of the warmup are left out", () => {
  const rows = [...flight(80, "CHEGrenadeProjectile", 100, 140), ...flight(81, "CFlashbangProjectile", 10, 40)];
  const grenades = buildGrenades(rows, [], 50, 5000, throwers);
  assert.equal(grenades.length, 1);
  assert.deepEqual([grenades[0].detonateTick, grenades[0].endTick, grenades[0].landTick, grenades[0].x], [null, null, 140, null]);
});

test("an entity id used again by a later grenade is a new flight; rows without a position are dropped", () => {
  const rows = [...flight(90, "CSmokeGrenadeProjectile", 100, 120), ...flight(90, "CSmokeGrenadeProjectile", 400, 420), { grenade_entity_id: 91, grenade_type: "CSmokeGrenadeProjectile", tick: 5, x: null, y: null, z: null }];
  assert.deepEqual(flights(rows).map((f) => [f[0].tick, f[f.length - 1].tick]), [
    [100, 120],
    [400, 420],
  ]);
});

test("the path takes the newest row at or before every 4th tick, so a demo lacking ticks still gives regular steps", () => {
  const rows: GrenadeRow[] = [0, 1, 5, 6, 11, 13].map((tick) => ({ grenade_entity_id: 1, grenade_type: "CHEGrenadeProjectile", tick, x: tick, y: 0, z: 0 }));
  // grid ticks 0, 4, 8, 12, then the last row at 13
  assert.deepEqual(path(rows, 13).filter((_, i) => i % 3 === 0), [0, 1, 6, 11, 13]);
});
