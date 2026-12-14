# Iteration 3: milestone 2, the weapon in hand, the shots, the hits and the kills

**Status:** Code · **Started:** 2026-12-14 (plan approved by Marco the same day)

## Goal

On the map of iteration 2:

- the weapon each player holds, as a small icon above the name;
- the moment of each shot, with the icon and a flash at the gun (Marco's wish of 2026-12-14);
- the line of each bullet, the hits and the kills.

To carry them, the replay moves to format version 2, built with fewer reads of the demo. Everything runs locally; nothing is merged or deployed.

## Scope

Agreed with Marco (decision 1 below):

| ID | Type | Title |
|---|---|---|
| IX-033 | Story | The weapon each player holds above the name, and the moment of each shot |
| IX-010 | Story | The shots (where and in which direction), the hits and the kills |
| IX-025 | Task | Fewer reads of the demo per build, a more compact format before adding layers (review of iteration 2) |
| IX-026 | Task | Tests for the replay builder and the page's answers (review of iteration 2) |
| IX-027 | Task | A restart in the middle of a match (review of iteration 2) |

Moved to iteration 4: the grenades, smokes, fires and flashes (IX-011) and the bomb (IX-012).

## Research

- [IX-034](../research/IX-034-map-events.md): what demoparser2 0.42.3 gives for the layers, how exact, and what they add to size and build time. Every layer is in the data. The only exception is the shape of smokes and fires, which the library does not return.
- [IX-035](../research/IX-035-weapon-icons.md): the game ships a vector icon for every weapon, and the demo's item index leads to it with no hand-made table.

## Decisions

Agreed with Marco on 2026-12-14: 1, 3 and 4 as proposed; for 2 he answered that space is not a problem, so the simpler shape was chosen.


1. **Split the four stories over two iterations.** This iteration: the new format, the weapon in hand, the shots, the hits and the kills. Iteration 4: grenades, smokes, fires, flashes and the bomb. The later iterations move one step: the panels to 5, every radar to 6, merge and deploy to 7. Why:
   - The format change alone touches the builder and the viewer from end to end, and it should be proved before new layers sit on it.
   - The grenades and the bomb need a third and a fourth read of the demo and their own drawing, plus two choices of their own (see 5).
   - The other way, all four stories in this iteration, is possible but would make it the largest so far.
2. **Replay format version 2** ([ADR-004](../decisions/ADR-004-replay-format-2.md), accepted):
   - **Shape:** version 1's shape. The weapon is one more per-frame array, and the shots, hits and kills are arrays of objects.
   - **Why not the compact shape:** it would have cut the size by a third, but space is not a problem (Marco), and it would have needed an encoding and a decoding step.
   - **Build:** two reads of the demo instead of three or four, about 1.3 s in process on the largest demo instead of 2.1 s.
   - **Size:** about 20% bigger than today with every layer of iterations 3 and 4.
3. **Weapon icons from the game's own files** ([IX-035](../research/IX-035-weapon-icons.md)):
   - The HUD's white silhouettes go into one `public/weapons/weapons.json`, extracted by a script next to the radar one and drawn as vectors, so they stay sharp on the iPhone.
   - They are in the same position as the radars under [ADR-002](../decisions/ADR-002-map-pictures.md), so an addendum there records it.
4. **How the shots look**, a first proposal to tune with you in the Test phase:
   - **The shot itself:** a short yellow flash at the end of the facing line, and the weapon icon turns yellow.
   - **The bullet:** a thin line from the shooter in the bullet's direction, recoil included. It ends at the player it hit, or after a fixed length when it missed (the demo does not record where a missed bullet lands).
   - **A hit:** a red ring on the hit player.
   - **A kill:** a line from the killer to the victim for about a second, and a white ring around the victim's X for a headshot.
   - **Timing:** each mark lasts long enough to be seen at 8x, and a spray stays lit. Knife swings and grenade throws do not flash.
5. **For iteration 4, no need to decide now:**
   - Smokes and fires can only be circles, because their real shapes are in the demo but the library does not return them.
   - A dropped bomb's exact spot costs one more read of the demo (0.35 s on the largest), or it can be drawn at the dropper's feet, 40 to 360 units off.

## Acceptance criteria

**IX-033, the weapon in hand and the moment of each shot:**

1. Above each living player's name, a small white icon of the weapon they hold (guns, knives, grenades, C4, the zeus). It changes when they switch weapons, at most an eighth of a second late; a dead player has none.
2. Each bullet fired shows as a short flash at the player's gun, and the icon turns yellow for that moment. In a spray the flash stays lit from the first bullet to the last, at every speed from 0.5x to 8x.
3. Paused, a shot of the last eighth of a second before the paused moment shows its flash, so stepping through a round shows them; knife swings and grenade throws never flash.
4. The icons are sharp and readable on the PC and on the iPhone, on pale and dark parts of the radar and on the walked area, and never cover another player's dot.
5. A weapon the viewer does not know (after a future game update) shows no icon and no error, and the replay works if the icons fail to load.

**IX-010, the shots, the hits and the kills:**

1. Each bullet draws a thin line from the shooter in the bullet's direction for the moment of the shot. A bullet that hits ends at the player it hit; one that missed has a fixed length.
2. A hit shows a red ring on the hit player at that moment.
3. A kill shows a line from the killer to the victim for about a second of the round (longer at 4x and 8x so it is still seen), and a headshot puts a white ring around the victim's X. Deaths by grenade, fire, a fall or the bomb show no line.
4. Every mark appears at the right moment at any speed, while dragging the timeline and after jumping to a round, and never one from another round or from before the jump.
5. During the busiest round of the largest demo, playback at 8x stays smooth in Chrome on the PC.

## Tasks

In pick-up order. Each has a `Done when` list the evaluator grades. The last column says whether the evaluator runs on it and why. Following the retrospective of iteration 2, the builder's new format is evaluated on its own before the new layers, so each run is shorter.

| # | Task | Evaluator |
|---|---|---|
| 01 | A restart in the middle of a match (IX-027, measurement) | No: the measurement is the check |
| 02 | Replay builder, format 2 (parser; IX-025, IX-026) | Yes: output against version 1 and the demos' events, on eight demos. Evaluated on its own, before the layers on the page |
| 03 | Weapon icons (tool and file) | No: checked through the page in 05 and 06 |
| 04 | The page reads format 2 (React; IX-025, IX-026) | Checked with 06: the frames keep version 1's shape, so the page barely changes |
| 05 | The weapon above the name and the moment of each shot (IX-033) | Checked with 06 |
| 06 | Shots, hits and kills on the map (IX-010) | Yes: both stories' criteria end to end, on the PC and at phone size |
| 07 | Docs | No: docs only |
| 08 | Code review and Marco's checklist | No: the review is the check |

### 01 · A restart in the middle of a match (IX-027, measurement)

**Scope.** On the eight CS2 demos of the local stack (`C:\Users\marco\ixigo-local\demfiles\`), look for a restart after the match start: a `begin_new_match` or a second `round_announce_match_start` after the first round, or `is_match_started` turning false and true again. Use `parseEvents(path, ["all"])`: `listGameEvents` is incomplete (IX-034). If one has a restart, see whether today's match start rule shows the rounds before it. Today's rule is the last `round_start` before the match counts as started.

**Done when.**
- The answer, with the demo, the ticks and the events seen, is in this file's phase log.
- If a local demo has a restart: the rule the builder must follow is written in task 02's scope, with a check in its `Done when`.
- If none has one: IX-027 goes back to the backlog with no iteration and a note that it waits for a demo with a restart.

### 02 · Replay builder, format 2 (parser)

**Scope.** In `parsers/DemoParserCS2`:

- **Files:** `replay/*.ts`, `cs2ReplayBuilder.ts`, `checkReplays.ts` (also prints the counts of shots, hits and kills) and `replay/FORMAT.md` (rewritten for version 2, as [ADR-004](../decisions/ADR-004-replay-format-2.md) decides).
- **Reference first:** before changing the code, build the version 1 replays of the eight local demos with today's builder and keep them in the scratchpad. They are the reference for this task and task 04.
- **First read:** one `parseEvents` call with:
  - the round events read today;
  - `fire_bullets`, `player_hurt` and `player_death`;
  - the player properties `user_id`, `X`, `Y`, `Z` and `item_def_idx`, plus `is_match_started` as the other property.
- **Second read:** one `parseTicks` call with `structOfArrays`:
  - the frame properties of version 1 plus `item_def_idx` and `team_rounds_total`;
  - at the frame ticks, the last tick and the `round_end` ticks.
- **Missing ticks:** the read of ticks a demo lacks stays only when more than 1% of the frame ticks are missing (the October 2023 demo). Otherwise the previous frame is held.
- **Players:** as in version 1 (keyed by slot, one array per value with one entry per frame), plus `weapon`: the item definition index of the held weapon, null while dead or out of the game. Events find their player by `user_id`, which bots have too.
- **Events:** everything before the match start is cut, as the frames are. Stored as arrays of objects, players as their index in `players`:
  - `shots`, from `fire_bullets` (one per bullet of a firearm): tick, player, item index, the bullet's yaw and pitch;
  - `hits`, from `player_hurt`: tick, attacker or none, victim, damage, health after, hit group, and the weapon (for a bullet, the attacker's held item at that tick, because the event names only the base weapon);
  - `kills`, from `player_death`: tick, attacker or none, victim, assister or none, the weapon by its kill feed name, the flags headshot, wall bang, no scope, through smoke and in the air, and the victim's position. `attackerblind` and `assistedflash` are left out: never set in our demos.
- **Tests (IX-026):** a test runner in this folder, Node's own `node --test` if the code allows, so no new dependency. On small made-up inputs it covers:
  - the match start: with no warmup, with a restart during the warmup, and with a restart after three rounds (task 01: the replay starts at the restart);
  - `buildRounds`: a round without `round_start`;
  - the frame arithmetic and the fill rule;
  - a renamed player, and a player who never had a team;
  - matching events to players, and the weapon of a hit.
- **Unchanged:** exit codes and messages, as in version 1.

**Done when.**
- On the eight local demos it writes format 2 with no error, each file under 1 MB. On the largest demo it is no slower than version 1 when run from the command line as dem-manager runs it (3.4 to 3.9 s today).
- Every player's `x`, `y`, `z`, `yaw`, `pitch`, `health`, `alive` and `team` equal the version 1 reference on every frame, except frames the demo lacks, which hold the previous frame. The rounds and the scores are equal too.
- Every living player has a weapon on every frame and no dead player has one.
- The de_inferno game of 2025-11-03, restarted after three rounds, starts at the restart (tick 562138), as in version 1 and in the stats.
- The events after the match start match the demo, each on the right player:
  - the shots match `fire_bullets`;
  - the hits match `player_hurt`;
  - the kills match `player_death`, with the flags as the event gives them.
- One command runs the tests, and they pass. `npx tsc --noEmit` passes, and the stats parser's output on the sample demos is unchanged.

### 03 · Weapon icons (tool and file)

**Scope.**
- **Script:** `tools/weapons/extract-weapons.js` with its `README.md`, beside `tools/radars/`. It runs Source 2 Viewer's command-line tool on the game's `pak01_dir.vpk` (`panorama/images/icons/equipment/` and `scripts/items/items_game.txt`) and writes `services/IxigoUi/src/reactapp/public/weapons/weapons.json`, which holds:
  - the item definition index → icon name table;
  - for each icon, its size and its path data.
- **Static folder:** `/weapons/` goes into the UI static folder's `.gitignore`, as `/radars/` did.
- **Licence:** an addendum to [ADR-002](../decisions/ADR-002-map-pictures.md) records that the icons come from the game's files like the radars.
- **Where it starts from:** the prototype is in `C:\Users\marco\AppData\Local\Temp\claude\s\527174921483\scratchpad\ix035\extract-weapons.js`.

**Done when.**
- One command rebuilds `weapons.json` from the game installed on this PC.
- Every item index held, fired or used for a kill in the eight local demos has an icon, and so do all 66 weapons the game defines.
- The file is under 500 KB.
- The ADR-002 addendum and the script's README are written.

### 04 · The page reads format 2 (React)

**Scope.**
- **Types:** `src/services/dem-manager/replayInterfaces.ts` gets the version 2 types, and `REPLAY_FORMAT_VERSION` becomes 2.
- **Frames:** they keep version 1's shape, so the drawing does not change. `ReplayIndex` gains the weapon at a moment.
- **Events:** sorted by tick, with a quick way to find the ones inside a window of ticks (a binary search).
- **Jest tests (IX-026):**
  - the events in a window of ticks, on a made-up replay;
  - `fetchReplay`'s answers (202, 200 gzip, 200 not gzip, 404, the 422 codes, 503, and a format it does not know);
  - the clock label, moved into a pure function.

**Done when.**
- Every acceptance criterion of iteration 2 (IX-009) still passes on the local stack.
- Fetching, decompressing and reading the replay of the largest local demo takes under 100 ms in Chrome on the PC (measured).
- `npm run build` passes with no ESLint warning, and the Jest tests pass, the new ones included.

### 05 · The weapon above the name and the moment of each shot (IX-033)

**Scope.**
- **Loading:** a `useGetWeapons` hook loads `public/weapons/weapons.json` once, as the radars are loaded.
- **The icon:** in `canvas/drawPlayers.ts`'s name pass, the icon sits above the name:
  - in a box `clamp(16, 3.5 × dot radius, 32)` CSS px wide and 0.4 of that high;
  - drawn with a dark outline, then filled white;
  - each `Path2D` built on first use (Jest's jsdom has none).
- **The shot:** a short yellow flash at the end of the facing line, pointing where the bullet went, and the icon in yellow.
- **The shot window:** a shot shows from its tick until the larger of 8 ticks (an eighth of a second of the game) and 120 ms of real time at the current speed.
- **What makes no flash:** shots come from `fire_bullets` only, so knife swings and grenade throws never flash.
- **When there is no icon:**
  - for an unknown item index, or a dead player;
  - and the players are drawn as today if `weapons.json` fails to load.

**Done when.** Graded together with task 06:
- On de_inferno, each living player's icon matches the demo's held weapon at ten or more moments, weapon switches included, at most one frame late; dead players have none.
- Paused 1 to 7 ticks after a shot, the shooter's flash and yellow icon show; paused more than 8 ticks after the player's last shot, they do not.
- At 1x and at 8x, during a spray the flash stays visible from the first bullet to the last.
- No flash at the ticks of knife swings or grenade throws (`weapon_fire` events with a knife or a grenade).
- The icons are sharp at device pixel ratio 1 and 3, readable on pale and dark parts of the radar, and every dot is drawn over the names and icons.

### 06 · Shots, hits and kills on the map (IX-010)

**Scope.**
- **Where:** a new `canvas/drawEvents.ts`, drawn on the players layer under the dots.
- **The bullet:** a thin line from the shooter's position (interpolated, as the dots are) along the bullet's yaw, in the shot window of task 05.
  - It ends at the victim's dot when a hit of that shooter has the same tick. The demo pairs them every time (IX-034).
  - Otherwise it has a fixed length of about 1,000 units, to tune with Marco.
- **A hit:** a red ring on the victim's dot in the shot window.
- **A kill:** a line from the killer to the victim's death spot, shown for the larger of 64 ticks (a second of the game) and 500 ms of real time at the current speed.
  - A headshot adds a white ring around the X.
  - Deaths without a shooter (grenade, fire, fall, bomb, `world`) show no line.
- **Rounds:** nothing is drawn from outside the round being shown.

**Done when.**
- At ten or more shots of a de_inferno demo, the line starts at the shooter's dot and points along the demo's bullet direction (within 3 degrees). A shot that hits ends on the victim's dot (within a few px).
- At the tick of a hit, the red ring shows on the victim. At a kill, the killer to victim line shows, with the ring for a headshot. A death by grenade, fire or a fall shows no line.
- After jumping to a round, while dragging the timeline, and paused, only the marks of the moment shown are drawn, never one from another round or from before the jump.
- During the busiest round of the largest local demo, playback at 8x keeps at least 50 frames a second in Chrome on the PC (measured).
- The acceptance criteria of IX-033 and IX-010 pass end to end in Chrome on the PC and at 390 by 844 (a phone, emulated), and iteration 2's criteria still pass.

### 07 · Docs

**Scope.**
- **The root `CLAUDE.md`:**
  - format 2 and its two reads;
  - the weapon icons file;
  - a new recurring change: extract the weapon icons again after a CS2 update that adds a weapon.
- **`FORMAT.md`:** written in task 02.
- **The rest:** `docs/roadmap.md`, the glossary, the board and the backlog, including the iterations renumbered by decision 1.

**Done when.** A fresh session can find from `CLAUDE.md` what format 2 holds, how it is built, and how to refresh the weapon icons.

### 08 · Code review and Marco's checklist

A fresh agent reviews the structure of the change, reading only. Its findings go in this file and become fixes or backlog tasks. Then Marco tests with the checklist below.

## Test checklist (Marco, in the browser, on the local stack)

A first draft, completed before the Test phase. Start as in iteration 2: `.\local-stack.ps1 up` in `docker\local`, then `http://localhost:8086/ixigoui/demfiles`.

1. **First opening** of the de_inferno game of 2026-12-07 19:33: ready at least as fast as before.
2. **The weapons:** do the icons match what people held, from the knife and pistol at the round start to the rifles? Readable on the PC?
3. **Shooting:** a flash at each bullet, sprays lit, still visible at 8x; pause and drag the timeline through a fight.
4. **Bullets, hits and kills:** take a round you remember. Does it look like what happened? Is the length of a missed bullet's line right?
5. **On your iPhone** (Safari draws the icons with a feature no browser test covered): icons sharp and readable, controls as before.
6. **What you would like different:** sizes, colours, how long the marks stay, anything for the next iterations.

## Out of scope

- Grenades, smokes, fires, flashes and the bomb: iteration 4.
- The player and team panels, the round clock and the kill feed: iteration 5.
- The radars of every other map and two-floor maps: iteration 6.
- Merging and deploying: iteration 7.
- The 3D viewer, and CSGO demos.

## Phase log

- 2026-12-14, Research. Iteration 2 closed (Marco: all good). Marco's new wish: the weapon each player holds above the name, and when they shoot (IX-033). Two spikes given to agents at the same time: the parser's data (IX-034) and the weapon icons (IX-035).
- 2026-12-14, Research done. Both spikes done ([IX-034](../research/IX-034-map-events.md), [IX-035](../research/IX-035-weapon-icons.md)), and their findings are in the plan above:
  - Every layer is in the demos, and the library returns it exactly. The exception is the shapes of smokes and fires: only circles are possible.
  - A new event, `fire_bullets`, gives every bullet with its exact direction.
  - A compact format version 2 holds every layer of iterations 3 and 4 in two thirds of today's size.
  - Every weapon has a vector icon in the game's files, found from the demo's item index.
  - A surprise: the IX-003 addendum's claim that the December 2026 demos lack `round_start` and `round_end` came from an incomplete event list and is wrong.
- 2026-12-14, Plan. The plan above and [ADR-004](../decisions/ADR-004-replay-format-2.md) (proposed) written for Marco's approval. No application code before it.
- 2026-12-14, Plan approved by Marco: the split (grenades and the bomb in iteration 4, the later iterations one step on), the weapon icons and the look of the shots as proposed. On the format he answered that space is not a problem, so ADR-004 was changed before acceptance from the compact shape to version 1's shape with the new layers; the two reads stay. Backlog renumbered. At his request the branch took the latest `main` (Postgres gets a 1 GB `/dev/shm`, PR #201): a fast-forward from 3fa4d8c5 to 047ea76d, the uncommitted work kept.
- 2026-12-14, Code. **Task 01 done (IX-027):** looked for a restart after the match start in the eight local CS2 demos with `parseEvents` (`round_start`, `round_end`, `begin_new_match`, `round_announce_match_start`, with `is_match_started` and `total_rounds_played`; script in the scratchpad, `task01\restarts.js`). One demo has one: the de_inferno game of 2025-11-03 played three rounds (T, CT, T) after the warmup, then was restarted at tick 562138, during the fourth round's freeze time. There `is_match_started` turns false again on the `round_start` of the restart, `total_rounds_played` goes back to 0, and `begin_new_match` and `round_announce_match_start` come a second time. Two more demos (de_mirage of 2024-08-05, gd_rialto of 2025-09-08) restarted during the warmup (two `begin_new_match` before the only match start). Today's rule (the last `round_start` before the match counts as started) therefore already starts the replay at the restart, which is what the stats parser counts: the three rounds before it are not in the replay, as they are not in the stats. The review's doubt (whether `is_match_started` resets) is answered: it does. No change to the rule; task 02 adds both restart cases to its tests and a check on the 2025-11-03 game.
