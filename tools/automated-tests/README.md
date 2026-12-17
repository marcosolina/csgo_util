# IxiGo automated tests

A Playwright suite in TypeScript that checks the running local stack (`docker/local`) the way the evaluators of the 2D replay viewer checked it by hand: the replay page in a browser on a PC screen and as a phone, the CS2 server page's map picker, dem-manager's replay endpoint, and a game night's way through the services. Run by hand before each release, since Jenkins only deploys (`tracking/process.md`). Nothing here is deployed: a change in `tools/` does not start a deploy.

## Before a run

- The local stack is up with its eight services: `docker/local/local-stack.ps1 up` (Postgres, Config Server, Discovery, Proxy, dem-manager, UI, event-dispatcher, players-manager; see `docker/local/README.md`; it starts Docker Desktop when needed), built from the working tree being tested. After a `down` its database holds no parsed game: the setup then parses every local demo once (`parse/all`, a minute or two), since the statistics pages' tests need the quick Inferno's match.
- Nothing to do for the demos the suite names (`lib/demos.ts`, 15, each with what it is for): the setup downloads each one the local stack's demo folder lacks (`LOCAL_DEM_FOLDER` in `docker/local/.env`, by default `%TEMP%\ixigo-demfiles`) from the live dem-manager through the public gateway into its night, about a gigabyte in a minute and a half (`lib/demoDownloads.ts`: into `<name>.part`, renamed once every byte the answer announced is there). The folder is temporary: `local-stack.ps1 down` removes it, and Windows empties it with its other temporary files, so the first run after either downloads again. A demo filed under another night than its name is made by its own test, as a scratch copy: the live dem-manager looks a download up by the date in the name, so it cannot give one (IX-066).
- The Docker CLI on this PC: one test reads dem-manager's container log (`lib/serviceLog.ts`).
- Node 24. `npm install` in this folder downloads no browser: `@playwright/test` is pinned to 1.60.0, the release that ships the Chromium already in the Playwright cache of the development PC (1223). Another PC needs `npx playwright install chromium` once.

## Run

| Command | What |
|---|---|
| `npm test` | The default run: setup, unit, API and browser tests (PC and phone), then the cleanup; about 4 minutes, and 3 or 4 more the first time after a `down` (the downloads and the parse). |
| `npm run report` | The last run's HTML report: a failing test keeps its video, screenshot and trace there. |
| `npm run test:watch -- tests/ui/replay` | Headed, one test at a time, to watch what a test does. |
| `npm run test:slow` | The slow project only (with the setup): the floor share and fit of every demo in the local stack's demo folder (the named ones, and any other copied into a night of it), then every one parsed again (`parse/all`) into the local database; a few minutes for the named ones, a quarter of an hour or more with a hundred. |
| `npm run typecheck`, `npm run lint` | The gates: `tsc --noEmit` (strict, no unused code) and ESLint (recommended, `typescript-eslint`, the security plugin). |

## What keeps it safe

- **Local only, but for the demos' download.** Every address is this PC's; `lib/settings.ts` throws when the configuration loads if one is not (`IXIGO_TESTS_<NAME>` overrides an address, the guard still applies). The one exception is the live dem-manager behind the public gateway (`demSource`, `IXIGO_TESTS_DEM_SOURCE` overrides it), which the setup asks with GET requests for the named demos the demo folder lacks, and for nothing else. The demo folder is always the local stack's own (`LOCAL_DEM_FOLDER`, a `${NAME}` in it read from the environment as Compose does), and a network path is refused.
- **No change by a click.** Browser contexts abort every request but GET and HEAD (`fixtures/browser/page.ts`); a test that needs one answers it itself with `page.route` (the map picker's command never reaches a game server).
- **No event leaves the PC.** The setup reads every listener from the database before any other test and stops the run while one points anywhere else (`services/event-dispatcher/listeners.ts`): a parse the suite starts ends with an event of dem-manager's own (`DEM_FILES_PROCESSED`, the Discord bot's), not only the events the suite dispatches, which go through the same guard again. `docker/local/local-stack.ps1 up` refuses to start without the listeners' local address. The suite never sends the warmup then round start pair, which tells the Discord bot to balance teams.
- **Nothing left in the demo folder.** dem-manager files a demo under the date in its name, so the suite's own files carry 2098 and 2099 dates (`lib/scratchDemos.ts`), each under a name no other test or run uses (dem-manager remembers replays and failed builds by name). They stay until the `cleanup` project removes the folders at the end, since a file or folder removed while dem-manager lists the demo folder cuts its list short; the one exception is a file with no demo header, which stops that list while it is there, so its test removes it at once. The setup removes what a crashed run left. The `cleanup` project also removes the rows those demos leave in the local statistics (the journey's parsed match, a crashed run's queue rows), so no run skews the local scores and teams; a parse still renames a player to the name they played under.

