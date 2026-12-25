# Iteration 12: the Stats pages' tables kept as left

**Status:** Closed · **Live since:** 2026-12-22 (PR #216) · **Closed:** 2026-12-24 · **Started:** 2026-12-21

## Goal

Coming back from a replay, the Stats page and a match's rounds are as they were left: the same page of the table, with its sort, search, filters and open rows, and the row that was used in the same place on the screen.

## Scope

| ID | Type | Title |
|---|---|---|
| IX-090 | Spike | Why the tables start again, what the table library resets, where to keep their view ([research](../research/IX-090-stats-tables-return.md), done) |
| IX-073 | Story | Back from a replay to the Stats page's tables as they were left |
| IX-092 | Bug | The open tab kept beside the address: a game watched right after a click on the Stats tab came back to the tab left before (added on 2026-12-22, see task 04) |

## Decisions already taken by Marco

- **The wish** (2026-12-17): "If I open the replay on an next page I should go back to the same table page".
- **The order** (2026-12-17): after the phone held sideways (IX-062); iteration 12 since RCON's return took 11 (2026-12-18).
- **How a context is written** (2026-12-21): Marco asked whether two other React projects of theirs, both with context providers, had conventions worth taking. Compared by reading; the plan with what is taken (decision 10) and what is not, approved the same day.

## Decisions

Proposed by Claude, approved by Marco on 2026-12-21 ("plan accepted"):

1. **Where it is kept:** in the page's own history entry, written just before the page is left ([IX-090, options](../research/IX-090-stats-tables-return.md#options)), as the Dem files page keeps its watched row. Back, forward and a reload bring it back; a new visit from the Stats tab and a link shared with someone start fresh.
2. **What is kept, for each table:** the page and its size, the sort, the search, the column filters with their modes, the grouping with its open groups, the hidden, pinned and reordered columns, the open rows (a match's rounds). For the page: the row used, its distance from the top of the window and its table's sideways scroll.
3. **Which tables:** the three of `/stats` (the leaderboard, the recent matches, the kill matrix), the matches' list at `/stats/match`, and a match's rounds tab. The tables of a map's and of a player's page stay as today; naming them later is one line each.
4. **Which ways out:** the Watch buttons, and the links in those tables (a match, a map, a player) followed by the browser's back. The second goes beyond the wish; it is the same loss and the same code.
5. **`IxigoTable` holds its page, sort, grouping, filters and search itself,** for every table of the app. A sort, a search, a filter or a grouping by the person goes to the first page, as today. New data no longer does: pressing Refresh on page 3 stays on page 3 when a match was added, where today it jumps to page 1.
6. **The row is put back where it was and marked,** as the Dem files page marks the demo watched (selected, `aria-current`), and kept there while the tables fill in, until the person scrolls, clicks, taps or types. If new matches moved it to another page of the table, the table opens on that page.
7. **A match's row is recognised by its date and map,** not by its number, which a deploy can change; a round by its number.
8. **What no longer exists is dropped:** a kept view that names a column the table does not have (after a deploy), or that is not of the expected shape, is ignored for that part.
9. **UI only:** no change to the services, the database or the settings. A merge deploys as usual.
10. **How it is written:** a `createProvider` helper (`src/lib/providers/`) that makes a typed context whose strict hook throws outside its provider, with a memoized value; an optional hook beside it for what is also used on pages without the memory (the tables' links, the Watch buttons, the tables themselves); the table's view in a hook of its own (`useTableView`), so `IxigoTable` only draws; reading and writing the kept state as plain functions, tested alone; Jest tests under a real `MemoryRouter`, not a mocked one. Not taken: the state in the address at every change (long links, the browser's back undoing each sort, no place for the open rows or the row's place), providers split in two for injected dependencies, providers of data around the whole app, new top folders. The three contexts the app already has move to the helper later (IX-091).

## Acceptance criteria

On the PC and the phone:

1. From page 3 of the recent matches, Watch and then the replay's "Stats" button, or the browser's back, show page 3 again, the match's row where it was on the screen (within 4 px) and marked.
2. The same with 25 rows a page, a sort, a search, a column filter, a grouping with an open group and a hidden column: each comes back.
3. The leaderboard and the kill matrix of the same page come back as they were left.
4. A match's rounds come back with the same rounds open and the used round's row in place, sideways too on the phone.
5. A match, a map or a player opened from a row, then the browser's back: as 1.
6. It holds when the statistics are no longer cached, when the tables answer late and in any order, and when a match was added meanwhile. In this last case the row is marked and on the screen, and in its place as far as the page can scroll: with less room to scroll than the new rows take, it comes back lower by what is missing, or elsewhere on the table's next page when it moved there (corrected on 2026-12-22, accepted by Marco; see task 04, round 3).
7. After coming back, a search, a sort or a filter opens on its first page; Refresh stays on the page shown.
8. A new visit from the Stats tab, and a link opened in a new tab, start fresh. The other pages' tables behave as before.
9. Every check above is in the suite and was seen failing once; the whole default suite passes.

## Tasks

| # | Task | Evaluator |
|---|---|---|
| 01 | The table holds its own view, and the page's memory | Checked with 04 |
| 02 | The Stats page: the three tables, the matches' row, Watch and the links | Checked with 04 |
| 03 | A match's rounds tab | Checked with 04 |
| 04 | End to end on the local stack, PC and phone | Yes: a fresh evaluator in Playwright, breaking the page where its checks allow |
| 05 | Docs | No |
| 06 | Code review, the merge with Marco's go-ahead, his checklist | No |

### 01 · The table holds its own view, and the page's memory

`lib/providers/`: `createProvider` (decision 10). `common/material-table/`: `useTableView` holds the page, sort, grouping, filters and search for `IxigoTable` (decision 5); a page memory (a React context made with the helper) that each named table registers with, which writes the views and the row's place into the history entry and reads them once as the page comes back (decisions 1, 2, 6, 8). Jest tests: the first page after a change by the person and not after new data; a view read back; unknown columns and a wrong shape dropped; the page that holds a given row; the strict hook's error outside a provider.

**Done when:**
- UI Jest, `tsc` and ESLint pass.
- On the local stack, every table of the app still sorts, searches, pages and groups as before, and Refresh with a match added stays on the page shown.
- A search typed on page 3 opens on the first page of its results.

**Done (2026-12-22).** `src/lib/providers/createProvider.ts` (the strict and the optional hook); `src/lib/scroll/usePersonMoved.ts` (until the person scrolls, clicks, taps or types; the Dem files page now uses it too, its own copy gone); `src/common/material-table/useTableView.ts` and `page-memory/` (`PageMemory`, `useTableMemory`, the plain functions of `pageView.ts`). A filter's mode (contains, starts with) is held as well, since the library works it out only once; the detail panel's row, for which the library asks the row's properties again, carries no mark.

### 02 · The Stats page

`contents/stats/` (the three tables named, the matches' rows with their key), `WatchReplayButton` and `TableLink` remembering the page as they leave it. Suite: `tests/ui/stats/back.ui.spec.ts` for criteria 1, 2, 3, 5, 6, 7 and 8.

**Done when:**
- The gates pass; the spec passes three times in a row on the PC and the phone.
- Each of its checks was seen failing with the page broken in the way it names (the view not written, not read, the page restored only as a starting value, the row placed once only, the mark missing, one table left out), before the evaluator's first round.

**Done (2026-12-22).** The three tables named (`leaderboard`, `matches`, `kills`), the matches' own page, the Watch buttons and `TableLink` (a click that opens a new tab is not a way out). Group rows have their place too, so a map's link on a group's row comes back to the group. **Found on the way, and fixed because criterion 5 cannot hold without it: a player's page never let the app leave it.** The browser's back changed the address and the player stayed on the screen (the same with the released page, tried on the local stack): three tables of its Overall tab (the clutches, the entry kills, the weapons) set their data in an effect that depended on the query's whole result, a new object on every render, so they rendered without end, as a match's rounds did before iteration 8. They now depend on the answer; a check of the suite goes back from each of the Stats section's pages.

### 03 · A match's rounds tab

`contents/stats/matches/match-rounds/`: the open rounds, the sort, the used round's row and the table's sideways scroll. Suite: the way back in `tests/ui/stats/rounds.ui.spec.ts` (criterion 4). The pictures compared by the suite (a match's rounds tab, the map headers) do not change.

**Done when:**
- As task 02's; the saved pictures still match without being saved anew.

**Done (2026-12-22).** `rounds` named, a round recognised by its number; the open rounds, the round's place and the table's sideways scroll (on the phone the Watch buttons are in the last column) come back.

### 04 · End to end

A fresh evaluator with this file's acceptance criteria and tasks 01 to 03's lists.

**Done when:**
- Every acceptance criterion is checked by the evaluator's own scripts and holds.
- Breakages of its choosing in the page are each caught by the suite's test that should catch them.
- The whole default suite passes twice in a row.

**Round 1 (2026-12-22): fail** ([report](../evaluations/IX-073-04-r1.md)). Every table came back row for row, the used row on the same pixel, in all 120 orders the five statistics can answer in, and the default suite passed twice (476 tests). Two failures, both fixed:

- **A row less than half on the screen at the window's lower edge came back 31 to 45 px higher,** on the Dem files page too, which was right before. The rule added after the code review for a turned phone guessed from the row's middle that its place was below the window. The window's height is now kept with the row's place: in a window as high as then the row goes exactly where it was, cut if it was; only in a shorter one is it whole at the lower edge.
- **Eight of the evaluator's eighteen breakages went through the suite** (a filter or a grouping staying on its page, a second game watched after the first, a key not counting as the person's move, a match recognised by its number, tables without a memory, two pages sharing one, one more history entry). Each now has its check, seen failing on a page broken that way, on the PC and the phone.

**Found by one of those new checks, and fixed here because criterion 1 fails without it (IX-092):** for up to about half a second after a click on the Stats tab, a game watched came back to the tab left before. The app's tabs kept the open tab in a state beside the address, so the Stats page was drawn while the router still had the old address, and its view was written there. The same held for a match's Rounds tab. The tab is now read from the address alone, for the app, a match and a player, which also makes the browser's back and forward change the page and not only the address. The tabs answer as fast as before (measured on a processor slowed six times: no difference beyond the spread between runs).

From the report's notes outside the contract: a click with no pointer or key before it, as a screen reader makes, now counts as the person's move, and a kept filter of a kind the library fails on is ignored. The others are left for later (IX-093, IX-094).

**Round 2 (2026-12-22): fail** ([report](../evaluations/IX-073-04-r2.md)). Round 1's failures were gone, every table came back as left on both screens and the default suite passed twice (504 tests). Two failures again, both fixed:

- **A click alone on a column's sort button or on a row's Expand did not count as the person's move** (criterion 7): the table library stops those clicks before they reach the page, so a sort made by a screen reader after coming back opened on the used row's page. The page now listens to each event on its way down, before any button can stop it. Text that arrives with no key and no click (dictation, a tool that fills a field) counts too: the same gap, found while fixing this one.
- **Five of the evaluator's 23 breakages went through the suite:** a filter's mode staying on its page, the sort of a match's rounds lost, the second of two sorts lost, a row cut by the window's upper edge brought back whole, a range filter lost. Each has its check now. To look for more of the kind, every kept part of a table's view was dropped in turn; the checks compare the columns' headers too since then, and pin a column, open two groups and sort the kill matrix. Checks added for what else a later change could break unseen: matches gone meanwhile, the scrollbar dragged, a link opened in a new tab leaving nothing kept, and every page of the app idle once it has its data, for the endless renders found on the way.

Its notes outside the contract are left for later (IX-095), but for one that has no remedy: when a match was added meanwhile and the page was scrolled to its very end, the used row comes back one row lower (57 px), since the page cannot scroll further.

**Round 3 (2026-12-22): fail** ([report](../evaluations/IX-073-04-r3.md)). Round 2's failures were gone, every table came back as left on both screens and the default suite passed twice (528 tests). It failed on two points, neither of them something the page does wrong with the tables' view, and Marco decided on both the same day:

- **A match added meanwhile, on a page with little to scroll** (criterion 6). What round 2 noted for a page scrolled to its very end is the usual case at `/stats/match`: on the PC, with 10 rows a page, that page fits its window and does not scroll at all, so with one match added the used row comes back one row lower (57 px), marked; with 5 rows a page, a page's last row moves to the next page of the table and is 228 px higher. On `/stats` one match added moves nothing, three move the row by 28 px on the PC. Only blank space under the table would change it. **Marco: accepted, the criterion corrected.**
- **Ten of the evaluator's 16 new breakages went through the suite** (criterion 9), the page itself doing each of the ten right: the kill matrix's filter or hidden columns lost (its columns come with its data), a range changed on a later page staying there, the pages counted without the open groups' rows, every group opened by Expand all coming back closed, a table left with no sort coming back with its starting one, a key let go or a mouse only moved taken for the person's move, and the tables that are not kept starting without their own rows per page or groups. **Marco: a check for all ten before the release.** Seven tests, each seen failing on the evaluator's own broken build, on the PC and the phone, and passing on the unbroken one.

After them the whole default suite, 542 tests, passed on the final code: 516 in a visible browser that Marco watched, and the 26 that need the 1920 by 1080 window or compare pictures in the usual hidden one. No fourth round, which the process does not allow: the page's code is the one round 3 judged (`main.a48bf4cb.js`), and only tests and documents changed after it. Two tests can fail on a busy PC with nothing wrong on the page: left for later (IX-098).

### 05 · Docs

`CLAUDE.md` (the Stats pages' way back, the suite's line), `tools/automated-tests/README.md`, `docs/roadmap.md`, the backlog and the board.

**Done when:** the files say what the pages now do; no spaced dash and no en or em dash in them.

**Done (2026-12-22).**

### 06 · Code review; the merge; Marco's checklist

A fresh agent reviews the change, reading only; its findings fixed or put to the backlog; the pull request and its merge with Marco's go-ahead, not on a Monday; Jenkins's deploy; a look on the live site.

**Review done (2026-12-22), before the evaluator, so that it judges the final code.** A fresh agent, reading only: no serious defect, eleven findings. Ten held and are fixed:

- **The tests (3 findings).** Nothing would have noticed a table stuck on the used row's page after coming back: the demos' order hid it in every check. That one now fails two checks when the page is broken so. The check that the browser's back leaves every page waited only for the first page's data; it now waits for each. Other checks could pass for the wrong reason (a sort, a search, a filter, Refresh, a link opened in a new tab) and are tightened.
- **A phone turned while away (2).** Held sideways and then upright, the leaderboard came back with its three pinned columns, too wide for the screen: pinned columns are now kept only when the person changed them. Upright and then sideways, the used row came back below the window: it now stays at the window's lower edge, and goes back to its place once the phone is upright (`putRowBack` in `src/lib/scroll/`, the Dem files page's way back too).
- **The tables (3).** The rows per page chosen while a table loads count; the rounds are sorted by their number, since an open round is known by its place in the list and the statistics promise no order; a match's rounds carry nothing over to another match's.
- **An endless render of the same kind on the Discord page,** older than this change: with the bot's settings unanswered, the released page kept the processor busy for 1.99 seconds of every 2, the new one for none.
- **The suite's README** listed one check too few.

The eleventh did not hold: a table left on a later page does not say "No records to display" while it loads, because the library draws its placeholder rows on any page when there is no data; a Jest test now says so. Found while checking: the browser's back between the app's tabs changes the address and not the page, in the released build too (IX-092).

## Before task 04

The local stack has to be built again: Docker's data on the development PC was cleaned on 2026-12-20. That downloads the base images and the build's packages (estimated at 1 to 1.5 GB), and the suite then fetches its demos from the live site as after any `down` (about 1 GB, into the temporary folder).

## Test checklist (Marco)

On the live site, on the PC and the iPhone:

1. The Stats page: go to page 3 of the recent matches, watch a game, come back by the button: page 3, the game marked and in its place.
2. The same with a search or a sort, and with the browser's (or the phone's) back.
3. A match's rounds: open two rounds, watch a later one, come back.
4. Open a match from its date on page 3, then go back.

## Research

- [IX-090](../research/IX-090-stats-tables-return.md): the tables keep their page only inside themselves and a replay unmounts them; restoring it as a starting value sends a later search to page 3 and loses the page after a match's page; with the table holding its own page and the row kept in place while the tables fill in, a prototype came back to the pixel in every case, on the PC and the phone.

## Phase log

- 2026-12-21, Research. Started at Marco's word ("start"), on a game night: reading and measuring on this PC only, with made-up statistics, nothing asked of the live site. Today's loss reproduced, two ways of restoring compared in a throwaway prototype.
- 2026-12-21, Plan. Written with Claude's recommendations; at Marco's request compared with two other React projects of theirs for how a context is written (decision 10); approved by Marco ("plan accepted"), the downloads for the local stack included.
- 2026-12-22, Code. Tasks 01 to 03, each check of the suite seen failing on a broken page; two endless renders found on the way and fixed (a player's page, the Discord page).
- 2026-12-22, Review. A fresh agent before the evaluator: eleven findings, ten fixed, one that did not hold.
- 2026-12-22, Evaluate. Round 1 failed on a row cut by the window's edge and on eight breakages the suite missed; fixed, with the tabs' own state (IX-092) that one of the new checks brought up. Round 2 failed on a click alone on a sort or on Expand and on five breakages the suite missed; fixed. Round 3 failed on ten more breakages the suite missed and on the used row's place when a match was added and the page cannot scroll; Marco chose to add the ten checks before the release and accepted the second.
- 2026-12-22, Release. The ten checks added, each seen failing on a page broken its way, on both screens; the whole suite passed; the pull request opened and merged at Marco's word ("commit and push everything, raise the PR and merge it").
- 2026-12-22, live. Merged with PR #216 (merge commit 35c154a4), deployed by Jenkins #26 (SUCCESS in 27 minutes) and checked on the live site: it serves `main.a48bf4cb.js`, the version tested; a game watched from page 3 of the recent matches came back to 21-30 of 1436, marked, on the same pixel; the browser's back from CS2 Server shows Join us again. It closes after Marco's checklist.
- 2026-12-24, Test and Review. Marco: "close 8 to 13". IX-073 and IX-092 accepted, with IX-090. Iteration 12 closed.
