# Replay format, version 2

What `cs2ReplayBuilder.ts` writes for one CS2 demo and the 2D viewer of the IxiGo UI reads: one JSON object, gzip-compressed. The TypeScript types are in `format.ts`, mirrored by the viewer's `replayInterfaces.ts`: change the three together, and raise `REPLAY_FORMAT_VERSION` when a reader of the old shape would misread the new one. A new field that an older viewer can ignore (a new layer) keeps the version; the viewer treats a missing layer as empty ([ADR-004](../../../tracking/decisions/ADR-004-replay-format-2.md)).

## Top level

| Field | Meaning |
|---|---|
| `format` | `2` |
| `demo` | `file` (the `.dem` name), `map` (from the demo's header: the file name can name another map), `patch` (the game's patch number, or null), `addons` (the header's `addons`, trimmed: the Workshop item the server loaded, such as `"3070563536"`, a map name for a few community maps, or null; not always the map's own item, since official maps were played with another item loaded; the viewer uses it to pick the radar and mesh of the right item when two items share a map name), `tickRate` (64) |
| `sampleEvery` | Ticks between two frames (8, so 8 frames a second) |
| `aimEvery` | Ticks between two looks of the players' `aimYaw` and `aimPitch` (2, so 32 a second) |
| `firstTick` | Tick of frame 0: the start of the match after the warmup (the last `round_start` before the match counts as started, as the stats parser finds it), or the demo's first event when there is no warmup |
| `frameCount` | Frames up to and including the demo's last event; frame `i` is at tick `firstTick + i * sampleEvery`. A demo does not hold every tick: when a frame's tick is missing, the frame holds the player's previous frame (dead if the player died in between); on demos missing more than 1% of the frame ticks (the October 2023 patch misses a fifth) it shows the newest tick before it instead, back to the previous frame. Frames after the demo's last recorded tick are null |
| `rounds` | One entry per round, see below |
| `players` | One entry per player who was on CT or T, see below. Events refer to a player by its index in this list |
| `grenadeSets` | The sets of grenades carried in the game, each a sorted list of item definition indexes (43 flash, 44 HE, 45 smoke, 46 molotov, 47 decoy, 48 incendiary; two flashes are listed twice): a player's `grenades` names one of them |
| `shots` | Every bullet fired, see below |
| `hits` | Every damage a player took, see below |
| `kills` | Every death, see below |
| `grenades` | Every grenade thrown, see below |
| `blinds` | Every player blinded by a flash, see below |
| `bombCarrier` | One entry per frame: the index into `players` of the living player carrying the bomb, or null (dropped, planted, no bomb). A frame the demo lacks keeps the frame before |
| `bombEvents` | The bomb's events, see below |

Ticks are the server's own count: they do not start at zero. The events (`shots`, `hits`, `kills`, `blinds`, `bombEvents`) are those from `firstTick` to the last frame's tick, sorted by tick, and `grenades` those thrown in that span, sorted by throw; nothing of the warmup is in them. These last four fields came after the first release of version 2: a viewer treats a missing one as empty, and a missing `demo.addons` (added later still) as null. So did what the players' panels need (`grenadeSets`, the rounds' `timeLimits` and the players' tracks from `bullets` to `assists`): a viewer shows a panel without the parts a replay lacks. And what a player's own view needs (`aimEvery`, `aimYaw`, `aimPitch`, `crouch`, `fov`, IX-131): without them a viewer takes the frames' `yaw` and `pitch`, standing and without a scope.

## Rounds

| Field | Meaning |
|---|---|
| `number` | 1 for the first round of the match |
| `startTick` | `round_start`: buy time and freeze time begin; `firstTick` for a round whose `round_start` the demo does not hold (the recording began during it) |
| `freezeEndTick` | `round_freeze_end`: players can move. Where the demo lacks the event (one round of our games), the first frame the game rules say is out of the freeze time; null when they do not say either |
| `endTick` | `round_end`: the winner is decided |
| `officialEndTick` | `round_officially_ended`: the next round starts (null when the demo stops first) |
| `winner` | `"CT"`, `"T"` or null |
| `reason` | Usually `t_killed`, `ct_killed`, `bomb_exploded`, `bomb_defused` or `target_saved`; also `hostage_rescued`, `hostage_not_rescued`, other names the game gives (`t_surrender`, `draw`, ...) as they come, and `other_<number>` for a number older demos give that has no name here |
| `scoreCT`, `scoreT` | The score of the side playing CT and the side playing T right after this round (`team_rounds_total` at `endTick`). After the half the teams swap sides, so these follow the sides, not the teams |
| `timeLimits` | How long the round may last after its freeze time, as `{ tick, seconds }`: the first from the round's start (115 on our server), then one for each change until its end (a hostage taken adds 60 seconds). Empty when the demo does not say |

