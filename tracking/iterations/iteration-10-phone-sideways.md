# Iteration 10: the replay page on a phone held sideways

**Status:** Closed · **Live since:** 2026-12-18 (PR #212) · **Closed:** 2026-12-24 · **Started:** 2026-12-18 (at Marco's word, "start the next iteration", after iteration 9's merge)

## Goal

On a phone held sideways the replay's map is as large as the screen's height allows, about twice today's size, with every control still at hand, and turning the phone switches between the layouts without a reload (IX-062).

## Scope

- IX-062: the replay page's layout for a phone held sideways, in the order its research found ([IX-077](../research/IX-077-phone-sideways.md)): the controls in a column beside the map, the header's back button and title in that column.
- The light bands below and at the right of the page that Marco saw on his iPhone: their cause from a screenshot of his, fixed in task 01 if the page causes them.
- Not in scope: zoom and pan by hand (IX-055), the names' size on the map (they keep their 10 px over a map twice as large), the Stats pages, a full screen button (iPhones cannot take a page full screen, see the research).

## Decisions already taken by Marco

1. The phone held sideways gets its own iteration, after iteration 8 (2026-12-17), and after the realistic effects (2026-12-18).
2. Checked on an iPhone held sideways and in the suite's phone project turned sideways, 844 by 390 (IX-062).

## Decisions

Claude's recommendations, approved by Marco with the plan on 2026-12-18 ("Column beside map"):

1. **A column of controls beside the map** (option A of the research): the map takes the page's full height on the left, the controls a column on the right. It gives the map 2.0 times today's size at 844 by 390 and 2.4 times at 750 by 340 (Safari's room with its bar and the notch), nearly as much as controls drawn over the map (2.1 and 2.6) without hiding the controls or covering the players; one compact row under the map would give 1.7 and 2.0.
2. **When:** a window wider than tall and at most 500 px high (`(orientation: landscape) and (max-height: 500px)`): phones held sideways. Tablets, PCs and upright phones keep today's page; a PC's window made that short gets the column too, the rule being the window's size.
3. **The column,** 210 px wide, from the top: the back arrow (no label), the map's name (the file's name left out: it is in the address) and Share; play, the round and the clock; the timeline; the five speeds; the round buttons five to a line, filling the rest of the column and scrolling inside it when a long game's rounds do not fit. The same `data-testid`s as today.
4. **The page** stays exactly the visible window (`100dvh`), with 8 px of padding; `viewport-fit` stays as it is (the notch's bands are filled with the page's dark background, and the width they would give is not what the map lacks).
5. **One replay across a turn:** the layouts are two arrangements of the same components, so turning the phone keeps the replay, its tick, speed and playing state, and an open Share dialog.

## Acceptance criteria

1. On a phone held sideways (844 by 390, 750 by 340, 932 by 430, 667 by 375 and 568 by 320, touch), the map's box is the page's height less its padding, and the map is drawn at least 1.7 times as large as today's page draws it at 844 by 390 and at least 2.0 times at 750 by 340, on every named demo with a radar. (Corrected at Marco's choice after round 1, "Correct the target": the plan's 1.9 at both sizes came from a model of today's page that always kept the names' room, which today's page takes only where players stand near an edge; measured, 1.74 to 1.98 at 844 by 390, where 374 / 204 = 1.83 is the most a full height box gives a map limited by the height, and 2.07 to 2.37 at 750 by 340.)
2. The controls sit in a column at the map's right: back, the map's name and Share at its top; play, the round, the clock, the timeline, the speeds and the round buttons below. Each works as it does today (back to the page the replay was opened from, play and pause, the timeline, the speeds, a round's button, Share's dialog).
3. Nothing lies outside the window at any of those sizes: the page does not scroll sideways or down; the round buttons of a game with more rounds than fit scroll inside the column, and the last one can be reached and pressed.
4. Turning the phone from upright to sideways and back switches the layout at once without a reload: the replay keeps its tick, speed and playing state, and the map is fitted again to its new box.
5. Upright phones (390 by 844), tablets and PCs show today's page: the suite's existing layout tests pass unchanged.
6. The suite checks criteria 1 to 4 in its phone project turned sideways, each check seen failing with the page broken; the whole default suite passes.

