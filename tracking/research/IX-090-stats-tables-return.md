# IX-090 · The Stats pages' tables on the way back from a replay

**Spike for:** IX-073 (iteration 12) · **Done:** 2026-12-21 · **How:** the pages' and the table library's code read; today's page built and measured in Playwright on a PC screen (1920 by 1080) and as a phone (390 by 844) against made-up statistics of the live site's size (1,450 matches, 533 of them CS2); then a throwaway prototype, outside the repository, measured the same way.

## Question

Why do the Stats page's recent matches start again from page 1 after a replay, what else is lost with the page, where should it be kept, and what does the table library do that could undo a restored page?

## Short answer

- **Everything set on the tables is lost,** because a replay unmounts the page and the table keeps its page, sort, grouping, filters and open rows only inside itself. The recent matches left on "21-30 of 1450" come back on "1-10", scrolled to the top; a match's rounds tab comes back with its open rounds closed. A match's own page, opened from a row's date, loses them the same way on the browser's back.
- **Keep it in the page's history entry,** as the Dem files page does since iteration 8: written just before the page is left, kept by the browser for back, forward and a reload, absent from a link shared with someone else.
- **Giving the table its old page as a starting value is not enough.** The library goes back to the *starting* page whenever the data or a filter changes, so a search typed after coming back opened on results 21 to 30 instead of 1 to 10, and coming back from a match's page still lost the page. The table must hold its page, sort, grouping, filters and search itself, and go to the first page only when the person changes one of them.
- **With that, the prototype came back exactly as left in every case measured,** on the PC and the phone: the same page, and the row at the same distance from the top to the pixel.
- **UI only:** no change to the services or the database.

## Findings

### 1. What is lost today

`/stats` shows three tables (the leaderboard, the recent matches, the kill matrix), all through `common/material-table/IxigoTable.tsx` over material-react-table 1.14.0 (TanStack Table 8.9.2). `IxigoTable` hands the page, the sort and the rest to the library as `initialState` and never hears of them again. The replay's route is outside `BaseLayout`, so opening one unmounts the page.

| Left | Back today |
|---|---|
| Recent matches on 21-30 of 1450, the row 229 px from the top (phone: 103 px) | 1-10 of 1450, the page at its top |
| The same, through a match's own page and the browser's back | 1-10 of 1450 |
| A match's rounds tab with two rounds open, scrolled to round 11 | Both closed, the page at its top |
| Refresh pressed on 21-30 with nothing new | Stays on 21-30 |
| Refresh pressed on 21-30 with one more match | Jumps to 1-10 of 1451 |

### 2. How the library resets the page

- `_autoResetPageIndex` (TanStack) runs when the rows, the filters, the sort or the grouping are computed again, and goes to `initialState.pagination.pageIndex`: page 1 today, the restored page if that is what the table started with.
- material-react-table itself moves the page back when it lies beyond the row count, and the count is 0 while the statistics load, or for one render when they come from the cache (the page's hooks copy the answer into state in an effect).
- Open rows are not reset by the library (`autoResetExpanded` is false).

Whether a restored starting page survives therefore depends on which of these runs first, which explains the simple fix working after a replay and failing after a match's page:

| Case | Restored as the starting value | The table holds its own page |
|---|---|---|
| Page 3, a replay, back | 21-30 | 21-30 |
| Then a search for a map | **21-30 of the results** | 1-10 of the results |
| Page 3, a match's page, the browser's back | **1-10** | 21-30 |
| Page 3, the statistics no longer cached (6 minutes in a replay) | 21-30 | 21-30 |

### 3. Putting the row back where it was

- The tables above the recent matches fill in on their own time, so one correction is not enough: the row has to be kept in its place each time the page's content changes height, until the person scrolls, clicks, taps or types. A `ResizeObserver` on the content does it before the browser paints.
- It must watch the content's own box: `body` and `#root` are fixed at 100% of the window (`index.css`), so their size never changes, and a first prototype that watched `body` left the row about 900 px too low.
- On a phone a table scrolls sideways inside its own box. The rounds table is 961 px wide in a 358 px box, and the Watch buttons are in its last column, so its sideways scroll (603 px) has to come back too.

### 4. The prototype's measurements

Each on the PC and the phone; "same" is the same page and the row within 1 px of where it was.

| Case | Result |
|---|---|
| Page 3, cached; and with the statistics gone from the cache | Same |
| The leaderboard, or the matches, answering 1.2 s late | Same |
| 25 rows a page, sorted by map, a later page | Same |
| A search, its second page | Same |
| Grouped by map with one group open | Same |
| A column hidden | Same, still hidden |
| The leaderboard sorted by ADR, a match watched below it | Same, the leaderboard still by ADR |
| A match's page and the browser's back | Same |
| A match's rounds, two open, scrolled to round 11 | Same, both open, the sideways scroll kept |
| A match added while the replay was open, then Refresh | Stays on page 3 (21-30 of 1451), every row one place lower |

### 5. What a row is recognised by

`match_id` is a `SERIAL` filled in the order the matches are saved, and a deploy parses every demo again with six parsers at once, so the same match can have another number afterwards. A match's date with its map does not change. A round is recognised by its number.

### 6. A reload

The browser keeps a history entry through a reload, so a page reloaded after coming back shows the tables as they were when it was last left, not as changed since. The Dem files page behaves the same.

## Options

### Where the tables' view is kept

| | 1. The history entry | 2. The address (`?page=3&sort=…`) | 3. The browser's session storage |
|---|---|---|---|
| Holds | Everything, the row's place included | The page easily; the filters, groups and open rows only as a long query | Everything |
| Back, forward, reload | Kept with the entry | Kept | Kept, but one value for every visit to the page |
| A new visit from the Stats tab | Starts fresh | Starts fresh | Comes back old unless cleaned |
| A shared link | Opens the page as new | Opens page 3, which holds other matches after the next game night | Opens the page as new |
| Already used here | The Dem files page's watched row | The Dem files page's open night | No |

### Which ways of leaving remember it

| | A. Watch buttons only | B. Watch buttons and the tables' links |
|---|---|---|
| What comes back | The page after a replay | Also after a match's, a map's or a player's page and the browser's back |
| Cost | The Watch button | The Watch button and `TableLink`, by the same call |

## Recommendation

Option 1 with B, for the three tables of `/stats` and a match's rounds tab: `IxigoTable` holds its page, sort, grouping, filters and search; a small page-level memory writes every named table's view and the used row's place into the history entry as the page is left, and puts them back.

## Open points

- The prototype ran against made-up statistics in Chromium; the real iPhone (Safari, no scroll anchoring) is on Marco's checklist.
- Docker's data on the development PC was cleaned on 2026-12-20, so the local stack has to be built again before the evaluation, which downloads its base images.

## Sources

Read on 2026-12-21: `services/IxigoUi/src/reactapp/src` (`common/material-table/`, `contents/stats/`, `contents/dem-files/`, `contents/replay/`), `docker/postgres/init/010-initBaseDemFilesDb.sql`; `node_modules/material-react-table/src/table/MRT_TableRoot.tsx` and `MaterialReactTable.tsx` (1.14.0); `node_modules/@tanstack/table-core/src/features/Pagination.ts` and `Expanding.ts` (8.9.2).