## Players

Each value is an array with one entry per frame, null while the player is not in the game (not connected yet, gone): then every value of that frame is null. A player who has just joined can have a position while not on a side yet (`team` 0).

| Field | Meaning |
|---|---|
| `id` | The demo's user id: unique within the demo, bots included |
| `name`, `steamId`, `isBot` | Bots all have Steam ID `0` |
| `x`, `y`, `z` | World position, whole units |
| `yaw` | Where the player looks, degrees: 0 along +X, 90 along +Y |
| `pitch` | Vertical aim, degrees, positive looking down |
| `health` | 0 to 100 |
| `alive` | 1 alive, 0 dead |
| `team` | 2 T, 3 CT, other numbers for spectators or no team |
| `weapon` | The weapon in hand: the game's item definition index (7 AK-47, 61 USP-S, 42 and 59 the default knives, 43 to 48 the grenades, 49 C4; the viewer's `public/weapons/weapons.json` maps it to an icon). Null while dead |
| `bullets` | The bullets left in the magazine of the gun in hand; null for a knife, a grenade, the C4 or the Zeus, and while dead. The reserve is not in the replay: a demo says 0 until the weapon's first reload, and since 2026 counts magazines instead of bullets (IX-099) |
| `grenades` | The grenades carried, as an index into `grenadeSets`; null while dead |
| `armor` | 0 to 100 |
| `helmet`, `kit` | 1 with a helmet or a defuse kit, 0 without |
| `money` | Dollars |
| `kills`, `deaths`, `assists` | So far in the match, as the game counts them: they can differ by one from the list of `kills`, since a demo can lack a death's event |
| `crouch` | How far down the player crouches, in tenths: 0 standing (the eyes 64 units over `z`), 10 all the way (46); null while dead |
| `fov` | The angle seen through a scope, in degrees (45 the AUG and the SG 553, 40 and 10 the AWP); null without one, when it is 90, and while dead. Like the game's own numbers they are for a picture of 4 to 3: a wider one shows more at its sides |

Two lists of a player have their own step, one entry every `aimEvery` ticks from `firstTick` to the last frame's tick, since 8 looks a second lose a flick (up to 35 degrees between two of them; at 32 the worst hundredth is one degree off):

| Field | Meaning |
|---|---|
| `aimYaw`, `aimPitch` | Where the player looks, in tenths of a degree, each entry as its difference from the one before (the first from 0), which packs to a fifth of the plain numbers. Yaw goes the short way round, so its sum can leave -180 to 180. An entry is 0 while the player looks the same way, is not in the game, or the demo lacks the tick |

## Shots

One entry per bullet of a firearm (`fire_bullets`): a shotgun shell counts once, and knife swings and grenade throws are not shots. Automatic weapons fire every 4 to 7 ticks, more often than the frames come, so the viewer draws shots against the clock in ticks.

| Field | Meaning |
|---|---|
| `tick` | The tick the bullet was fired |
| `player` | Index into `players` |
| `item` | Item definition index of the weapon fired (null if the demo does not say) |
| `yaw`, `pitch` | The bullet's direction, recoil included, degrees to one decimal, in the same convention as the players' `yaw` and `pitch` (yaw within -180 to 180). A shot the demo gives without a direction is left out. It differs from where the player looks by the recoil: a median of 0.1 to 0.7 degrees sideways and 0.6 to 2.3 up and down |

## Hits

One entry per damage a player took (`player_hurt`). A hit by a bullet falls on the same tick as one of the attacker's shots, so the viewer can draw that shot from the shooter to the victim.

| Field | Meaning |
|---|---|
| `tick` | |
| `attacker` | Index into `players`; null when the game names no attacker (a fall, the bomb) or the attacker is not in the replay |
| `victim` | Index into `players` |
| `damage` | Health taken |
| `health` | The victim's health after the hit |
| `hitgroup` | `head`, `neck`, `chest`, `stomach`, `left_arm`, `right_arm`, `left_leg`, `right_leg`, or `generic` (grenades, fire, falls, the bomb) |
| `weapon` | The weapon as the event names it: the base weapon for guns (`hkp2000` for a USP-S, `m4a1` for an M4A1-S, `deagle` for an R8), `knife`, `hegrenade`, `inferno`, ...; empty for the bomb and a fall |
| `item` | For a bullet, the attacker's item definition index at that tick, which names the real weapon; null for grenades, fire, the bomb, the world and knives |

## Kills

One entry per death (`player_death`).