## Tasks

| # | Task | State | Evaluator |
|---|---|---|---|
| 01 | The layout for a phone held sideways (UI) | Done | In 03 |
| 02 | The suite's checks | Done | In 03 |
| 03 | End to end | Done (round 3 failed on the suite only; closed at Marco's choice) | Yes |
| 04 | Docs | Done | No |
| 05 | Code review; the merge; Marco's checklist on the live site | Active | No |

### 01 · The layout for a phone held sideways

`ReplayContent.tsx` (the header left out in the sideways layout, its back button and title handed to the viewer), `ReplayViewer.tsx` (the map and a column side by side), `PlaybackControls.tsx` (a column arrangement beside today's grid), a small hook for decision 2's media query; Jest tests for the column (its parts rendered, the rounds in a scrolling box) and for the rule. The light bands: fixed here if Marco's screenshot shows the page causes them.

**Done when:**
- At 844 by 390 as a phone, the map's canvas is 374 px high (390 less 16 of padding), and the Nuke 2026-12-14 replay's fitted area is drawn about 610 by 352 px (today 350 by 202). (Corrected with criterion 1 after round 1: the plan's 587 by 339 and 293 by 169 came from the same model.)
- Every control of today's page is in the column, visible within the window, and works; the back arrow goes back to the page the replay was opened from.
- A game with more rounds than fit scrolls its round buttons inside the column; the page itself does not scroll at 568 by 320.
- Turned upright and back while playing, the replay keeps playing from where it was at the same speed.
- At 390 by 844 and 1920 by 1080 the page is unchanged (the suite's layout tests pass).

**Done (2026-12-18).** `useSideways.ts` (decision 2's media query), `ReplayContent.tsx` (the header left out while a replay shows sideways; its way back, now `data-testid="replay-back"` in both layouts, handed to the viewer), `ReplayViewer.tsx` (the canvas and the controls side by side; the canvas keeps its place among the children, so a turn only fits it again), `PlaybackControls.tsx` (a column beside today's grid: the way back, the map's name with the file's in its tooltip, Share; play with the round and the clock; the timeline; the speeds; the rounds five to a line in a box that scrolls and keeps the round shown in view), `share/ShareButton.tsx` (Share's dialog apart from its button, so it stays open across a turn). Measured on the development server in Playwright as a phone: the map's box 610 by 374 at 844 by 390 (today 812 by 204), 516 by 324 at 750 by 340, 334 by 304 at 568 by 320 (today 552 by 12); Nuke's fitted area drawn about 610 by 352 by the evaluator's measure (today 350 by 202); upright and on the PC the same boxes as before; 45 rounds (each split in three) scroll inside the column, the last one pressed, the page itself never scrolled; turned upright and back while playing at 2x, the replay went on at 2x. Jest: 5 new tests (the column's parts, the rounds' scrolling box, Share's dialog kept across a turn, the canvas not made again on a turn); the whole UI 205, `tsc` and ESLint clean.

### 02 · The suite's checks

A spec in the phone project turned sideways (`tests/ui/replay/sideways.ui.spec.ts`, the viewport set per test): the map's box and drawn size against the window, every control within the window and working, no scroll, the rounds' own scroll on the longest named game, turning the phone (the viewport swapped) with the replay's state kept. Each check seen failing with the page broken (the header kept, the column under the map, the rounds not scrolling, the state lost on turning).

**Done when:**
- The spec passes three times in a row on the built page, and each of its checks fails with the page broken in the way it names.
- The whole default suite passes; typecheck and lint clean.

**Done (2026-12-18).** `tests/ui/replay/sideways.ui.spec.ts`, four tests on both projects (the PC's window set to a phone's size gets the same layout, the rule being the window's size): at the five sizes no header, the map's box the page's height less 16 px and the width the 210 px column leaves, the map filling it between two opposite edges, every control in the column and on screen, no scroll; a long game (each round of the replay's answer split in three, 45 rounds) at 568 by 320, its rounds scrolling inside the column, which keeps the round shown in view (45, 1, 27), the last one pressed and the page never scrolled; every control working in the column (back to the Dem files page); turning at 2x, upright and back, the replay going on at 2x and Share's dialog staying open. On the built page `main.47909593.js`: 24 of 24 over three runs; 8 breakages each failing the check that names it on both projects (the header kept, the column under the map, the rounds not scrolling, the round shown not followed, the replay made again on a turn, the controls made again on a turn, the column only up to 400 px high, no way back in the column); the control passed. The first whole run failed 4 of the Dem files page's way back tests: they make the PC's window 1920 by 420 so that the list scrolls, which is a window held sideways by decision 2's rule, so the way back is in the column; those tests and the other four specs that pressed the header's first button now find it by its test id, `replay-back`, in both layouts. The whole default suite then: 368 passed in 5.3 minutes; typecheck and lint clean.

### 03 · End to end

A fresh evaluator with this file's acceptance criteria and tasks 01 and 02's lists, on the local stack, in Playwright as a phone held sideways at the five sizes, upright and on the PC.

**Done when:**
- Every acceptance criterion is checked by the evaluator's own scripts and holds.
- Breakages of its choosing in the page are each caught by the suite's test that should catch them.
- The whole default suite passes twice in a row.

**Round 1 (2026-12-18, [report](../evaluations/IX-062-03-r1.md)): fail.** The layout held everywhere the evaluator looked: at the five sideways sizes on all 14 named demos the map's box is the window's height less 16 px with the column at its right in the plan's order, nothing outside the window, the page never scrolled; every control worked by touch, the way back returned to the Dem files page (its night kept), the Stats page and the Rounds tab; 45 and 30 round games scrolled their rounds by touch swipes to the last; a turn switched the layout on the first animation frame with tick, speed and playing state kept and the map fitted again; upright phones, tablets and PCs identical to today's page box for box (22 pairs); the suite passed twice, 368 tests each. Two failures: criterion 1's factor (1.74 to 1.98 at 844 by 390, under the 1.9 asked; 2.07 to 2.37 at 750 by 340), which came from the research's model of today's page, not from the page; and four of its seven breakages through the new spec (the rounds not scrollable by a person, a turn moving the replay 10 s on, the speeds above the timeline, a turn leaving the map's old height). Outside the contract: at 667 by 375 Nuke gains only 1.35 times (the column takes a third of the width); Share's tooltip left over the round after closing its dialog with Escape, as on today's page, not with a tap.

**Fixed for round 2.** Criterion 1 and task 01's Nuke numbers corrected to what the page measures, at Marco's choice ("Correct the target"); the research's table marked. The spec: the rounds scrolled by the mouse wheel as a person would, the box's scroll compared with before the wheel, and the last round reached that way; the column's order (back, the title and Share on one line, then play, the timeline, the speeds, the rounds); the map's canvases as large as their box both ways at the screen's density, at every size and after each turn; a paused replay keeping its very tick across turns both ways, and a playing one moving no further than its speed allows. The evaluator's six bundles (round 1's four escapes, a turn that pauses, the rule at 400 px) and the 8 earlier breakages each fail the check that names them; the control passes; the spec 24 of 24 over three runs.

**Round 2 (2026-12-18, [report](../evaluations/IX-062-03-r2.md)): fail,** on the suite only. Every criterion holds by the evaluator's own scripts on the unchanged build, the corrected criterion 1 included (1.743 to 1.977 at 844 by 390, 2.069 to 2.371 at 750 by 340, on all 13 named demos with a radar); round 1's escapes are caught; the suite passed twice, 368 tests each. Eight new breakages went through the spec, which checked the drawn map only within 50 px of two edges, the timeline only by its keys, the column's order without the round and the clock, the rounds' scroll only by the wheel, a turn to sideways only while paused, the switch with a 10 s wait, the fit after a turn only by the canvases' size, and no game without a radar: the map drawn 0.84 times as large sideways, the timeline taking no tap, the round and the clock under the speeds, the rounds closed to a finger, a turn to sideways pausing the replay, the layout switching 3 s late, the map drawn for its old box after a turn, the walked area's note past the window. Outside the contract: the canvases' size check sat on its 0.5 px tolerance (the page gives a canvas whole pixels, a box may have a fraction).

**Fixed for round 3.** The spec rewritten around its gaps: the map as large as its box allows, the fitted area inside the canvas and reaching two opposite edges within the names' room the page keeps (`labelInsets`: about 30 px above, 5 at the sides and below), at every size and after every turn; the timeline tapped (on the phone) or clicked (on the PC) at 75% and 25%; the column's order with the round and the clock beside play; the rounds scrolled by a finger's swipe (raw touch events, on the phone) as well as by the wheel; turns made playing both ways and paused both ways, each switch within a second; the canvases within a pixel of their box; a game without a radar (Cobblestone) sideways, its note inside the column and the window. The page did not change. The evaluator's 15 bundles of rounds 1 and 2 and the 8 earlier breakages each fail the check that names them (the finger's swipe on the phone project only, the PC having no touch); the control passes. The spec 30 of 30 over three runs on `main.47909593.js`; the whole default suite: 370 passed in 5.6 minutes; typecheck and lint clean.

**Round 3 (2026-12-18, [report](../evaluations/IX-062-03-r3.md)): fail,** on the suite only, the last round the process allows. The page held every criterion again on the unchanged build (criterion 1: 1.743 to 1.977 at 844 by 390, 2.069 to 2.371 at 750 by 340); the 15 earlier bundles each failed the spec on the check that names them; the suite passed twice, 370 tests each. Five of the evaluator's seven new breakages went through the spec: the map's box drawn 30 px lower, so that the page's own box (not the document) overflows and scrolls under a finger; the names' room kept at every edge, Nuke at 1.677 times today's size; no button of the column taking a tap (the spec pressed them with a mouse on the phone project too); the players not drawn again after a turn while paused; Share's dialog taller than the window held sideways. Outside the contract: the column moved past the window's right edge was caught only by the walked area's test.

**Marco's choice (2026-12-18): "Fix, then release",** the gaps closed and checked by Claude against every bundle of the three rounds and the whole suite, with no fourth round; his checklist follows on the live site. The spec now: nothing on the page scrolls but the rounds (every element, not only the document); the map's box and the column at the page's padding, the column inside the window; criterion 1 checked against today's page directly, Nuke and the 2026-12-07 Inferno at 844 by 390 and 750 by 340 against the widths today's page draws (pinned from the evaluator's measures of iteration 9's build); every control of the column tapped on the phone project; the players drawn again after each paused turn; Share's dialog, its title and Close inside the window at the five sizes. The pinned widths of the page before (iteration 9's build), from the evaluators' measures: Nuke 349.9 px at 844 by 390 and 249.3 at 750 by 340, Inferno 2026-12-07 209.0 and 157.8. Checked against all 22 bundles of the three rounds (B1 to B7, N1 to N9, R1 to R6): each fails the spec on the check that names it (N4 and R4b, touch only, on the phone project), the control passes 20 of 20.

### 04 · Docs

`CLAUDE.md` (the replay viewer's paragraph: the sideways layout), `tools/automated-tests/README.md` (the new spec), `docs/roadmap.md`, the backlog and the board.

**Done when:** the files say what the page now does; no spaced dash and no en or em dash in them.

**Done (2026-12-18).** `CLAUDE.md` (the replay viewer's paragraph and the Tests paragraph), the suite's README (the sideways spec's row), `docs/roadmap.md`, the backlog (IX-077, IX-084, and the items for iterations 17 and 18) and the board.

### 05 · Code review; the merge; Marco's checklist on the live site

A fresh agent reviews the change, reading only; its findings fixed or put to the backlog; then the pull request into `main` and its merge with Marco's go-ahead, Jenkins's deploy, a look on the live site, and links for Marco's checklist.

**Review findings (2026-12-18, an agent that only read the code and ran the UI's `tsc`, ESLint and Jest and the suite's gates, all clean; nothing found lost or duplicated across a turn, hooks' order and dependencies complete, every control labelled) and what becomes of them:**

| # | Finding | What becomes of it |
|---|---|---|
| 1 | The column's title kept the demo file's name in a `title` attribute, which a phone never shows | Fixed: a tooltip, opened by a long press |
| 2 | The turning test read the canvases right after the layout switched, before the ResizeObserver fitted them; `fittedArea` read the box before the draw | Fixed: the canvases' fit retried for up to a second; the box read after the draw |
| 3 | The pinned widths of the page before cited a report that holds only Nuke's, and a radar or mesh extracted again moves them | Fixed: their sources cited, all four recorded in task 03, and the spec says to measure again after such an extraction |
| 4 | Two checks of the document's scroll could not fail (the page's own box is what scrolls), and the controls were not checked against the window's sides in two tests | Fixed: no element but the rounds scrolled, nor the window; every control inside the window's sides |
| 5 | A turn drops the keyboard's focus (the controls are made again), and Share's dialog gives it back to a button no longer there | Backlog IX-084 (keyboard users only; a phone does not focus a tapped button) |
| 6 | The long game's answer kept the original `content-length` | Fixed: the new body's length |
| 7 | Share's tooltip was interactive, staying over the round and the clock | Fixed: not interactive, as play's |
| 8 | The spec's names' room was half a pixel off the page's rule and called it the page's rule | Fixed: the icon's outline of 1 px, named an upper bound |
| 9 | The rounds' box does not follow the round shown when it shrinks without a round change; a `DOMRect` named as a round | Renamed; the follow on a resize to backlog IX-084 |
| 10 | The Jest test of Share's dialog passed with a dialog made again; no test of the rule; two exports unused | The test now asks for the very same dialog; the exports dropped; a test of the rule to backlog IX-084 |
| 11 | Three controls still clicked with a mouse on the phone project | Fixed: tapped |
| 12 | Stale comments ("today's page", the note's place, "fill what is left"); `share/ShareButton.tsx` now mostly a hook; the map and file string built in three places | Comments fixed; the file's name and the string to backlog IX-084 |
| 13 | Numbers in the spec without a stated source | Fixed: each with its source or reason |

**Released (2026-12-18).** Pull request #212 (commit 59636ce9) merged at 17:10 with the bypass, under Marco's choice after round 3 ("Fix, then release"); Jenkins #21 deployed `88bab843` (SUCCESS in 27 minutes). Checked on the live site: the page serves `main.01f8689a.js`, the build the suite and the 30 breakages were run against, and the Nuke replay of 2026-12-14 in an 844 by 390 window shows no header, a 610 by 374 map, the controls in a 210 pixel column with its 15 rounds, and no scroll of the page. Links for Marco's checklist, on the iPhone held sideways: Nuke (`https://marco.selfip.net/ixigoui/replay/auto-20261214-2023-de_nuke-Counter-Strike_2.dem`), and Mirage 2024 (`auto-20240805-1910-de_mirage-Counter-Strike_2.dem`).

## Test checklist (Marco)

On the live site, on the iPhone:

1. A replay held sideways: the map fills the height beside the controls, the names readable.
2. Every control at hand in the column: play and pause, the timeline, the speeds, the rounds (scrolled in a long game), Share, back.
3. Turning the phone upright and sideways again while it plays: the layout follows, the replay goes on.
4. No light band around the page.

2026-12-22: in Safari the page held sideways "works great" (Marco: points 1 and 4). In Chrome for iPhone the bands stay and the page's right edge is cut: Chrome's own bug, left as it is at his word ([IX-077](../research/IX-077-phone-sideways.md)).

## Retrospective

Written on 2026-12-18, at the release.

- **What went well.** The research measured the map's share at seven sizes before any code, so the plan's choice (the column) came with its gain in numbers, and the page itself held every criterion in all three rounds. Keeping the canvas and the Share dialog in fixed slots across the two layouts kept the replay playing and the dialog open through a turn without any state moved.
- **What did not.** Three rounds failed on the suite alone: each evaluator broke the page in ways the new spec let through (22 broken builds in all), because the spec checked the layout's numbers and not each control's working, nor its order, nor the map's fill after a turn. Criterion 1's factor came from the research's model instead of a measure on the built page. A spec for a layout should be broken on purpose against every control and every turn before the first round, and a target written from what the built page measures.
- **Carried forward.** Marco's checklist on the iPhone and the light bands' screenshot (their cause found on 2026-12-22: Chrome for iPhone, see the checklist); the code review's three leftovers (IX-084); the broken IX-062 and IX-077 rows of the backlog fixed after the merge.

## Research

- [IX-077](../research/IX-077-phone-sideways.md): the map limited by the height (every map at most 1.73 times wider than tall); today the header and the controls take 47% of an 844 by 390 screen; a column of controls doubles the map; no full screen on an iPhone; the light bands not reproduced in Chromium.

## Phase log

- 2026-12-18, Research. Started at Marco's word ("start the next iteration") while Jenkins deployed iteration 9 (PR #211). IX-077 written from the code, measurements in Playwright at seven sizes on two games and the fit of eight maps under three layouts, and Safari's documentation.
- 2026-12-18, Plan. Written with Claude's recommendations (the column, decision 1); waiting for Marco's approval and a screenshot of the light bands.
- 2026-12-18, Plan. Approved by Marco: the column beside the map (decision 1). Code: task 01 started.
- 2026-12-18, Code. Task 01 done (see it); task 02 done: the new spec seen failing on 8 breakages, the way back found by its test id in five older specs; the whole default suite: 368 passed. Task 04's docs written (`CLAUDE.md`, the suite's README). Evaluate: task 03 round 1 started.
- 2026-12-18, Evaluate. Another session tracing the CS2 server's commands found the Players page, the RCON page's player list and the bot's balancing by who is on the server still on CSGO SourceMod commands: IX-078 to IX-080, placed by Marco in a new iteration 17, before the restyle (now 18).
- 2026-12-18, Evaluate. Through the same session, Marco asked for the Join us page's steps for the CS2 server's new password (IX-081, with IX-078 to IX-080) and for an iteration bringing RCON back for the CS2 server (IX-082, IX-083): placed by him as iteration 17, before the game night's commands (now 18) and the restyle (now 19).
- 2026-12-18, Evaluate. Task 03 round 1: fail (criterion 1's factor from the research's model; four breakages through the new spec). Marco chose to correct the target to what is measured; the spec's gaps closed (see task 03). The whole default suite: 368 passed. Round 2 started.
- 2026-12-18, Evaluate. Task 03 round 2: fail on the suite only (eight new breakages through the spec; the page holds every criterion). The spec rewritten around its gaps (see task 03); the evaluator's 15 bundles and the 8 earlier breakages each caught; the spec 30 of 30 over three runs; the whole default suite: 370 passed. Round 3 started.
- 2026-12-18, Evaluate. Task 03 round 3: fail on the suite only (five breakages through the spec; the page holds every criterion). Marco chose to fix the spec and release without a fourth round. The gaps closed (see task 03); task 05's code review started meanwhile.
- 2026-12-18, Evaluate. Round 3's gaps closed and checked against all 22 bundles. Task 05's code review: 13 findings, 10 fixed (the UI's title tooltip, Share's tooltip and two Jest points among them; the local stack's UI rebuilt), 3 to backlog IX-084.
- 2026-12-18, Release. On the rebuilt page `main.01f8689a.js`: the 30 breakages (Claude's 8, the evaluators' 22) each caught, the controls passing; the spec 60 of 60 over three runs; the whole default suite: 380 passed in 5.5 minutes; UI Jest 205; every gate clean. Commit, pull request and merge at Marco's choice of round 3.
- 2026-12-18, Release. Pull request #212 merged (commit 59636ce9, merge 88bab843); Jenkins #21 deployed it in 27 minutes; checked on the live site. Review: the retrospective written; Marco's checklist left for after the release. Iteration 11 (RCON, moved up from 17 at Marco's word) started meanwhile.
- 2026-12-24, Test and Review. Marco: "close 8 to 13". IX-062 accepted, with IX-077. Iteration 10 closed.
