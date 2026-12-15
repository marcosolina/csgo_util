# IX-034 What the parser gives for the events on the map

**Status:** done (2026-12-14, iteration 3, research phase).

## Question

Iteration 3 draws what happens in a round on the map of iteration 2: the weapon each player holds and the moment of each shot (IX-033), the shots, hits and kills (IX-010), the grenades, smokes, fires and flashes (IX-011), the bomb (IX-012). What does demoparser2 0.42.3 give for each of these layers, how exact is it, and what does each layer add to a replay's size and build time? And for IX-025: can fewer reads of the demo build it all, and what would a more compact format version 2 look like?

## Short answer

Everything the four stories need is in the demos and the library returns it exactly, with two exceptions: the shape of a smoke cloud and of a fire. Both are recorded in the demo, but no function of demoparser2 0.42.3 returns them, so they have to be drawn as circles.

- **Weapon in hand:** `item_def_idx` (or `active_weapon_name`) on every frame of every living player: 197,609 living player frames over 8 demos, none without a value.
- **Shots:** an event IX-003 did not list, `fire_bullets`, comes once per bullet of a firearm, with the exact eye position and the bullet's direction, recoil included.
- **Hits, kills, flashes, bomb:** their events carry the players' positions when player properties are requested with them.
- **Grenades:** `parseGrenades` gives every projectile at every tick, from the throw to the detonation, and every flight matches its detonation event by entity id.
- **The bomb:** the carrier comes from each frame's inventory; where a dropped bomb lies needs one extra read (`parseWeapons`).

**Size:** all the layers in today's JSON shape add about 20% (246 against 204 KB on the largest demo). A compact version 2 (deltas, runs, columnar events) holds frames plus every layer in 134 KB, a third less than today's file without them.

**Build time:** every layer in four reads (events, ticks as struct of arrays, grenade flights, bomb drops) takes 2.7 s in process on the largest demo, against 2.1 s today for less data. It takes 1.9 s with the grenade read in a worker thread, and about 1.3 s without the grenade flights and the bomb drops. The grenade flights are the expensive layer (1.0 to 1.3 s on a 24-minute game).

## Method

Measured on 2026-12-14 on the development PC (Windows 11, 16 logical processors, Node 24.16.0) with demoparser2 0.42.3, the version the project uses, installed in `C:\Users\marco\AppData\Local\Temp\claude\s\527174921483\scratchpad\spike042\node_modules`. Today's builder was compiled from the working tree (`parsers/DemoParserCS2/replay/*.ts` and `cs2ReplayBuilder.ts`) into JavaScript so it could be timed in process and call by call. Every script and output is in `C:\Users\marco\AppData\Local\Temp\claude\s\527174921483\scratchpad\ix034\` (called `ix034\` below; it is not kept). Run them with `NODE_PATH=<spike042\node_modules> node ix034\<script> [demo key]`.