| Field | Meaning |
|---|---|
| `tick` | |
| `attacker` | Index into `players`. A fall or a suicide (`weapon` `world`) has the victim as attacker; null when the game names no attacker or the attacker is not in the replay |
| `victim` | Index into `players` |
| `assister` | Index into `players`, or null |
| `weapon` | The kill feed's name: `ak47`, `usp_silencer`, `knife_t`, `hegrenade`, `inferno`, `planted_c4`, `world`, ... |
| `headshot`, `noscope` | As the kill feed shows them |
| `wallbang` | The bullet went through a wall |
| `throughSmoke` | The bullet went through a smoke |
| `inAir` | The attacker was in the air; null on demos that do not record it (October 2023) |
| `x`, `y`, `z` | Where the victim died, whole units (null if the demo does not say) |

The game's `attackerblind` and `assistedflash` flags are left out: they were never set in our demos, not even when a blinded player killed.

## Grenades

One entry per grenade thrown (read with `parseGrenades`, projectiles only, matched to their burst and end events by entity id; an end event more than 25 s after a smoke's burst, 10 s after a fire's or 20 s after a decoy's belongs to a later grenade that reused the id). One exception: on demos of the October 2023 patch an HE and a flash share one projectile class, and only their burst tells them apart, so one that never went off is left out.

| Field | Meaning |
|---|---|
| `type` | `he`, `flash`, `smoke`, `molotov`, `incendiary` (a molotov and an incendiary share one projectile class; `m_bIsIncGrenade` tells them apart), `decoy` |
| `thrower` | Index into `players`, or null |
| `throwTick` | The first tick of its flight |
| `landTick` | The tick of the path's last point: the burst (a flash: its last position, one tick before it goes off; a molotov: the bottle breaking, one tick before its fire starts), or the end of the flight when it never burst. An HE's burst can lie up to about 25 units from that point (the game places the explosion off the projectile) |
| `detonateTick` | When it burst: an HE or flash going off, a smoke starting, a fire starting to burn (`inferno_startburn`), a decoy starting; null if it never did (the round ended first) |
| `endTick` | When its effect ended: a smoke expiring (22.1 s), a fire going out (7 s for a molotov, 5.5 s for an incendiary, sooner when a smoke puts it out), a decoy ending; equal to `detonateTick` for an HE or flash; null when the round ended first (end it at the round's end) |
| `x`, `y`, `z` | Where it burst (a fire: where it started burning, on the ground under the broken bottle), whole units; null if it never burst |
| `path` | The flight as `x, y, z, x, y, z, ...`, whole units: the point at `throwTick + 4 * i` for each `i` while that tick is before `landTick`, then the last point at `landTick` (the newest position at or before each tick, so a demo lacking ticks still gives regular steps) |

A smoke's or a fire's shape is not in the replay: the viewer spreads it over the map's navigation mesh from the burst point (ADR-005).

## Blinds

| Field | Meaning |
|---|---|
| `tick` | When the flash went off |
| `player` | Index into `players`: who was blinded |
| `thrower` | Index into `players`, or null; throwers often blind themselves |
| `duration` | How long, in seconds, to a hundredth |

## Bomb events

| Field | Meaning |
|---|---|
| `kind` | `pickup`, `drop`, `plant_start`, `plant`, `defuse_start`, `defuse`, `explode`. The game records no abort: a `plant_start` or `defuse_start` without its `plant` or `defuse` before the next start or the round's end is one, and `stopTick` says when it stopped |
| `tick` | |
| `player` | Index into `players`, or null when the game names nobody (some drops and pickups at a round's start) |
| `x`, `y`, `z` | Where the player stood; for a `drop`, where the bomb landed (read with `parseWeapons` every 16 ticks from 16 to 192 ticks after the drop but before the next pickup, the latest read that finds the bomb; the dropper's position when none does); for an `explode`, where the bomb was planted. Whole units |
| `fromX`, `fromY`, `fromZ` | `drop` only: where the dropper stood (null when the game names no dropper) |
| `site` | `plant_start` and `plant` only: `"A"` or `"B"` from the planter's place name, or null |
| `kit` | `defuse_start` only: true when the defuser has a kit (5 s instead of 10 s) |
| `stopTick` | `plant_start` and `defuse_start` that stopped short only: the first frame tick where the defuser is no longer defusing (`is_defusing`), the planter no longer holds the C4 or has moved more than 16 units, or either died. Absent when the plant or defuse ended, or when the demo does not show the stop (then it stopped at the latest when its time ran out) |

A plant takes 3.125 s after its `plant_start`; the bomb explodes 41 s after the `plant` unless defused (every explosion of our demos came 41.000 s after its `bomb_planted`: the game's 40 s timer starts a second after that event).

