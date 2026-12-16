# IX-059 What the Playwright suite covers first, and how

**Status:** done (2026-12-16, iteration 7, research phase).

## Question

IX-045 asks for a Playwright suite in TypeScript, run by hand against the local stack before each release, that replaces `tools/IxigoIntegrationTests` (Cucumber in Java, not compiled since September 2023). Before the plan: which of the checks the evaluators wrote and threw away in iterations 2 to 6 recur, caught real bugs and are worth keeping; which old Cucumber scenarios still call endpoints that exist and can run against the local stack; how the Playwright project Marco pointed to is laid out; which demos the tests need and where they come from; what the pages offer a test and what they lack.

## Short answer

- **Worth keeping from the evaluators:** the replay page's states and answers (202, 404, 422, a failed build, Try again), the Dem files page's Watch and deep links, the dots where the demo puts them at known moments, the radar picked by ADR-006 with its notes and the 5% guard, the map fitted to its space, the controls, shots, hits and kills, grenades and the bomb at known moments, broken inputs served through `page.route`, the phone layout, no raw translation key and no console error; the replay endpoint's status matrix, headers and cache; the map picker's tiles and commands. Each caught at least one real bug. The sweeps over every demo, the frame rate, the hidden tab and anything that needs `docker restart` stay out of the run before a release (opt-in or the evaluator's).
- **Worth keeping from Cucumber:** 15 of its 17 scenarios as API tests: dem-manager's upload, download, list, queue and parse, the users and their scores (all on today's local stack), and the event listeners, the dispatch and the team generation, which need event-dispatcher and players-manager added to the local stack. Two drop (a list of score types, a warmup scenario that could never pass); the stats and the teams scenarios need rewriting (an endpoint moved, a parameter renamed, numbers from 2022's production data).
- **Layout:** the project Marco pointed to groups specs by product then feature, picks Playwright projects by file suffix (setup, api, ui, ...), gathers its fixtures into one extended `test`, keeps page objects and per-service HTTP clients apart, and gates on `tsc --noEmit` and ESLint.
- **Test data:** the local stack's 111 demo copies (72 nights, 6.8 GB) hold every case the checks need; about 15 named demos suffice. The suite's own uploads must go into a night folder of their own: dem-manager files an upload under the date in its name, in Marco's demo folder, and no endpoint deletes a file.
- **What the pages lack:** the evaluators reached the replay's clock through React's internals, copied the page's projection and radar choice into their scripts, and found the map canvas and the map tiles by their shape. A few test ids and a small hook on `window` would make the checks shorter and independent of the code's insides.

## Method

- **Evaluators:** an agent read the 31 reports in `tracking/evaluations/` in full and the scripts behind them where the method mattered (the scratch folders of iterations 2 to 6, about 1,300 script files without `node_modules`). Nothing run.
- **Cucumber:** an agent read every feature and step class of `tools/IxigoIntegrationTests`, its configuration (the `ixigo.end-points.*` block of `csgo_props`), and checked each endpoint against today's controllers; then `docker/local/` and the configurations of the services the kept scenarios need. Nothing run. Two of its claims checked by hand: the local stack's profiles in `docker/local/env.example` and where dem-manager writes an upload (`DemFileManagerImp.writeFileInFolder`).
- **Layout:** the README, the conventions file, `package.json`, `playwright.config.ts`, `tsconfig.json`, `eslint.config.js`, `fixtures/test.ts` and a page object of the project Marco pointed to (a local clone; its name stays out of this repository).
- **Browser and data:** the Playwright cache (`%LOCALAPPDATA%\ms-playwright`), the evaluators' launch code, `docker/local/.env`'s demo folder, `docker/test/`, the page's `data-testid` attributes.

## Findings

### 1. The evaluators' checks

The evaluators drove the cached Chromium headless at 1920 by 1080 and as a phone (390 by 844, pixel ratio 3, touch), with every request but GET aborted. They measured positions two ways: the map canvas's pixels against the radar picture drawn at the expected place, and a drawing probe (an init script that wraps the canvas context and records each redraw's arcs, lines, texts and pictures, then sorts them into dots, names, icons and lines). The expected positions came from the replay JSON projected with a copy of the page's projection, or from demoparser2 on the demo. Two packs were already re-run unchanged across rounds (`reg/run2.sh`, iterations 2 and 3, about 8 minutes; `i4.sh`, iteration 4, about 14 minutes).

