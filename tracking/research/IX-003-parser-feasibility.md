# IX-003 What the CS2 parser gives for a replay

## Question

Can the parser we already use, `@laihoe/demoparser2` 0.41.3 (the one behind `parsers/DemoParserCS2/cs2DemoParser.ts`), give everything a 2D replay needs, fast enough and small enough to serve to a browser?

## Short answer

Yes. One pass over the sample demo took about 2 seconds in all and gave per tick positions, view direction, health, armor, weapons, money and team for every player, every event the viewer needs, and the flight path of every grenade. Sampled at 8 frames a second the data compressed to 0.6 MB with gzip, before any effort on a compact format.

## Findings

Measured on 2026-12-13 on the development PC with `docker/test/auto-20250908-1923-gd_rialto-Counter-Strike_2.dem` (38 MB, a short demo: about 3.7 minutes of play, 8 players). Spike script: `spike.js` in the session scratchpad, not kept.

**Per player, at any tick** (`parseTicks`): `X`, `Y`, `Z`, `yaw`, `health`, `armor_value`, `has_helmet`, `has_defuser`, `is_alive`, `team_num`, `active_weapon_name`, `inventory` (weapon and grenade names), `balance` (money), `flash_duration`, `name`, `steamid`, plus `is_bomb_planted` and `total_rounds_played`. 113,000 rows for every tick (737 ms); 14,124 rows for one tick in eight (428 ms).

**Events** (`parseEvents`, 114 ms): `weapon_fire`, `player_hurt`, `player_death` (attacker, victim and assister with positions, weapon, headshot, wallbang, through smoke, blind, distance), `smokegrenade_detonate` and `_expired`, `inferno_startburn` and `_expire` (molotov and incendiary fire), `hegrenade_detonate`, `flashbang_detonate`, `player_blind`, `bomb_pickup`, `bomb_dropped`, `bomb_beginplant`, `bomb_planted`, `bomb_begindefuse`, `bomb_defused`, `round_freeze_end`, `round_officially_ended`, `cs_win_panel_match`, and more: `player_footstep`, `player_jump`, `weapon_reload`, `weapon_zoom`, `item_pickup`, `player_spawn`, `player_team`. `round_end` and `round_start` were not in this demo's list; the rounds come from `round_freeze_end` and `round_officially_ended`, and `total_rounds_played`.

**Grenades** (`parseGrenades`, 705 ms): one row per tick per grenade in flight (89,715 rows), with type (`CFlashbang`, `CSmokeGrenade`, ...), thrower and position, so the full trajectory can be drawn.

**Header** (`parseHeader`, instant): `map_name`, `server_name`, `patch_version`, `addons`. The sample's file is named `gd_rialto` but its header says `de_inferno`: the map must come from the header, not from the file name.

**Size**: everything above as plain JSON was 18.9 MB, 0.6 MB gzipped. A full map of 10 players for 15 minutes is about four times this demo; with a columnar format (one array per value, positions rounded to whole units) it should stay around 1 MB.

**Ticks**: tick numbers are the server's, not counted from the demo's start (this one runs from about 540,000 to 581,616). The demos are 64 ticks a second.

## Recommendation

Build the replay on the server with the same library, in a new script beside `cs2DemoParser.ts`, sampled at 8 frames a second (the viewer interpolates between frames, so movement stays smooth at any speed) with events at their exact tick. The parse is short enough to run on the first request and cache the result. To confirm on a full-length demo from the NAS in the first iteration.

## Open points

- Time and size on a full map with 10 players, and on the longest demo we have.
- The shape of a fire: `inferno_startburn` gives the centre; the spread of the flames needs the inferno entity's fire positions, or an approximate circle.
- Whether old CS2 demos (October 2023) still parse with 0.41.3.

## Addendum 2026-12-13: full-length demos and parser versions

Measured on three more demos copied from the NAS (read only): `auto-20231001-1509-de_inferno` (October 2023, game patch 13952), `auto-20261207-1933-de_inferno` and `auto-20261207-1937-de_cbble` (December 2026, patch 14201).

- **demoparser2 0.41.3 cannot read the December 2026 demos**: every call (`parseEvents`, `parseTicks`, with or without extra properties) fails with `EntityNotFound`. The live dem-manager logs show the same failure on 4 of the 5 demos of 2026-12-07 (IX-008). **0.42.3** (published 2026-11-14) reads all of them, and the October 2023 demo too.
- With 0.42.3 the stats parser's output on the October 2023 demo and the sample is identical byte for byte to 0.41.3's.
- The 18.8-minute de_cbble game (a 2v2, 14 rounds, 41 kills, 861 shots, 42 grenades): the whole replay read in about 5 seconds, of which about 2.7 s for the grenade paths; 1.8 MB as compact JSON, **0.15 MB gzipped**. A 5v5 should stay well under 1 MB.
- Rounds: the October 2023 demo has `round_start` and `round_end` (with `winner` and `reason`); the December 2026 ones have neither, only `round_freeze_end` and `round_officially_ended`, so the builder must work from those, with the winner from the score or the team that survives.
- Bots all have Steam ID 0, so players are keyed by their slot, not their Steam ID.

## Addendum 2026-12-14: round events

The addendum above is wrong about `round_start` and `round_end`: [IX-034](IX-034-map-events.md) found that `listGameEvents` leaves both out of its list on every demo, while `parseEvents` returns them, the December 2026 demos included (14 of each on the de_cbble game). The replay builder of iteration 2 reads `round_end` through `parseEvents` and was never affected. To see what a demo holds, use `parseEvents(path, ["all"])`.
