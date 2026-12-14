# Replay format, version 1

What `cs2ReplayBuilder.ts` writes for one CS2 demo and the 2D viewer of the IxiGo UI reads: one JSON object, gzip-compressed. The TypeScript types are in `format.ts`; change both together, and raise `REPLAY_FORMAT_VERSION` when a reader of the old shape would misread the new one.

## Top level

| Field | Meaning |
|---|---|
| `format` | `1` |
| `demo` | `file` (the `.dem` name), `map` (from the demo's header: the file name can name another map), `patch` (the game's patch number, or null), `tickRate` (64) |
| `sampleEvery` | Ticks between two frames (8, so 8 frames a second) |
| `firstTick` | Tick of frame 0: the start of the match after the warmup (the last `round_start` before the match counts as started, as the stats parser finds it), or the demo's first event when there is no warmup |
| `frameCount` | Frames up to and including the demo's last event; frame `i` is at tick `firstTick + i * sampleEvery`. A demo does not hold every tick: when a frame's tick is missing, the frame shows the newest tick before it, back to the previous frame |
| `rounds` | One entry per round, see below |
| `players` | One entry per player who was on CT or T, see below |

Ticks are the server's own count: they do not start at zero.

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

## Not in version 1

Shots, kills, grenades, smokes, fires, the bomb, money and equipment come in later versions (iterations 3 and 4 of the viewer).
