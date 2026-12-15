# Iteration 3: milestone 2, the weapon in hand, the shots, the hits and the kills

**Status:** Closed · **Started:** 2026-12-14 (plan approved by Marco the same day) · **Merged into `main`:** 2026-12-15 (PR #204), early, at Marco's request; deployed the same evening · **Closed:** 2026-12-15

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

**Review findings (2026-12-14, an agent that only read the code and the built replays; most severe first) and what became of them:**

| # | Finding | Done |
|---|---|---|
| 1 | A frame the demo lacks was held alive even when the player died in the gap (the October 2023 demo's last frame showed two dead players alive, with a weapon), also found by the task 02 evaluator | Fixed: a held frame after the player's death is dead, health 0 and no weapon; frames past the demo's last recorded tick are not held (null, as in version 1) |
| 2 | A bullet that hit two players (a shotgun shell, a wall bang) drew its line to one only | Fixed: one line per player hit |
| 3 | A `weapons.json` of another shape would throw inside the draw loop and freeze the replay | Fixed: such a file means no icons |
| 4 | Each icon's paths (up to 2,000 commands) filled again for every player on every frame, a risk on the iPhone; icons small at the minimum size | Fixed: each icon drawn once per colour, size and pixel density into a sprite, then copied; the box goes from 16 to 32 CSS px wide (0.4 high) to 20 to 36 px (0.45 high), Marco to judge |
| 5 | Hit group `neck` (in two demos) undocumented, and missing from the number table | Fixed in `FORMAT.md`, `format.ts`, the viewer's types and the table (8 neck, 10 gear) |
| 6 | Small mismatches: events cut at the last event while `FORMAT.md` says the last frame; the attacker of a fall or suicide described two ways; a shot without angles turned into a line along +X | Fixed: events up to the last frame's tick; one description (the victim, weapon `world`); such a shot is left out. Also from the evaluator: a hit by the bomb or a fall has an empty weapon (documented), and a bullet's yaw can pass 180 by the recoil (now wrapped like the players' yaw) |
| 7 | Players are keyed by user id; if a human took a kicked bot's slot with the same id, the two would merge | Not changed: as in version 1, and no demo shows it (a player who left and came back on de_lake keeps the same id, which is right). To check when a demo with a late joiner taking a bot's place turns up |
| 8 | Structure: two hand lists of weapons without a shooter (already different); `whole()` twice; `positionAt` repeats the interpolation; an unused method; two misleading comments | The kill line is now decided from the data (a hit with the killer's item on the victim at that tick, or a knife), so the viewer's list is gone; the unused method and the comments fixed; the two small duplications left |
| 9 | Cheap tests missing: an unknown icon, a shot with two hits, a held frame after a kill, the 1% rule | Added, see the task 02 round 1 note below |

Task 02's evaluator ([report](../evaluations/IX-025-02-r1.md)) also found, by mutating the code, that the builder's own rules had no test: the 1% rule, the fill read, the cut at the match start, the weapon on a held frame. They moved to a pure `replay/timeline.ts` with its tests, and the hold test now checks the weapon: 24 builder tests, 53 Jest tests.

## Test checklist (Marco, in the browser)

On the live site once the deploy of 2026-12-14 has finished: `https://marco.selfip.net/ixigoui/demfiles` (every CS2 game we have, on the iPhone too). The local stack works as well: `.\local-stack.ps1 up` in `docker\local`, then `http://localhost:8086/ixigoui/demfiles`. Write a result beside each line.

1. **First opening** of the de_inferno game of 2026-12-07 19:33: ready at least as fast as before.
2. **The weapons:** do the icons match what people held, from the knife and pistol at the round start to the rifles? Readable on the PC?
3. **Shooting:** a flash at each bullet, sprays lit, still visible at 8x; pause and drag the timeline through a fight.
4. **Bullets, hits and kills:** take a round you remember. Does it look like what happened? Is the length of a missed bullet's line right? A bullet that hit ends at the centre of the player it hit, so on a short line it can point a few degrees away from where the bullet really went: fine, or should it follow the bullet?
5. **Pistol taps:** with a pistol fired every 10 to 12 ticks (about 6 shots a second) the flash blinks between shots at 0.5x and 1x, while a rifle spray stays lit. Fine as it is?
6. **Maps without a radar** (the walked area, for example de_cbble): the white icons over the palest trails are held by their dark outline. Readable enough?
7. **Headshots:** the white ring goes round the X under the players, so a player standing next to the victim covers part of it. Fine, or should it go over the players?
8. **On your iPhone** (Safari draws the icons with a feature no browser test covered): icons sharp and readable, controls as before.
9. **What you would like different:** sizes, colours, how long the marks stay, anything for the next iterations.

**Result of the checklist (Marco, 2026-12-15), so far:** item 4, a hit's line keeps ending at the victim (not along the bullet); item 5, pistol taps keep blinking (each tap its own flash); item 6, the icons on the walked area are readable, no change; item 7, the headshot ring stays under the players; the icons' size stays as it is. Items 1 to 3 and the iPhone (8), on the live site: "all looks good". Marco accepted IX-033 and IX-010.

**What stays manual, and why:** whether the shots, hits and kills look like the game that was played (only a player of that game can tell), and Safari on the real iPhone (the evaluator emulates a phone in Chromium).

## Retrospective

- **Worked:** the two spikes run by agents at the same time before the plan, each answering with measurements (every layer's size and build time, every weapon's icon); evaluating the builder's new format on its own before the layers, against version 1 built first; the evaluator mutating the code in a scratch copy, which showed which of the builder's rules no test protected; the code review running beside the evaluation; Marco's six answers asked one by one.
- **Cost more than it should:** the page's evaluation again needed all three rounds, this time on edges rather than on the features: icons resampled by a fraction of a pixel, then the canvas stretched at fractional pixel ratios (a sizing detail from iteration 2), then malformed shapes of a hand-edited icons file. Next time: a drawing loop that survives any error from the start (`finally`), canvases sized to their pixels from the start, and a robustness requirement that names the inputs it covers rather than "any shape". Fractional pixel ratios are measured with Chromium's `--force-device-scale-factor`, not Playwright's emulation.
- **Housekeeping:** the pull request could not be opened at night because GitHub was signed out in Chrome; an aborted deploy (build #9) kept the mini PC's deploy lock for a short while, so the next two builds failed at once.
- **Next:** iteration 4, the grenades, smokes, fires and flashes (IX-011) and the bomb (IX-012), with the two choices left open by IX-034: smokes and fires as circles, and the dropped bomb's spot with one more read of the demo.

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
- 2026-12-14, Code. At Marco's request everything was committed and pushed: commit 2d04987c (iteration 2's work, the tracking files and this plan), branch `marco/2d-replay-viewer` on GitHub for the first time. No pull request: a merge into `main` deploys, which is iteration 7.
- 2026-12-14, Code. **Task 02 code done:** `replay/events.ts` (shots from `fire_bullets`, hits from `player_hurt`, kills from `player_death`, players by `user_id`), `players.ts` on the columns of `parseTicks(..., structOfArrays)` with `weapon` per frame and a missing frame holding the previous one, the scores from the same read (`addScores` in `rounds.ts`), `buildReplay.ts` in two reads (a third, the fill read, only above 1% of frame ticks missing), `FORMAT.md` for version 2. One fix found by the comparison: a knife hit can land on the tick the attacker already holds a pistol, so knives take the event's weapon name, not the held item. Tests with Node's own runner under ts-node, no new dependency (`npm test`, 18 tests: the match start with no warmup and with both kinds of restart, rounds, scores, the frame window and holding, names, bots, spectators, events). Measured on the eight local demos against the version 1 references built first: every value of 269,659 player-frames equal outside the frames the demo lacks (733 on the October 2023 demo, 1 to 9 on the others); rounds and scores equal; a weapon on every living frame and none on a dead one; shots, hits and kills equal to the demo's events, flags and attackers included; every hit by a held gun on a tick of one of the attacker's shots. Command line as dem-manager runs it: 2.4 to 3.6 s (version 1: 2.5 to 4.8 s), files 17 to 256 KB (version 1: 15 to 233 KB). The CSGO demo still exits with 2 and leaves no file; `tsc` passes. Evaluator round 1 running.
- 2026-12-14, Code. **Task 03 done** by an agent: `tools/weapons/extract-weapons.js` and its README, `public/weapons/weapons.json` (66 icons, every weapon the game defines and every weapon held, fired or used for a kill in the eight demos; 464 KB, 118 KB gzipped; three runs give the same file), `/weapons/` in the static folder's `.gitignore`, the ADR-002 addendum. 69 of the 75 paths fill with the even-odd rule, which the file records per path.
- 2026-12-14, Code. **Tasks 04 to 06 code done** (the page): format 2 in `replayInterfaces.ts` and `readReplay` (a missing layer is empty); `ReplayIndex` gives each sample its index and weapon, finds events in a span of ticks by binary search, places any player at a tick, and puts a death's X at the kill's tick and spot (the dot goes at that tick, not at the next frame); `playback/moment.ts` decides what shows at a moment (shots and hits for the larger of 8 ticks and 120 ms of real time at the speed, kills for the larger of 64 ticks and 500 ms; nothing from before the round's start); `canvas/weaponIcons.ts` draws an icon fitted in its box with a dark outline, Path2D built on first use; `drawPlayers.ts` puts the icon above the name, yellow while shooting, and the flash at the end of the facing line; `drawEvents.ts` draws the bullets' lines, the kill lines in the killer's colour, the headshot ring and the red ring of a hit; the clock label moved to `playback/clockLabel.ts`. `tsc`, ESLint with no warning, 49 Jest tests pass (new: the moment's windows and round boundary, the events' queries, the clock label, `fetchReplay`'s answers). Local dem-manager and UI images rebuilding to look at it in Chrome.
- 2026-12-14, Evaluate. **Task 02, round 1: PASS** ([report](../evaluations/IX-025-02-r1.md)), 15 of 15. Checked against its own version 1 build from 2d04987c (byte for byte the same as the reference) and the demos read independently, events keyed by Steam ID and name rather than user id: 0 player-frames differ from version 1 on the frame ticks the demos hold; the weapon equals the demo's `item_def_idx` on 262,351 player-frames; 4,828 shots, 1,185 hits and 278 kills equal the demo's events field by field; nothing of the warmup; the restarted 2025-11-03 game starts at 562138 with the same 15 rounds and 62 kills as the stats; the largest demo builds in 3.2 s against 4.2 s (median of 5, interleaved); the stats parser's output byte-identical. Outside the contract, all handled (table above): untested builder rules (5 of 21 mutations survived), the last frame of the October 2023 demo alive after both deaths, `neck` and empty weapon names undocumented, events cut at the last event. The builder was changed after the round (fixes 1, 5, 6): rebuilt on the eight demos, still equal to version 1 everywhere outside the frames the demos lack (the October 2023 demo now equal on every frame), every kill's victim dead at the next frame except a team switch on de_lake that the demo records as a `world` death and an instant respawn.
- 2026-12-14, Code. **Task 08, the code review** (table above): 9 findings, all fixed but the two noted. Checked in Chrome before it, on the 2026-12-07 de_inferno game in the local stack: the Galil spray of round 2 with the flash, the yellow icon, the line ending on the victim and the red ring; round 1's headshot kill line and ring; 60 frames a second at 8x; no console message. Local images rebuilding for the end-to-end evaluation of tasks 04 to 06.
- 2026-12-14, Evaluate. **Tasks 04 to 06, round 1: FAIL** ([report](../evaluations/IX-033-06-r1.md)), 24 pass, 3 fail (two failures, one counted three times). Measured: the weapon icon equals the demo's held weapon at 180 moments around 30 switches (at most 6 ticks late), the flash and yellow icon at every paused moment 1 to 7 ticks after 40 shots and none 9 or more ticks after, sprays lit on every redraw at every speed, no flash at 60 knife swings and grenade throws, bullet lines within 0.05 degrees of the demo and 1,000 units long, hit lines ending within 0.59 px of the victim, 186 kill lines and none for grenade, fire, bomb and world deaths, 0 of 5,521 redraws showing a mark the rules do not allow (jumps, drags, speeds, round boundaries), 60 redraws a second at 8x in the busiest round of the largest demo, reading the largest replay in 49 to 77 ms, every criterion of iteration 2 still met. The failures: at device pixel ratio 1 the icons were soft (each sprite copied at a fraction of a pixel and stretched by a fraction, so resampled); at a headshot kill the red ring of the hit, same centre and radius, hid the white ring for the hit's few ticks. Outside the contract: an icons file whose icons lack `paths` still froze the draw loop; a hit's line points at the victim's centre rather than along the bullet (the plan's rule, up to 9.6 degrees off on short lines); on the walked area the white icons over the palest trails rely on their outline; USP-S taps 10 to 12 ticks apart blink at 0.5x and 1x (the 8-tick window); the fetch tests covered one 422 code. Fixed: sprites copied pixel for pixel on the device pixel grid; the headshot ring drawn wider than the hit ring (2.3 against 1.6 dot radii); a malformed icon is no icon, never an error in the draw loop; the 422 tests cover DEM0008, DEM0011 and DEM0012. The line direction of hits, the walked area contrast and the pistol taps go to Marco's checklist. 55 Jest tests pass, ESLint with no warning. Round 2 next.
- 2026-12-14, Evaluate. **Tasks 04 to 06, round 2: FAIL** ([report](../evaluations/IX-033-06-r2.md)), 21 pass, 3 fail. Fix 2 holds (the white headshot ring shows at the kill on 71 of 71 headshots, paused and on 8,230 redraws while playing), fix 1 copies every icon pixel for pixel on the grid (796 copies, 0 pixels off), and every re-run row passes (icons against the demo, shot windows, lines, kills, round boundaries, 55 frames a second at 8x where the browser itself gave 54.6, reading the largest replay in 47 to 53 ms). The failures: on the emulated phone and at Windows scaling of 125% to 175% or browser zoom, the players canvas (both canvases, in fact, since iteration 2) was shown 1 to 3 device pixels larger than its pixels, so everything on it was resampled; and an icon of an absurd size in a hand-edited icons file (`w` 1e999, or near 1e-320) still froze the replay. Outside the contract: players drawn over the headshot ring when they stand close (the plan's order; Marco to judge). Fixed: each canvas element is sized to exactly its pixels (backing size divided by the ratio) rather than 100% of its container, measured equal at DPR 3, 1.25, 1.5 and 1 in Playwright; icon sizes outside 0.01 to 10,000 units and sprites outside 1 to 4,096 px are refused, a throwing `drawImage` draws no icon, and the draw loop asks for the next frame in a `finally`, so no drawing error can stop the replay. 56 Jest tests. Round 3, the last, next.
- 2026-12-14, Release (early, at Marco's request). Before going to sleep Marco asked to commit and push everything, open a pull request into `main` and merge it, bypassing the required review, so that the deploy brings what is built so far to the live site for him to look at tomorrow. This moves the merge of iteration 7 forward: the viewer goes live with iterations 1 to 3. Marco's checklist of this iteration is still to do, on the live site.
- 2026-12-15, Evaluate. **Tasks 04 to 06, round 3 (the last): FAIL on one row** ([report](../evaluations/IX-033-06-r3.md)), 13 pass, 2 fail (one failure, counted twice). Fix 1 holds: both canvases are shown exactly as their pixels on the emulated phone (DPR 3 and 2, rotation and resizes) and at 1.25, 1.5, 1.75 and browser zoom 0.67 to 1.1 under Chromium's real scaling path (0 differing pixels against a noise pattern; Playwright's own scale emulation lays out in 1/64 px and cannot judge fractional ratios, so those were measured with `--force-device-scale-factor`); iteration 2's layout, the dots (0.000 px from the demo) and the radar unchanged. Fix 2 holds for every size shape. The one failure: a hand-edited `weapons.json` path whose `opacity` is an object (`{"toString": 0}`) threw while drawing that icon, before the dots, so every player disappeared while someone held it (the clock kept running). Every regression row passes. Outside the contract: a change of pixel ratio without a resize (a window dragged to a screen with another scaling) did not size the canvases again (older than this iteration); the canvas can be up to 0.94 CSS px shorter than its container (not visible: the strip has the background's colour); players over the headshot ring (on the checklist).
- 2026-12-15, Code. **After round 3** (no fourth round under the process: checked by Claude only, shown to Marco as for iteration 2): an icon path's `opacity` counts only as a finite number from 0 to 1, anything else as 1, and any error while drawing an icon now means no icon (the whole icon drawing is inside a `try`), so the players are always drawn; the canvases are sized again when the pixel ratio changes (a `matchMedia` resolution listener). Checked with the evaluator's own `evidence3.js` against the rebuilt UI: with the broken file, 3 names, 3 dots and 3 icons and 0 page errors, the same as with the real file. 57 Jest tests, `tsc` and ESLint with no warning.
- 2026-12-15, Release. Everything committed on `marco/2d-replay-viewer` (f1823052, then the latest `main` merged in, d1706fd1) and pushed. The pull request could not be opened: GitHub was signed out in Chrome, and signing in is Marco's to do. Marco opens it (`https://github.com/marcosolina/csgo_util/compare/main...marco/2d-replay-viewer`) and merges it, bypassing the required review; the merge starts the Jenkins deploy. Then the PC was shut down, as he asked.
- 2026-12-15, Release. Marco signed in to GitHub in Chrome again: pull request #204 opened and merged into `main` with the required review bypassed, as he asked (merge commit 501d8999, 18:34 UTC). Jenkins build #13 deployed it in 27 minutes, SUCCESS; the live site serves the replay page, `weapons.json` and `radars.json`. His rerun of the morning (build #12) had already deployed the names of PR #203.
- 2026-12-15, Test. Marco answered the six open questions one by one: everything stays as built (hit lines to the victim, pistol taps blinking, icons on the walked area, the headshot ring under the players, the icons' size), and from now on each iteration is merged into `main` once he accepts it ([process.md](../process.md#source-control-and-deploy)). Items 1 to 3 and the iPhone are his to check on the live site.
- 2026-12-15, Test and Review. Marco checked the rest on the live site: "all looks good". IX-033 and IX-010 accepted, with IX-025, IX-026 and IX-027. Retrospective above. Iteration 3 closed.
