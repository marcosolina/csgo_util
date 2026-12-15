import { test } from "node:test";
import assert from "node:assert/strict";
import { buildBlinds, buildHits, buildKills, buildShots, LayerEvent } from "../events";

// User ids 11, 12, 13 are players 0, 1, 2 of the replay; 99 is not in it (a spectator)
const index = new Map([
  [11, 0],
  [12, 1],
  [13, 2],
]);

test("shots: one per fire_bullets of a player in the replay, the bullet's direction to a tenth of a degree", () => {
  const events: LayerEvent[] = [
    { event_name: "fire_bullets", tick: 100, user_user_id: 12, item_def_index: 7, angles_y: 123.456, angles_x: -3.04 },
    { event_name: "weapon_fire", tick: 100, user_user_id: 12 },
    { event_name: "fire_bullets", tick: 101, user_user_id: 99, item_def_index: 7, angles_y: 1, angles_x: 1 },
    { event_name: "fire_bullets", tick: 106, user_user_id: 12, angles_y: null, angles_x: undefined },
    { event_name: "fire_bullets", tick: 112, user_user_id: 11, angles_y: -181.14, angles_x: 2 },
  ];
  // The shot without a direction is left out; a yaw past 180 by the recoil is wrapped as the players' yaw
  assert.deepEqual(buildShots(events, index), [
    { tick: 100, player: 1, item: 7, yaw: 123.5, pitch: -3 },
    { tick: 112, player: 0, item: null, yaw: 178.9, pitch: 2 },
  ]);
});

test("hits: a bullet takes the attacker's held item; grenades, fire, knives and the world do not", () => {
  const hurt = (tick: number, weapon: string, attacker: number | null, extra: Partial<LayerEvent> = {}): LayerEvent => ({
    event_name: "player_hurt",
    tick,
    user_user_id: 13,
    attacker_user_id: attacker,
    attacker_item_def_idx: 61,
    weapon,
    dmg_health: 27,
    health: 73,
    hitgroup: "chest",
    ...extra,
  });
  const hits = buildHits(
    [hurt(1, "hkp2000", 11), hurt(2, "hegrenade", 11), hurt(3, "inferno", 12), hurt(4, "knife", 11), hurt(5, "world", 13), hurt(6, "", null, { hitgroup: 0 }), hurt(7, "ak47", 11, { user_user_id: 99 }), hurt(8, "sg556", 12, { hitgroup: 8 })],
    index
  );
  assert.deepEqual(
    hits.map((h) => [h.tick, h.attacker, h.victim, h.weapon, h.item, h.hitgroup]),
    [
      [1, 0, 2, "hkp2000", 61, "chest"],
      [2, 0, 2, "hegrenade", null, "chest"],
      [3, 1, 2, "inferno", null, "chest"],
      [4, 0, 2, "knife", null, "chest"],
      [5, 2, 2, "world", null, "chest"],
      [6, null, 2, "", null, "generic"],
      [8, 1, 2, "sg556", 61, "neck"],
    ]
  );
  assert.equal(hits[0].damage, 27);
  assert.equal(hits[0].health, 73);
});

test("kills: attacker, assister, kill feed weapon, flags and where the victim died", () => {
  const kills = buildKills(
    [
      { event_name: "player_death", tick: 10, user_user_id: 13, attacker_user_id: 11, assister_user_id: 12, weapon: "usp_silencer", headshot: true, penetrated: 1, noscope: false, thrusmoke: true, attackerinair: false, user_X: 10.6, user_Y: -20.4, user_Z: 3 },
      { event_name: "player_death", tick: 20, user_user_id: 12, attacker_user_id: 12, weapon: "world", penetrated: 0, user_X: null },
      { event_name: "player_death", tick: 30, user_user_id: 99, attacker_user_id: 11, weapon: "ak47" },
    ],
    index
  );
  assert.deepEqual(kills, [
    { tick: 10, attacker: 0, victim: 2, assister: 1, weapon: "usp_silencer", headshot: true, wallbang: true, noscope: false, throughSmoke: true, inAir: false, x: 11, y: -20, z: 3 },
    { tick: 20, attacker: 1, victim: 1, assister: null, weapon: "world", headshot: false, wallbang: false, noscope: false, throughSmoke: false, inAir: null, x: null, y: null, z: null },
  ]);
});

test("blinds: each player in the replay blinded by a flash, with the thrower and the duration to a hundredth", () => {
  const blinds = buildBlinds(
    [
      { event_name: "player_blind", tick: 50, user_user_id: 12, attacker_user_id: 11, blind_duration: 2.71828 },
      { event_name: "player_blind", tick: 51, user_user_id: 99, attacker_user_id: 11, blind_duration: 3 },
      { event_name: "player_blind", tick: 52, user_user_id: 13, attacker_user_id: 99, blind_duration: 0 },
      { event_name: "player_blind", tick: 53, user_user_id: 13, attacker_user_id: 13, blind_duration: 1.5 },
    ],
    index
  );
  assert.deepEqual(blinds, [
    { tick: 50, player: 1, thrower: 0, duration: 2.72 },
    { tick: 53, player: 2, thrower: 2, duration: 1.5 },
  ]);
});