## Layout

| Folder | What |
|---|---|
| `tests/setup/` | `stack.setup.ts` (the stack answers, no event listener outside this PC, a crashed run's scratch nights gone, the named demos are there, downloaded when missing, the games parsed when the statistics hold none, their replays built once), `cleanup.teardown.ts` |
| `tests/unit/` | The suite's own logic, no server of the stack |
| `tests/api/<service>/<feature>/` | HTTP only; `tests/api/journeys/` for a way through several services |
| `tests/ui/<page>/` | In the browser, run twice: `ui-pc` (1920 by 1080) and `ui-phone` (390 by 844, pixel ratio 3, touch) |
| `tests/slow/` | Only with `npm run test:slow` |
| `fixtures/` | One extended `test` (`fixtures/test.ts`) every spec imports: the guarded page, the page objects, the scratch demos, the event listeners |
| `pages/` | Page objects: `ReplayPage` (the page's test ids, its hook, the drawing probe, the view it fitted), `DemFilesPage` |
| `services/<service>/` | The HTTP calls |
| `lib/` | Settings, the named demos, waiting, the replay's data (`replay.ts`), the drawing probe (`probe/`), the fit and floor measures, a container's log |

**Conventions.** A refusal is asserted by its error code, never its message. A test makes what it needs through a fixture and removes it. Browser tests read the page's state through its hook, `window.__ixigoReplay` (`contents/replay/playback/testHook.ts`), and its `data-testid` attributes, never through React's internals; what the page draws is read through the drawing probe (`lib/probe/canvasProbe.ts`, an init script that records the canvases' calls, with the canvas's size, the radar picture's file and each name's measured box) and checked against the demo's own data: positions through the radar's numbers (`radars.json`) onto where the page drew the picture at the moment of that frame (`ReplayPage.frameAt` waits for the redraw at the canvas's current size), so the suite copies neither the fit rule nor the radar choice: where a check measures a radar without a browser, the named demo says which entry the page draws it on (`lib/demos.ts`), and the sweep asks the page. The part of the map the page fitted is read from the map canvas's `data-view`. A UI test's console errors, page errors and answers of 400 or more are attached to its report, also when it failed for another reason. Moments come from the replay's events (kills, bomb events, grenades), never from ticks written in a test. A new test is seen failing once (its expectation, or the answer it checks, made wrong) before it is trusted.

## The checks

From the evaluators' checks of iterations 2 to 6 and the old Cucumber scenarios kept by IX-059 (`tracking/research/IX-059-automated-tests.md`).

| Check | Spec |
|---|---|
| The replay page's states: loading, preparing (202), unknown demo, CSGO demo, failed build with Try again, failed request and a 500 with Try again, a newer format | `tests/ui/replay/states.ui.spec.ts` |
| Watch only on CS2 rows, its address, a reload, the back button; the download button gives the demo byte for byte | `tests/ui/dem-files/watch.ui.spec.ts` |
| Every living player's dot where the demo puts it (within half a pixel), the facing line along the yaw, the name, an X for each death of the round | `tests/ui/replay/positions.ui.spec.ts` |
| The radar by the demo's Workshop item (both Lakes), the alias (Rush), corrected numbers (Chalice, Dogtown), the picture drawn being that entry's file, the walked area and its three notes, the 5% guard | `tests/ui/replay/map-choice.ui.spec.ts` |
| The page's hook and test ids, `seek` as the timeline does, the hook gone with the page | `tests/ui/replay/hook.ui.spec.ts` |
| The map fitted to the area of play against the whole picture; the fitted view filling the canvas between two opposite edges and centred the other way, within the names' room; nothing of a player cut (a name by its measured box); a resize; the one-position game | `tests/ui/replay/fit.ui.spec.ts` |
| Autoplay at 1x, Play and pause, speeds, rounds (also with Play's tooltip open), the timeline by its keys, a click and a drag, the space bar (also on the timeline), the end | `tests/ui/replay/controls.ui.spec.ts` |
| No scrolling (against the screen's own size), every control on screen, canvases as sharp as the screen, no translation key on any frame | `tests/ui/replay/layout.ui.spec.ts` |
| Every page of the app no wider than the screen (390 px on the phone), a player's and a match's statistics included | `tests/ui/app/widths.ui.spec.ts` |
| A hit's red ring around the player hit and its shot's tracer from the shooter; a headshot's ring and kill line where the victim died, the ring wider than the killing hit's red ring drawn over it; the icon of the weapon in each player's hand | `tests/ui/replay/kills-and-icons.ui.spec.ts` |
| A grenade in flight, an HE burst, a blinded player's halo, a smoke and a fire over where they burst and following the mesh's floor (not the discs drawn without it); the carrier's C4, a plant's ring, the 41 second countdown (read 30 s in), the explosion, a defuse's ring and the defused bomb, a plant and a defuse stopped short | `tests/ui/replay/grenades-and-bomb.ui.spec.ts` |
| A malformed `weapons.json` (only what it holds drawn), a missing or broken mesh (smokes and fires as discs), a failing `radars.json` (the walked area): the replay plays on | `tests/ui/replay/broken-inputs.ui.spec.ts` |
| The map picker: a tile per map with its command, name order, pictures under 4 MB, a click on each tile posting its own command, the wait and the error | `tests/ui/cs2-server/map-picker.ui.spec.ts` |
| Every radar and mesh the indexes list served at its size; a Workshop mesh and its radar from the same item; six games' players on their radar's drawn floor (95%, `tools/radars/measure.ts`'s rule) | `tests/api/ui/radars/radars.api.spec.ts` |
| The UI host's demo download: byte for byte with its name, 404 for an unknown demo, and whole again after 60 downloads dropped part way (it once ran out of direct memory) | `tests/api/ui/forwarder/downloads.api.spec.ts` |
| The replay endpoint: the gzip and its headers on three routes, the cache, the format's invariants, 404, 422, 400 (a `..` in a name refused by dem-manager itself), a demo filed under another night than its name, ten requests at once starting one build (dem-manager's log), the forwarder's 405 | `tests/api/dem-manager/replays/answers.api.spec.ts` |
| A demo never built (202 then 200), files that are no demo (422 DEM0008, DEM0011), a broken build (422 DEM0012, remembered) | `tests/api/dem-manager/replays/bad-files.api.spec.ts` |
| A game night: an upload stored, listed, downloaded, parsed, in the stats with its map, its players' scores of that match, players-manager's two teams, the seeded users by Steam id (a parse renames a user to the name they played under), off the queue | `tests/api/journeys/game-night.api.spec.ts` |
| Event listeners: registered, 409, 400 DISP00003 and DISP00002, deleted | `tests/api/event-dispatcher/listeners/listeners.api.spec.ts` |
| The dispatch refused while a listener points outside the PC; a `round_end` reaching its listener | `tests/api/event-dispatcher/dispatch/dispatch.api.spec.ts` |
| The host guard, the demo folder guard, a `${NAME}` in the env file, the demo source, the local settings | `tests/unit/settings.unit.spec.ts` |
| The setup's downloads: a demo whole under its name in its night, nothing left by one cut short or by an answer without its length, a 404 named, only the missing ones asked for | `tests/unit/demoDownloads.unit.spec.ts` |
| Every demo of the local folder: its players on the drawn floor, its map fitted with nothing cut; every one parsed with no match saved twice | `tests/slow/sweep.slow.spec.ts` |

**Not here, on purpose.** The frame rate at 8x (this PC's remote display runs at 32 Hz: a report, not a gate), a hidden tab's pause (Playwright reports every tab visible), the first view over a throttled connection, dem-manager's restart, its 10-minute memory of a failed build, its 503 beyond five builds and its cache of 30 (they need `docker restart`, `docker exec` or 31 builds), and the extraction tools (`tools/radars`, `navmesh`, `maps`, `weapons`), which need the CS2 install, Source 2 Viewer and Steam and stay with the `after-cs2-update` skill. A mostly-floor Workshop radar (the two Lakes among the named demos) still scores 95% with its numbers 400 units off, so a wrong number there is not caught (IX-057).
