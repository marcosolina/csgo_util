# IX-067 · Getting to and from a replay: the pages, the routing, the rounds

**Spike for:** IX-047, IX-038, IX-039, IX-048 (iteration 8) · **Done:** 2026-12-17 · **How:** two agents, reading only: one read the pages and the routing and asked the local stack's UI for deep links; the other measured the statistics' rounds against the replays' rounds on the local stack's 14 CS2 demos (SELECTs on a read-only session, the demos read with demoparser2).

## Question

What do the four stories touch, and what stands in their way? In particular: can the address carry a night, a round and a time through a deep link and a reload; how can the Dem files page come back as it was left, given that a replay unmounts it; where do the Stats pages find a match's demo; and is a round of the statistics the same round in the replay, through warmups, restarts and the half?

## Short answer

- **Deep links already work.** `MainController` maps each tab with `/**`, so `/ixigoui/demfiles?night=…`, `/ixigoui/stats/match/11/rounds` and `/ixigoui/replay/<file>?round=3&t=20` all answer 200 on a reload; no Java change is needed. React Router is 6.12 with `BrowserRouter`; one page reads the address today (`?joinIxigo=true`).
- **Round N of the statistics is round N of the replay**, `replay.rounds[N-1]`, on all 14 demos: the number, the winner, the reason and all 583 kills agree, through warmups, a restart after 1 round (Cobblestone) and after 3 (the long Inferno), and the half. Both the parser and the replay builder count one round per `round_end` from the same match start, by the same rule. No pairing by kill times or scores is needed.
- **The Dem files page loses everything when a replay opens:** the replay route sits outside `BaseLayout`, so the page unmounts; its accordions are uncontrolled, its nights reach the screen one render after the data, and React Router's `<ScrollRestoration>` throws with a `BrowserRouter`. The night goes in the address (Marco's choice); the row watched and its place on screen go in the history entry's state, which the browser keeps for back, forward and a reload, and a shared link rightly lacks.
- **The Stats pages do not know a match's demo.** `MATCH_RESULTS` has no file name; `MATCH_STATS` has it (`match_filename`, a full server path whose last part is the demo's name), and dem-manager's generic view endpoint already serves it, with `?match_id=` too. One more GET, no change to the database or the services.
- **The replay page can start anywhere:** its clock is made in a `useMemo` and can be seeked there, before autoplay and before the test hook, so no test races the start. `t` in ticks is `rounds[N-1].startTick + t × tickRate` (64), kept below the end of the round's span so the next round never shows.
- **What else the plan must handle:** two tests assert the address `/demfiles` exactly; the app has no dialog that fits a share dialog (`IxigoDialog` has fixed Cancel and Continue and cannot be closed by Escape); nothing in the app copies or shares yet; notistack's toasts appear bottom left, over the replay's round buttons.

## Findings

### 1. Routing and deep links

`App.tsx` routes `${UI_CONTEXT_PATH}/replay/:fileName` to the replay page, outside `BaseLayout` (no tabs) but inside the snackbar, theme, translation and React Query providers; every other path goes to `BaseLayout`, which reads its tab from the address once (`useState`). `UI_CONTEXT_PATH` is `/ixigoui` from Spring and empty under `npm start`; every link adds it by hand. The Stats pages nest their own routes: `/stats/match/:match_id/:matchtab`. In Spring, `MainController` lists `/demfiles/**`, `/stats/**`, `/replay/**` and the other tabs, so a query string or a nested path survives a reload; checked on the local stack (200 for each of the three addresses above).

### 2. The Dem files page

The list comes from React Query (`getAllDemFiles`, 30 s fresh, 5 minutes in cache), so it is usually there at once when the page comes back. The nights are copied into state in an effect after the query succeeds, so the first render after success has none. The accordions are uncontrolled (`<Accordion key={n.date}>`, no `expanded`), every summary has the same `id="panel1a-header"`, and the rows are keyed by index: nothing names a night or a demo in the page. The window scrolls (not an inner box), under a sticky app bar. Watch pushes `/replay/<file>` with no state; the replay's button pushes `/demfiles`, a new page, not the browser's back.

