# Iteration 2: milestone 1, players moving on the map

**Status:** Closed · **Started:** 2026-12-13 (plan approved by Marco the same day) · **Closed:** 2026-12-14

## Goal

The walking skeleton of the viewer: from the Dem files page, a Watch button opens a replay page where every player of a CS2 demo moves on the map, facing where they look, with play and pause, speed, the rounds and a timeline. It goes through the whole chain (parser, dem-manager, the UI's host, React) and proves the riskiest parts: building the replay without blocking a request, the cache on the NAS, the map alignment, smooth drawing. Everything runs locally on the development PC; nothing is merged or deployed.

## Scope

| ID | Type | Title |
|---|---|---|
| IX-009 | Story | As a player I want to open a CS2 demo from the Dem files page and watch the players move on the map, facing where they look, round by round, so that I can see how a round was played |
| IX-008 | Bug | The stats parser fails on demos since the game update of December 2026 (done on the branch on 2026-12-13, see the backlog) |
| IX-022 | Story | The replay page on a phone (Marco's feedback, 2026-12-13) |
| IX-023 | Story | The other pages on a phone (Marco asked for it on this branch, 2026-12-13) |

## Decisions

From the research ([IX-003](../research/IX-003-parser-feasibility.md), [IX-004](../research/IX-004-map-pictures.md), [IX-007](../research/IX-007-code-integration.md)) and three proposed ADRs:

1. **Replay data is built on demand, not stored in the database or on the NAS** ([ADR-001](../decisions/ADR-001-replay-data.md), Marco's choice): opening a replay starts the build in the background (202, the page shows that it is preparing and asks again), and the result stays only in a small temporary cache inside the dem-manager container, served as bytes the browser decompresses. Height and vertical aim are kept for the 3D view.
2. **Map pictures** ([ADR-002](../decisions/ADR-002-map-pictures.md)): the radar of de_inferno in this iteration, keyed by the map name in the demo's header; every other map shows the walked area drawn from the demo's own positions. All radars in iteration 5.
3. **Drawing** ([ADR-003](../decisions/ADR-003-drawing.md)): HTML canvas with our own code, a playback module outside React that interpolates the 8 samples a second.
4. **Only CS2 demos**: the Watch button shows on CS2 files only (their name starts with `auto-` and ends with `Counter-Strike_2.dem`; dem-manager also checks the file's first bytes).
5. **Players are keyed by their slot in the demo, not by Steam ID**, because every bot has Steam ID 0.

## Acceptance criteria (IX-009)

1. On the Dem files page every CS2 demo has a Watch button next to the download button; CSGO demos have none.
2. Watch opens `/ixigoui/replay/<demo file name>`; that address also works when opened directly or reloaded.
3. The first time a demo is opened the page says the replay is being prepared and shows it without a reload when ready; later the replay opens at once.
4. de_inferno shows its radar; every other map shows the walked area; positions sit where the demo says (on de_inferno, measured against the radar).
5. Each player is a dot in the team's colour (CT blue, T orange, as in the stats pages) with the name and a short line for where they face; a dead player is an X at the spot where they died until the round ends.
6. Controls: play and pause, speed (0.5x, 1x, 2x, 4x, 8x), the rounds as buttons (coloured by the winner) that jump to the round's start, a timeline of the current round that can be clicked and dragged, and the round's time.
7. A demo that cannot be read, a CSGO demo opened by address, or an unknown file name shows a clear message, never a blank page.
8. The longest CS2 demo we have is ready in under 30 seconds the first time, and playback at 8x stays smooth in Chrome on the development PC.

## Tasks

In pick-up order. Each has a `Done when` list the evaluator grades; the last column says whether the evaluator runs on it and why.

| # | Task | Evaluator |
|---|---|---|
| 01 | Local stack (measurement) | No: the measurement is the check |
| 02 | Map alignment (measurement) | No: the measurement is the check, shown to Marco |
| 03 | Replay builder (parser) | Yes: output on several demos, refusals, time and size |
| 04 | Replay endpoint (dem-manager) | Yes: refusals, cache, concurrency |
| 05 | UI host: forwarder pass-through and the `/replay` route | Checked with 06 |
| 06 | Replay page (React) | Yes, with the story's acceptance criteria end to end |
| 07 | Docs | No: docs only |
| 08 | Code review and Marco's checklist | No: the review is the check |
| 09 | The other pages on a phone (IX-023) | Yes, with 06: layout measured at phone and desktop widths |

### 01 · Local stack (measurement)

**Scope.** Run, on the development PC, the services the viewer needs, built from the branch: Postgres, Config Server, Discovery, Proxy, dem-manager and UI, with `docker/compose.yml` and a local `.env` (profiles `infra,gateway,db,dem,ui`), dem-manager reading a local folder with copies of real demos (the four in the scratchpad plus a few full-length 5v5 games from the NAS, read only). Settle how the Config Server serves the local settings (the `csgo_props` clone or its `main` branch), that nothing registers with or writes to production, and how `npm start` of the React app reaches this stack (a dev proxy instead of the production fallback in `paths.ts`).

**Done when.**
- One documented command starts the stack from the branch and one stops it.
- `GET http://localhost:<gateway>/ixigoproxy/ixigo-dem-manager/demmanager/files` lists the local demos.
- The UI served by the local stack shows them on the Dem files page.
- No container of the local stack talks to a production address (checked in its logs and its Eureka).
- The recipe is written in `tracking/` (and in the root `CLAUDE.md` if it is worth keeping after this work).

### 02 · Map alignment (measurement)

**Scope.** With Marco's agreement, download Source 2 Viewer's command-line tool from its GitHub releases into a scratch folder; extract `resource/overviews/de_inferno.txt` and the de_inferno radar from the game's packages in `E:\SteamLibrary`; convert it to PNG; draw on it the positions of a de_inferno demo with the overview's `pos_x`, `pos_y`, `scale`. Do the same for one Workshop map with a radar (de_lake) to check the Workshop format. Keep the extraction as a script (`tools/radars/`), the PNG in `services/IxigoUi/src/reactapp/public/radars/de_inferno.png`, the numbers in `public/radars/radars.json`.

**Done when.**
- A picture of the de_inferno radar with a demo's positions drawn on it shows every position on the floor of the map, none in walls or outside (shown to Marco).
- The same for de_lake, or the reason it differs.
- `radars.json` holds the numbers for de_inferno; the script redoes the extraction with one command.
- [IX-004](../research/IX-004-map-pictures.md) is updated with the results.

### 03 · Replay builder (parser)

**Scope.** `parsers/DemoParserCS2/cs2ReplayBuilder.ts` (with its modules in `parsers/DemoParserCS2/replay/`), run as `npx ts-node cs2ReplayBuilder.ts <demo> <output.json.gz>`. Format version 1, documented in `parsers/DemoParserCS2/replay/FORMAT.md`: the header (map from the demo's header, patch, tick rate 64, demo file name, format version); the players (slot, name, Steam ID, team per round); the rounds (number, start, end of freeze time, end, winner, reason); the frames every 8 ticks, one array per value per player: `x`, `y`, `z` (whole units), `yaw`, `pitch`, `health`, `alive`. Writes the gzip file itself (to a temporary name, renamed when complete), prints nothing large, exits 0 on success, 2 for a demo that is not CS2, 1 on any other failure with a one-line reason on stderr. Must pass `npx tsc --noEmit` (the image build runs it). A small check script (`npm run check-replays -- <folder>`) runs it on every demo of a folder and prints time, size, rounds, players.

**Done when.**
- On the four scratch demos and the full-length ones of task 01 it writes a valid gzip file for each, under 1 MB, in under 30 seconds each.
- The rounds match the demo's `round_officially_ended` events, and the players and teams match `parsePlayerInfo`.
- Every position of a de_inferno demo lies inside the bounds of the de_inferno radar of task 02.
- A CSGO demo exits with code 2 and a one-line message; a file that is not a demo exits with 1; neither leaves a partial output file.
- `npx tsc --noEmit` passes in the folder, and the stats parser's output on the sample demos is unchanged.

### 04 · Replay endpoint (dem-manager)

**Scope.** `GET /demmanager/replays/{fileName}` in `services/IxigoDemManager`, following the controller, command and handler pattern: 200 with the gzip bytes (`Content-Type: application/gzip`) when the replay is in the cache; otherwise 202 and the build starts in the background; 404 for an unknown demo; 422 with an error code for a demo that is not CS2 (checked on its first bytes) or whose build failed (the failure kept in memory so it is not retried on every poll, cleared by a restart). The cache is a folder inside the container (`/tmp/ixigo-replays` by default), keeping the 30 most recently used replays and removing the oldest; nothing is written to the demo folder. File names are checked: no path separators, `..` or names that do not end in `.dem`, answered 400. The demo is found where it really is, not only in the folder its name implies: on the NAS `auto-20231001-1509-de_inferno-Counter-Strike_2.dem` sits in `2023-10-02/`, which today's `DemFileManagerImp.load()` cannot find (the Dem files download of that file probably fails on the live site too, to check). A new `ReplayBuilder` service runs the script found beside `parser-cs2-exec-path`, with `npx`/`npx.cmd` as the stats parser does, but through a new runner: a time limit (120 s, then the process is killed), the exit code checked, stderr logged, at most one build at a time (a second request for the same demo joins the first; another demo waits). New error codes in `ErrorCodes.java` and `errorCodes.properties`.

**Done when.**
- The first request for a CS2 demo answers 202, a later one 200 with a gzip body that decompresses to the format of task 03; requests after that answer 200 at once from the cache; after a restart of dem-manager the first request answers 202 again.
- Unknown name 404; a CSGO demo 422 with its error code; `..`, a name with a slash or without `.dem` 400; none of them a 500.
- A demo stored in a folder other than its name's date (`2023-10-02/auto-20231001-1509-de_inferno-Counter-Strike_2.dem` in the local stack, as on the NAS) is found and built.
- Ten requests for the same uncached demo at the same time start one build; requests for two demos build them one after the other.
- A build that fails answers 422 on every later request without starting the script again.
- Nothing is written in the demo folder (its file list before and after is the same), and the cache never holds more than 30 replays.

### 05 · UI host: forwarder pass-through and the `/replay` route

**Scope.** In `services/IxigoUi`: `MainController` serves `/replay` and `/replay/**`; `ForwardHttpReqCmdHandler` passes the replay answers through as bytes with their status (200, 202, 4xx) and content type, as it does for `.dem` downloads, without parsing them.

**Done when.**
- `/ixigoui/replay/<file>` opened directly returns the app.
- Through `/ixigoui/services/ixigo-dem-manager/demmanager/replays/<file>` the 202, the 200 with gzip bytes identical to dem-manager's, and the 4xx answers come through unchanged.
- Every other forwarded call (Dem files list, stats, RCON pages) still works.

### 06 · Replay page (React)

**Scope.** `src/contents/replay/` (`ReplayContent.tsx`, `useReplayContent.ts`, `interfaces.ts`, `index.ts`) on its own route `/replay/:fileName` in `App.tsx`; a `useGetReplay` hook in `src/services/dem-manager/` that polls while the answer is 202 and decompresses the gzip with `DecompressionStream`; a Watch button beside `DownloadDemFileButton` in `DemFilesContent.tsx`, on CS2 rows only. The drawing in `src/contents/replay/canvas/` (map layer, players layer) and the playback in `src/contents/replay/playback/` (time, play, pause, speed, seek, interpolation), with Jest tests for coordinates, interpolation and round lookup. Map: the radar from `public/radars/radars.json` when the map is there, else the walked area. Texts in `public/languages/en-GB.json` under `page.replay`. A back link to the Dem files page.

**Done when.**
- Every acceptance criterion of IX-009 above passes in Chrome on the local stack.
- On de_inferno, a player's dot is drawn within a few pixels of the radar position computed from the demo at the same tick (measured).
- Loading, preparing, failed, CSGO and unknown-file states each show their own message.
- At 8x the page draws at least 50 frames a second in Chrome on the development PC (measured).
- `npm run build` passes with no ESLint warning, and the Jest tests pass.

### 07 · Docs

**Scope.** The root `CLAUDE.md` (the replay builder, endpoint and cache folder, the `/replay` route and the forwarder branch, how to add a radar, the local stack if kept), `docs/roadmap.md`, and the tracking files.

**Done when.** A fresh session can find from `CLAUDE.md` how a replay is built, where it is cached and how to add a radar.

### 09 · The other pages on a phone (IX-023)

Added on 2026-12-13 at Marco's request, after a review of the live pages at 390 px. **Scope.** `BaseLayout`: below `md` the tabs are one scrollable row (`variant="scrollable"`, `allowScrollButtonsMobile`), centred from `md` up. `IxigoTable`: on phones only the first pinned column stays pinned (the first two when the first is a picture), `common/material-table/phonePinning.ts` with a Jest test. `RESPONSIVE_SPACING` (`xs: 1`, then `DEFAULT_SPACING`) in `lib/constants/style.ts` for the Grid containers that had `spacing` and `padding` of `DEFAULT_SPACING`. Discord bot: less padding inside its outer cards on phones. `IxigoFloatingButton`: an empty space of the button's height at the end of the content when the button is at the bottom.

**Done when.**
- At 390 by 844 no page scrolls sideways, and the tabs take one row of at most 48 px with swipe arrows; at 1920 wide the tabs are centred on one row as before.
- On the Stats leaderboard at 390, the name column stays while the other columns scroll inside the table; at desktop width the three pinned columns are as before.
- At 390 the last item of the RCON and Discord bot pages can be scrolled above their floating button.
- Every page shows the same content as before at desktop width (no regression), checked against the live site.

### 08 · Code review and Marco's checklist

A fresh agent reviews the structure of the change (reading only); findings go below and become fixes or backlog tasks. Then Marco tests with the checklist.

**Review findings (2026-12-14, an agent that only read the code; 22 findings, most severe first) and what became of them:**

| # | Finding | Done |
|---|---|---|
| 1 | After giving up (3 minutes of "preparing") the page kept polling, Retry did nothing, and the time counted from the first 202 | Fixed: giving up and any error stop the polling, Retry starts the count again; the queue is bounded by #4 |
| 2 | A demo without warmup and without the first `round_start` gave round 1 `startTick` 0 (server ticks do not start at 0): the timeline and the clock went wrong | Fixed: such a round starts at the replay's first tick (`FORMAT.md` says so) |
| 3 | Every failed build, a timeout during a busy reparse included, answered 422 until the next restart | Fixed: a failure is remembered for 10 minutes (`ixigo.dem-manager.replays.failure-memory-minutes`), and the page offers Retry |
| 4 | Unbounded queue of builds on a public endpoint | Fixed: beyond 5 waiting builds (`max-waiting-builds`) a new demo gets 503 DEM0013, which the page treats as "preparing" |
| 5 | The page never checked the replay's format version | Fixed: another version shows "reload the page" |
| 6 | While paused the players were redrawn 60 times a second and the controls rendered 10 times a second | Fixed: drawn only when the time moves, the controls' state replaced only when it changes |
| 7, 13 | An unknown name walks the whole DEM folder on the NAS; a second folder rule beside `DemFileManagerImp` | Backlog IX-029 |
| 8 | An empty file or one with no demo header answered "this is a CSGO demo" | Fixed: 422 DEM0008, the page says the replay could not be built |
| 9 | A request arriving as a build ends could start a second build | Fixed: checked again after taking the build |
| 10 | Only the timeout stopped the builder's process tree | Fixed: stopped in `finally` whenever it is still alive |
| 11 | Two icons in the Dem files rows, room kept for one | Fixed |
| 12 | 3 or 4 full reads of the demo per build; format size | Backlog IX-025 |
| 14 | Team constants in the playback module | Fixed: in `replayInterfaces.ts` beside the types |
| 15 | Radar floors not modelled | Noted in IX-015 (iteration 5) |
| 16 | Watch button by file name rule | Backlog IX-028 |
| 17 | The forwarder sent any method under `/replays/` as a GET, and holds each replay in memory | GET only, fixed; streaming in backlog IX-030 |
| 18 | The radar picture's callbacks had no cleanup | Fixed |
| 19 | `begin_new_match` read but unused (a restart within a match) | Backlog IX-027 |
| 20 | `setupProxy.js` relies on a package it does not declare | Backlog IX-030 (the image runs `npm ci`, so it needs a lock refresh) |
| 21, 22 | No tests for the builder's logic, `fetchReplay` and the clock label | Backlog IX-026; a test for the cut names was added |

Checked with no problem by the review: the file name rule stops path traversal and argument injection (`npx.cmd` included); the handler, the bean wiring, the error codes and the texts follow `CLAUDE.md`.

## Test checklist (Marco, in the browser, on the local stack)

Start: Docker Desktop running, then `.\local-stack.ps1 up` in `docker\local` (after a reboot the containers may already be starting; `.\local-stack.ps1 status` shows them), and open `http://localhost:8086/ixigoui/demfiles`. Write a result beside each line (ok, or what you saw); what you would like different goes at the end.

1. **Dem files page.** A Watch icon beside the download icon on every CS2 game, none on the 2020 CSGO game (2020-08-24). The download icon still downloads the file.
2. **First opening.** Watch the de_inferno game of 2026-12-07 19:33: "Preparing the replay" for a few seconds, then the radar with the players, without reloading. Close it and open it again: it opens at once.
3. **Does it look like the game you played?** The dots, the names, the team colours (CT blue, T orange), the short line for where each player looks. Anything that looks off (a player in a wall, a line pointing the wrong way) is the most useful thing to report.
4. **Playback.** Play and pause with the button and with the space bar; the speeds 0.5x to 8x; at 8x it should stay smooth.
5. **Rounds.** The round buttons are coloured by the winner, and clicking one jumps to its start; the clock shows the freeze time, then the round's time; the timeline can be clicked and dragged.
6. **Deaths.** A dead player becomes an X where they died and stays until the round ends.
7. **Maps without a radar** (de_lake, de_cbble, de_rooftop, gd_rialto, the 2024 de_mirage): the map is drawn from where the players walked. Is it good enough to follow a round until iteration 5 brings the real radars?
8. **Window size.** Make the browser window small, large, narrow: the map stays as large as fits, centred.
9. **On your iPhone**, on the home Wi-Fi: `http://192.168.1.25:8086/ixigoui/demfiles` (this PC; if it does not open, Windows' firewall is blocking Docker, tell me). Watch a game: every control reachable without scrolling sideways, in portrait and in landscape. Then the other pages: the tabs are one row you can swipe; on Stats, the leaderboard keeps the names while the other columns scroll. Teams, RCON and Discord bot have no service in the local stack, so they show their error or loading state there; their phone layout was checked against the live data and is checked again after the deploy. **Result (Marco, 2026-12-14): looks good on the iPhone.**
10. **Messages.** `http://localhost:8086/ixigoui/replay/nothing-here.dem` says the demo does not exist; the 2020 CSGO game opened by address (`.../replay/auto0-20200824-194807-729935008-de_mirage-IXI-GO__Monday_Nights.dem`) says the viewer plays CS2 demos only.
11. **What you would like different:** sizes, colours, the dots and names on the phone, the order of the controls, anything for the next iterations.

**Result of the checklist (Marco, 2026-12-14):** all good, on the PC and on the iPhone. He accepted the fix made after the evaluator's last round (non-GET requests at other spellings of the replay path), checked by Claude only.

**What stays manual, and why:** whether the replay looks like the game that was played (step 3: only a player of that game can tell), the real iPhone with Safari (the evaluator emulates a phone in Chromium), and the RCON calls through the UI host's forwarder (no rcon-api in the local stack; checked on the live site after the deploy, iteration 6).

## Retrospective

- **Worked:** measuring in a real browser instead of judging screenshots (dots within 1 px, frames a second, the map's share of the window); the local stack, which let the evaluator restart dem-manager and plant broken demos without touching the live site; the code review running beside the evaluation; Marco's own look on the iPhone and on de_lake, which found what no criterion asked (the map in a corner, the controls scrolling sideways).
- **Cost more than it should:** tasks 06 and 09 needed all three rounds, because two fixes opened a new hole each (stopping the polling on any error lost the recovery after a restart; refusing non-GET on one spelling of the path missed the others). Next time a fix of a failure gets its own attack in the brief of the next round ("try to get around it"), and a fix that changes error handling is checked against the restart case before the round. The evaluator's runs were long (40 to 50 minutes each): smaller tasks evaluated earlier would spread that.
- **Housekeeping:** stopping a background `npm start` leaves its Node processes listening (now in memory and in the evaluator briefs); an evaluator's curl left a file in the repository (`docker/body.txt`, removed): briefs now ask for scratch files in the scratchpad only, which the brief already said.
- **Next:** iteration 3, the events on the map (shots, hits, kills, grenades, smokes, fires, the bomb) and Marco's new wish, the weapon in hand above the name and the moment of each shot (IX-033).

## Out of scope

Shots, kills, grenades, smokes, fires and the bomb (iteration 3); player and team panels, round clock, kill feed (iteration 4); radars of every other map and two-floor maps (iteration 5); merging and deploying (iteration 6); 3D; CSGO demos.

## Phase log

- 2026-12-13, Plan. Marco's wish list: the 2D map and later a 3D map, players moving and facing, shots, grenades, smokes and fires on the map, player and team information per round, a timeline of the round, the rounds, playback controls; new tables and service changes allowed if needed; work on a branch so the live site is not touched; CS2 demos first; buttons in the Dem files table. Plan written for his approval. On his request the parser was upgraded to demoparser2 0.42.3 on the branch (IX-008).
- 2026-12-13, Plan approved by Marco, with one change: replays are built on demand when opened, with a loading message, and not stored on the NAS. [ADR-001](../decisions/ADR-001-replay-data.md) rewritten before acceptance (on demand, a small temporary cache in the container); ADR-002 and ADR-003 accepted. Marco agreed to download Source 2 Viewer's command-line tool. At his request the parser upgrade (IX-008) went to `main` at once: commit 3fa4d8c5, pushed straight to `main` because the GitHub CLI is not installed on this PC; GitHub reported that `main` requires pull requests and the push bypassed that rule with Marco's account rights, so from now on a branch is pushed and the pull request opened (see [process.md](../process.md#source-control-and-deploy)). Jenkins started the deploy 20 seconds later. Our branch fast-forwarded to include it. Task 02 given to an agent.
- 2026-12-13, Code. **Task 01 done:** `docker/local/` (`compose.local.yml` on top of `compose.yml`, project `ixigo-local`; the Config Server on its native backend with the `csgo_props` clone plus a `localstack` profile, because a Config Server property wins over an environment variable; `local-stack.ps1 build|up|down|status|logs`; a README). Images built from the working tree in about 6 minutes; all six containers healthy; `GET http://localhost:8763/ixigoproxy/ixigo-dem-manager/demmanager/files` and the UI's `/ixigoui/services/...` list the local demos (`C:\Users\marco\ixigo-local\demfiles`, copies from the NAS, the October 2023 demo in `2023-10-02/` as on the NAS); no container log names a production address. The local `.env` is ignored by Git.
- 2026-12-13, Code. **Task 02 done** by an agent ([IX-004](../research/IX-004-map-pictures.md) addendum): de_inferno's radar aligns with the demos exactly (no position of 9,179 off the floor); `tools/radars/extract-radars.js`, `public/radars/de_inferno.png` and `radars.json`, `/radars/` added to the static folder's `.gitignore`. Checked by Claude on the check pictures. Surprise: every Workshop map on this PC has a radar; two Workshop items can share a map name (our de_lake).
- 2026-12-13, Code. **Task 03 code done:** `cs2ReplayBuilder.ts`, `checkReplays.ts` (`npm run check-replays -- <folder>`), `replay/` (`format.ts`, `rounds.ts`, `players.ts`, `demoFile.ts`, `buildReplay.ts`, `FORMAT.md`). Rounds from `round_start`, `round_freeze_end`, `round_end`, `round_officially_ended` after the match start (as the stats parser), the score from `team_rounds_total` at the round's end tick (the score has moved there, and a demo can stop right after it), reasons as names (older demos give numbers). Measured: the largest demo we have (24 minutes, 177 MB) in 1.5 s and 204 KB; 3.2 s from the command line, most of it starting Node. Exit codes 0, 2 (CSGO), 1 (anything else) with one line on stderr, no partial file. `tsc --noEmit` passes. Evaluator round 1 next.
- 2026-12-13, Code. **Task 04 code done:** `ControllerReplays` (`GET /replays/{filename}`), `CmdGetReplay`, `GetReplayHandler` (200 `application/gzip` or 202, `Cache-Control: no-store`), `ReplayBuilder`/`ReplayBuilderImp` (name whitelist, the demo found in its night folder or anywhere under the DEM folder, CS2 checked on the first bytes, one build at a time on its own thread, `npx ts-node --transpile-only cs2ReplayBuilder.ts`, output to a log file so no pipe can block, a time limit that kills the process tree, the exit code checked, a failure remembered until restart, the 30 most recently used replays kept), `ReplayProps` (`ixigo.dem-manager.replays.*`, every value defaulted: no `csgo_props` change), `SvcReplay`, error codes DEM0009 to DEM0012. Smoke test on the local stack: 202 then 200 after about 4 s (built in 3.2 s), 404, 422 for CSGO, 400 for bad names, the misplaced October 2023 demo found. Evaluator round 1 running.
- 2026-12-13, Code. **Task 05 done:** the forwarder sends `/demmanager/replays/` through `exchangeToMono` as bytes with status and headers (the `.dem` branch would turn a 4xx into an error and drop the content type); `/replay` and `/replay/**` in `MainController`. Checked through `http://localhost:8086/ixigoui/services/...`: 202, 202, 200 `application/gzip` with the same bytes; 404 keeps its JSON; the deep link answers 200; the Dem files list still loads.
- 2026-12-13, Code. **Task 06 code done:** `src/contents/replay/` (page, viewer, controls, canvas with the map and players layers, `ReplayIndex` for interpolation, rounds and deaths, `PlaybackClock` outside React), `useGetReplay` (polls every 1.5 s while 202, decompresses with `DecompressionStream`, typed in `src/types/` for TypeScript 4.9), `useGetRadars`, the Watch button on CS2 rows, the route in `App.tsx`, texts under `page.replay`. `paths.ts` takes `REACT_APP_PROXY_BASE_PATH` before the production fallback, and `src/setupProxy.js` points `npm start` at the local stack. `tsc`, ESLint and 15 Jest tests pass.
- 2026-12-13, Evaluate. **Task 03, round 1: FAIL** ([report](../evaluations/IX-009-03-r1.md)). Every `Done when` passed (at most 3.3 s and 240 KB from the command line on the largest demos; rounds, teams, radar bounds, exit codes, `tsc`, the stats parser byte-identical), but the replay dropped every player on frames whose exact tick the demo does not hold: one frame in five on the October 2023 demo, a handful on newer ones, and the final deaths fell after the last frame. Fixed: a second read takes the 7 ticks before each missing frame tick and the newest row wins; the last frame reaches the last event; a row without a position is a player not in the game, all null. Measured after the fix: no gap inside any player's presence on four demos, the largest demo in 2.7 s. Also from the report: `FORMAT.md` documents other reason names as they come. Round 2 running.
- 2026-12-13, Evaluate. **Task 04, round 1: FAIL** ([report](../evaluations/IX-009-04-r1.md)): the cache survived `docker restart` (the container's `/tmp` stays), it held 31 replays for tens of milliseconds after each build on a full cache, and a file with a valid name that is not a demo answered 400 instead of 422; outside the contract, Spring named every replay `f.txt`. Fixed: the cache is emptied at start, a build evicts down to 29 before it starts, an unknown format is 422 DEM0011, an explicit `Content-Disposition` name. Round 2 running.
- 2026-12-13, Evaluate. **Task 03, round 2: PASS** ([report](../evaluations/IX-009-03-r2.md)): every value of 271,295 player-frames on eight demos matches the demos under the fill rule; largest demo 3.4 s and 239 KB from the command line. Its one note (a fill row could put back an older name after a rename) fixed in `players.ts` and checked with its probe.
- 2026-12-13, Code. Claude drove the page in Marco's Chrome (Marco watching): Watch, "Preparing the replay", de_inferno's radar, round buttons, 4x and 8x (60 frames a second), the walked area on de_cbble. Fixed from that look: the map and the controls were left-aligned when the "no radar" caption came first (MUI `Stack` resets the margins of every child but the first), the page scrolled, and the death marks were hard to see on the walked area (a dark outline now).
- 2026-12-13, Code. **Marco's feedback on de_lake:** the map was tiny in the bottom left. Cause: a player who has just joined, not yet on a side, waits at (0, 0), far from the lake's play area (y about -11,000), which stretched the bounds. Fixed: the bounds and the walked area use only living players on CT or T; and at Marco's request the map now fills the window: the page is the window's height, the canvas takes the space between the header and the controls in both directions, and the radar or the walked area is fitted inside, centred (18 Jest tests). Checked in his Chrome on de_lake.
- 2026-12-13, Code. The parser upgrade's deploy (IX-008) finished: 3fa4d8c5 deployed, all 12 containers healthy, no `EntityNotFound`, and the five demos of 2026-12-07 are `PROCESSED` on the live site. 21 demos are `PROCESS_FAILED` there (11 CSGO of 2023; 10 CS2: 2024-08-05 shortdust and inferno 1938, 2024-10-07 coastline, 2024-10-21 westwood, 2025-12-29 rooftop, 2026-02-23 train, 2026-04-06 nuke 1842 and 1918, 2026-06-15 overpass, 2026-10-19 vertigo): IX-024.
- 2026-12-13, Code. **Marco on his iPhone:** the controls needed sideways scrolling. Rebuilt on MUI Grid as the other pages are (`xs`/`sm` sizes declared at the top of the component): on a phone play and round, then the clock, on one line, then the timeline, the speeds and the rounds each on their own line; from `sm` one line with the timeline growing. The page uses `100dvh` where the browser has it (iPhone bars) and never scrolls sideways; on a phone the back button shows only its arrow and names at the edge stay inside the map. Checked in a 390 by 844 frame in Marco's Chrome: no sideways or vertical scroll, the map 370 by 486. Marco asked for a look at the other pages on a phone: IX-023. His new wish: a picture in picture of what a selected player sees (IX-020, 3D epic) and, before it, selecting a player on the 2D map with their field of view (IX-021).
- 2026-12-13, Evaluate. **Task 04, round 2: PASS** ([report](../evaluations/IX-009-04-r2.md)): the cache empties on restart (three restarts, one in the middle of a build), never above 30 in 26,931 samples while 60 copies were built, ten simultaneous requests start one build, two demos build one after the other, a non-demo file answers 422 DEM0011, `Content-Disposition` names the replay. Outside the contract: for about 20 s after dem-manager restarts the gateway answers an empty 200 (Zuul without a route), which the page took for a replay (the "could not be loaded" seen in Marco's Chrome): fixed in `useReplay.ts`, a 200 that is not gzip means ask again, and the page gives up after 3 minutes (the build limit is 2). Also noted, older than this work: encoded `%2e%2e` answers after the 30 s async timeout, and Zuul answers 500 to literal `../` segments; neither reaches the replay code.
- 2026-12-13, Code. **Task 09 (IX-023), Marco's "fix them in this branch too":** tabs one scrollable row below `md`, tables pin one column on phones (Jest test), `RESPONSIVE_SPACING` in nine Grid containers, less padding in the Discord bot's cards on phones, room under the content for the floating buttons. Checked with the dev server on the live data (read only, no button pressed) in 390 px frames in Marco's Chrome: one tab row of 48 px on all pages (about 150 px before), no sideways scroll, the leaderboard pins only the name and scrolls 3,818 px of columns beside it, the Discord bot's cards nearly full width. 21 Jest tests pass, ESLint with no warning.

- 2026-12-13, Evaluate. Local UI rebuilt with task 09; all six containers healthy. **Task 06 and task 09, round 1** given to one evaluator: every `Done when` of both, IX-009's acceptance criteria end to end, task 05's, and Marco's two additions (the map fills the window at every size, de_lake included; the replay page at 390 by 844 with no scroll and every control usable). Pages without a local service (Teams, RCON, Discord bot) and the desktop comparison are checked read-only against the live data: every request other than GET aborted in the evaluator's browser, no button that sends or saves pressed. **Task 07:** `docs/roadmap.md` points to the viewer's work in `tracking/` and lists IX-024 under known issues. **Task 08:** the code review runs at the same time (an agent that only reads).
- 2026-12-14, Evaluate. **Task 06 and task 09, round 1: FAIL** ([report](../evaluations/IX-009-06-r1.md)), 25 pass, 3 fail, 1 not verified. Measured: dots within 0.07 to 0.91 px of the demo's positions on de_inferno, facing within 3 degrees; 60 frames a second at 8x; the longest demo ready in 8.2 s the first time; the map fills the space at four window sizes on de_lake; on a phone no scroll and every control works by touch; the leaderboard pinning, the room under the floating buttons and the desktop comparison with the live site all match. Failures: an address without `.dem` (400 DEM0010) showed "is the server reachable?" with a useless Retry; at 390 px `/stats/player` scrolled sideways by 169 px because of a 30-character name with no break point (the live site does the same); every load of the replay page showed the raw key `page.replay.loading` for about 50 to 100 ms (`useSuspense: false`, app-wide). Not verified: RCON calls through the forwarder (no rcon-api locally). Outside the contract: the page kept polling after a failure and after giving up (the review's #1); the space bar did nothing once the timeline had the focus; names covered other players' dots; a very long name ran across the map; the speeds read "8X"; on the desktop leaderboard scrolled sideways the three pinned columns overlap (live too); the file named gd_rialto of 2025-09-08 is a de_inferno game by its header. Fixed: a 400 means "this demo does not exist"; the players list keeps a name on one line with an ellipsis; the replay page shows a spinner until the texts are there; polling stops on any error and when the page gives up; the space bar works on the timeline; names are drawn first and every dot over them, and names over 16 characters are cut; speeds in lower case. The app-wide raw key flash on other pages and the leaderboard's overlap went to the backlog (IX-031, IX-032). The leftover dev server on port 3000 (mine, from the phone check of task 09: stopping its shell had left its two Node processes running) was stopped.
- 2026-12-14, Code. **Task 08, the code review** (table above): 15 findings fixed in dem-manager, the parser, the forwarder and the page, the rest in the backlog (IX-025 to IX-030). `tsc`, ESLint with no warning, 23 Jest tests pass. dem-manager and UI images rebuilt; evaluator round 2 next, on the round 1 failures, the fixes of both reports and the endpoint's new answers.
- 2026-12-14, Evaluate. **Task 06 and task 09, round 2: FAIL** ([report](../evaluations/IX-009-06-r2.md)), 42 pass, 2 fail, 1 not verified (RCON through the forwarder, as in round 1). Every round 1 failure passes now, and so do the review's fixes: polling stops after a failure and after giving up (Try again starts over), 503 DEM0013 beyond five waiting builds with the page waiting its turn, a failure remembered for exactly 10 minutes, one build for ten simultaneous requests and for 399 requests across the end of a build, no builder left after a restart during a build, the eight replays byte-identical to round 1's. Failures: a POST, PUT or DELETE through the UI host still returned the replay (not a GET, it fell into the `.dem` download branch, which always sends a GET); on a phone a long map name in the Dem files list ran 14 px under the Watch icon (the download icon is 64 px wide, not 40). Outside the contract: the Play tooltip stayed open over round buttons 1 and 2 and took their click; for several seconds after a dem-manager restart the UI host answers 500, and a page opened then, or preparing then, stopped on "could not be loaded" (the round 1 fix stops polling on any error); a long name on a CSGO row ran under its download icon too (older); a 63-character map name without a break widened the page. Fixed: a replay path answers 405 in the UI host to any method but GET; the rows keep room for the icons as measured (128 px on CS2 rows, 80 px on CSGO rows) and a map name breaks anywhere rather than widening the page; the tooltips of the controls are not interactive; a server error or a network failure is asked again every 2 s up to ten times (about 20 s) before the page says so. `tsc`, ESLint with no warning, 23 Jest tests pass; the UI image rebuilt. Round 3, the last, next.
- 2026-12-14, Evaluate. **Task 06 and task 09, round 3 (the last): FAIL on one row** ([report](../evaluations/IX-009-06-r3.md)), 45 pass, 1 fail, 1 not verified (RCON through the forwarder, as before). Both round 2 failures rechecked in depth: long names on the Dem files rows pass at 390 and 1920 (no overlap, the page stays 390 wide even with a 300-character name), and the tooltip and the retries after a restart pass (pages opened 1 to 25 s after a dem-manager restart all end on the viewer without a click). The one failure: the 405 for a non-GET request held on the exact replay path, but `/demmanager//replays/<file>`, `/demmanager;a=b/replays/<file>` and `/demmanager/replays;a=b/<file>` still returned the replay's bytes to a POST, PUT or DELETE (dem-manager routes those spellings to its replays, the forwarder's check did not see them, and the `.dem` download branch sent a GET). Read-only bytes and no link in the UI makes such an address, but the statement is not met. Outside the contract: after Try again on a page that had been preparing, the failed message stayed on screen during the retries with no sign of activity; the 500s after a restart lasted 15.3 s, leaving 6 s of margin to the 20 s of retries; the 405 had no `Allow` header; a synthetic 36-character size ran under the icons.
- 2026-12-14, Code. **After round 3** (no fourth round under the process: this is shown to Marco as the open item, checked by Claude): the forwarder decides "replay" on the path as dem-manager routes it (decoded, without `;` parameters and repeated slashes), answers 405 with `Allow: GET` to any other method there, and its `.dem` download branch now takes GET only, so no method is ever sent on as a GET. Checked through `http://localhost:8086/ixigoui/services/...`: POST, PUT and DELETE on the exact path and on `//replays/`, `;a=b/replays/`, `replays;a=b/` and `repl%61ys/` all answer 405 with `Allow: GET` and no body; GET on the exact path and on `//replays/` answers 200 `application/gzip` with the same SHA-256 as dem-manager direct; a download still answers 200 with the whole file; a POST to a `.dem` download path answers 502 with the error JSON instead of the file. The page shows its spinner during the retries after Try again (the evaluator's `t47b-feedback.js` rerun: spinner every second for 24 s, then the failed message), retries cover about 30 s instead of 20, and the size line wraps like the name. The evaluator's `t8-states.js` rerun: every state as in round 3, the failed message after the retries at 30.3 s. `tsc`, ESLint with no warning, 23 Jest tests pass. Environment left clean: no test folder, no test browser, ports 3000 and 3001 free, the six containers healthy.
- 2026-12-14, Test. Marco went through the checklist: all good, on the iPhone too; he accepted the fix made after round 3. IX-009, IX-022 and IX-023 closed. His new wish: the weapon each player holds above the name, and when they shoot (IX-033, iteration 3).
- 2026-12-14, Review. Retrospective above. Iteration 2 closed; nothing merged or deployed (iteration 6).