The demos are read-only copies from the NAS in `C:\Users\marco\ixigo-local\demfiles\`. The 2020 CSGO file was left out.

| Key | File | Header map | Patch | Size | Match length |
|---|---|---|---|---|---|
| inferno26 | `2026-12-07\auto-20261207-1933-de_inferno-Counter-Strike_2.dem` | de_inferno | 14201 | 9.8 MB | 3.3 min, 4 players |
| cbble26 | `2026-12-07\auto-20261207-1937-de_cbble-Counter-Strike_2.dem` | de_cbble | 14201 | 60.3 MB | 16.9 min, 4 players |
| lake26 | `2026-12-07\auto-20261207-2012-de_lake-Counter-Strike_2.dem` | de_lake | 14201 | 34.7 MB | 11.7 min |
| inferno25 | `2025-11-03\auto-20251103-1929-de_inferno-Counter-Strike_2.dem` | de_inferno | 14119 | 176.6 MB | 24.1 min, 6 players |
| rooftop25 | `2025-10-27\auto-20251027-2030-de_rooftop-Counter-Strike_2.dem` | de_rooftop | 14117 | 145.0 MB | 13.4 min |
| mirage24 | `2024-08-05\auto-20240805-1910-de_mirage-Counter-Strike_2.dem` | de_mirage | 14023 | 169.4 MB | 24.9 min, 7 players |
| rialto25 | `2025-09-08\auto-20250908-1923-gd_rialto-Counter-Strike_2.dem` | de_inferno | 14126 | 38.6 MB | 11.9 min |
| inferno23 | `2023-10-02\auto-20231001-1509-de_inferno-Counter-Strike_2.dem` | de_inferno | 13952 | 9.0 MB | 8.1 min |

Scripts in `ix034\`, by question:

- `dp.js`: the library path, the demo paths and a timer. `frames.js`: the frame ticks exactly as today's builder picks them (match start after the warmup, every 8 ticks, to the last event).
- Events: `list-events.js` (`listGameEvents` and `parseHeader`, output `events-by-demo.json`) and `all-events.js` (`parseEvents(["all"])`, the count, fields and a sample of every event, output `all-events-all.json`). Entity fields: `listUpdatedFields`, output `updated-fields-inferno26.json`.
- Q1, the weapon in hand: `probe-props.js` (player properties tried one by one), `weapon.js` (values over all demos, output `weapon-survey.json`), `cost.js` and `bench-props.js` (cost of extra properties in the frame read, 5 interleaved runs, and the struct-of-arrays option).
- Q2, shots: `shots.js`. Q3, hits and kills: `kills.js` and `blindcheck.js`.
- Q4 to Q6, grenades, smokes and fires: `grenades.js`, `fires.js`, `fireradius.js`. Q7, the bomb: `bomb.js`, `bombrest.js`.
- Q8 and Q9, size and time: `baseline.js` (today's builder, call by call), `missing.js` (frame ticks the demos lack), `proto-v2.js` (a prototype of version 2 with every layer: build time per step, gzip size per layer in a plain and a compact form, JSON parse time; outputs `v2-<key>.json.gz`), `cli-v2.js` (the same from the command line), `parallel.js` (grenade and bomb reads in a worker thread), `decode.js` (the browser's side: gunzip, `JSON.parse`, expanding to typed arrays).

The PC's timings varied by 20 to 50% between runs: another spike ran at the same time. The numbers below are medians or ranges of 3 to 5 runs. Comparisons made within one run are the reliable part. Sizes are in KB of 1,024 bytes: today's largest replay, a 208,548-byte file, is 203.6 KB here.

## Findings

### 1. The weapon in hand

**Properties tried** (`parseTicks`):

- `active_weapon_name`: the display name, null while dead.
- `weapon_name`: the same values.
- `item_def_idx`: the item definition index of the held weapon.
- `active_weapon`: an entity handle, such as 13058362.
- Also tried: `active_weapon_original_owner` (a Steam ID), `active_weapon_ammo`, `active_weapon_skin` (a paint name such as "Night"), `inventory` and `inventory_as_ids`.
- Names that are not properties come back with no column and no error: `weapon_id`, `is_bomb_carrier`, `has_c4`, `c4`, `is_planting`, `is_strafing`, `velocity_X`, `aim_punch_angle`, `bomb_site`. A typo in a property name silently gives nothing.

**Coverage**: over the 8 demos, 197,609 living player frames all have a weapon, and 64,151 dead player frames all have none.

**Values**: 36 distinct names, always with the same index:

| Kind | Names (item index) |
|---|---|
| Pistols | Glock-18 (4), USP-S (61), P2000 (32), P250 (36), Five-SeveN (3), Tec-9 (30), Desert Eagle (1), R8 Revolver (64), Dual Berettas (2) |
| Rifles and snipers | AK-47 (7), M4A1-S (60), SG 553 (39), AUG (8), FAMAS (10), Galil AR (13), AWP (9), SSG 08 (40), SCAR-20 (38), G3SG1 (11) |
| SMGs, heavy | P90 (19), MP9 (34), MP5-SD (23), MAC-10 (17), XM1014 (25), Nova (35), Sawed-Off (29), Negev (28) |
| Knives | `knife` (42) and `knife_t` (59): only the default knives appear |
| Grenades | Flashbang (43), High Explosive Grenade (44), Smoke Grenade (45), Molotov (46), Decoy Grenade (47), Incendiary Grenade (48) |
| Bomb | C4 Explosive (49) |
| Taser | never held in these demos (Zeus x27 is index 31 in the game) |

The most held are USP-S, the knives, SG 553, M4A1-S, AK-47 and Glock-18. The index is the stable key. [IX-035](IX-035-weapon-icons.md) turns it into the icon's name through the game's `items_game.txt`.

**The same weapon has four names, depending on where it comes from.** The USP-S is `USP-S` and index 61 in the frames, `weapon_usp_silencer` in `weapon_fire`, `usp_silencer` in `player_death`, and `hkp2000` in `player_hurt`. `player_hurt` names the base weapon: `hkp2000` for USP-S, `m4a1` for M4A1-S, `deagle` for R8, `mp7` for MP5-SD (checked against the attacker's held index on inferno25, mirage24 and lake26). A hit's weapon should therefore come from the attacker's `item_def_idx` at the hit's tick, and from the event only for grenade and fire damage.

**Inventory**: `inventory` gives display names and `inventory_as_ids` gives indexes. Both are present on every living frame, and they list a grenade twice when a player holds two (3,851 rows on mirage24). Armor, helmet, kit and money are separate properties (`armor_value`, `has_helmet`, `has_defuser`, `balance`), all available for the panels of iteration 4.

**Cost in the frame read** (inferno25: 11,558 ticks, 69,300 rows, minimum and median of 5 runs):

| Frame read | Min | Median |
|---|---|---|
| Today's frame properties | 992 ms | 1,198 ms |
| plus `active_weapon_name` | 993 ms | 1,350 ms |
| plus `item_def_idx` | 1,001 ms | 1,486 ms |
| plus `inventory_as_ids` | 1,117 ms | 1,436 ms |
| plus `inventory` | 1,256 ms | 1,604 ms |
| plus `item_def_idx`, `team_rounds_total`, `inventory_as_ids` | 1,229 ms | 1,274 ms |
| Today's properties, struct of arrays | 421 ms | 479 ms |
| Version 2 properties, struct of arrays | 503 ms | 523 ms |

On the short demo the same reads take 123 to 169 ms, with or without the extra properties. The weapon adds 0 to 5% to the frame read, and the inventory 10 to 27%. **`parseTicks`'s fifth argument (`structOfArrays`) halves the read**: it returns one array per property instead of one object per row, which is the shape the builder wants anyway.

### 2. Shots

**`weapon_fire`** carries `user_name`, `user_steamid`, `weapon` (a `weapon_*` id) and `silenced`: no position and no angles. It fires for firearms, knife swings and grenade throws.

**`fire_bullets`** (present on every patch, October 2023 included) fires only for firearms, at the same tick and for the same player as their `weapon_fire`: 980 of 980 on inferno25, 1,409 on mirage24, 758 on cbble26, with none extra. A few pistol shots per game (0 to 4) have no `fire_bullets`. Its fields:

- `origin_x/y/z`: the eye position, 61 to 64 units above the feet.
- `ent_origin_x/y/z`: the feet, equal to the player's X, Y, Z at that tick on all 980 shots.
- `angles_x` (pitch) and `angles_y` (yaw): the bullet's direction.
- `item_def_index`: the same index as the frames.
- `recoil_index`, `num_bullets_remaining`, `inaccuracy`, `spread`, `seed`, `round` and more. `player_inair` and `player_scoped` are always null.

The bullet's yaw differs from the player's view by a median of 0.1 to 0.7 degrees (p99 3 to 6, max 25). Its pitch differs by a median of 0.6 to 2.3 degrees (p90 6 to 10, max 11.5). That difference is the recoil: the event gives where the bullet went, not where the player looked.

**One event per bullet.** The ticks between two shots of one spray match the game's published rates of fire (not re-checked here):

| Weapon | Ticks between shots | Rate | Expected ticks |
|---|---|---|---|
| M4A1-S, AK-47 | 6 or 7 | 600 a minute | 6.4 |
| P90, MP9 | 4 or 5 | 857 a minute | 4.5 |
| Negev | 4 or 5 | 800 a minute | 4.8 |
| SG 553 | 7 | 545 a minute | 7.0 |
| Galil AR, FAMAS | 5 or 6 | 666 a minute | 5.8 |

Shotguns give one event per shell, not per pellet: no player ever has two events at the same tick.

**Counts after the match start** (`weapon_fire` / `fire_bullets`): inferno26 121 / 101, cbble26 837 / 758, lake26 506 / 475, inferno25 1,130 / 980, mirage24 1,557 / 1,409, inferno23 93 / 84. Per round, from the freeze end: inferno25 22 to 134, mirage24 44 to 157, cbble26 27 to 124. A round can have none: inferno26's last round and inferno23's last, where the demo stops.

**Silencers**: `silenced` is true on every USP-S, M4A1-S and MP5-SD shot (368 on inferno25, 293 on mirage24, 100 on lake26) and on no other weapon. No USP-S or M4A1-S shot was fired without it, so the flag follows the weapon.

**From frames instead of events**: a shot is up to 4 ticks (62 ms) from the nearest frame. Taking the shooter's position from the nearest frame is off by a median of 1.3 units (p99 17.6, max 19). Interpolated between the two frames it is off by a median of 0.3 to 1.1 units (p99 3.9, max about 5, apart from a respawn). The interpolated yaw is off by a median of 0.1 degree (p90 0.7 to 1.4, p99 3 to 7, max 10 to 40).

**What a moment of shot needs:** automatic weapons fire every 4 to 7 ticks, more often than the frames come (every 8 ticks), so frames cannot show every shot. The viewer needs the list of shot ticks and must draw against the playback clock in ticks: a shot is visible for a short time after its tick. For each shot, the event gives the weapon (`item_def_index`) and the exact direction.

### 3. Hits and kills

**`player_hurt`** fields:

- the attacker and the victim (`attacker_*`, `user_*`);
- `weapon` (the base name, see Q1);
- `dmg_health` and `dmg_armor`, then `health` and `armor` after the hit;
- `hitgroup`: `generic` (grenades, fire, falls), `head`, `chest`, `stomach`, `left_arm`, `right_arm`, `left_leg`, `right_leg`.

**`player_death`** fields:

- the attacker, the victim (`user_*`) and the assister;
- `weapon`, in the kill feed's names (`ak47`, `m4a1_silencer`, `usp_silencer`, `hegrenade`, `inferno`, `planted_c4`, and `world` for falls and suicides, where the attacker is the victim);
- `headshot`, `penetrated` (walls passed), `noscope`, `thrusmoke`, `attackerblind`, `assistedflash`, and `attackerinair` (missing on the October 2023 demo);
- `distance`, in metres: units / 39.37;
- `dmg_health`, `dmg_armor`, `hitgroup`, `dominated`, `revenge`, `wipe`, and item ids.

**Positions**: neither event has one by itself. With player properties requested (`parseEvents(path, names, ["user_id", "X", "Y", "Z"])`) each event gets `user_X`, `attacker_X` and `assister_X` (and so on) at its own tick. The same holds for every event that names a player. `user_id` is the key that also works for bots, which all share Steam ID 0.

**Counts after the match start** (hurt / death): inferno25 249 / 62, mirage24 320 / 80, cbble26 173 / 40, inferno23 31 / 6.

**Every bullet hit shares its tick with a `fire_bullets` of the attacker** (258 of 258 on inferno25, 382 on mirage24, 166 on cbble26). A shot that hits can therefore be drawn from the shooter's eye to the victim. A shot that misses has no end point: `bullet_impact` is not recorded in any of these demos.

**Flags over 320 deaths in 5 games:**

- `penetrated` (wall bangs): 16; `thrusmoke`: 8; `noscope`: 1; `attackerinair`: 1.
- `attackerblind` was never set, although 4 kills were made by a player a `player_blind` had blinded at that moment.
- `assistedflash` was never set (no case to check it against).

The two flash flags are not reliable. A blind attacker can be derived from `player_blind` if wanted.

**Against the frames**: the victim's position at the death is a median of 0.6 to 1.8 units from the last frame at or before it (p90 7 to 9, max 11 to 23). The next frame shows the victim dead (54 of 61 deaths on inferno25; the other 7 died exactly on a frame tick).

### 4. Grenades

**`parseGrenades(path, extra, grenades)`** returns one row per tick per grenade entity: `grenade_entity_id`, `grenade_type` (the class), the thrower's `name` and `steamid`, `tick`, `x`, `y`, `z`. Extra entity fields can be added by their bare name (`m_bIsIncGrenade`, `m_nBounces`, `m_vInitialPosition`, `m_vInitialVelocity`, `m_hThrower`, `m_flDetonateTime`, `m_DmgRadius`, `m_vSmokeDetonationPos`). The `Grenade.`-prefixed names that `listUpdatedFields` prints come back empty.

**The third argument matters.** By default the call also returns every grenade players carry (`CHEGrenade`, `CFlashbang`, and so on, with null positions): 484,096 rows and 6.6 to 7.4 s on inferno25, and 717,214 rows and 8.9 s on mirage24. With `false`, only the projectiles come back:

| Demo | Rows | Time |
|---|---|---|
| inferno25 | 58,325 | 0.97 to 1.3 s |
| mirage24 | 70,447 | 1.1 to 1.2 s |
| cbble26 | 17,731 | 0.4 s |
| inferno26 | 3,274 | 0.13 to 0.16 s |

**Types**: `CHEGrenadeProjectile`, `CFlashbangProjectile`, `CSmokeGrenadeProjectile`, `CMolotovProjectile` and `CDecoyProjectile`. `CMolotovProjectile` covers both the molotov and the incendiary, and `m_bIsIncGrenade` tells them apart. On the October 2023 demo the HE and flash projectiles are a generic `CBaseCSGrenadeProjectile`; their detonation event tells which is which.

Counts after the match start: inferno25 93 flights (27 flash, 22 HE, 23 smoke, 16 fire, 5 decoy), mirage24 116, cbble26 40, inferno26 9, inferno23 7. Grenades thrown in the warmup are in the output too (10 more on inferno25).

**The whole flight is there.** The first row comes 6 or 7 ticks after the thrower's `weapon_fire` (102 of 102 flights on inferno25), 30 to 50 units in front of the thrower. Rows then follow every tick (54,028 of 54,029 steps; irregular up to 7 ticks on the 2023 demo, which lacks ticks) until the entity is removed:

- a flash at its detonation;
- an HE 319 ticks (5 s) after it;
- a smoke 1,411 ticks (22 s) after it, when the cloud fades;
- a decoy when it ends;
- a molotov when it bursts.

The flight must be cut at the detonation event. Cut that way, inferno25 keeps 12,284 of 54,122 rows. The median flight lasts 1.6 s (p90 3.0, max 8.9).

**Detonations match their flight by entity id every time** (inferno25: 22 HE, 27 flash, 23 smoke, 5 decoy; mirage24: 29, 31, 31, 1; cbble26: 14, 9, 5, 1):

- Flashes, smokes and decoys: the event's position is the flight's position at that tick, 0.0 units apart.
- HE: 0.0 units on the December 2026 demos, but a median of 3 to 4 units (max 17 to 23) on the 2024 and 2025 ones.
- Molotovs: `inferno_startburn` comes 1 tick after the projectile's last row and 3 to 9 units from it (median; p90 10 to 54, max 92), because the fire starts on the ground under the spot where the bottle broke.

**Fuses**: HE and flash detonate 104 ticks (1.625 s) after the throw, every time. A smoke detonates when it stops, 140 to 425 ticks after the throw. A decoy starts after 128 to 570 ticks.

**Sampling the path**: seen from above, a flight is a straight line between bounces, because gravity only changes the height. A straight line through every 4th point stays exact on 90% of the ticks and is off by at most 11 to 49 units at a bounce. With every 8th point, p90 is 0.6 to 1.4 units (15 on the 2023 demo) and the maximum 32 to 64 units.

**Flashes**: `player_blind` gives the blinded player, the thrower (`attacker_*`), `blind_duration` in seconds and the flash's entity id. Every one belongs to a `flashbang_detonate` by entity id (31 of 31 on inferno25, 28 on mirage24, 9 on cbble26). Durations: median 1.0 to 2.7 s, max 5.1 s. Throwers often blind themselves (8 of 31 on inferno25).

**Decoys**: `decoy_started` and `decoy_detonate` come at the same position, 15.6 to 18.4 s apart.

### 5. Smokes

**Start and position**: `smokegrenade_detonate`, which is the flight's resting point exactly. The projectile's `m_vSmokeDetonationPos` gives the same centre.

**End**: `smokegrenade_expired`, 22.1 s later in every case (20 of 20 on inferno25, 27 on mirage24, 5 on cbble26). A smoke still up when the round ends has no expired event (3 of 23 on inferno25, 4 of 31 on mirage24, 1 of 5 on lake26, all in rounds that ended 3 to 19.5 s after the smoke): end it at the round's end. The October 2023 demo has no `smokegrenade_expired` at all, so there the end is 22 s or the round's end.

**Shape**: the smoke projectile carries CS2's voxel cloud (`m_VoxelFrameData`, `m_nVoxelFrameDataSize` growing from 752 to 923 bytes, `m_nVoxelUpdate`). `parseGrenades` returns only one byte of that array per tick, so the shape cannot be read. Nothing marks an HE grenade clearing a hole in a smoke (a CS2 feature) either. HE grenades went off within 200 units of a smoke that was up 3 times in 22 on inferno25, 2 in 29 on mirage24 and 1 in 14 on cbble26, so a short gap could be drawn from that rule.

**Radius**: the data gives no number. CS:GO's smoke is commonly given as about 144 units of radius; to be checked by eye in the viewer against a few smokes seen in the game.

### 6. Fires

**Events**: `inferno_startburn` and `inferno_expire` give the fire's entity id, the thrower and one point, the centre where the fire started.

**Duration**: exactly 7.0 s for a molotov and 5.5 s for an incendiary (inferno25: 9 molotovs, 7 incendiaries; lake26: 2 and 3; cbble26: 11 incendiaries). Fires end sooner when a smoke puts them out: on mirage24, 3 of 24 fires ended after 0.13, 3.5 and 3.8 s. `inferno_expire` marks that moment.

**Molotov or incendiary**: `m_bIsIncGrenade` on the projectile is the reliable source. The thrower's side is not: on mirage24 a T threw an incendiary and a CT threw a molotov, picked up from the other side.

**Shape**: the fire entity (`CInferno`) keeps its burning cells in `m_firePositions`, `m_fireCount` and `m_bFireIsBurning`. `listUpdatedFields` shows those fields are in the demo, but no function returns them:

- `parseGrenades` does not output `CInferno` entities: requested as extra fields they are null, with or without the carried grenades.
- `parseTicks` reads players only.
- `parseWeapons` returns nothing for them.

Only the centre is available.

**Measured extent**: in 66 fire damage events (`player_hurt` with weapon `inferno`, 8 demos), the victim stood a median of 112 units from the centre (p75 144, p90 179, max 213, measured flat). Burns already reached 209 units in the fire's first second. A circle of about 150 to 180 units is a fair stand-in, while real fires follow the floor and are not round.

### 7. The bomb

**Events**:

- `bomb_pickup` (player) and `bomb_dropped` (player, plus `entindex`, the C4's entity).
- `bomb_beginplant` and `bomb_planted` (player, `site`).
- `bomb_begindefuse` (player, `haskit`) and `bomb_defused` (player, `site`).
- `bomb_exploded` (the planter, `site`).

`bomb_abortplant` and `bomb_abortdefuse` never appear in any demo, although aborts happened: inferno25 has 6 plant starts and 4 plants, mirage24 9 defuse starts and 5 defuses. An abort is a start without its end. In the output of `parseEvents(["all"])` some bomb events have no player. When player properties are requested every bomb event has one, except 1 pickup and 1 drop on the October 2023 demo.

**Site**: `site` is an entity index (74 on de_inferno, 1017 and 1018 on de_mirage, 500 on de_cbble), not a letter. The planter's `last_place_name` at the plant gives `BombsiteA` or `BombsiteB`.

**Timings**: the plant takes 200 ticks (3.125 s) after `bomb_beginplant`, every time. A defuse takes 5.00 s with a kit and 10.00 s without. The one explosion came 41.0 s after `bomb_planted` (mirage24).

**Carrier**: no property names the carrier, but the inventory has C4 (index 49) for exactly one player or for none on every frame (inferno25: 8,927 frames with a carrier, 2,630 without, never two). Following the events instead (a pickup sets the carrier; a drop or a plant clears it) disagrees with the inventory on 0 to 7 frames a game since 2024, and on 505 of 3,910 frames on the October 2023 demo, where events lack the player. The game-rules properties `is_bomb_planted` and `is_bomb_dropped` exist but add nothing the events do not give.

**A dropped bomb**: `bomb_dropped` gives the dropper's position, but the bomb lands 39 to 357 units from it (median 131 on inferno25, 203 on mirage24, 144 on cbble26). On a radar of about 5 units a pixel, that is tens of pixels.

`parseWeapons(path, null, ticks)` returns the weapons lying on the ground at those ticks (entity id, display name, the original owner's name, x, y, z). Read at 64 ticks after each drop, it finds the C4 for 17 of 17 drops on inferno25, 11 of 11 on mirage24 and 11 of 12 on cbble26. The bomb has stopped by then: between 1 s and 2 s after the drop it moves a median of 0 units, at most 80. It is one more full read of the demo: 0.2 to 0.36 s on the large demos, 0.1 s on the short one.

The next pickup cannot stand in for it, since only half the drops are picked up before the round ends, and the picker stands 48 to 120 units from the bomb.

**A planted bomb**: no function returns its entity (the planted C4 is not a weapon). It lies where the planter stood at `bomb_planted`.

### 8. Size and time per layer

Each layer was built the way it would be stored, gzipped and measured by `proto-v2.js`. The "compact" form is columnar: ticks as differences, players as indexes, paths as differences. The "plain" form is an array of objects, the shape version 1 uses.

| Layer | Gzip, compact (largest / short) | Gzip, plain (largest / short) |
|---|---|---|
| Weapon in hand, as runs of the item index per player | 3.3 / 0.3 KB | 4.0 / 0.4 KB as a per-frame array in version 1 |
| Shots: tick, player, item, eye x and y, yaw | 5.9 / 0.5 KB | 12.3 / 1.1 KB |
| Shots reduced to tick, player, yaw | 2.3 / 0.3 KB | 4.9 / 0.5 KB |
| Hits | 1.5 / 0.2 KB | 2.7 / 0.3 KB |
| Kills, with victim position and flags | 0.7 / 0.2 KB | 1.2 / 0.3 KB |
| Grenades: flights every 4 ticks to the detonation, effect times, centres | 10.0 / 1.0 KB | 19.2 / 1.6 KB |
| Flashes (`player_blind`) | 0.2 / 0.1 KB | 0.3 / 0.1 KB |
| Bomb events with positions and drop spots | 0.8 / 0.2 KB | 1.0 / 0.3 KB |
| Bomb carrier per frame, as runs | 0.2 / 0.1 KB | 0.2 / 0.1 KB |
| Inventory per frame, as runs (for iteration 4) | 2.2 / 0.3 KB | 3.9 / 0.4 KB |

Grenade flights at other sampling rates, plain form, largest demo: every tick 59.5 KB, every 2 ticks 32.3, every 4 ticks 17.7, every 8 ticks 10.0.

**Extra build time per layer** (largest / short demo):

- **Weapon in hand**: 0 to 5% of the frame read, about 10 to 50 ms / under 5 ms.
- **Shots, hits, kills, flashes, bomb events**: one more `parseEvents` call is not needed. Asking the events call for all of them, with player properties, takes 410 to 470 ms instead of today's 340 to 355 ms (about +100 ms), and 120 ms instead of 93 ms on the short demo.
- **Bomb carrier** (`inventory_as_ids` in the frame read): about 10 to 15% of that read, about 100 to 150 ms / about 5 ms.
- **Grenades** (`parseGrenades`, projectiles only, plus matching): 1.0 to 1.3 s / 0.15 s.
- **Dropped bomb spots** (`parseWeapons`): 0.35 s / 0.11 s.

**The whole file** (KB gzip):

| Demo | Version 1 today | Version 1 shape plus every layer | Compact version 2 with every layer |
|---|---|---|---|
| inferno26 (3 min) | 14.7 | 18.8 | 10.9 |
| cbble26 (17 min) | 99.6 | 121.6 | 66.9 |
| inferno25 (24 min) | 203.6 | 246.0 | 134.1 |
| mirage24 (25 min) | 233.4 | 285.9 | 153.5 |

The frames alone, on inferno25, are 203.6 KB in version 1. Compact (positions and angles as differences, health, alive, team and weapon as runs) they are 114.5 KB. As a binary file of 16-bit differences, gzipped, they are 115.6 KB: no gain over the compact JSON.

### 9. Fewer reads (IX-025) and the total build time

**Events: one call is enough.** One `parseEvents` call with every event (round events, activity, the layers' events) and the player properties `user_id`, `X`, `Y`, `Z` returns 3,633 events on inferno25 in 410 to 470 ms. Today's call returns 1,847 events in 340 to 355 ms. Adding `item_def_idx` to those properties gives the attacker's held weapon for the hits (Q1).

**Ticks: one call is enough on every demo since 2024.** One `parseTicks` call covers:

- the frame properties plus `item_def_idx`, `team_rounds_total` and `inventory_as_ids`;
- at the frame ticks, the last tick and the `round_end` ticks, so the scores come out of the same rows;
- in struct-of-arrays form.

That removes today's scores read. Today's fill read is there for frame ticks the demo lacks. Since 2024 these are 0.1% of the frames (1 to 9 a game, never two in a row), and holding the previous frame for them is invisible.

The October 2023 demo lacks 733 of 3,910 frame ticks (18.7%), in runs of up to 11 frames, so it still needs the fill read. The rule can be: read the fill ticks only when more than 1% of the frames are missing.

**Grenades and the bomb drops cannot join those reads**: `parseGrenades` and `parseWeapons` are separate passes over the file, each costing at least one pass (0.1 s on the short demo, about 0.3 s on the large ones). Both run in a Node worker thread: the native module loads there.

**Build time** (in process unless stated):

| | inferno26 (3 min) | inferno25 (24 min) |
|---|---|---|
| Version 1 today | 441 to 455 ms: events 93, frames 157 to 162, fill 93 to 98, scores 94 | 2,085 to 2,181 ms: events 298 to 307, frames 1,222 to 1,273, fill 268 to 288, scores 263 to 280 |
| Version 1 today, command line, compiled with `node` | not measured | 2.78 to 2.88 s |
| Version 1 today, command line, `ts-node --transpile-only` (as dem-manager runs it) | not measured | 3.4 to 3.9 s |
| Version 2, every layer, reads in sequence | 479 to 571 ms: events 120, ticks 143, grenades 156, bomb drops 112 | 2,693 to 2,785 ms: events 472, ticks 738, players and scores 66, grenades 1,009 plus 54 to match, bomb drops 349 |
| Version 2, grenades and bomb drops in a worker thread | 309 to 327 ms | 1,892 to 1,990 ms |
| Version 2, command line, compiled with `node` | not measured | 2.97 to 3.08 s |
| Version 2 without grenades and bomb drops (sum of its steps) | about 270 ms | about 1.3 s |

mirage24 takes 2.66 to 2.91 s and cbble26 1.28 to 1.39 s for version 2 with every layer, in sequence.

**The browser's side** (Node 24, the same V8 engine as Chrome, on this PC):

| | inferno25 |
|---|---|
| Version 1 today: gunzip, then `JSON.parse` | 6.1 + 6.3 ms |
| Compact version 2 with every layer: gunzip, then `JSON.parse` | 2.7 + 4.5 ms |
| Version 2: expanding the differences and runs into typed arrays | 12 ms |

Expanding takes 4.7 ms on mirage24, and the whole of it is under 2 ms on the short demo. A phone is several times slower; not measured.

### 10. Surprises

- **`listGameEvents` is incomplete.** It lists neither `round_start` nor `round_end` in any of the 8 demos, but `parseEvents` returns them (14 each on cbble26). The addendum of [IX-003](IX-003-parser-feasibility.md) says the December 2026 demos have neither; that came from this list, and today's builder works because it reads `round_end` through `parseEvents`. Use `parseEvents(path, ["all"])` to see what a demo holds.
- **The October 2023 patch (13952)** differs in several ways:
  - HE and flash projectiles are a generic class;
  - it has no `smokegrenade_expired` and no `attackerinair`;
  - two bomb events have no player;
  - 18.7% of the frame ticks are missing;
  - grenade rows come at irregular steps.
- **The December 2026 patch (14201)** no longer records `player_jump`.
- **Bots**: Jaques (inferno26) and Blackwolf (rialto25) left during the match, after humans joined. No bot has an event or a grenade after the match start in any of these demos, so bot handling is not exercised here. Events can key players by `user_id`; grenade rows only name the thrower (name, Steam ID, `m_hThrower` handle).
- **A player who leaves and comes back** keeps the same user id: S.S.G. Tolkien on lake26 left at tick 9,330 and came back at 28,430, with 2,137 frames without a position in between.
- **Warmup**: grenades and events of the warmup are in every output and must be cut at the match start, as the frames already are.
- **Unreliable or missing signals**: `attackerblind` and `assistedflash` are never set; the abort events never come; fires end early when a smoke puts them out; smokes end with the round.

## Options

### The format

| Option | Largest replay with every layer | Pros | Cons |
|---|---|---|---|
| A. Version 1's shape, layers as arrays of objects | 246 KB, parse 14 ms | Least code, readable | 20% bigger than today; per-frame weapon arrays repeat the same value |
| B. Compact JSON: positions and angles as differences, slow values as runs, events as columns with tick differences, players as indexes, names in tables | 134 KB, parse and expand about 20 ms | A third smaller than today's file even with every layer; still JSON, so it is easy to inspect and debug | A decode step in the viewer; the builder writes differences and runs |
| C. Binary: typed arrays of 16-bit differences in a custom container | about the same as B (frames 115.6 against 114.5 KB) | Fastest to load into typed arrays | A custom writer and reader and a binary layout to version, for no gain in size |

### The reads

| Option | Largest demo | Data |
|---|---|---|
| Today's four reads plus grenades and weapons | about 3.6 s (estimated from the steps) | Everything |
| One events call, one ticks call (struct of arrays), grenades, bomb drops, in sequence | 2.7 s | Everything |
| The same with grenades and bomb drops in a worker thread | 1.9 s | Everything |
| The same without `parseWeapons`, the dropped bomb drawn at the dropper's position | 2.35 s | A dropped bomb shown 40 to 360 units off |

## Recommendation

### What each story can show, and how exactly

- **IX-033, the weapon above the name**: `item_def_idx` per frame, stored as runs, drawn as the icon of [IX-035](IX-035-weapon-icons.md). It is exact to the frame (125 ms), so a weapon switch shows at most one frame late.
- **IX-033, the moment of each shot**: the exact tick of every bullet from `fire_bullets`, with the weapon fired, drawn against the playback clock in ticks. Knife swings can come from `weapon_fire` if wanted.
- **IX-010, shots**: the direction from the shooter's exact eye position along the bullet's direction, recoil included. A hit ends at its victim (same tick, every time). A miss has no end point, so it gets a line of fixed length.
- **IX-010, hits**: exact tick, victim, damage, health after, hit group. The weapon is the attacker's held item, except for grenade and fire damage.
- **IX-010, kills**: exact tick, the victim's exact position, attacker, assister, kill feed weapon, headshot, wall bang, through smoke, no scope. Leave out `attackerblind` and `assistedflash`.
- **IX-011, grenades in flight**: every tick from the throw to the detonation, stored every 4th tick plus the last point. That is exact seen from above except at bounces (up to tens of units there). Storing the bounce points instead is a refinement for later.
- **IX-011, HE grenades and flashes**: exact tick and position of each burst, plus who was blinded, by whom, and for how long.
- **IX-011, smokes**: from the burst to `smokegrenade_expired` (22 s) or the round's end, as a circle of about 144 units around the exact centre. The radius is to be checked by eye.
- **IX-011, fires**: from `inferno_startburn` to `inferno_expire` (7 s for a molotov, 5.5 s for an incendiary, sooner when smoked), as a circle of about 150 to 180 units around the exact centre. Molotov or incendiary comes from the projectile.
- **IX-011, decoys**: optional, with exact times and position.
- **IX-012, the bomb**:
  - the carrier on every frame, from the inventory;
  - pickups and drops at their exact ticks;
  - a dropped bomb's exact resting spot, from `parseWeapons`, drawn moving from the dropper to that spot during its first second;
  - the plant, with its start, its abort (derived) and the site letter, the planted bomb at the planter's feet;
  - the defuse, with its start, its abort (derived), kit or not (a 5 s or 10 s bar);
  - the explosion.

### Format version 2

Option B: still gzip JSON, `format: 2`.

**Top level**:

- `demo`, `sampleEvery`, `firstTick`, `frameCount` and `rounds`, as in version 1.
- `items`: a table from item index to display name, the key [IX-035](IX-035-weapon-icons.md)'s icons map from.
- `weaponNames`: the kill feed names that the hits and kills refer to.

**Players**:

- `id`, `name`, `steamId`, `isBot`.
- `x`, `y`, `z` and `pitch` as whole-number differences from the previous known value, with null while the player is not in the game.
- `yaw` as differences wrapped into -180 to 180.
- `health`, `alive`, `team` and `weapon` (item index) as runs: `[frame, value, frame, value, ...]`.
- Iteration 4 adds `inventory`, armor, helmet, kit and money as runs.

**Events, one object of parallel arrays each**:

- `shots`: tick difference, player index, item, eye x and y, yaw.
- `hits`: tick difference, attacker, victim, damage, health after, hit group, weapon.
- `kills`: tick difference, attacker, victim, assister (-1 for none), weapon, flags (1 headshot, 2 wall bang, 4 no scope, 8 through smoke, 16 in the air), victim x and y.
- `grenades`: type, thrower, incendiary, throw tick, detonation tick, effect end tick (null means the round's end), x, y, z of the detonation or the fire, and the path as x, y, z differences every 4 ticks.
- `blinds`: tick, player, thrower, duration in tenths of a second.
- `bomb`: the events (kind, tick, player, x, y, z, site letter, kit, resting spot of a drop) and the carrier per frame as runs.

**Sizes**: 11 KB (3-minute game), 67 KB (17 minutes), 134 KB (24 minutes, 6 players), 154 KB (25 minutes, 7 players). A full 10-player game of 30 minutes should stay around 250 to 300 KB.

### Build

**Reads**:

1. One `parseEvents` with every event and the player properties `user_id`, `X`, `Y`, `Z`, `item_def_idx` (other property: `is_match_started`).
2. One `parseTicks` in struct-of-arrays form with the frame properties plus `item_def_idx`, `team_rounds_total` and `inventory_as_ids`, at the frame ticks, the last tick and the `round_end` ticks. The fill read stays only for demos missing more than 1% of their frame ticks (the 2023 patch).
3. `parseGrenades(path, ["m_bIsIncGrenade"], false)`: never without the `false`.
4. `parseWeapons(path, null, <each drop tick + 64>)`.

Reads 3 and 4 can go in a worker thread beside reads 1 and 2.

**Expected time on the largest demo**: 2.7 s in sequence, 1.9 s with the worker, against 2.1 s for today's smaller replay. If iteration 3 is split (the weapon and the shots first, as the iteration file allows), the first half needs only reads 1 and 2: about 1.3 s, faster than today. Raise `REPLAY_FORMAT_VERSION` to 2 and change `FORMAT.md` and the viewer's `replayInterfaces.ts` together.

## Open points

- **Smoke and fire shapes**: the data is in the demo (smoke voxels, fire cells) but demoparser2 0.42.3 does not return it. Options: ask upstream for `CInferno` fire positions and the full voxel array, or keep circles. The two radii (about 144 for smokes, 150 to 180 for fires) are to be checked by eye against a few rounds Marco knows.
- **Timings on the mini PC**: all times here are from the development PC; IX-016 measures the first view of a game there. The worker thread is to be confirmed inside the dem-manager container (Linux, Node 24).
- **Phones**: parse and expand time of a compact version 2 on a phone, once the viewer reads it.
- **Bots**: no bot fired, threw or died after the match start in these demos. Events key players by `user_id`, which covers bots; grenade rows name the thrower by name and Steam ID only, so check a demo with bots playing when one turns up.
- **Older demos**: the October 2023 patch needs the fill read, the grenade type from the detonation event, and smokes ended without `smokegrenade_expired`. How many such demos the NAS holds is not counted.
- **Knife skins and the taser**: only the default knives and no taser appear in these demos; [IX-035](IX-035-weapon-icons.md) has icons for all 23 knives and the taser.
- **Restarts in the middle of a match** (IX-027) were not looked at here.

## Sources

- demoparser2 0.42.3 as installed: `index.d.ts` (the functions and their arguments, among them `parseTicks`'s `structOfArrays`, `parseGrenades`'s third argument and `parseWeapons`) and `src/lib.rs` (the bindings), read on 2026-12-14.
- The 8 demos above, read on 2026-12-14 with the scripts listed in Method.
- Rates of fire of the weapons as the game publishes them (not re-checked here).
