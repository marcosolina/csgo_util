# Iteration 6: the CS2 server page's map picker

**Status:** Review: live since 2026-12-16 · **Started:** 2026-12-16 (plan approved by Marco the same day) · **Accepted:** 2026-12-16 on the local stack · **Merged into `main`:** 2026-12-16 (PR #207); deployed the same day (Jenkins build #16)

## Goal

Every map in the picker of the CS2 server page loads on the game server when clicked: every official map of today's game, the Workshop maps we play, and the maps Valve removed (Palais and the others) through their Workshop items; the list kept by a tool, so that a CS2 update or a new Workshop map is one command; and three Claude skills that add a map, handle a CS2 update and fix a radar the same way each time. And, added during the Code phase, a replay's map drawn as large as the screen allows instead of a square in a black area. Marco's wishes of 2026-12-16.

## Scope

| ID | Type | Title |
|---|---|---|
| IX-050 | Spike | Why maps of the CS2 server page fail, which are missing, where the pictures come from ([research](../research/IX-050-map-picker.md), done) |
| IX-049 | Story | The map picker lists every official map and the Workshop maps we play, each loading when clicked |
| IX-054 | Story | The replay's map fills the space the page leaves it (Marco's wish of 2026-12-16, added during the Code phase) |
| IX-051 | Task | Three Claude skills (add a map, after a CS2 update, fix a radar), with iteration 5's radar scripts rewritten into `tools/` |

## Decisions already taken by Marco

