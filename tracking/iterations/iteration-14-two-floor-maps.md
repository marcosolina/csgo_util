# Iteration 14: two-floor maps

**Status:** Closed · **Started:** 2026-12-22 · **Live since:** 2026-12-23 (PR #220) · **Closed:** 2026-12-24

## Goal

On a map with several floors you choose the floor to watch, and see at once who is on it and who is above or below.

## Scope

| ID | Type | Title |
|---|---|---|
| IX-101 | Spike | How to show several floors, measured on our games ([research](../research/IX-101-two-floor-maps.md), done) |
| IX-015 | Story | Every floor of the maps that have more than one: Nuke, Vertigo, Palais, Thera, Train, Militia, Baggage, Boulder |
| IX-103 | Story | A shared moment opens at the exact time and with what was shown: the floor now, the 3D view with IX-102 (Marco, 2026-12-22) |
| IX-105 | Story | The storeys of Lake's house, whose radar is one picture (Marco, 2026-12-22, while iteration 14 was being checked) |
| IX-104 | Bug | Opening and closing a night on the Dem files page is slow (Marco, 2026-12-22) |

Not in scope: the 3D view (IX-102, iteration 15), selecting a player and the field of view (IX-021), zoom and pan by hand (IX-055), new radars, the walked area of maps without a radar.

## Decisions taken by Marco

On 2026-12-22, from drawings and a mock-up with real games ("I like it. let's do it"):

1. **The floor is chosen on the screen** (his plan D, instead of the merged picture Claude proposed): the chosen floor in colour, what is on another floor darker.
2. **A player on another floor** has a hollow circle with a small arrow, down or up.
3. **The floors are plain numbers,** negative, zero or positive: 0 is the main floor (the picture the game names `default`), the numbers stacked in the bottom right corner of the map, over the place of the 3D button to come, which never moves.
4. **A death** leaves the chalk outline of a body on the floor, in white and the side's colour, instead of the cross.
5. **Share** opens the replay at the exact time shown (until now 5 seconds before), and in the view shown.
6. **The 3D view** comes next, as iteration 15: IX-102 holds what he chose for it.

## Decisions

Proposed by Claude, in the plan he approved:

1. **The darkening is ours,** the same on every map: the game's own pictures turn the other floors nearly black on Palais, leave them out on Vertigo and repeat them on Train and Militia. A point of the picture belongs to the chosen floor where its picture is lit, or where the navigation mesh has floor of that storey; elsewhere the brightest other floor is drawn at 38%.
2. **Where two floors are drawn alike, a player of either is on the floor shown.** Their height alone would leave 97% of the positions on Train, and 66% on Militia, hollow on floor 0, on ground drawn the same on both floors.
3. **A storey over another is another floor, whatever the colours:** Palais paints its floors in the same greens, so by the colours alone two players in three of its top floor passed for being on the lowest (the code review's find). Where the navigation mesh has ground of both floors 90 units or more apart, the height decides.
4. **A mark changes only when it lasts half a second,** so stairs and jumps do not make it flicker. It is worked out for the whole game when a floor is chosen: the same moment always draws the same.
5. **What happens on another floor** (shots, grenades, smokes, fires, the bomb, deaths) stays on the map, fainter.
6. **A replay opens on floor 0,** or on the floor its address names (`&floor=-1`). The floor never changes by itself.
7. **Lake's floors are drawn by us** (`tools/radars/draw-floors.ts`): the game gives no picture of them, so each storey's ground is drawn from the navigation mesh inside the house's walls, and the rest of the map is one ground. The same tool can take other buildings, a line each in `tools/lib/maps.ts`.
8. **Browser only:** no change to the replay's format, the builder or the database. The deploy is a quick one.

## Acceptance criteria

On a PC, an upright phone and a phone held sideways:

1. On each of the eight maps every floor can be chosen, and is drawn in colour with the others darker; on a map with one floor there is no switch and the map is drawn as it is today.
2. On Vertigo, Palais and Nuke, at moments the demos name, each living player is a plain dot, hollow with an arrow down or hollow with an arrow up as their height and the floor shown call for.
3. No mark lasts less than half a second of the game, but at a round's start, a death or a jump along the timeline.
4. The switch costs the map no size, hides no player at the moments measured, and works by touch, mouse and keyboard.
5. When the picture of another floor does not load, the page is as it is today, with the main floor and no switch.
6. Each death of the round so far has its chalk outline where the victim died, fainter when it is on another floor.
7. A shared moment opens within a tick of the time shown and on the floor shown; an address with a floor the map lacks says so and shows floor 0.
8. Opening a replay takes at most 0.5 seconds longer on a processor slowed four times, and playing at 8x at most 10% more work. (0.2 seconds in the plan; Marco accepted 0.5 on 2026-12-22, with 0.33 measured on Vertigo and Palais and 0.41 on Lake; round 1 measured more, see task 05.)
9. On both versions of Lake the boathouse, the ground floor and upstairs can be chosen, and nobody outside the house is hollow.
10. Opening or closing a night of the live list (292 nights, 1,457 demos) blocks the page for less than 50 ms, on a processor slowed four times too.
11. The suite checks criteria 1 to 7, 9 and that only the open night holds its rows, each check seen failing once; the whole default suite passes.

## Tasks

| # | Task | Evaluator |
|---|---|---|
| 01 | The floors' pictures: loaded, darkened, and which floor each point of them shows | In 05 |
| 02 | The marks of the players and of what happens on another floor, the chalk outline, the floor switch | In 05 |
| 03 | Share: the exact time and the floor | In 05 |
| 04 | The suite's checks, with a Vertigo and a Palais demo added to its named ones | In 05 |
| 05 | End to end on the local stack, PC and phone | Yes |
| 06 | Docs | No |
| 08 | Lake's house: its storeys drawn from the mesh, inside its walls (before 05) | In 05 |
| 09 | The Dem files page draws only the open night's rows (before 05) | In 05 |
| 07 | Code review (before 05); the merge with Marco's go-ahead; his checklist | No |

### 01 · The floors' pictures

`src/contents/replay/floors/` (new): the storeys of a radar by height, the pictures loaded together, a floor's picture composed from them and the mesh, and where two floors are drawn alike. Jest on small made-up pictures.

**Done when:** the UI's gates pass; on the eight maps each floor's composed picture shows its rooms in colour and the others darker, looked at one by one.

### 02 · The marks, the outline, the switch

`FloorView`, `drawPlayers.ts`, `drawBomb.ts`, `drawEvents.ts`, `drawGrenades.ts`, `drawEffects.ts`, a new `drawDeath.ts`, `FloorSwitch.tsx`, `ReplayViewer.tsx`.

**Done when:** the UI's gates pass, and criteria 2 to 6 hold on the local stack.

### 03 · Share

`share/shareLinks.ts`, `playback/addressStart.ts`, the texts.

**Done when:** criterion 7 holds on the local stack, on plain http and with the browser's own share panel.

### 04 · The suite's checks

**Done when:** each check was seen failing with the page broken; the whole default suite passes.

### 05 · End to end

A fresh evaluator with the acceptance criteria and the lists above.

**Done when:** every criterion holds by the evaluator's own scripts; the whole default suite passes.

**Round 1 (2026-12-22): FAIL** ([report](../evaluations/IX-015-05-r1.md)), on five points around the change. Its core held: on Vertigo, Palais and both Nukes every player whose floor could be judged was right, 225,660 positions over all the floors, and no mark flickered; the whole suite passed, 659 tests. What failed, and what changed:

| Failure | Fix |
|---|---|
| The switch hid a player for a second on an upright phone, on the older Lake (4) | The switch lies between the map's canvas and the players', so every player is drawn over it, and it is still pressed there |
| A floor in the address of a map with one floor said nothing (7) | A warning of its own; the true minus sign the page writes is taken too |
| Opening took over 0.5 s more on Palais (0.54), Lake (0.55) and Boulder (0.63) (8) | The pictures are decoded away from the page's own work, and three loops over their pixels no longer make a small object at each step: Palais 0.36, both Lakes 0.27, Vertigo 0.29, Nuke 0.28, Boulder 0.35, Baggage 0.20 |
| A tap on the Dem files page stopped a slowed processor for 50 to 72 ms (10) | Each night is laid out and painted by itself, a closed one off the screen not at all; the rows' styles are there before the first tap; the rows drawn a few milliseconds at a time. No stop of 50 ms in 120 taps, 64 of them the first of a fresh page on the live list's four largest nights (7 to 9 demos); a made-up night of 14 can still take 50 to 57 ms at a page's first tap |
| A running download lost its sign when its night was closed (12) | The page holds the downloads, not the rows |

Also fixed, from what it saw outside the contract: a player upstairs beside the stairs taken for being on the ground floor (Militia, 1,609 positions; 70 of 60,875 now, on roofs over a slope; the older Lake 78, none now), and the space bar pressing the floor again after a click on it. At 8x the outlines of the dead were most of what this iteration added, stroked three times each at every frame; they are pictures made once now, and Lake takes about 5% more work than the live page instead of 9%, on every floor. The first tap on another floor stops a slowed phone for 50 to 164 ms (107 to 269 before). Left as it is: a floor's picture that never answers holds the page 10 s, the page's rule for the radar and the mesh. The suite's new checks were each seen failing on round 1's page.

**Round 2 (2026-12-22): FAIL** ([report](../evaluations/IX-015-05-r2.md)), on one point: eleven of the twelve checks passed, the whole suite too (667 tests), and four of round 1's five failures were gone. The first tap on a night of the Dem files page (10) still stopped a slowed processor for 50 to 75 ms in 38 of 148 fresh pages; closing, and every later tap, held. The nights of CS2 demos did it, not those of CSGO: the Watch button's tooltip makes React finish everything a night's opening starts in one go, the rows, their measuring, the buttons' second draw and the page's tabs, which measure the page too. Now the rows go into the panel while it is still shut, in steps of a few milliseconds, and the night slides open a frame later, the one open before closing with it (`dem-files/useNightSteps.ts`): the longest stop of a first tap is 18 to 28 ms (32 to 61 before, measured side by side), none of 96 first taps reached 50 ms, and a night starts to open 0.05 s later on the slowed processor, 0.02 s at full speed. Three nights tapped within a fifth of a second can still add up to some 60 ms (2 of 8 rounds). The suite's new check of hurried taps found a night's rows left in its shut panel when it was closed in the very step that would open it: corrected, with a unit test of that step. Also changed, from what it saw outside the contract: the warning for a floor on a map with none to choose from no longer says that the map has none, which was wrong when only its radar had not loaded.

**Round 3 (2026-12-23): PASS** ([report](../evaluations/IX-015-05-r3.md)), all twelve checks, the whole default suite too (669 tests). No first tap on a night reached 50 ms on a slowed processor (0 of 164 with no night open, 0 of 30 with another one open), nor did any closing or later tap; since the PC was quicker than in round 2, the same script was shown to still see the old fault, at six times slower (10 of 16 on round 2's page, 0 of 24 on this one). Outside the contract it saw: a tap back on the night open before, in the moment before the new one opens (0.02 s, up to 0.2 s slowed four times), leaves both shut, as today's page does for 0.4 s; and two things the suite would not see, now IX-108. Safari was not checked: only Chromium is on the development PC.

### 06 · Docs

`CLAUDE.md`, `docs/roadmap.md`, the suite's README, the backlog and the board.

## Marco's checklist

On the live site, on the PC and the iPhone, after the release:

- [x] Vertigo, Palais and Nuke: choosing a floor, the players above and below, the chalk outlines.
- [x] Share a moment from another floor, open it on the phone.

## Log

- 2026-12-22, Research. Iteration started at Marco's word ("continue with the next work"). Eight maps with several floors found, eight demos measured, three options drawn at real moments.
- 2026-12-22, Plan. Marco preferred a floor chosen on the screen to the merged picture, and asked for a 3D view beside it; a mock-up with real games went through several rounds with him (kept on the development PC in `C:\Users\marco\ixigo-local\3d-mockup`). Plan approved with the shared moment's exact time and view added.
- 2026-12-22, Code. Tasks 01 to 04 written. On a phone the numbers went to the bottom left corner: in the right one a player would be under them 14% of the time on Train, in the left one never on any map measured. The code review found the marks wrong between two rooms of one colour over each other (Palais, Nuke) and grenades in the air put on the floor above, which the suite could not see either; both fixed, the suite's own truth now reads the navigation mesh, and 23 breakages of the page were each seen by their check. Docker Desktop was stuck and restarted with Marco's word.
- 2026-12-22, Code. Two additions from Marco while it was being checked: Lake's house (IX-105) and the Dem files page (IX-104), where every tap drew all 1,457 rows again and stopped a slowed processor for 0.4 to 1.7 s; now nothing measurable.
- 2026-12-22, Code. The whole suite in visible windows: 626 passed, 33 failed. 24 of those depend on the window's size and pass hidden; the other 9 came from the three demos added to the named ones: Palais had no picture on the Stats pages (added), three checks of the matches' table relied on which games are on its first page (they no longer do), and one picture had been saved in a visible window (saved again hidden). Playing at 8x takes 3 to 7% more work than the live page. Two older faults found on the way went to the backlog: IX-106 and IX-107.
- 2026-12-22, Evaluate. Round 1: fail, on five points around the change (see task 05); the marks right wherever they could be judged. All five fixed, with three things it saw outside the contract. The replay and Dem files specs in visible windows: 315 passed; 7 more depend on the window's size and pass hidden; the last 4 asked which file the map's picture came from, which the page's new way of decoding hides, and compare the map's colours with the radar's instead. Round 2 started.
- 2026-12-22, Evaluate. Marco tried the live replay on his iPhone held sideways: grey bands and a cut edge, found to be a bug of Chrome for iPhone and left as it is at his word; Safari "works great" (iteration 10's [IX-077](../research/IX-077-phone-sideways.md)).
- 2026-12-23, Evaluate. Round 2: fail, on the first tap of the Dem files page alone (see task 05). Marco, going to sleep: apply the suggestions, and release if everything holds. The night's opening split into steps, round 3 started.
- 2026-12-23, Evaluate. Round 3: pass. Two gaps of the suite around the Dem files page went to the backlog (IX-108).
- 2026-12-23, Release. Merged into `main` at Marco's word of the night ("If everything is ok commit, push, raise and merge the PR"). PR #220, deployed by Jenkins #30 in about two minutes, a quick deploy that kept the database (1,436 matches). Checked on the live site on the PC: a Nuke replay opened at a moment on floor -1, Lake's three floors in the game of 2026-12-21, and the Dem files page with one night open at a time and no stop of 50 ms.
- 2026-12-24, Test and Review. Marco: "close 4,7 and 14, all good". IX-015, IX-103, IX-104 and IX-105 accepted, with IX-101. Iteration 14 closed.
