# Backlog

All work items, grouped by epic. Types and states are defined in [process.md](process.md#work-items); the current iteration is on the [board](board.md). Items without an iteration are not planned yet.

**Next free ID: IX-043**

## Epics

| ID | Epic | Goal | State |
|---|---|---|---|
| IX-001 | 2D replay viewer | Watch any CS2 game we recorded from above in the IxiGo UI: players moving and facing, shots, kills, grenades, smokes, fires, the bomb, player and team information, rounds, a timeline and playback controls. | Active |
| IX-017 | 3D replay viewer | The same replay in 3D, on the map's geometry. After the 2D viewer. | New |

## IX-001 2D replay viewer

Marco's wish list (2026-12-13): the 2D map and later a 3D map, like his screenshot; how the players move, where they face, shoot, throw grenades; how the smokes and the fires look on the map; the players' and the teams' information per round; the timeline of the round; the rounds; the control buttons. New tables and service changes allowed where needed; the work stays on a branch so the live site is not touched; CS2 demos first; the buttons go in the Dem files table.

| ID | Type | Title | State | Iteration |
|---|---|---|---|---|
| IX-002 | Spike | Existing 2D demo viewers, and why none fits ([research](research/IX-002-existing-viewers.md)) | Closed | 1 |
| IX-003 | Spike | What the CS2 parser gives for a replay: data, speed, size ([research](research/IX-003-parser-feasibility.md)) | Closed | 1 |
| IX-004 | Spike | Map pictures: official radars, Workshop maps, maps without a picture ([research](research/IX-004-map-pictures.md)) | Closed | 1, 2 |
| IX-005 | Task | Set up the tracking: this folder, the way of working, the evaluator brief | Closed | 1 |
| IX-006 | Task | Collect Marco's wish list and turn it into stories with acceptance criteria | Closed | 1 |
| IX-007 | Spike | Where the viewer plugs into the code: dem-manager, the UI's forwarder, the proxy, the React app ([research](research/IX-007-code-integration.md)) | Closed | 1 |
| IX-008 | Bug | The stats parser fails on every demo since the game update of December 2026 (patch 14201): demoparser2 0.41.3 answers `EntityNotFound`, so 4 of the 5 demos of 2026-12-07 have no stats on the live site. Upgraded to 0.42.3 on 2026-12-13 at Marco's request: the output on older demos is identical byte for byte, the new demos parse, `tsc` passes. Pushed to `main` as 3fa4d8c5 and deployed the same evening | Resolved | 2 |
| IX-009 | Story | As a player I want to open a CS2 demo from the Dem files page and watch the players move on the map, facing where they look, round by round, with play, pause, speed, the rounds and a timeline ([iteration 2](iterations/iteration-02-walking-skeleton.md)) | Closed | 2 |
| IX-010 | Story | As a player I want to see the shots (where and in which direction), the hits and the kills on the map | Closed | 3 |
| IX-033 | Story | As a player I want to see the weapon each player is holding, as a small icon above their name, and see when they shoot (Marco's wish of 2026-12-14; the shot's direction, the hits and the kills stay in IX-010) | Closed | 3 |
| IX-034 | Spike | What the parser gives for the events on the map: the weapon in hand, shots, hits, kills, grenades in flight and where they land, smokes, fires, flashes, the bomb; how exact, and how much they add to a replay's size and build time ([research](research/IX-034-map-events.md)) | Closed | 3 |
| IX-035 | Spike | Weapon icons: where to get them (the game's files, as the radars), their format, and the weapon names in the demo mapped to them ([research](research/IX-035-weapon-icons.md)) | Closed | 3 |
| IX-011 | Story | As a player I want to see the grenades: their flight from the throw to where they land, the smokes as clouds for as long as they last, the fires as burning areas, the flashes and HE explosions | Closed | 4 |
| IX-012 | Story | As a player I want to see the bomb: who carries it, where it is dropped, the plant, the defuse and the explosion | Closed | 4 |
| IX-036 | Spike | The real shape of molotov and incendiary fires: their burning cells through the Go parser demoinfocs-golang (demoparser2 does not return them), on our demos: accuracy, size, build time, and how it would be built into the dem-manager image ([research](research/IX-036-fire-cells.md)) | Closed | 4 |
| IX-037 | Spike | Realistic smokes (and fires, as a fallback): the maps' navigation meshes from the game files as the walkable floor, and a smoke that spreads over that floor from its burst point, stops at walls and fades; Workshop maps included ([research](research/IX-037-nav-mesh-smokes.md)) | Closed | 4 |
| IX-038 | Story | As a player I want a Watch button on each row of the recent matches table on the Stats page (`/stats`), opening that match's replay (Marco's wish of 2026-12-15) | New | |
| IX-039 | Story | As a player I want, on a match's rounds page (`/stats/match/<id>/rounds`), a button on every round's row that opens the replay at that round (Marco's wish of 2026-12-15) | New | |
| IX-040 | Bug | On a match's rounds page (`/stats/match/<id>/rounds`), the information inside an expanded round's accordion is not aligned properly (Marco, 2026-12-15). Seen in Chrome on match 1431, round 2: each kill is one line of text, time, killer, weapon icon, flags, victim, so the weapon icons (of different widths) and the victims' names start at a different place on every line, and the block sits at the left under a table laid out in columns; what Marco expects (columns, or the two teams' sides) to confirm when it is planned | New | |
| IX-041 | Task | Extract the radar of every map on the development PC, as was done for the navigation meshes (42 maps: 22 official, 20 Workshop), the maps in the CS2 picker and in our demos first (de_mirage, de_cbble, de_lake have a mesh but no radar yet), each from the same Workshop item as its mesh; `extract-radars.js` takes one map at a time, so it gets the mode of `extract-navmesh.js` that extracts every map when none is named. Both floors of two-floor maps stay with IX-015 (Marco's wish of 2026-12-15) | New | 5 |
| IX-042 | Spike | Every map's radar: what the game and Workshop files give, their size, whether each lines up with the positions of our demos, and what to do when two Workshop items share a map name (de_lake) | Resolved | 5 |
| IX-013 | Story | As a player I want, for each team, the players' health, armor and helmet, defuse kit, money, weapon and grenades, and their kills and deaths so far, at the moment I am watching | New | 6 |
| IX-014 | Story | As a player I want the round's clock (and the bomb's once planted), the score, a kill feed, and markers for kills and the plant on the round's timeline | New | 6 |
| IX-015 | Story | As a player I want every map we play to show its real radar where one exists, both floors on two-floor maps (Nuke, Vertigo), and the walked area elsewhere (`extract-radars.js` already writes the floors' heights; the viewer's `IRadar` does not read them yet, and the replay keeps each player's height to pick the floor) | New | 7 |
| IX-016 | Story | As Marco I want the viewer merged and deployed, with the first view of a game measured on the mini PC (replays are built on demand, [ADR-001](decisions/ADR-001-replay-data.md)) | New | 8 |
| IX-019 | Story | As a player I want to watch the CSGO demos (2020 to 2023) too | New | |
| IX-021 | Story | As a player I want to select a player on the map (or in the player list) to highlight them, see their field of view as a cone on the map, and optionally have the map follow them, so that I can watch the round from their side (Marco's wish of 2026-12-13, the 2D step towards IX-020) | New | |
| IX-022 | Story | As a player I want the replay page to work on my phone: controls that wrap instead of scrolling sideways, the map filling the screen (Marco's feedback of 2026-12-13, from his iPhone; done in iteration 2) | Closed | 2 |
| IX-025 | Task | From the code review of iteration 2: build a replay with fewer full reads of the demo (today 3 or 4: events, frame ticks, fill ticks, scores; `team_rounds_total` can join the frame read), plan the layers of iterations 3 and 4 as extra props or events on the same reads, and consider a more compact format (whole numbers in typed arrays) before they add data: a 60 minute game is already about 2.8 million numbers for a phone to parse. Bump the format version when it changes | Closed | 3 |
| IX-026 | Task | From the code review of iteration 2: tests for the replay builder (`findMatchStartTick`, `buildRounds`, the frame arithmetic and the fill rows of `buildPlayers`, on small made-up events: no warmup, a missing frame tick, a round without `round_start`, a renamed player, a player only ever without a team), which needs a test runner in `parsers/DemoParserCS2`; and in the UI, tests for `fetchReplay`'s answers and for the clock label (moved into a pure function) | Closed | 3 |
| IX-027 | Task | From the code review of iteration 2: a restart in the middle of a match (`mp_restartgame`): check on a demo with one whether `is_match_started` resets, else take the last `begin_new_match` as the match start (read today but unused) | Closed | 3 |
| IX-028 | Task | From the code review of iteration 2: the Watch button follows a file name rule while dem-manager reads every file's header when it lists them; an `isCs2` flag in the files list would catch a renamed CS2 demo and keep one rule | New | |
| IX-029 | Task | From the code review of iteration 2: dem-manager finds a demo outside its night folder by walking the whole DEM folder (on the NAS over NFS) on every request for an unknown name; share one folder rule with `DemFileManagerImp.getFolderFromFileName` (upload and download use it) and look only where a file can be, or keep an index of names | New | 8 |
| IX-030 | Task | From the code review of iteration 2: the UI host holds each replay in memory as it forwards it (100 MB cap, 768 MB container); stream it instead (`bodyToFlux(DataBuffer.class)`). And `setupProxy.js` needs `http-proxy-middleware`, today only present through webpack-dev-server: add it to `devDependencies` with a refreshed lock (the image runs `npm ci`) | New | 8 |

## Outside the viewer

| ID | Type | Title | State | Iteration |
|---|---|---|---|---|
| IX-023 | Story | As a player I want the other pages to read well on my phone. Seen at 390 px on the live site on 2026-12-13 (Marco asked for a review): the pages use MUI Grid with `xs={12}` on phones, so they stack well (Dem files, Teams, Join us, CS2 server are fine). To fix: the 7 tabs of `BaseLayout` wrap to 3 rows (`centered` plus `flexWrap: wrap`), about 150 px of every page; `variant="scrollable"` with `allowScrollButtonsMobile` on small screens keeps one swipeable row. The Stats leaderboard is wider than the phone (columns cut on the right); hide the less important columns on `xs` through `IxigoTable`'s `columnVisibility` (done instead: on phones only the first pinned column stays pinned, so the others can scroll). The Discord bot page nests a Card in a Card, each padded, so its content gets half the width; less padding on `xs`. The floating Send (RCON) and Save (Discord bot) buttons cover the last items; bottom padding under the content on phones. `<Grid container spacing={DEFAULT_SPACING} padding={DEFAULT_SPACING}>` adds 16 px of padding plus the spacing on each side; smaller on `xs`. Brought into iteration 2 by Marco on 2026-12-13 (task 09). | Closed | 2 |
| IX-024 | Task | Find out why 21 demos are `PROCESS_FAILED` on the live site (11 CSGO, 10 CS2 from 2024 to 2026, listed in the iteration 2 log), and whether they failed before the parser upgrade too | New | |
| IX-031 | Bug | On every first load the pages show their translation keys (`page.home.title`, ...) for a moment before the texts arrive, because `i18n.ts` sets `useSuspense: false` and no page waits for `ready` (seen by the evaluator of iteration 2; the replay page now shows a spinner instead). Fix once for the app, for example by rendering the layout only when i18n is ready | New | |
| IX-032 | Bug | On the desktop Stats leaderboard, once the table is scrolled sideways, the three pinned columns overlap (M and HLTV inside Name's width); the live site does the same (seen by the evaluator of iteration 2) | New | |

## IX-017 3D replay viewer

| ID | Type | Title | State | Iteration |
|---|---|---|---|---|
| IX-020 | Story | As a player I want, when I select a player, a picture in picture showing what that player sees: the 3D map from their eyes, with their yaw and pitch (Marco's wish of 2026-12-13; the replay already keeps height, yaw and pitch) | New | |
| IX-018 | Spike | 3D map geometry: export a map's geometry with Source 2 Viewer (glTF), draw it with Three.js, the size of the files, Workshop maps; the replay files already keep height and vertical aim ([ADR-001](decisions/ADR-001-replay-data.md)) | New | |