- **The map picker next, as iteration 6** (2026-12-16), before the automated tests (now iteration 7).
- **The skills in this iteration** (2026-12-16: "yes"), and the radar scripts of iteration 5 rewritten into `tools/` in TypeScript (2026-12-16: "yes"), used by the skills ("we will also need skills that will use these scripts when needed").
- **The replay's map fills its space, in this iteration** (2026-12-16, during the Code phase): Marco saw a Nuke replay drawn small in the middle of a wide black area and asked whether the map could be fitted to the screen; he chose this iteration ("Add to iteration 6") and the fit alone ("Fit only"), zoom and pan by hand left for later (IX-055).
- **The fit's and the scripts' notes, all fixed in this iteration** (2026-12-16, after round 1 of tasks 05 to 07): Marco chose every proposed fix of the evaluators' notes outside the contract: the bursts off the picture left out and the margin kept inside the picture, the map's walkable floor (its mesh) in the box, Nuke's faint frame not drawn, the walked area's labels kept too; and in the scripts, the background rule, `--min` on a demo with nothing measured, the positions outside the picture marked, the README's timing.
- **Canals in the picker, before Marco tries it** (2026-12-16, changing decision 4): Marco first said "keep it, i'll try it later", then asked why Canals was not in the list and chose to add it now ("yes add it now"): item 3070598534 is in `workshop-maps.json` (70 maps), with its radar and mesh from task 08; if it does not load on a game night, its line comes out again (IX-056).
- **One Lake in the picker** (2026-12-16, after task 02's evaluation): only the newer item, 3219506727 ("only the new one"); the older item 3070563536, on which 19 of our games were played until 2026-04-13, stays out of the picker, while its replays keep their own radar (`de_lake@3070563536`).

## Decisions

Agreed with Marco on 2026-12-16 through his answers to the plan's four questions, each as proposed: 1 ("Tool writes a file"), 2 ("Keep current, smaller"), 3 ("All 21"), 4 ("I'll try it first"); 5 to 7 as proposed.

1. **The list becomes a data file written by a tool** (option B of [IX-050](../research/IX-050-map-picker.md#options)), written up as [ADR-007](../decisions/ADR-007-map-picker-list.md): `public/maps/cs2/maps.json` and the pictures, written by `tools/maps/extract-maps.ts` from the install (official maps, their names, their screenshots) and a hand-kept list of our Workshop items (`tools/maps/workshop-maps.json`: item and map name), each item checked in Steam's public item details on every run. The page reads the file, as the replay reads `radars.json`. A fixed hand list (option A) would go stale at the next CS2 update, as this one did.
2. **The pictures:** 640 by 360 JPEG, about 3 MB for the whole page instead of 24 MB. The screenshots chosen so far are kept and made smaller; a new official map gets the game's own screenshot, a new Workshop map its item's preview from Steam's image server. `sharp` (resizing and JPEG) becomes a development package of `tools/`, used on the PC only; nothing of it is deployed.
3. **Every official map of today's game** goes in, the arms race maps (Baggage, Shoots, Shoots night) and the night version of Ancient included; only Complex (`rush_001`, a map of the 3v3 Rush mode) stays out. Marco can drop any of them from the tool's short skip list later.
4. **Canals** goes in only if its CS2 port (item 3070598534, from 2023) loads in Marco's game: he subscribes to it and opens it from CS2's Workshop maps; if it does not load, it stays out and the reason is noted.
5. **Basalt and Boulder** (never played) keep their Workshop items in the picker; their radars and meshes need Marco to subscribe to items 3329258290 and 3663186989 (2.1 and 2.8 GB) before task 08.
6. **Names:** the game's own name where it has one (Dust II, Palais, Shoots (Night)), else the item's title, with a short list of overrides for clashes and noisy titles (Ancient (night), Cobblestone (CS:GO) for the Workshop item, Rush for "Rush (CS2) (unofficial port)"); sorted by name.
7. **A click that fails silently** stays as it is in this iteration: server-helper types the command into the server's console and never reads the answer, so the page cannot say whether a map loaded. It becomes backlog item IX-053, for later.

## Acceptance criteria

**IX-049, the map picker:**

1. The CS2 server page lists every official map of today's game (all but Complex) and every Workshop map we play, each with its name and picture, sorted by name, on the PC and on the phone.
2. A click on a map sends the command that loads it: `map <name>` for a map in today's game, `host_workshop_map <item>` for a Workshop map, the maps Valve removed included (Palais, Rooftop, Assembly, Thera, Mills, Basalt, Edin, Whistle, Golden, Palacio, Shelter, Fachwerk, Boulder) and Jura, Dogtown and Alpine added.
3. No entry the game cannot load: the CS:GO Militia (133256570) is gone, and every Workshop item was found in Steam, public, not banned and tagged CS2 when the list was written.
4. The page's pictures weigh less than 4 MB in all.
5. After the release, on a game night with Marco (a map change is a change on the live server): Palais, Italy and one Workshop map load from the page.

**IX-054, the replay's map fills its space:**

1. A replay's map is drawn as large as the space the page leaves it: the area of play (every position of the players and every grenade's burst point, with a small margin) fills that space in one direction, centred in the other, on the PC and on the phone, for every radar (the walked area already does).
2. Nothing of the floor or of the players is cut off, and the players, grenades, smokes, fires and the bomb stay where they were on the map; a resized window fits again.

**IX-051, the skills and the scripts:**

1. Three skills in `.claude/skills/` (`add-map`, `after-cs2-update`, `fix-radar`), each saying when to use it, its steps in order, the commands it runs and the checks that decide whether the work is done, with the rules learned so far: Steam's item details in one request, never many Workshop pages; `X:\` read only, demos copied to the local folder first; no commit, push or pull request without Marco's go-ahead.
2. `tools/radars/check-radars.ts` measures the share of the positions on each map's radar floor in a folder of demos, and `tools/radars/fit-radar.ts` fits a radar's numbers to its map's navigation mesh: on our copied demos they give back iteration 5's results (the fixed maps above 95%, Dogtown's corrected numbers).
3. The recurring changes in the root `CLAUDE.md` point to the skills and the tools.

## Tasks

In pick-up order. Each has a `Done when` list the evaluator grades; the last column says whether the evaluator runs on it.

| # | Task | Evaluator |
|---|---|---|
| 01 | The maps tool | No: checked through its output in 02 |
| 02 | The list and the pictures written and committed | Yes: against the install and Steam's item details |
| 03 | The page reads the list (React) | Checked with 04 |
| 04 | End to end | Yes: the story on the local stack, PC and phone |
| 05 | The replay's map fills its space (IX-054) | Yes: on the local stack, PC and phone |
| 06 | The radar scripts in `tools/` | Yes: against iteration 5's measurements |
| 07 | The three skills | Yes: run in check mode and on Dogtown |
| 08 | Basalt and Boulder (and Canals) added by following the `add-map` skill | No: the skill's own checks are the test |
| 09 | Docs | No: docs only |
| 10 | Code review and Marco's checklist; merge after his acceptance | No |

### 01 · The maps tool

**Scope.** `tools/maps/extract-maps.ts` with the shared command line of the other tools (`--cs2`, `--s2v`, `--out`; output by default `services/IxigoUi/src/reactapp/public/maps/cs2/`), its README and `tools/maps/workshop-maps.json`:

- **Official maps:** every `maps/<map>.vpk` of the install with a screenshot in `panorama/images/map_icons/screenshots/360p/` (which leaves out the lobby, the previews and `graphics_settings`), less a short skip list with reasons (`rush_001`, Complex, a Rush mode map). Sent as `map <map>`.
- **Workshop maps:** the items of `workshop-maps.json` (`{ "id", "map", "name"? }`), sent as `host_workshop_map <id>`. Steam's public item details for all of them in one request; the run stops with nothing written when an item is missing, private, banned or not tagged CS2, and says which.
- **Names:** the game's English name (`SFUI_Map_<map>` in `resource/csgo_english.txt`), else the list's `name`, else the item's title; a short list of overrides in the tool (decision 6).
- **Pictures:** named as today (`<map>.jpeg`, `<item>.jpeg`). A picture already there is the source when it is larger than 640 by 360 (made 640 by 360, cut to fill, JPEG); one already that size or smaller is left as it is, so a second run changes nothing. A new official map gets its 360p screenshot from the game, decoded by Source 2 Viewer; a new Workshop map its item's preview from Steam's image server at 640 by 360. Pictures of entries no longer in the list are removed, and the run prints them.
- **Output:** `maps.json` (`{ "maps": [ { "name", "map", "workshop_id"?, "picture" } ] }`, sorted by name).
- **`--check`:** writes nothing, prints what a run would change (a map new in the install or gone from it, an item gone from Steam, a picture missing) and exits 1 when anything would change; for the `after-cs2-update` skill.
- **Package:** `sharp` as a development package of `tools/`; `npm run check` and `npm test` cover the new files.
- **Tests** (`node:test`, as `tools/lib/maps.test.ts`): the list from a made-up install and a made-up Steam answer: names and overrides, the skip list, the refusals, the order, what `--check` reports.

**Done when.** Checked through its output in 02: one command writes `maps.json` and the pictures; `npm run check` and `npm test` in `tools/` pass; the README says how to add a Workshop map and what the tool refuses.

### 02 · The list and the pictures written and committed

**Scope.** `workshop-maps.json` with the 32 Workshop items the picker loads today (the CS:GO Militia left out), the 13 maps Valve removed with their items (IX-050, section 4), Jura, Dogtown and Alpine, and Canals if decision 4 lets it in. The tool run; `maps.json` and the pictures committed in `public/maps/cs2/`; `133256570.jpeg` removed.

**Done when.**
- `maps.json` has the 21 official maps of today's install (its 22 map packages less Complex), and one entry per item of `workshop-maps.json`, each with its picture present.
- Each Workshop entry's item, read again in Steam's public item details by the evaluator, exists, is public, not banned and tagged CS2, and its map name matches the item's (the map package of the item on the PC, where it is subscribed, or the name its demos give).
- Every picture is at most 640 by 360 pixels and the folder weighs less than 4 MB; each picture shows the map it is named after (a sample of ten looked at, the removed maps among them).
- Running the tool again changes no file, and `--check` exits 0.

### 03 · The page reads the list (React)

**Scope.** `useCs2ServerContent.ts` reads `maps/cs2/maps.json` with react-query under the UI's context path (as the replay reads `radars.json`); the tiles show the entry's name and picture and send `host_workshop_map <workshop_id>` when the entry has one, else `map <map>`; a spinner while the file loads and a message when it cannot be read; `CS2_MAPS` removed. The RCON page (CS:GO, `IMapResponse`) stays as it is. Jest tests: the command and the picture path of an official and of a Workshop entry, the order.

**Done when.** Checked with 04; Jest, `tsc` and ESLint pass.

### 04 · End to end

**Scope.** The story's acceptance criteria 1 to 4 in Chrome on the local stack (rebuilt with the UI), on the PC and at 390 by 844. The local stack has no server-helper, so the evaluator checks the command each click posts to `/ixigohelper/cs2input` by intercepting the request.

**Done when.**
- The page shows every entry of `maps.json`, with its name and its picture, in name order, on the PC and on the phone; the pictures loaded by one visit weigh less than 4 MB.
- A click on Palais posts `host_workshop_map 3257582863`, on Italy `map cs_italy`, on Rooftop `host_workshop_map 3536622725`, on Brewery `host_workshop_map 3070290240`, on Dust II `map de_dust2`; every tile's command matches its entry.
- With `maps.json` held back, the page shows its spinner, then its message if the file fails; the RCON page and the Dem files page behave as before; no console errors.

### 05 · The replay's map fills its space (IX-054)

**Scope.** Added on 2026-12-16 at Marco's request. Today `radarRect` in `canvas/projection.ts` fits the radar's whole picture (1024 by 1024 pixels for most maps) into the canvas, so on a wide screen the map is a square in the middle, and inside the square most of the picture is empty (Nuke's floor fills about half its width and a third of its height). Instead:

- **The view:** `radarView` in `canvas/projection.ts`: the map's walkable floor on the picture (its navigation mesh, when it has one; changed after round 2: meshes reaching past the picture had shrunk Codewise to 0.49 of its old size), every position of a living player over the whole game (`worldBounds`, which the walked area already uses) and every grenade's burst point on the picture, with a margin of 5% of its larger side all round, the margin never past the picture's edge unless players stood past it. Changed after round 1: the floor added (as first described to Marco: the floor and the players), bursts off the picture left out (a decoy fallen under Palais had shrunk its map to 0.58 of its old size), the margin kept inside the picture. Changed while coding: the plan first took the box of the radar picture's drawn floor, found in the browser from the picture's pixels; tried on 14 radars, it covered the whole picture for Nuke (a faint dark background), Palais and Chalice (grid lines and labels near the edges), so the area of play, which needs no pixels and cannot be fooled by a picture, replaced it.
- **The fit:** the view as large as the canvas allows, with room for the labels (`labelInsets` in `drawPlayers.ts`: the name and the weapon icon above the top dot, the dot at the other edges; changed after round 1, which found them cut) kept around the players' box only, so that it costs size only where players stood near an edge of the view (changed after round 2, where the room taken from the whole view drew 64 of 108 games smaller than today), and no taller than the label drawn (changed after round 3: it counted the icon's pad twice and the names' shadow), never more than 3 times the whole picture's size (a game where nobody moved was drawn 44,000 times larger), keeping its proportions, centred; the picture drawn without its outermost pixel, cut off into a picture of its own first (Nuke's faint frame showed as a grey line, and after round 1 still as a faint one: smoothing read the ring left out of the source rectangle); `radarRect` places the whole picture so that the view fills the canvas (the canvas clips the rest), and `radarProjection` maps positions the same way, so the players, grenades, smokes, fires and the bomb follow with no other change. The guard of iteration 5 (more than 5% of the positions outside the picture) is checked before, as today. The walked area (no radar) keeps its own fit, at least 512 units across, the room for the labels taken from its margin.
- **Tests** (Jest): the view drawn as large as the canvas allows; a wide view in a tall canvas and a tall one in a wide canvas; a position on the same picture pixel with the view or without; the view from positions and burst points with its margin.

**Done when.**
- On the local stack, in a 1920 by 1080 and a 1350 by 800 window and at 390 by 844: for Nuke, Mirage, Dust II, Bank (a Workshop radar), Chalice (corrected numbers) and a game without a radar, the area of play reaches two opposite edges of the map area (within the margin) and is centred the other way (moved off centre only as far as the labels need), and the map is drawn larger than before (the scale reported against today's), except where players stood at the picture's edge, by the room their names and icons need there (Marco's reading of 2026-12-16 after round 2: today's fit cuts those labels).
- At ten or more moments of each, every player's dot lies where the demo puts it on the radar (measured against the demo's positions and the radar's numbers, as in iteration 5), none is cut off at the edges, no part of the floor the players walked is cut off, and smokes and fires lie on the same floor as before.
- Resizing the window fits the map again; 8x stays at 50 frames a second or more; no console errors; Jest, `tsc` and ESLint pass.

### 06 · The radar scripts in `tools/`

**Scope.** The scripts kept outside the repository since iteration 5 (`C:\Users\marco\ixigo-local\map-scripts`) rewritten in TypeScript (IX-051):

- `tools/lib/picture.ts`: pictures decoded and written with `sharp`, and `tools/radars/measure.ts`: what both scripts measure with (the drawn floor, a position on the picture, the floors, the entry a demo asks for, the fit). Changed while coding: the plan named a PNG reader of our own (`png.ts`, as the scripts had); `sharp`, already a package of `tools/` for the map list's pictures, reads every PNG the game writes.
- `tools/radars/check-radars.ts`: for each map of a folder of demos given as an argument (read only), the share of the player positions on the radar's drawn floor, by map and item, as iteration 5 measured it; `--picture` draws the positions over the radar (green on the floor, red elsewhere) into an output folder.
- `tools/radars/fit-radar.ts`: a radar's `pos_x`, `pos_y` and `scale` fitted to its map's navigation mesh, scored both ways (the share of the mesh on the drawn floor, the share of the floor covered by the mesh), printing the entry to paste into `RADAR_FIXES` of `tools/lib/maps.ts`. The fit to one game's positions is dropped.
- `@laihoe/demoparser2` becomes a development package of `tools/` (the PC only), at the parser's version.
- Tests for the pure parts (`measure.test.ts`: the drawn floor, the projection, the floors, the entry a demo asks for, the counts, the fit on a made-up mesh and picture).

**Done when.**
- On the demos copied in iterations 5 and 6 (`C:\Users\marco\ixigo-local\demfiles\`), `check-radars` gives 95% or more for each map iteration 5's task 04b measured above it, and the same shares within a point.
- `fit-radar` on Dogtown's item gives numbers within 1% of its `RADAR_FIXES` entry, and on Mirage and Rooftop gives back their overview's numbers within 1%.
- `npm run check` and `npm test` in `tools/` pass; neither script writes anything outside its output folder.

### 07 · The three skills

**Scope.** `.claude/skills/add-map/SKILL.md`, `after-cs2-update/SKILL.md`, `fix-radar/SKILL.md` (IX-051), using the tools of tasks 01 and 06 and of iteration 5:

- **`add-map`:** an official map or a Workshop item; the item's number found with Steam's public item details (one request; a web search for the candidates, never many Workshop pages, which got the PC blocked on 2026-12-16); the Workshop page opened in Chrome for Marco to subscribe; the item added to `workshop-maps.json`; the maps tool, the radar tool and the mesh tool run; the radar checked on our demos copied from `X:\` with `check-radars` (or by `fit-radar` against the mesh when there is no game yet); the tests; the replay looked at in Chrome; a commit and pull request only with Marco's go-ahead.
- **`after-cs2-update`:** the maps tool's `--check` and the radar and mesh tools compared with the committed files: a new official map added, a removed one switched to its Workshop item (found as in `add-map`), changed radars and meshes extracted again, the weapon icons refreshed (`extract-weapons.ts`), a recent demo parsed to catch a parser break (as in IX-008).
- **`fix-radar`:** started by the viewer's "does not match this game" note or a `check-radars` score below 95%; a wrong scale or offset told apart from another version of the map (the positions drawn over the radar); the numbers fitted with `fit-radar` and checked on our games with `check-radars`; the fix added to `RADAR_FIXES` with its reason; the tool run twice for the same files; the replay looked at.
- `.gitignore` gets `.claude/settings.local.json`, so the skills folder is committed without a session's local settings.

**Done when.**
- Each skill has the frontmatter Claude Code reads (`name`, a `description` that says when to use it) and names only commands, options and files that exist.
- A fresh agent following `after-cs2-update` on the PC today reports no change to make (the install, the indexes and `maps.json` agree).
- A fresh agent following `fix-radar` on Dogtown's item, with its `RADAR_FIXES` entry left out in a scratch copy, arrives at numbers within 1% of the entry.

### 08 · Basalt and Boulder (and Canals) added by following the `add-map` skill

**Scope.** After Marco subscribes (decision 5): the three items already in the picker get their radars and meshes by following `add-map` step by step, which is the skill's first real use; what the skill missed is fixed in it.

**Done when.** Each item has its radar and mesh in the indexes, or the run says why not; `fit-radar` scores its radar against its mesh at 95% or more both ways; the skill was followed as written, or changed where it was wrong.

### 09 · Docs

**Scope.** The root `CLAUDE.md` (the replay viewer's paragraph: the map fitted to the box of its drawn floor and the players; the recurring change "Add a CS2 map to the UI picker" rewritten for the tool and the skill; the radar and mesh changes pointing to the skills; `tools/` in the modules table with `maps`), the READMEs of `tools/maps` and `tools/radars`, `docs/roadmap.md`, the ADR and research indexes, the tracking files.

**Done when.** A fresh session can find from `CLAUDE.md` how to add a map to the picker and what to run after a CS2 update.

### 10 · Code review and Marco's checklist; merge after his acceptance

A fresh agent reviews the change, reading only; then Marco's checklist (below); then, once he accepts, the pull request into `main` and its merge with his go-ahead (process.md); then the game night check (criterion 5).

**Review findings (2026-12-16, an agent that only read the code and ran scratch checks: Jest, `tsc`, ESLint, the tools' checks and tests, the map list's `--check` into a scratch folder, `check-radars` on the 111 local demos, `fit-radar` on Canals, the projection on tiny canvases; nothing serious, nothing that would break the live site or the deploy, no rule of the public repository broken) and what becomes of them:**

| # | Finding | What becomes of it |
|---|---|---|
| 1 | `check-radars.ts` read only a demo's header inside a `try`: one cut recording stopped the whole run with no line for the demos after it | Fixed: a demo that cannot be read gets its line ("cannot read it"), counts as under `--min`, and the run goes on (tried on the reviewer's cut demo) |
| 2 | `RADAR_FIXES` required a Workshop id, so the line `fit-radar` prints for an official map's radar would not compile nor apply, while the `fix-radar` skill allows one | Fixed: `workshopId` is optional; without it a fix applies to the official map's own radar |
| 3 | The maps README said a map going from a Workshop item to official keeps its picture; the tool gives it the game's screenshot | Fixed: the README and the comment in `picker.ts` say what the tool does |
| 4 | A sentence added to step 1 of `fix-radar` split its command from "and look at the pictures" | Fixed |
| 5 | The side and bottom room keeps the dot only; the bomb carrier's C4 icon and the plant or defuse ring reach further, so at a right or bottom edge where the picture's edge cut the margin they can be clipped | Added to IX-058, with the facing lines |

## Test checklist (Marco, in the browser)

1. On the local stack, `http://localhost:8086/ixigoui/cs2server`: every map you expect is there, with a picture you like and the right name; on the phone too.
2. The page opens quickly on the phone (the pictures are about 3 MB in all).
3. A few replays (Nuke, a Workshop map) on the PC and on the phone: the map fills the space, nothing cut off.
4. After the release, on a game night: Palais, Italy and a Workshop map you pick load from the page.

## Retrospective

Written on 2026-12-16, at the release. The code review with a fresh eye was task 10 (findings above).

- **What went well.** The list written by a tool makes the next CS2 update one run (the evaluator of task 07 followed `after-cs2-update` and found nothing to change): the official maps come from the install, the Workshop items from one request to Steam's item details for all 49 (no Workshop page read, no block from Steam this time). Following the `add-map` skill step by step on Basalt, Boulder and Canals found three gaps in it before anyone else needed it. The evaluator again found what the builder had passed: the topmost names cut by the canvas, a one-position game zoomed 44,000 times into one colour, maps drawn smaller because their meshes reach past the picture, the skills' missing `npm install`, and that `npm install` rewrote the parser's committed lock file.
- **What did not.** IX-054, added during the Code phase with a short Done when ("larger than today"), took three evaluation rounds and a final check by Claude: the rule for the names' room was rewritten twice, and the first Done when needed Marco's reading ("Room for names") to be graded at all. A story added mid-iteration should get its Done when measured on a few games, as the other tasks' were, before its code is written. Canals' decision changed twice in a day (out until tried, then in). The evaluators' scripts stayed throwaway once more: about 21,500 lines for this iteration's rounds (the `.js`, `.ts` and `.py` files of their scratch folders, without `node_modules`).
- **Carried forward.** The useful evaluator checks move into a Playwright suite with iteration 7 (IX-045). From this iteration's notes: whether a map change worked (IX-053), zoom and pan by hand (IX-055), Canals tried in the game (IX-056), the check that misses wrong numbers on mostly-floor radars (IX-057), the fit's edge cases (IX-058); checklist point 4 on the next game night.

## Research

- [IX-050](../research/IX-050-map-picker.md): a click types a console command into the game server; 14 of the 50 entries cannot load (13 maps Valve removed sent by name, one CS:GO item); every removed map has a CS2 Workshop item; 17 official maps missing; Canals only as a 2023 port; pictures 24 MB, about 3 MB at 640 by 360; the list can be generated (option B).

## Phase log

- 2026-12-16, Research. IX-050 done ([research](../research/IX-050-map-picker.md)): the install, Steam's item details in three requests, the demos' maps from IX-042, the server's scripts in `ixi_go` and server-helper's code. Plan written, ADR-007 proposed.
- 2026-12-16, Plan. Marco answered the plan's four questions as proposed (the list written by a tool, every official map but Complex, the current pictures kept and made smaller, Canals only after he tries it): plan approved, ADR-007 accepted. Code started with task 01.
- 2026-12-16, Code. Marco asked whether a replay's map could fill the screen (a Nuke replay drawn small in a wide black area): added as IX-054, task 05, in this iteration at his choice, the fit only; zoom and pan by hand went to the backlog as IX-055. The tasks after it renumbered.
- 2026-12-16, Code. Tasks 01 to 03 done: the maps tool (`tools/maps/`, 17 tests in `tools/` with the earlier ones) wrote `maps.json` with 69 maps (21 official, 48 Workshop) and the pictures, 24 MB down to 3.0 MB (6 kept, 35 made smaller, 8 renamed from a removed map's name to its item's, 17 from the game's screenshots, 3 from Steam's previews, 14 removed); a second run changes no file and `--check` exits 0. The CS2 server page reads the list (UI: 20 suites, 134 tests; `tsc` and ESLint clean).
- 2026-12-16, Code. Task 05 done (the fit to the area of play; the pixel rule of the plan dropped, see the task). Tasks 06 and 07 done: `check-radars.ts` on the local copies (105 CS2 games) gives iteration 5's shares (the 13 removed maps 99.4 to 100%, only Nuke and Overpass under 95%, their dark floors) in 47 seconds; `fit-radar.ts` gives back Dogtown's correction (scale 3.9465 against 3.9489), Mirage's and Rooftop's numbers within 1%; 24 tests in `tools/`. The skills written; Source 2 Viewer's command-line tool copied to `C:\Users\marco\ixigo-local\s2v\` so that they have a lasting path. `CLAUDE.md` updated (task 09 in part).
- 2026-12-16, Release of iteration 5 checked live (see its file). The local stack rebuilt with this iteration's UI; evaluators started for tasks 02 and 04 (IX-049), 05 (IX-054), 06 and 07 (IX-051).
- 2026-12-16, Evaluate. **Task 04, round 1 [PASS](../evaluations/IX-049-04-r1.md)** with acceptance criteria 1 to 4: 69 tiles in name order on the PC (1920 and 1366 wide) and the phone, each posting its entry's command (the five named ones included), 2.8 MB of pictures a visit, the spinner and the message with `maps.json` held or failed, the RCON and Dem files pages as before, no console error. **Task 02, round 1 [FAIL](../evaluations/IX-049-02-r1.md) on one check not verified:** the map names of Basalt and Boulder could not be compared with their packages, not yet subscribed, nor with games, never played; every other check passed (the 48 items in Steam, the pictures at most 640 by 360 and 2.81 MiB, all 69 looked at, a second run identical, `--check` 0). Outside the contract, for Marco: only the newer Lake item (3219506727) is in the picker, while 19 of our games are on the older one (3070563536); a failed `maps.json` also logs react-query's error with its stack; an empty list shows the heading alone.
- 2026-12-16, Code. Task 08: Marco subscribed to Basalt, Boulder and Canals; the `add-map` skill followed step by step. The items' packages hold `maps/de_basalt.vpk`, `maps/de_boulder.vpk` and `maps/de_canals.vpk` (which settles task 02's open check). Radars and meshes extracted for the three (Boulder's radar 2048 pixels with two floors, Canals' mesh in the CS:GO format); only the two indexes changed besides the new files, and a second run gives the same files. Against their meshes: Basalt 100% of the mesh on the floor and 98.0% of the floor covered, Boulder 100% and 98.3%, Canals 99.5% and 93.7%, its uncovered part the canals' water. What the skill missed, fixed in it: how to find an item's map name inside its package (its own files are named by its id), how to read a low share of the floor covered when the radar draws water, and that a map never played has no replay to show and that the stack is not rebuilt while an evaluator uses it. And in the fit: from the extents alone it landed worse than Canals' own numbers, so it now also starts from the entry's numbers and never reports worse (a test added: 25 in `tools/`). Canals stays out of the picker until Marco has tried it in the game (decision 4); its radar and mesh are ready.
- 2026-12-16, Code. Marco chose one Lake in the picker, the newer item ("only the new one"): nothing changes.
- 2026-12-16, Evaluate. **Task 05, round 1 [FAIL](../evaluations/IX-054-05-r1.md):** every Done when held on the six games at three sizes (the picture placed by the rule to 0.0000 px, the dots on the demo's positions, the maps 1.01 to 1.97 times larger, resizing, smokes, fires and the bomb in place, 400 redraws a second uncapped at 8x), but the story failed twice: the names and icons of the topmost players were cut by the canvas's top edge (the margin left 28 to 40 pixels, a label needs about 43), and an Inferno game whose only player never moved was zoomed 44,000 times into one colour. Outside the contract: 15 games drawn smaller than before (bursts off the picture), floor nobody walked cut on the phone (10.6% of Nuke's), a grey line from Nuke's frame, the walked area cutting icons as before. Marco chose to fix all four with the failures.
- 2026-12-16, Evaluate. **Task 06, round 1 [PASS](../evaluations/IX-051-06-r1.md)** (the 04b shares within a point, Dogtown within 0.06%, Mirage and Rooftop within 1% on the drawn map, 25 tests); notes outside the contract: Nuke's and Overpass's low scores came from the background rule, not dark floors; `--min` passed a demo with nothing measured; `--picture` showed nothing for positions off the picture; fit-radar's README timing. Marco chose to fix all four. **Task 07, round 1 [FAIL](../evaluations/IX-051-07-r1.md):** `after-cs2-update` step 5 did not say to install the parser's packages first, and the skills' radar tool argument ("map name or Workshop id") fails for a Workshop map's name; ten more places where the text was wrong or unclear.
- 2026-12-16, Code. Round 1's fixes: task 05 as in its scope above (UI: 20 suites, 141 tests; `tsc` and ESLint clean); the background rule (a picture with transparent pixels along its border has no background colour: Nuke and Overpass now 100% on every game, every other share unchanged), `--min` and the skipped demos, the blue marks for positions off the picture, the README; the skills' text (step 5's `npm install`, the tool's argument, the other ten points); 26 tests in `tools/`. Round 2 started for tasks 05, 06, 07 and 02.
- 2026-12-16, Test. Marco checked the rebuilt local stack (the CS2 server page, the replays filling their space, on the PC and the phone): "all good", checklist points 1 to 3; point 4 waits for a game night after the release. Round 2 of tasks 05, 06, 07 and 02 still running.
- 2026-12-16, Test. Canals: its radar and mesh stay in the release, the map joins the picker after Marco tries it (IX-056).
- 2026-12-16, Test. Canals added to the picker at Marco's request (`workshop-maps.json`, the map tool run: 70 maps, its picture from Steam's preview, `--check` 0); trying it in the game is IX-056.
- 2026-12-16, Evaluate. **Task 07, round 2 [PASS](../evaluations/IX-051-07-r2.md):** step 5 with `npm install` first parses a demo as in round 1 and `check-replays` builds the night's 5 replays; the radar tool takes a Workshop map by its id and an official one by its name, as the skills now say; `after-cs2-update` finds nothing to change today (the `--check` 0, radars, meshes and weapons extracted again equal to the repository's); `fix-radar` on Dogtown with its fix left out gives the fix back within 0.06%. **Task 06, round 2 [PASS](../evaluations/IX-051-06-r2.md):** 96 per-demo lines as in round 1, Nuke and Overpass 100%; only 5 floor masks changed by the background rule, each now the map's drawing, and wrong numbers still score low (Dogtown unfixed 10.8%, every radar shifted 40/30 pixels puts 87 of 105 games under 95%); `--min` fails a demo with no round or an unreadable header; positions off the picture show as blue marks. **Task 02, round 2 [PASS](../evaluations/IX-049-02-r2.md)** on the list with Canals: 70 maps, 48 of 49 items match their package's map name (Rush by its demos' name), Steam's details for all 49 in one request, the pictures under 640x360 (2.84 MiB), a second run changes nothing. Notes outside the contract, for Marco: step 5's `npm install` rewrites the committed `parsers/DemoParserCS2/package-lock.json` (its name `"p"` becomes the folder's); `--min` still passes a demo whose map has no radar and an empty folder; on some Workshop radars (Palais, Whiterun, Museum, Lake, Bank, Agency, Dizzy) the share stays at 95% or more even with wrong numbers; five small text points in the skills.
- 2026-12-16, Evaluate. **Task 05, round 2 [FAIL](../evaluations/IX-054-05-r2.md):** round 1's two failures are fixed (no name or icon cut in 28 runs at four sizes; the one-position Inferno shows its whole floor), the dots, smokes, fires and the bomb stay on the demo's positions, resizing fits again, 8x at the display's full rate, no console error, Jest, `tsc` and ESLint pass; but the map is drawn smaller than today on 64 of 108 games on the PC (median 0.991x; Dust II 0.934x): where the navigation mesh reaches past the radar picture the view took in floor the picture does not draw (Codewise 0.485x, Pool Day 0.540x), and the label insets were taken from the whole view even where no player stands near an edge. Nuke's frame still shows as a faint line (smoothing reads the left-out ring). Outside the contract: Highland's lower part, with no mesh and no player, falls off the canvas; a phone held sideways loses a fifth of its height to the insets; a facing line can cross a side or bottom edge (fewer than today).
- 2026-12-16, Code. Canals in the rebuilt local stack's picker (70 maps).
- 2026-12-16, Code. Marco's choices on the notes of round 2 (tasks 02, 06, 07): the parser named in its `package.json` and lock (`ixigo-demo-parser-cs2`), so that `npm install` in any folder leaves the lock as it is (checked in a folder of another name); `--min` fails a demo whose map has no radar and a folder with no CS2 demo; the weak check on mostly-floor Workshop radars to the backlog as IX-057; the five text points of the skills fixed, and `fit-radar` now prints the skill's order (add the line, run the radar tool, then check).
- 2026-12-16, Code. Task 05, round 2's fixes, with Marco's reading of the first Done when ("Room for names": larger than today except where players stood at the picture's edge, by their labels' room): the floor counted on the picture only; the label room kept around the players' box, not the whole view; the walked area's label room taken from its margin; the picture's outer ring cut off into a picture of its own before drawing. Simulated on round 2's 108 radar games: on the PC a median of 1.06x today's size, 13 under 1 (0.92x to 1.0x, players at the picture's top edge or past it), on the phone 1 under 1 (0.992x). UI: 20 suites, 145 tests; `tsc` and ESLint clean. Round 3 started on the rebuilt stack.
- 2026-12-16, Evaluate. **Task 05, round 3 [FAIL](../evaluations/IX-054-05-r3.md):** round 2's failures fixed (no map smaller because of its mesh: Codewise and Pool Day 1.000x, Museum 1.094x; the label room only near an edge: 13 of 108 radar games under 1x on the PC, median 1.062x, 1 on the phone; Nuke's frame gone at four sizes), the picture placed by the rule to 0.0000 px in 648 runs, dots, smokes, fires and the bomb on the demo's positions, nothing cut, resizing, 8x, console, Jest, `tsc` and ESLint as required. It fails on the size of the label room where it costs size: `labelInsets` keeps 48 pixels above the topmost players on the PC (38 at 1350 by 800, 35 on the phone) where the tallest label drawn reaches 41.8 (31.7, 29.0), since the icon's pad is counted twice and the names' shadow sits below the icon; so the 13 games give up to 1.2% more scale than their labels need, and five game and size pairs (Fachwerk, Maginot, Dust II 2024-03-04, Ravine) are under 1x where the labels alone would leave them at today's size. Outside the contract: Highland's lower part a little more off the canvas (23.9%, the map larger); a phone held sideways loses less (median 0.968x, was 0.851x), with more facing lines past an edge on Palais (28 positions, 2 today); the phone's side room 6 pixels where the dot needs 4.75. The third round's open failure goes to Marco (process).
- 2026-12-16, Code. Marco's choices on round 3's open failure and notes: "Fix, check myself" (no fourth round; the code review of task 10 reads it too) and the notes outside the contract of rounds 2 and 3 as one backlog item, IX-058. The label room is now what a label paints: the dot, the gaps, the name, the icon's box, its 1-pixel outline and half a pixel for the icon's snap to the screen's pixels above; the dot and its outline at the other edges (`ICON_OUTLINE` in `weaponIcons.ts`, `DOT_OUTLINE` in `drawPlayers.ts`). UI: 20 suites, 145 tests; `tsc` and ESLint clean.
- 2026-12-16, Evaluate. Task 05 after round 3, checked by Claude with round 3's own scripts on the rebuilt stack (`main.ceffe085.js`), as Marco chose: no name or icon cut in 28 runs (seven games at four sizes) nor in the four runs whose estimate came within half a pixel of the top (the painted pixels 1 to 3 pixels below it); the six games of the first Done when placed by the rule (0.0000 px, no map pixel different), at 1.765x, 1.313x, 0.994x (Dust II, its labels needing 0.996x), 1.189x and 1.507x on the PC and 1.020x to 1.134x on the phone, the walked area at 1.000x; the sweep of 111 demos: on the PC a median of 1.065x, 12 of 108 radar games under 1x (Dust II, Overpass, Mills, Edin, Palais, Bunker: players at the picture's top edge; Italy: players past it), on the phone 1, each within 0.3% of what its painted labels need (round 3: 1.2%); one run, Fachwerk at 1350 by 800, at 0.999x where its labels alone would allow 1.000x (the room's rounding to whole pixels and the icon's half-pixel snap); no dot off, no page error.
- 2026-12-16, Evaluate. Task 10's code review: nothing serious; findings 1 to 4 fixed, 5 added to IX-058 (table in task 10).
- 2026-12-16, Test. **Accepted by Marco** on the rebuilt local stack with the final UI (`main.ceffe085.js`): checklist points 1 to 3 again after rounds 2 and 3 and Canals, on the PC and on the phone ("All good"); his go-ahead to commit, push, open the pull request and merge it. Point 4 waits for a game night after the release. Before the commit: UI 20 suites, 145 tests, `tsc` and ESLint clean; the builder's 42 tests; the tools' 26 tests and type check.
- 2026-12-16, Release. Committed as 8a9757ff (139 files), pushed, [PR #207](https://github.com/marcosolina/csgo_util/pull/207) opened and merged with Marco's go-ahead (bypass rules, merge commit d9c0ba3d, 19:23 UTC); Jenkins build #16 of IxiGoDeploy started 10 seconds later.
- 2026-12-16, Release. Jenkins build #16 finished with SUCCESS in 27 minutes: 1,432 demos parsed again, the same 21 failing as before (IX-024), no match saved twice. On the live site the CS2 server page lists the 70 maps of `maps.json` (70 tiles, the accepted `main.ceffe085.js`), and the 2026-12-14 Nuke replay plays with its map filling the canvas's height, centred: **live**. Checklist point 4 waits for the next game night.
- 2026-12-16, Review. The code review was task 10; the retrospective is above. Iteration 7 started the same day.
