# Replay format, version 2

What `cs2ReplayBuilder.ts` writes for one CS2 demo and the 2D viewer of the IxiGo UI reads: one JSON object, gzip-compressed. The TypeScript types are in `format.ts`, mirrored by the viewer's `replayInterfaces.ts`: change the three together, and raise `REPLAY_FORMAT_VERSION` when a reader of the old shape would misread the new one. A new field that an older viewer can ignore (a new layer) keeps the version; the viewer treats a missing layer as empty ([ADR-004](../../../tracking/decisions/ADR-004-replay-format-2.md)).

## Top level

| Field | Meaning |
|---|---|
| `format` | `2` |
| `demo` | `file` (the `.dem` name), `map` (from the demo's header: the file name can name another map), `patch` (the game's patch number, or null), `tickRate` (64) |
| `sampleEvery` | Ticks between two frames (8, so 8 frames a second) |
| `firstTick` | Tick of frame 0: the start of the match after the warmup (the last `round_start` before the match counts as started, as the stats parser finds it), or the demo's first event when there is no warmup |
| `frameCount` | Frames up to and including the demo's last event; frame `i` is at tick `firstTick + i * sampleEvery`. A demo does not hold every tick: when a frame's tick is missing, the frame holds the player's previous frame (dead if the player died in between); on demos missing more than 1% of the frame ticks (the October 2023 patch misses a fifth) it shows the newest tick before it instead, back to the previous frame. Frames after the demo's last recorded tick are null |
| `rounds` | One entry per round, see below |
| `players` | One entry per player who was on CT or T, see below. Events refer to a player by its index in this list |
| `shots` | Every bullet fired, see below |
| `hits` | Every damage a player took, see below |
| `kills` | Every death, see below |

Ticks are the server's own count: they do not start at zero. The events (`shots`, `hits`, `kills`) are those from `firstTick` to the last frame's tick, sorted by tick; nothing of the warmup is in them.

## Rounds

| Field | Meaning |
|---|---|
| `number` | 1 for the first round of the match |
| `startTick` | `round_start`: buy time and freeze time begin; `firstTick` for a round whose `round_start` the demo does not hold (the recording began during it) |
| `freezeEndTick` | `round_freeze_end`: players can move (null if missing) |
| `endTick` | `round_end`: the winner is decided |
| `officialEndTick` | `round_officially_ended`: the next round starts (null when the demo stops first) |
| `winner` | `"CT"`, `"T"` or null |
| `reason` | Usually `t_killed`, `ct_killed`, `bomb_exploded`, `bomb_defused` or `target_saved`; also `hostage_rescued`, `hostage_not_rescued`, other names the game gives (`t_surrender`, `draw`, ...) as they come, and `other_<number>` for a number older demos give that has no name here |
| `scoreCT`, `scoreT` | The score of the side playing CT and the side playing T right after this round (`team_rounds_total` at `endTick`). After the half the teams swap sides, so these follow the sides, not the teams |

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

## Not in version 2 yet

Grenades, smokes, fires, flashes and the bomb come as new fields in iteration 4 of the viewer; money and equipment for the panels later.