An accordion that is open when it mounts shows open at once (MUI's Collapse does not animate its first state), so a night opened from the address is at its full height on the first render with nights, and the row can be found and put back in place in a layout effect, before the browser paints.

### 3. The replay page

The playback state is outside React, in `PlaybackClock` (tick, playing, speed, `seek` clamped to the replay). The clock is made in `ReplayViewer`'s `useMemo` at `firstTick`; autoplay starts in an effect, and the test hook (`window.__ixigoReplay`) is installed in another. The round shown is derived from the tick (`roundIndexAt`, -1 before round 1, labelled "Warmup"). The timeline of round i spans from its `startTick` (its `round_start`, so the freeze time is in it) to `officialEndTick`, else the next round's start, else the last tick; the round buttons seek to `startTick`. The clock label counts the freeze time from `startTick`, then the round from `freezeEndTick`: so the address's `t` (Marco's choice, from the timeline's start) is the label's time plus the freeze time once the freeze is over. Freeze time is 15 s, or 21.5 s for round 1 after a warmup and the first round after the half.

The controls are a Grid (play and round label, clock, timeline, speeds, then a row of round buttons); on a phone held upright they take four rows, from 600 px wide one line plus the round buttons. The page is the window's height (`dvh` where supported).

### 4. The Stats page's recent matches

`/stats` shows `MATCH_RESULTS` in `IxigoTable` (material-react-table 1.14: 10 a page, newest first, grouping and filters on; on a phone the first column pinned). A row has the match id, its date, the map and the wins; nothing tells a CS2 game from a CSGO one, and no file name. `IxigoTable` does not pass row actions on, but a column's `Cell` can draw anything, as the date's link does. `GET /demmanager/charts/view/MATCH_STATS` gives each match's `match_filename`, for example `/var/www/html/cstrike/demfiles/2025-06-30/auto-20250630-1833-de_cbble_csgo-Counter-Strike_2.dem`; its last part is the replay's file, and `isCs2DemFileName` on it tells a CS2 game (a CSGO game is named `auto0-…-IXI-GO__Monday_Nights.dem`). No page reads `MATCH_STATS` yet; the suite does.

### 5. A match's rounds page

`/stats/match/<id>/rounds` reads `ROUND_SCORECARD` (two rows a round, one a team), the kills, the events and the players' stats, each by `?match_id=`, and groups them by `round`, from 1. The round number is the table's last column; each row has a detail panel. The page has no file name either: one `MATCH_STATS?match_id=<id>` gives it.

### 6. The statistics' rounds against the replay's

The stats parser (`cs2DemoParser.ts`) takes the match start as the last `round_start` with `is_match_started` false, counts every `round_end` from there, and numbers them 1, 2, 3; a kill belongs to the round whose range holds its tick. The replay builder (`replay/rounds.ts`, `timeline.ts`) finds the same start and gives one round per `round_end` from it, numbered the same way. The two read `is_match_started` differently (a player's property, the game's), and both give the same start tick on all 14 demos.

| Demo | Rounds (stats, replay) | Before round 1, left out by both |
|---|---|---|
| 2024-08-05 Mirage | 15, 15 | warmup |
| 2024-12-16 Inferno, one player | 1, 1 | a warmup round end |
| 2025-05-12 Dogtown | 12, 12 | warmup |
| 2025-06-30 Cobblestone | 12, 12 | one round played, then a restart |
| 2025-11-03 Inferno, long | 15, 15 | three rounds played, then a restart |
| 2025-12-15 Mirage | 10, 10 | no warmup in the demo |
| 2026-04-13 Lake, older | 11, 11 | warmup (round 6 has no freeze end) |
| 2026-04-20 Rush | 12, 12 | three new matches during warmup |
| 2026-10-05 Chalice | 12, 12 | a warmup round end |
| 2026-12-07 Inferno, quick | 4, 4 | warmup |
| 2026-12-07 Lake, newer | 10, 10 | a warmup round end |
| 2026-12-14 Bank | 9, 9 | none |
| 2026-12-14 Dust II | 15, 15 | none |
| 2026-12-14 Nuke | 15, 15 | warmup |

For every round: the same number, the same winner (2 and 3 against T and CT), the same reason (the stats' number against the replay's name; the stats parser stores "time ran out" as -1, the one-player Inferno's only round), and the same kills (the stats' `round` against the replay's kills between the round's start and the next round's): 583 of 583. The scores agree too, with the teams' sides swapped after round 7. None of these games went to overtime or had a knife round. A kill's or a plant's time in the statistics is its tick over 64 (`tick = 64 × eventtime + 1`, a few kills one tick off), so a later page could link a kill too.

The one risk not seen: `ROUND_SCORECARD` is built from the players' rows read at round ends, so a demo missing ticks (the October 2023 patch, none among these) could lack a round on the page; the numbering would still hold, since both sides count round ends.

### 7. What the pages offer for the dialog, the copy and the toasts

The app's one dialog component, `IxigoDialog`, always shows Cancel and Continue and passes no `onClose`, so Escape and a click outside do nothing; it fits a confirmation, not a share dialog. Nothing in the app uses `navigator.clipboard`, `document.execCommand` or `navigator.share`. The Clipboard API exists only in a secure context: on the live site (https) and on `localhost`, so the local stack and the suite always take it; the older copy command is needed on plain http, such as the local stack opened from a phone by the PC's network address. `navigator.share` also exists only in a secure context; desktop Chrome on Windows offers it as well as phones. notistack (10 at a time, bottom left by default) wraps the replay page; a toast there would cover the round buttons, but a toast can be placed per call.

### 8. The suite

The tests that use these pages: `DemFilesPage.ts` opens nights by their button's name and finds `watch-replay`; two tests expect the address to end in `/demfiles` after the back button (`dem-files/watch.ui.spec.ts`, and `replay/hook.ui.spec.ts`, which opens the replay by deep link, so there is no page to go back to); `replay/controls.ui.spec.ts` expects the replay to play from its first tick; `replay/layout.ui.spec.ts` wants no scrolling and every control on screen at 1920 by 1080 and 390 by 844. The hook gives the file, the first and last tick, the radar, the note, the tick, playing, speed, `seek`, `play` and `pause`, and nothing of the rounds.

## Options

### A. Where the Stats pages get a match's demo

| | 1. `MATCH_STATS` from the browser | 2. The file name added to `MATCH_RESULTS` |
|---|---|---|
| Change | One more GET on each page (all matches on `/stats`, one on a match's page) | The view in the seed SQL, its DAO and DTO in dem-manager, the UI's interface |
| Deploy | UI only | Database view and dem-manager; the view applies at the next deploy's re-seed |
| Cost | A few kB more on `/stats` (one short row a match) | More code in three places; the rounds page would still need its own request |
| Risk | None found: the endpoint is the one every Stats page uses | A view change is easy to get wrong and is checked only after a deploy |

### B. How the Dem files page comes back as left

| | 1. History state | 2. Session storage | 3. A data router's `<ScrollRestoration>` |
|---|---|---|---|
| What is kept | The row watched and its place on screen, in the Dem files entry of the history | The same, in one key for the tab | The window's scroll, by history entry |
| Back, forward, reload | Kept by the browser with the entry | Kept, but one value for every entry | Kept |
| A list that changed meanwhile | The row is put back where it was on screen, whatever came above it | Same | The old scroll offset, wrong if a game was added above |
| Change | The Watch button and the page | Same | The app moved to `createBrowserRouter`: every route rewritten |

## Recommendation

- **A1:** the Stats pages read `MATCH_STATS`: a UI change only, deployed as usual, nothing for the database.
- **B1:** the night in the address (`?night=<date>`, changed in place as nights open and close, so the back button does not step through them); the watched row and its distance from the top of the window in the history entry's state, written just before the replay opens; on the way back the page puts the row at that distance and marks it. The replay's button goes back in the history when the replay was opened from a page of the app (its own state says from which, and its label names it), and to `/demfiles` otherwise (a shared link, a new tab).
- **The round:** `?round=N` opens `replay.rounds[N-1]`; a suite test keeps the rule honest by comparing, for every named CS2 demo, the statistics' rounds and kills with the replay's.
- **The start:** the clock is made at the address's tick, so autoplay, the hook and the first frame all start there.
- **The share dialog:** its own small component on MUI's `Dialog` (Escape and a click outside close it); the toasts of the replay page at the top.

## Open points

- IX-062 (the phone held sideways) touches the same controls row as the Share button: Marco chooses in the plan whether it joins this iteration.
- Not in these stories, for Marco: the Stats table's page and sort are not kept when coming back from a replay (the table starts on its first page); `BaseLayout` and a match's page read their tab from the address only once, so the browser's back between two tabs changes the address but not the page.
- `navigator.share` on the live site and the older copy command on plain http are checked by hand (Marco's checklist): the suite runs on `localhost`, a secure context, where it can only stand in for them.

## Sources

Code read on 2026-12-17 on the branch `marco/2d-replay-viewer` (after PR #209): `services/IxigoUi/src/reactapp/src` (`App.tsx`, `contents/dem-files/`, `contents/replay/`, `contents/stats/`, `common/`), `services/IxigoUi/src/main/java/com/ixigo/ui/controllers/MainController.java`, `parsers/DemoParserCS2/cs2DemoParser.ts` and `replay/`, `docker/postgres/init/010-initBaseDemFilesDb.sql` and `012-initViewsDemFilesDb.sql`, `tools/automated-tests/`. The local stack's 14 CS2 demos (`lib/demos.ts`), their statistics and replays. React Router 6.12's `ScrollRestoration` needs a data router: `node_modules/react-router-dom/dist/index.js` (the invariant in `useDataRouterContext`).
