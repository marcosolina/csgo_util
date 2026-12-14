# Board

Last updated: 2026-12-14

## Current iteration

**Iteration 3: milestone 2, the weapon in hand, the shots, the hits and the kills. Phase: Test.** [Iteration file](iterations/iteration-03-map-events.md). Tasks 01 to 08 done: format version 2 built in two reads (task 02 passed its evaluation), the weapon icons, the weapon above each name, the flash and the yellow icon of a shot, the bullets' lines, the hit and headshot rings, the kill lines, the code review's fixes. The end-to-end evaluation of tasks 04 to 06 ran three rounds: the last failed on one row only (a malformed opacity in a hand-edited icons file), fixed afterwards and checked by Claude, as written in the iteration file. On 2026-12-15, at Marco's request, everything was committed and pushed to go into `main` ahead of the plan's iteration 7, so the viewer goes live with iterations 1 to 3; the pull request is Marco's to open and merge (GitHub was signed out in Chrome).

## Waiting on Marco

- Open the pull request of `marco/2d-replay-viewer` into `main` (https://github.com/marcosolina/csgo_util/compare/main...marco/2d-replay-viewer) and merge it, bypassing the required review: Claude could not, GitHub was signed out in Chrome. The merge deploys the viewer.
- His checklist of iteration 3, on the live site (iteration file), including four judgement calls: a hit's line to the victim's centre, pistol taps that blink at 0.5x and 1x, icons on the palest walked-area trails, players over the headshot ring.
- The size of the weapon icons (one number) and of the rings, after seeing them.
- How later iterations go live, now that the viewer is on `main` (each iteration merged when accepted, as this one was, or otherwise).

## In progress

Nothing.

## Iterations

| # | Goal | Status |
|---|---|---|
| 1 | Research and plan: what exists, what the parser gives, map pictures, where the viewer plugs in, the wish list | Closed |
| 2 | Milestone 1: players moving on the map (walking skeleton) | Closed |
| 3 | Milestone 2: the weapon in hand, shots, hits, kills; replay format version 2 | Test (merged into `main` early, 2026-12-14) |
| 4 | Milestone 2, second half: grenades, smokes, fires, flashes, the bomb | |
| 5 | Milestone 3: player and team panels, round clock, score, kill feed, timeline markers | |
| 6 | Milestone 4: every map's radar, two-floor maps | |
| 7 | Milestone 5: merge and deploy (done early with iteration 3; what is left: the first view measured on the mini PC, IX-016, and the tasks IX-029, IX-030) | |
| Later | 3D viewer (IX-017), CSGO demos (IX-019) | |