| Group | Checks | Bugs it caught | Keep |
|---|---|---|---|
| Replay page states | loading, preparing (202), unknown (404), CSGO (422), failed build, 5xx and aborted with Try again, outdated format | a 400 shown as "Is the server reachable?" with a useless retry; polling forever after a failed build | yes |
| Dem files page | Watch only on CS2 rows, its address, deep link, reload, back link, the download byte for byte | two CS2 demos named like CSGO ones without Watch (IX-028, open) | yes |
| Dots | each player's dot, facing line and the cross of the dead at 12 moments, 0.000 px from the demo | | yes, 2 or 3 demos, PC and phone |
| Radar choice | the right Lake by Workshop item, the Rush alias, Chalice's numbers, the 5% guard (a replay altered through `page.route`), the three notes | the stack serving the old Cobblestone picture | yes |
| Dots on the drawn floor | sweeps over 92 to 111 demos | Chalice's scale, the Cobblestone picture | 5 or 6 maps; the sweep opt-in |
| Layout | the map fills its space, no scrolling on the phone, every control reachable, nothing wider than 390 px | `/stats/player` 559 px wide; long names under the icons | yes |
| Controls | play, pause, speeds, rounds, dragging the timeline, Space, the end, autoplay | Space dead with the timeline focused; the Play tooltip taking clicks meant for rounds 1 and 2 | yes |
| Shots, hits, kills | headshot ring, the icon of the weapon in hand | the headshot ring hidden under the hit ring | yes, at known ticks |
| Grenades and bomb | flights, blinds, smokes and fires over the mesh, carrier, plants, defuses, countdown | a 40 s countdown instead of 41; stopped plants and defuses late or missing | fixed moments; not the every-redraw comparison (70 s) nor the wall pixels |
| Broken inputs | malformed `weapons.json`, a broken or missing mesh, `radars.json` or the picture held back, the 10 s wait | one malformed icon stopping every redraw; a wrong note flashing; Chalice blinking | 2 or 3 variants |
| Map fit (IX-054) | two opposite edges filled and centred, names not cut, resize, the one-position demo | names cut; a zoom into one colour; Nuke's frame line; maps drawn smaller | the task's 6 demos at 3 sizes; not the 648-run sweep |
| Texts | no raw translation key on any frame | `page.replay.loading` flashing on each load | yes, cheap |
| Console | no console error, page error or 4xx answer | | yes, on every browser test |
| Frame rate | 8x at 50 frames a second | | report only (this PC's remote display runs at 32 Hz) |
| Sharpness | the canvas backing equals its box times the pixel ratio | a 1610.25 px box with a 1608 px backing | the invariant only |
| Hidden tab, 4G | pause while hidden (raw CDP), first view over throttled 4G | | no |

**The replay endpoint** (checked directly on 8090, through the gateway on 8763 and through the UI's forwarder on 8086, with the same answers): 202 then 200 with a gzip of the format; the headers (`application/gzip`, `no-store`, `inline; filename=<name>.json.gz`, no `Content-Encoding`); a cache hit with the same bytes in 8 to 37 ms; 404 DEM0009; 422 DEM0011, DEM0008 and DEM0012; 400 DEM0010 for bad names; ten simultaneous requests starting one build; a demo stored under another night's folder found; the forwarder's 405 to anything but GET. Bugs it caught: the cache surviving a restart, 31 replays held for 40 ms at each eviction, a non-demo answering 400, the forwarder serving the replay to POST, PUT and DELETE (and through `//replays`), a wrong file name. Keep the matrix, the headers, the cache hit, the 405 and parallel requests; the restart, the 10-minute memory, the 503 and the cache cap need `docker restart`, `docker exec` or 31 builds: opt-in at most.

**The map picker** (one evaluation, no bug): one tile per `maps.json` entry in name order with its picture, under 4 MB of pictures a visit, each tile posting its command (the POST to `cs2input` answered by the test, since the local stack has no server-helper), the spinner and the message with `maps.json` held or failed. All worth keeping: 70 clicks take seconds.

**The tools' checks** (`npm run check`, `npm test`, the indexes' integrity, `check-radars --min 95`, `fit-radar`, the extractors run again, `extract-maps --check`) caught the auto-generated Cobblestone radar and `--min` passing an empty demo. The indexes' integrity (every file present at its size, both indexes taking a map from the same item) and `check-radars --min 95` on a fixed set fit the suite; the extractors and `fit-radar` need the CS2 install, Source 2 Viewer and Steam and stay with the `after-cs2-update` skill. The replay JSON against the demo belongs to the parser's own `npm test` and `check-replays`; the suite keeps invariants on the served JSON (the format number, every track as long as the frames, `demo.addons` present).

**Brittle by construction:** a copy of the page's projection broke when IX-054 changed the fit; the redraw parser recognises things by colour and order; React's internals change with React. Reading where the picture lands from the map canvas's own `drawImage` call, and the radar's numbers from `radars.json`, avoids copying the fit rule.

### 2. The old Cucumber scenarios

The project found the services through the Config Server (`ixigo.end-points.*` in `csgo_props/application.yml`); with the `rasp` profile that was the production gateway. The new suite should name the local addresses itself and refuse any other host.

| Feature | Checks | Endpoint today | Local stack today | Verdict |
|---|---|---|---|---|
| Upload | 201 | `POST /demmanager/files` (multipart) | yes | keep: server-helper's upload path |
| Download | same size | `GET /demmanager/files/{name}` | yes | keep, with a 404 |
| List | not empty | `GET /demmanager/files` | yes | keep: the upload under its night |
| Remove from queue | 200, then 404 | `DELETE /demmanager/files/{name}` (the queue row only) | yes | keep |
| Parse queued, parse all | 202 after a 20 s sleep | `POST /demmanager/parse/queued`, `/parse/all` | yes | keep, rewritten: wait on the queue view until processed; `parse/all` reparses all 111 local demos, so opt-in |
| Score types | 38 types | moved to players-manager | | drop: it lists an enum |
| Maps played | 2 maps | `/charts/mapsplayed` removed | yes, rewritten | keep: a parsed demo appears in `match_stats` with its map |
| Users | exactly 13 | `GET /demmanager/demdata/users` | yes | keep: the seeded names, not a count (29 seeded) |
| Users' scores | per Steam id, unknown id 0 | `GET /demmanager/demdata/usersscores` | yes | keep: `!balance` reads it |
| Event listeners | 201, 400, 409, delete | `POST`/`DELETE /eventsdispatcher/listener` | no | keep, with a listener on the test's own address |
| Dispatch | 202 | `POST /eventsdispatcher/event` | no | keep, and check a listener receives it |
| Team generation | scores 4.03 and 4.12 | `GET /playersmanager/teams` (`HLTV` now `hltv_rating`, `minPercPlayed` gone) | no | keep, rewritten: two teams, everyone placed once, sizes differ by at most one |
| Warmup to Discord bot | 200 | the dispatcher's `/event` | no | drop: duplicates the dispatch and expected 200 where the endpoint answers 202 |

**Services to add for the kept scenarios:** players-manager (no database, reads dem-manager through the gateway, no outside call) and event-dispatcher (its database is already seeded by the local Postgres image). Their entries exist in `docker/compose.yml`; joining the local stack means their profile names in `docker/local/env.example` and `.env`, the default images of `local-stack.ps1` and the README; each is another JVM with a 768 MB limit. Notification is optional (Telegram is off without the `rasp` profile; without it Zuul answers an empty 200).

**Risks:** the seeded listeners point at the production gateway unless `IXIGO_LISTENERS_BASE_URL` rewrites them (set in `env.example` and in the local `.env` today): with it empty, a `cs_win_panel_match` would reach the production Discord bot and move real people between channels. The suite must read the listeners first and refuse to dispatch if any points outside the PC. The dispatcher turns `round_announce_warmup` followed by `round_start` from one address into a warmup end, which tells the bot to kick bots and balance teams: the suite never sends that pair. Discord-bot and rcon-api stay out of the local stack (a Discord login, RCON to the real server). `docker/test/DownloadDemFiles.ps1` uploads to production: never reused.

**Removal of the old project:** the folder (31 tracked files, two CSGO demos of 66 MB among them; ignored leftovers `bin/`, `target/`, `.project` deleted by hand), the `integration-tests` profile and comment in the root `pom.xml` (which is not in the deploy's skip list: that commit deploys), `CLAUDE.md` (the tools row, the profile clause, the Tests section's Cucumber part), `README.md` line 56, the known issue in `docs/roadmap.md`. Nothing in the Jenkinsfile, `ci-deploy.sh`, the Dockerfile or `.dockerignore`.

### 3. The layout to copy

The project Marco pointed to, in structure only:

- **Folders:** `tests/ui/<page or app>/*.ui.spec.ts`, `tests/api/<service>/<feature>/*.api.spec.ts`, `tests/setup/*.setup.ts`, `tests/unit/` for pure logic; `pages/` (page objects), `fixtures/<product>/` gathered into one extended `test` in `fixtures/test.ts` that every spec imports; `services/<service>/<feature>/` (the HTTP calls); `lib/` (shared infrastructure only: settings, waiting, cleanup).
- **Projects by suffix** in `playwright.config.ts`: `setup` first, `unit` without a server, `api` without a browser, `ui` with Desktop Chrome pinned to one size when headless and maximised when headed; serial projects only for tests that need the data to hold still.
- **Runs:** `npm test` runs everything; `test:watch` headed with one worker; `typecheck` (`tsc --noEmit`, strict, no unused locals) and `lint` (ESLint flat config: recommended, `typescript-eslint`, the security plugin) are the gates; reports list, HTML and JUnit; video and screenshot kept on failure, a trace on retry.
- **Habits:** a refusal asserted by its error code, never its message; a test creates what it needs through a fixture and removes it; dev helpers in `tests/dev/` that no run picks up.

### 4. Test data

Every check above used the local copies in `C:\Users\marco\ixigo-local\demfiles\` (72 nights, 111 demos, 6.8 GB, mounted by the local stack as `LOCAL_DEM_FOLDER`). `docker/test/` holds only a CS2 Rialto game (2025-09-08, its header says de_inferno) and the 2020-08-24 CSGO Mirage. The demos the checks need: two Inferno games (2026-12-07, 9.8 MB, the quick one; 2025-11-03, 177 MB, headshots, a stopped plant, smokes and fires), the 2024-08-05 Mirage (the only explosion, a stopped defuse), the two Lakes (2026-04-13, item 3070563536; 2026-12-07, item 3219506727), Rush 2026-04-20 (the alias), Chalice 2026-10-05 and Dogtown 2025-05-12 (corrected numbers), Nuke, Dust II and Bank of 2026-12-14 and Mirage 2025-12-15 (the fit), Cobblestone CSGO 2025-06-30 and a test map of 2025-08-11 (no radar), the one-position Inferno 2024-12-16, the game filed under another night (2023-10-02), Rooftop 2025-12-29 (no round), and the CSGO Mirage of 2020. The bad files (a demo header and random bytes, an empty file, a text file, seven bytes, a CSGO header) were made by the evaluators in a fake night folder (2098-01-01) and removed after each run.

dem-manager files an upload under the night written in its name (`auto-YYYYMMDD-...`, `DemFileManagerImp.getFolderFromFileName`) inside `LOCAL_DEM_FOLDER`, which is Marco's folder of copies, and no endpoint deletes a file. A suite upload named with a far date (2099) lands in a folder of its own, which the suite removes afterwards; its rows in the database stay until the stack's next `down`, which reseeds Postgres.

The replays: building all 92 CS2 replays from an empty cache took 342 s, at most 7.7 s for one; dem-manager keeps 30, so a run over about 15 demos builds each at most once.

### 5. Browser

The cache holds Chromium 1223 (Chrome 148) and its headless shell; the evaluators launched it with `executablePath` from `playwright-core` 1.66, whose own Chromium is 1259. The suite either pins the Playwright release that ships Chromium 1223 or points at the cached one as the evaluators did; either way nothing is downloaded.

### 6. What the pages offer a test

The replay page has test ids for its states (`replay-loading`, `replay-building`, `replay-error-<state>`, `replay-texts-loading`), its title, the canvas box, the players list, Play, the round label, the clock, the timeline (whose `aria-valuenow` is the tick), the speeds and the rounds; the Dem files page has `watch-replay`. Missing: a test id on the map canvas; which of the three notes is shown (one element for all three, told apart by text); the clock, the projection and the radar entry, which the evaluators took from React's internals or copied; any test id on the CS2 server page (tiles found by their background picture). Playwright reports every tab visible, so the hidden-tab pause needs a page-level override.

## Options

### A. How the browser tests learn the page's state

| Option | What | For | Against |
|---|---|---|---|
| 1. As the evaluators did | pixels, the drawing probe, React's internals, copies of the projection and the radar choice | no change to the app | brittle (a copy broke with IX-054; React's internals); the suite repeats the page's logic |
| 2. Test ids and a small hook | test ids on the map canvas, the note (its kind as an attribute) and the map tiles (with their command); `window.__ixigoReplay` with the tick, playing or paused, the radar entry, the note, and `seek(tick)`; dots still checked from what is drawn against the demo's positions | short checks, independent of React and of the fit rule | a few lines in the app, deployed; the hook is public (nothing in it is not already in the replay) |

### B. The services the API tests need

| Option | What | For | Against |
|---|---|---|---|
| 1. Today's local stack | dem-manager's scenarios and the replay endpoint only | nothing to add | the listeners, the dispatch and `!balance`'s team generation stay untested |
| 2. Add event-dispatcher and players-manager | the two services in the local stack, the suite guarding the listeners' addresses | the event flow and the team generation tested | two more JVMs (768 MB each); the guard must hold, or a dispatch could reach production |

## Recommendation

- **Option A2:** test ids and the small hook, in a UI task of this iteration; the dot checks stay on what is drawn.
- **Option B2:** event-dispatcher and players-manager in the local stack, with the suite refusing to dispatch while a listener points outside the PC, and never the warmup pair; discord-bot, rcon-api and notification stay out.
- **The suite** in its own project, `tools/automated-tests/`, laid out as in finding 3: projects `setup` (the stack answers, the named demos are present, their replays built once), `api`, `ui` (the PC at 1920 by 1080 and the phone at 390 by 844, as the evaluators measured), and an opt-in `slow` project for the sweeps and `parse/all`; local addresses only, the suite refusing any other host; its uploads in a 2099 night folder removed afterwards. Target: the default run in about 10 minutes.
- **The demos** named in one file of the suite with what each is for; the setup lists any missing with the night to copy from `X:\`.
- **The old project** removed in the same change, its two CSGO demos with it (still in Git's history); CSGO parsing stays covered by the 2020 Mirage of `docker/test/`.
- **The way of working:** the suite passes before every release (a gate of the Release phase); the evaluator stays independent and keeps writing its own scripts, and at the end of each iteration the checks worth keeping move into the suite.

## Open points

- Which Playwright release ships Chromium 1223: settled when the suite's packages are installed (task 01).
- The default run's real time: measured once the first specs run.

## Sources

- `tracking/evaluations/*.md` (31 reports) and the evaluators' scratch scripts, read on 2026-12-16.
- `tools/IxigoIntegrationTests`, `csgo_props/application.yml`, the services' controllers, `docker/local/`, read on 2026-12-16.
- Playwright: projects and dependencies, fixtures, `page.route`, `executablePath` (playwright.dev, as already used in iterations 2 to 6).
