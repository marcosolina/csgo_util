# Iteration 5: every map's radar

**Status:** Review: live since 2026-12-16 · **Started:** 2026-12-16 (plan approved by Marco the same day) · **Accepted:** 2026-12-16 on the local stack · **Merged into `main`:** 2026-12-16 (PR #206); deployed the same day (Jenkins build #15)

## Goal

Every replay whose map is installed on the development PC shows that map's real radar instead of the walked area, lined up with the players, and each Lake game its own Lake. Moved up by Marco on 2026-12-15: "it will be more beautiful to see the radars when the replay is running". Merged into `main` once Marco accepts it (process.md).

## Scope

| ID | Type | Title |
|---|---|---|
| IX-041 | Task | Extract the radar of every map on the development PC |
| IX-042 | Spike | Every map's radar: what the files give, whether it lines up, two items with one name (done) |
| IX-043 | Story | The replay starts playing when it opens (Marco's wish of 2026-12-16, added during the Code phase) |

## Decisions already taken by Marco

- **Radars before the panels** (2026-12-15): this iteration comes before milestone 3.
- **Both floors of two-floor maps stay with IX-015** (2026-12-15, now iteration 10).
- **Two Workshop items with one map name** (2026-12-16): the radar and the mesh are picked by the demo's Workshop item (option 1 of [IX-042](../research/IX-042-every-radar.md#options)), written up as [ADR-006](../decisions/ADR-006-radars-by-workshop-item.md), accepted with this plan.
- **The tools in TypeScript** (2026-12-16, Marco's question "can we use typescript instead javascript?"): see decision 5.

## Decisions

Agreed with Marco on 2026-12-16 with the plan: 1 and 2 as proposed; 3: Marco asked whether Chalice's radar can be had after all, and it can (rewritten below); 4: Marco subscribed to all 13 items; 5 added at his request.

1. **The pictures stay PNG, 15 MB in the repository** (about 45 pictures), as the game gives them. A replay loads one picture: most under 700 KB, at most 1.4 MB (cs2_whiterun), once per visit. Making them smaller (WebP, fewer colours) needs an encoder the scripts do not have today; possible later if the phone finds them slow.
2. **The lower floors are extracted and committed now** (de_nuke, de_train, de_vertigo, cs_militia, ar_baggage; about 0.6 MB), since the same run gives them; the viewer uses them only with IX-015 (iteration 11). Until then a player on a lower floor is drawn over the upper picture, as on Inferno today.
3. **de_chalice gets its radar with measured numbers** (changed on 2026-12-16 after Marco asked whether it could be had): the item's picture is right but its overview's scale is about twice too big (6.22 instead of 3.09). Fitted on two of its games by matching the outline of where the players walked to the drawn floor, the numbers pos_x -1512, pos_y 1585, scale 3.091 put 98.8% of the positions on the floor with 98.3% of the floor walked, and 97.3% of a third game's positions ([IX-042](../research/IX-042-every-radar.md#addendum-2026-12-16-chalice)). The tool applies them to that item only, with the reason beside them; Chalice has no mesh, so its smokes stay discs.
4. **The 13 Workshop items of our demos that are not on the PC** (59 games: bunker, de_cbble_csgo, pertormancer_test_coastline, cs_assault, cs_agency, de_maginot, de_mission, de_thera, de_highland, de_biome, de_codewise_cs2, de_dust_hr, de_sevirno_prefab; ids in [IX-042](../research/IX-042-every-radar.md#open-points)): if Marco subscribes to them in Steam before task 04, they are extracted with the rest (those still on the Workshop); otherwise they keep the walked area and can be added any time later by running the tools again.
5. **The tools become TypeScript:** `extract-radars.ts`, `extract-navmesh.ts` and, so the three stay alike, `extract-weapons.ts`, with one shared module (Source 2 Viewer calls, the rule that picks the Workshop item). Node 22.18 or later runs them as they are (`node tools/radars/extract-radars.ts`, nothing to install; Node 24.16 here); a `tools/package.json` with TypeScript and Node's types as development packages type-checks them (`npm run check` in `tools/`).

## Acceptance criteria

**IX-041, every map's radar:**

1. A replay of any map whose radar is on the PC shows that radar, with the players on its floor (on the drawn floor, not on the background, at the moments checked), on the PC and on the phone.
2. Each Lake game shows its own Lake: the games of item 3070563536 (until 2026-04-13) its radar, the games of 3219506727 (since 2026-04-27) theirs; smokes and fires of each spread over its own floor.
3. The Rush games (the demos say `cs_rush_d_prefab`) and the Pool Day games show their radar.
4. A game on a map without a radar (de_rooftop, de_palais when this was written; since task 04b de_cbble_csgo and pertormancer_test_coastline, whose Workshop items ship none) shows the walked area and its note, as today; de_chalice shows its radar with the corrected numbers (and de_dogtown since task 04b).
5. A game whose positions fall outside its radar's picture shows the walked area and discs with a note, never a wrong map.
6. Everything else as before: iterations 2 to 4's criteria still pass.

**IX-043, the replay plays when it opens:**

1. Opening a replay starts it playing at 1x from the start of round 1 as soon as the map shows, on the PC and on the phone; the space bar and the play button pause it as before, and the other controls behave as before; a playing replay pauses while its tab is hidden and carries on when it is shown again.

## Tasks

In pick-up order. Each has a `Done when` list the evaluator grades; the last column says whether the evaluator runs on it.

| # | Task | Evaluator |
|---|---|---|
| 01 | The replay carries the demo's Workshop item (parser) | Checked with 06 |
| 02 | The radar tool: every map, the map's own package, names as the demos give them, `@item` entries | No: checked through its output in 04 |
| 03 | The mesh tool: the same entries | No: checked through its output in 04 |
| 04 | Every radar and mesh extracted and committed | Yes: against the demos, one per map and item |
| 05 | The viewer picks the entry by the Workshop item, with the guard (React) | Checked with 06 |
| 06 | End to end | Yes: the story end to end, PC and phone |
| 05b | The replay plays when it opens (IX-043) | Checked with 06, round 2 |
| 07 | Docs | No: docs only |
| 08 | Code review and Marco's checklist; merge after his acceptance | No |

### 01 · The replay carries the demo's Workshop item (parser)

**Scope.** In `parsers/DemoParserCS2/replay`: `demo.addons`, the header's `addons` as it is (a string; null when the header has none), in `buildReplay.ts`, `format.ts`, `FORMAT.md` and the viewer's `replayInterfaces.ts` together (ADR-004: an additive field, format stays 2). A test for a header with and without `addons`.

**Done when.** Checked with 06: the replays of the eight local demos and of a Lake game of each item carry the header's `addons`; every other field unchanged; the tests and `tsc` pass.

### 02 · The radar tool: every map, the map's own package, names as the demos give them, `@item` entries

**Scope.** `tools/radars/extract-radars.js` and its README, rewritten in TypeScript as `extract-radars.ts` (decision 5) with the shared module `tools/lib/` and the weapons tool converted alike, plus `tools/package.json` and `tsconfig.json` for the type check:

- **Every map with no argument**, as the mesh tool does: every `maps/*.vpk` of the install and every Workshop item with a package (CS:GO-era items without one skipped quietly).
- **Official maps:** the overview and picture from `pak01_dir.vpk`, or else from the map's own package (`maps/ar_pool_day.vpk`); a map with neither (de_poseidon, de_debris, de_eldorado, the lobby and preview maps) reported and skipped.
- **Names:** a Workshop radar is stored under its overview's name, the same as the item's map package in every item on the PC; a name our demos give that the item no longer has gets an alias by hand (Rush: our demos say `cs_rush_d_prefab`, the item was renamed `cs_rush_d` since). Changed during the Code phase: the plan first said the name would come from the map package, which turned out to be `cs_rush_d` too.
- **The picture:** the overview's `"autogenerated_tga" "1"` means the `_tga` picture, taken before a `_psd` (added after the evaluation of task 04: Cobblestone's `_psd` is another drawing).
- **Two items with one name** ([ADR-006](../decisions/ADR-006-radars-by-workshop-item.md)): the plain entry from the official files, else the item already in `radars.json`, else the newest item; each other item as `<map>@<item>`, its pictures named the same way. The rule lives in one module both tools use.
- **Numbers corrected by hand:** a short list in the shared module, by map and Workshop item, with the measured numbers and the reason (de_chalice 3070852091: the overview's scale is about twice too big, IX-042); applied only when the item matches.

**Done when.** Checked through its output in 04: one command with no map named writes every radar of the PC; `npm run check` in `tools/` passes; the weapons tool writes the same `weapons.json` as before, byte for byte; the README says how it chooses and how to add a map.

### 03 · The mesh tool: the same entries

**Scope.** `tools/navmesh/extract-navmesh.js` and its README, rewritten as `extract-navmesh.ts` on the shared module: instead of keeping one mesh per map name, the plain entry by the same rule as the radars (so a map's mesh always comes from its radar's item) and each other item as `<map>@<item>.json.gz`; names from the map package, as today.

**Done when.** Checked through its output in 04: `navmeshes.json` has `de_lake` from 3219506727 and `de_lake@3070563536` from the older item; every other entry as today.

### 04 · Every radar and mesh extracted and committed

**Scope.** Both tools run with no map named on the development PC (after Marco's Workshop subscriptions, decision 4); the pictures and both indexes committed in `services/IxigoUi/src/reactapp/public/radars/` and `navmeshes/`. The run reports what it skipped and why.

**Done when.**
- Every radar and mesh the PC has is in the indexes (39 radars, 40 with the second Lake, more with new subscriptions), every entry's files present, and running both tools again gives the same files byte for byte.
- On the newest demo of each (map, item) pair of `X:\` that has a radar: 95% or more of the player positions on the radar's drawn floor, or, where the floor is dark like the background (Nuke, Overpass, Cobblestone), the positions drawn on the radar and shown to lie on its floor.
- Each Lake demo lines up with its own item's radar and mesh (95% or more of the positions on or within 16 units of the mesh); the Rush and Pool Day demos line up with theirs.

### 04b · The maps Valve removed, from their Workshop items

**Scope.** Added on 2026-12-16 at Marco's request: 13 maps of our CS2 games have no radar because Valve shipped them for a while and then removed them from the game (de_rooftop, de_palais, de_mills, de_whistle, de_edin, de_dogtown, de_jura, de_golden, de_palacio, cs_alpine, de_fachwerk, de_debris, cs_shelter). Their authors' Workshop items still exist; Marco subscribed to all 13 (3536622725, 3257582863, 3152430710, 3308613773, 3328169568, 3414036782, 3261289969, 3286163323, 3249860053, 3221491619, 3442040035, 3539217452, 3737179295) while the game was updating. Both tools run again with no map named once the downloads and the update are done, so the files of the update are taken too; the new and changed files committed. The demos name these maps without a Workshop number in `addons`, so they take the plain entry (`<map>`): no code change. de_debris is in the game's install without a radar picture: its entry comes from the Workshop item if the item has one.

**Done when.**
- Each of the 13 items is in the indexes with its radar and mesh, or the run says why not (no radar in the package, no overview); running both tools again gives the same files byte for byte; what the game update changed in the other entries is listed.
- On every game of these maps on `X:\` (copied to the local folder): 95% or more of the positions on the radar's drawn floor, or else the entry is left out (the walked area stays) and the reason noted, as the guard would.
- In the viewer on the local stack, a game of de_rooftop and one of de_palais show their radar with the players on its floor, and their smokes spread over their mesh.

### 05 · The viewer picks the entry by the Workshop item, with the guard (React)

**Scope.** One helper gives a replay's keys (`<map>@<id>` for each Workshop id in `demo.addons`, then `<map>`) and both the radar (`useReplayContent.ts`) and the mesh (`useNavMesh.ts`) take the first key their index has; the mesh files' name check accepts `@`. The guard: when more than 5% of the replay's player positions (a sample over every round) fall outside the radar's picture, the radar and the mesh are dropped for the walked area and discs, with the note "The radar of <map> does not match this game: the map is drawn from where the players walked". Jest tests: the keys, an item with its own entry, an item without one, no `addons`, the guard on a made-up replay.

**Done when.** Checked with 06; Jest, `tsc` and ESLint pass.

### 05b · The replay plays when it opens (IX-043)

**Scope.** `ReplayViewer.tsx` starts the playback clock once the viewer shows (the page is ready: the replay, the radar picture and the mesh loaded); nothing else changes. A test that the clock plays after the viewer mounts. A page opened in a background tab starts when it is first shown, so the game does not run unseen (added while coding). The page waits for the map at most 10 seconds once the replay has arrived (Marco's choice of 2026-12-16, after the evaluator of round 1 saw the page wait forever for a picture that never answers): then the replay plays on the walked area with the note "The radar of <map> is still loading: the map is drawn from where the players walked until it comes", and the radar takes its place when it comes. After round 2 (Marco's choices of 2026-12-16): the radar picture's done flag belongs to the radar it was loaded for (`useRadarPicture.ts`), so a late radars.json no longer shows a wrong note for a frame or the viewer twice; a replay playing when its tab is hidden pauses and carries on from there when the tab is shown again (`playWhileShown` in `playback/autoplay.ts`); the comments say that a mesh which has not come 10 seconds after it was asked for is given up.

**Done when.** Checked with 06 (round 2, since Marco asked for it while round 1 was running): the replay is playing right after it opens, at 1x, from the first tick of the replay; pause, speed, seeking and the round buttons behave as before; a page opened in a background tab starts when shown; with radars.json or the radar picture held back, the replay starts 10 seconds after it arrived on the walked area with the loading note, and the radar takes its place once released, the players on its floor; Jest passes. Round 3, after the fixes: with radars.json held and released before and after the 10 seconds, on de_chalice and de_mirage, on the PC and the phone, the viewer shows once, with one clock, and never with "No radar for <map> yet"; a playing replay pauses while its tab is hidden and carries on from the same tick when shown; a replay paused by hand stays paused when its tab is shown again; the replay still plays as it opens and a background tab still waits until shown; Jest passes.

### 06 · End to end

**Scope.** The story's acceptance criteria in Chrome on the local stack, on the PC and at 390 by 844.

**Done when.**
- At ten or more moments in a game of each of de_mirage, de_dust2, de_nuke, de_cbble, a Lake of each item, cs_rush_d_prefab and two other Workshop maps, the players' dots lie on the radar's floor (measured against the demo's positions and the radar's numbers).
- A game of a map without a radar (de_rooftop when this was written; since task 04b de_cbble_csgo 2025-06-30 or pertormancer_test_coastline 2025-08-11) shows the walked area and its note, a game of de_chalice its radar with the players on its floor; a replay with its `addons` or positions altered so that they fall outside the picture shows the guard's note and the walked area.
- The first view of the largest radar (cs2_whiterun) is reported, on the PC and with the phone's network throttled to fast 4G.
- Iterations 2 to 4's criteria still pass; 8x stays at 50 frames a second or more.

### 07 · Docs

**Scope.** The root `CLAUDE.md` (the recurring changes for a radar and a mesh: one command for every map, the `@item` entries, the aliases and corrected numbers by hand), both tools' READMEs, `FORMAT.md` (task 01), `docs/roadmap.md`, the ADR index, the tracking files.

**Done when.** A fresh session can find from `CLAUDE.md` how to add a map's radar and mesh, and what happens when two Workshop items share its name.

### 08 · Code review and Marco's checklist; merge after his acceptance

A fresh agent reviews the change, reading only; then Marco's checklist (below); then, once he accepts, the pull request into `main` and its merge with his go-ahead (process.md).

**Review findings (2026-12-16, an agent that only read the code and ran scratch checks: every one of the 92 local replays built and run through the lookup and the guard, the tools run into scratch folders; nothing serious) and what becomes of them:**

| # | Finding | What becomes of it |
|---|---|---|
| 1 | The plain entry's owner can differ between the tools: the mesh tool sees an official map wherever `maps/<map>.vpk` has a nav, the radar tool only where the game ships a radar, so a Workshop item named like an official map without a radar (de_debris, de_eldorado, de_poseidon) would get the plain radar over the official floor. No such pair on the PC today | Fixed: a name is official when the install has `maps/<map>.vpk`, in both tools, whatever the run extracts |
| 2 | When the official map takes the plain entry from a Workshop item, the item's entry is overwritten instead of moving to `<map>@<item>` (a map Valve makes official later) | Fixed: the displaced item's entry and files move to `<map>@<item>` (printed as `moved`) |
| 3 | The plan's "names from the item's map package" is not what the tool does: it names a radar by its overview, which matches the map package in every item on the PC, and Rush's rename is handled by the alias | Done: the plan (task 02) and the README say what the tool does |
| 4 | No tests for the shared entry rule (`keysOf`, the aliases, the corrections) nor for the page's wiring (the mesh dropped with a radar that does not fit, the mesh chosen by its `@` key) | Added `tools/lib/maps.test.ts` (7 tests, `npm test` in `tools/`); the page's choice moved into `chooseMap` in `mapEntry.ts`, with 6 Jest tests (done with task 05b) |
| 5 | Source 2 Viewer writes `exceptions.txt` into the current folder when a call fails, which is the repository in the documented usage | Fixed: the tools run it in the temporary folder (the paths given on the command line made absolute first); `exceptions.txt` added to `.gitignore` |
| 6 | Small: `addonsOf` trims while its comments say "as it is"; Chalice's reason says "fitted on three games" (two, checked on a third); two comments in the UI still say the keys are only map names; the old warning about floors of different sizes was dropped in the port; `CLAUDE.md` was to list the maps left out (none is, since Chalice is corrected) | Fixed (the floor size warning is back), and the plan's task 07 says "the aliases and corrected numbers" |

## Test checklist (Marco, in the browser)

On the local stack before the merge (`.\local-stack.ps1 up` in `docker\local`, then `http://localhost:8086/ixigoui/demfiles`), then on the live site.

1. **It plays by itself** when you open a replay (IX-043), and pauses while you are on another tab.
2. **Maps you know** (Mirage, Dust2, Nuke, a Workshop map or two): is the radar the map you played, and are the players where you remember?
3. **Lake:** a game from before April 2026 and one after.
4. **Two-floor maps** (Nuke, Train, Vertigo): only the upper picture for now; is it good enough until iteration 11?
5. **A map without a radar** (Cobblestone CS:GO of 2025-06-30, Coastline of 2025-08-11): the walked area as today; **Rooftop, Palais** and the other maps Valve removed now with their radars; **Chalice** and **Dogtown** with their corrected radars.
6. **On your iPhone:** how long the first radar takes to show.
7. **What you would like different.**

## Retrospective

Written on 2026-12-16, after the release. The code review with a fresh eye was task 08 (findings above).

- **What went well.** Measuring before deciding paid again: the alignment of every radar against our own games found Chalice's wrong scale, the Cobblestone picture that does not match its numbers, and the two Lakes, before any viewer code was written. Fitting Dogtown's numbers to its navigation mesh needed no game at all and agreed with the one game we have (99.4%). The evaluator caught what the builder had passed: a stale "done" flag that flashed the wrong note, Chalice drawn twice, and the missing pause in a hidden tab.
- **What did not.** Reading about forty Workshop pages in a row got the PC blocked by Steam for a while; Steam's public item details answer the same question for every item in one request, and the tools and skills now use only that. One claim in the phase log ("Palais 100%") was a rounding of a single measure and had to be corrected from the evaluator's; numbers in the log now come from a named measurement. The plan said the radar names came from the map package, which turned out not to hold for Rush: the task text was rewritten during the Code phase.
- **Carried forward.** The scripts that measured and fitted the radars stayed outside the repository; they move into `tools/` with the skills of iteration 6 (IX-051), with Dogtown's 2048 pixel picture as a possible improvement of the radar tool. The lower floors wait for IX-015 (iteration 11).

## Research

- [IX-042](../research/IX-042-every-radar.md): every map's radar, the alignment with our demos, the two Lakes.
- [IX-004](../research/IX-004-map-pictures.md) (iteration 1): where the radars are in the game files.

## Phase log

- 2026-12-16, Research. Iteration 4 is live (PR #205, Jenkins build #14, checked on the live site). Spike IX-042: the radar tool run on every official map and Workshop item of the PC (39 radars, 15 MB, 30 s); the 584 CS2 demos on `X:\` read by header (map name and Workshop item); the positions of one demo per map and item projected on its radar. They line up except de_chalice; two Workshop items named de_lake with different coordinates (19 and 3 games); Rush's radar named `cs_rush_d` for demos that say `cs_rush_d_prefab`; ar_pool_day's radar in its own package; 478 of 584 games (82%) covered. Marco asked for the options for two radars of one map name, then chose option 1 (by the demo's Workshop item).
- 2026-12-16, Plan. The plan above and [ADR-006](../decisions/ADR-006-radars-by-workshop-item.md) (proposed) written for Marco's approval. No application code before it.
- 2026-12-16, Plan approved by Marco: the pictures as PNG and the lower floors as proposed; he subscribed in Steam to the 13 missing Workshop items (Claude opened their pages in Chrome); he asked for the tools in TypeScript (decision 5) and whether Chalice's radar can be had after all. ADR-006 accepted. The newest demo of each of the 86 (map, item) pairs of our CS2 games copied from `X:\` to the local stack's folder (84 copied, 4.7 GB). Phase: Code.
- 2026-12-16, Code. Chalice: the item's radar picture is right and its scale about twice too big; numbers fitted on two games (98.8% of positions on the floor, 98.3% of the floor walked) and checked on a third (97.3%). Decision 3 rewritten: Chalice gets its radar with these numbers.
- 2026-12-16, Code. **Task 01 done:** `demo.addons` in the builder (`addonsOf` in `demoFile.ts`, 2 new tests, 42 in all), `format.ts`, `FORMAT.md` and the viewer's `replayInterfaces.ts` (a replay without it reads as null); the two Lake demos give 3070563536 and 3219506727. **Tasks 02 and 03 done:** the three tools rewritten in TypeScript on `tools/lib/source2.ts` and `tools/lib/maps.ts` (the entry rule of ADR-006, the alias `cs_rush_d_prefab` for Rush, renamed `cs_rush_d` in its item since our games, and Chalice's measured numbers), `tools/package.json` and `tsconfig.json` (`npm run check` passes); the weapons tool writes the same `weapons.json` byte for byte as the old one and as the committed file; READMEs rewritten. Marco's 13 subscriptions downloaded once Steam ran: 11 have a radar (de_cbble_csgo and pertormancer_test_coastline ship none). **Task 04 run:** 52 radars (58 pictures, 21 MB) in 40 s and 56 meshes (3.4 MB) in 54 s, plus the Rush alias in both indexes; the 42 meshes already committed come out byte for byte the same; every radar's mesh from the same item; a second run gives the same files. A first check of the newly covered maps on their newest demo: 98.5 to 100% of the positions on the drawn floor (both Lakes on their own radar 100%). **Task 05 done:** `mapEntry.ts` (`mapKeys`, `entryFor`, `radarFits`), used for the radar and the mesh in `useReplayContent.ts`, the guard's note `radarMismatch`, the mesh file names may hold `@`; 12 new Jest tests, 106 in all, `tsc` and ESLint clean. **Task 07:** `CLAUDE.md` and the READMEs. Evaluator on task 04 running; local stack being rebuilt for task 06.
- 2026-12-16, Code. Marco asked that the replay start playing when it opens: IX-043, added to this iteration as task 05b, to make once the evaluators of round 1 (tasks 04 and 06) and the code review, all running, are done.
- 2026-12-16, Evaluate. **Task 04, round 1 [FAIL](../evaluations/IX-041-04-r1.md)** on Cobblestone alone: 70 of the 71 (map, item) pairs of our demos with a radar have 95% or more of their positions on the drawn floor (six of them checked by eye on textured pictures), both Lakes on their own radar and mesh, Rush and Pool Day too, every file present and a second run byte for byte; but de_cbble had 74.5%, the positions on transparent pixels past both ends and in a passage. Cause: pak01 ships two Cobblestone radars and the tool took the `_psd`, while the overview says `"autogenerated_tga" "1"`; the `_tga` puts 100% of the same game on its floor (IX-042 had blamed a dark floor: wrong). Fixed: with that flag the `_tga` comes first (Bunker, the only other flagged map with both, 99.9% either way; Chalice's two are the same texture). Its notes: the older Lake's CS:GO mesh lacks areas on rocks and the house's upper floor (89.3% of positions near it counting height), so a smoke thrown there may be a disc. **Code review** done, findings and fixes in the table under task 08. Tools re-run: only `de_cbble.png` and Chalice's reason text change; a second run identical. Round 2 of task 04 next.
- 2026-12-16, Evaluate. **Task 04, round 2 [PASS](../evaluations/IX-041-04-r2.md):** de_cbble on its `_tga` picture 99.1% of the positions on the floor (100% within 2 pixels), mesh 99.5%; the other 70 pairs as in round 1 (65 by the automatic test, 6 by eye on textured pictures); both Lakes on their own radar and mesh and 0% on the other's; the tools run with no map named, with maps named, with relative paths and with the older Lake alone give the repository's files byte for byte; a faked displaced item moves to `@`; `exceptions.txt` goes to the temporary folder; 7 tool tests. Its notes fixed after it: a README line still said Chalice was fitted on three games, and the tools printed "replaces" for an entry they had just moved. Its other note, for Marco: some meshes lack areas at height (the older Lake 89.3% of positions near them counting height, de_codewise_cs2 88.0%, de_westwood 92.5%, de_thera 94.0%, cs2_whiterun 94.8%), so a smoke or fire thrown on a roof or a rock there may be a disc.
- 2026-12-16, Code. Code review (the table under task 08): every finding addressed but one, the page's choice of radar and mesh moved into a pure function in `mapEntry.ts` with Jest tests, which comes with task 05b.
- 2026-12-16, Evaluate. **Task 06, round 1 [PASS](../evaluations/IX-041-06-r1.md) on the working tree:** all 92 CS2 demos opened, 76 on the radar ADR-006 predicts and 16 on the walked area with its note; dots 0.02 to 0.32 px from the demo's positions, every listed game 100% on the floor (mirage 54 of 55, one against a wall); each Lake on its own radar and mesh; Rush through its alias; Chalice 41 of 41; the guard and its 4.5% control as expected; Whiterun's first view 0.34 s on the PC, 4.42 s on a phone over fast 4G (its 1.4 MB picture 1.9 s). The running stack still served Cobblestone's older picture (built 18 minutes before the `_tga` fix), so the stack is rebuilt before Marco's checklist. Noted outside the contract: two CS2 demos named `*-IXI-GO__Monday_Nights.dem` get no Watch button (since IX-009); the page waits with no time limit when `radars.json` or a picture never answers; a 2025-12-29 rooftop replay leaves out a living player (builder); the frame rate could only be read as redraw time on this 32 Hz remote display.
- 2026-12-16, Plan. Marco asked for an automated Playwright suite replacing `tools/IxigoIntegrationTests`, the next iteration if the evaluators' throwaway scripts are worth keeping: they are in part, so IX-045 is iteration 6 and the realistic effects (IX-044) move to 7, the panels to 8, two-floor maps to 9, the merge leftovers to 10.
- 2026-12-16, Code. **Task 05b done:** the viewer starts the clock as it mounts (`startWhenShown` in `playback/autoplay.ts`; a page opened in a background tab starts when first shown); Marco chose a 10 second limit on the wait for the map with the radar swapped in when it comes (`pageState.ts`, its new note `radarLoading`); the code review's last finding done (`chooseMap` in `mapEntry.ts`). New Jest tests: 6 for the map choice, 3 for autoplay, 2 for the viewer (it plays once mounted, pauses when it goes away), 4 for the page's states; UI 18 files, 121 tests, `tsc` and ESLint clean. The local stack rebuilt (dem-manager and UI).
- 2026-12-16, Plan. Marco added IX-047 (back from a replay to the Dem files page as it was left) and put it right after the automated tests, with the Watch buttons of the Stats pages (IX-038, IX-039) as iteration 7; the realistic effects move to 8, the panels to 9, two-floor maps to 10, the merge leftovers to 11.
- 2026-12-16, Evaluate. **Task 06 with task 05b, round 2 [PASS](../evaluations/IX-041-06-r2.md)** on the rebuilt local stack, all 18 checks: the stack serves the working tree's files byte for byte and de_cbble has 41 of 41 dots on the floor (99.1% of the game's positions); the replay plays at 1x from its first tick as the viewer shows, on the PC and the phone, by deep link and by Watch; a background tab waits until it is shown (checked over raw CDP, because Playwright reports every tab as visible); with radars.json or the picture held back the viewer shows 10.04 to 10.06 s after the replay on the walked area with the loading note, and the radar takes its place 0.01 to 0.06 s after the release with the clock running on; round 1's endless wait is gone; the 92 replays are byte for byte round 1's and round 1's results hold. 8x graded on runs with the frame limit off (368 to 548 redraws a second), this display being 32 Hz. Noted outside the contract: a wrong "No radar for <map> yet" note can show for one frame when radars.json comes after the viewer; on de_chalice (a radar with no mesh) a radars.json that comes after the replay but within the 10 s makes the viewer show, vanish and show again, so the replay starts twice (both from the picture's done flag, still true from the render without a radar); a mesh that comes after 10 s never replaces the discs (its fetch gives up at 10 s), though two comments say it does; a map with no radar reads "still loading" while radars.json is held; a replay already playing runs on in a hidden tab (as before); the first frame is 0.05 to 0.25 s in; round 1's other notes are still open; 503 answers under its parallel load, each retried by the page.
- 2026-12-16, Code. Marco chose after round 2 to fix its notes on the map wait now, with a short round 3, and to pause a playing replay while its tab is hidden. Done: the radar picture is loaded by `useRadarPicture.ts`, whose done flag belongs to the radar it was loaded for, so the render where a late radars.json brings the radar is no longer counted as ready (4 Jest tests, one that records every render); `playWhileShown` replaces `startWhenShown` and also pauses a playing replay while the tab is hidden, carrying on when it is shown, a replay paused by hand staying paused (5 tests); the comments in `useReplayContent.ts` and `pageState.ts` say that a mesh is given up 10 seconds after it is asked for. UI 19 files, 127 tests, `tsc` and ESLint clean.
- 2026-12-16, Evaluate. **Task 05b, round 3 [PASS](../evaluations/IX-041-06-r3.md),** every statement of its Done when: with radars.json held and released before and after the 10 s, on de_chalice and de_mirage, PC and phone, the viewer was added once and never removed, one clock, and "No radar for <map> yet" in no React commit, no DOM change and no painted frame (8 runs, and 10 more at the edges, among them a release within 50 ms of the timer); round 2's Chalice case now shows once; a playing replay pauses when its tab is hidden (another tab in front, the window minimised) and carries on from the same tick, at its speed, in all 12 cases; paused by hand it stays paused; it still plays as it opens and a background tab still waits; Jest 19 files, 127 tests, `tsc` and ESLint clean; the short regression (picture held, the controls, the end, rooftop, both Lakes) as in round 2. Noted outside the contract: the mesh's 10 s cover the start of its answer and its body gets 10 more, so the comments now say so; no listener left behind after leaving the page; a locked phone not reproduced (only a hidden tab and a minimised window).
- 2026-12-16, Plan. Marco added IX-048 (the replay's round and time in its address, and a dialog that shares the replay or the current moment minus 5 seconds, with Copy and Share buttons) and made it part of iteration 7, with IX-039, which needs the same round parameter.
- 2026-12-16, Plan. Marco asked for an iteration on the CS2 server page's map picker (maps that no longer load, such as Palais; official maps missing, such as Italy and Office; Canals) and made it the next one: IX-049 with its research IX-050 are iteration 6, and everything after moves down one (automated tests 7, getting to and from a replay 8, realistic effects 9, the panels 10, two-floor maps 11, the merge leftovers 12).
- 2026-12-16, Code. Task 04b added at Marco's request: the 13 maps of our games that Valve removed from the game (Rooftop, Palais and 11 more) get their radars and meshes from their authors' Workshop items. Found with Steam's public item details after the Workshop pages, read one by one to check their titles, got the PC blocked for about 15 minutes; Marco subscribed to all 13 while CS2 was updating.
- 2026-12-16, Code. **Task 04b done, before its evaluation:** the downloads and the game update finished (build 27215354), both tools run with no map named: 65 radars (73 pictures, 27.5 MB) and 69 meshes (3.8 MB), the 13 new maps in both indexes; the update changed none of the files already there (byte for byte). On every game of these maps on `X:\` (32 games, read only): 99.5 to 100% of the positions on the radar's floor for 12 maps (Palais 100% in all 12 games), Debris 99.9% on its Workshop radar; Dogtown 10.8% (76% outside the picture), its overview's scale too small like Chalice's, a fit on our only Dogtown game reaching 95.1% at best, so the guard draws its walked area with its note; the 2025-12-29 Rooftop game has no rounds (IX-046). Our Debris game names the map without its item, and the game ships de_debris without a radar: an alias `de_debris` in `tools/lib/maps.ts` gives it the item's radar, with two new rules (an alias never replaces an entry of the official map itself, so the official mesh stays; an alias copy is never moved as a displaced item nor copied as an alias target), 2 new tests (9 in `tools/`); a second run and a run naming only de_debris give the same files. In the viewer on the rebuilt local stack: Rooftop, Palais and Debris on their radars and meshes with no note; Dogtown on the walked area with "does not match".
- 2026-12-16, Code. **Dogtown fixed** (Marco chose to try fitting its radar to its navigation mesh, rather than wait for more games): a new scratch script fits a radar's numbers to the mesh, scored both ways (the mesh on the drawn floor, the drawn floor covered by the mesh), checked first on two radars known to be right (Mirage and Rooftop come back within about 1%); for Dogtown it keeps the overview's edges and finds the scale twice the overview's (3.946 against 1.974; a picture made at 2048 pixels and saved at 1024, most likely), 99.9% of the mesh on the floor and 98.4% of the floor covered; our only game, never used in the fit, has 99.4% of its positions on the floor with the overview's edges and the doubled scale. Recorded in `RADAR_FIXES` beside Chalice; a second run gives the same files; in the viewer the 2025-05-12 game opens on its radar and mesh with no note.
- 2026-12-16, Evaluate. **Task 04b, round 1 [PASS](../evaluations/IX-041-04b-r1.md),** all 10 checks: the 13 maps in both indexes under the keys their demos ask for (their `addons` empty or the map's own name), every file present; both tools run again into a copy and into empty folders give the repository's files byte for byte; the game update changed none of the earlier files (against git and against round 2's tool output of the morning); its own measure puts 97.9 to 100% of the positions of all 32 games on the drawn floor, 0% outside, and 98.5 to 100% within 16 units of the mesh; all 32 games open on the local stack on their radar and mesh with no note, dots 0.08 to 0.22 px from the demo, smokes and fires over the mesh; Debris on the item's radar and the official mesh (byte for byte the item's); Dogtown 99.43% with the corrected numbers, its own search peaking at 99.50% about 8 units away, and the item also ships a 2048 pixel radar that fits the overview's own numbers at 99.43%, which confirms the doubled scale; the alias rules hold for runs naming only de_debris, only 3539217452 or other maps; `npm test` 9 of 9; the earlier radars as before. Its notes outside the contract: Palais has three floor pictures and on the main one, the only one drawn until IX-015, its upper rooms are nearly black (13.3% of its positions), added to IX-015; Palais measures 97.9 to 99.8% by its method (100% by the developer's, which allows 2 pixels and draws the floor differently); naming `de_debris` on the command line exits 1 (the official map has no radar) with the files unchanged, so the README now says to name the item; `CLAUDE.md` left Dogtown out of the corrected maps; acceptance criterion 4, task 06's Done when and the checklist still named Rooftop as a map without a radar: corrected to say what holds since 04b; the tool takes Dogtown's 1024 pixel picture and not the 2048 one, noted in IX-051.
- 2026-12-16, Test. **Accepted by Marco** on the local stack ("all good"), the checklist's seven points; his go-ahead to commit, push, open the pull request and merge it. Before the commit: UI 19 files, 127 tests, `tsc` and ESLint clean; the builder's 42 tests; the tools' 9 tests and type check.
- 2026-12-16, Release. Committed as 8ab11dbe (163 files), pushed, [PR #206](https://github.com/marcosolina/csgo_util/pull/206) opened and merged with Marco's go-ahead (bypass rules, merge commit 19b58afa, 14:46 UTC); Jenkins build #15 of IxiGoDeploy started 10 seconds later.
- 2026-12-16, Release. Jenkins build #15 finished with SUCCESS in 27 minutes: 1,432 demos parsed again, the same 21 failing as before (IX-024). On the live site the Rooftop game of 2025-12-29 loads `de_rooftop.png` and its mesh, plays, and shows no note: **live**.
- 2026-12-16, Review. The code review was task 08; the retrospective is above. Iteration 6 started the same day.
