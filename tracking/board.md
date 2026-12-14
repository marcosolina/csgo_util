# Board

Last updated: 2026-12-14

## Current iteration

**Iteration 3: milestone 2, the weapon in hand, the shots, the hits and the kills. Phase: Code.** [Iteration file](iterations/iteration-03-map-events.md). Plan approved by Marco on 2026-12-14: his wish (IX-033, the weapon in hand above the name and the moment of each shot), the shots, hits and kills (IX-010), and three tasks from the code review of iteration 2 (IX-025 replay format version 2 built with two reads, IX-026 tests, IX-027 a restart within a match). The grenades and the bomb (IX-011, IX-012) are iteration 4. [ADR-004](decisions/ADR-004-replay-format-2.md): format version 2 keeps version 1's shape (space is not a problem).

Iteration 2 (players moving on the map) is closed: Marco accepted it on 2026-12-14 ([iteration file](iterations/iteration-02-walking-skeleton.md)). Its work is on the branch `marco/2d-replay-viewer`, not committed yet; the branch took the latest `main` on 2026-12-14 (a fast-forward to 047ea76d).

## Waiting on Marco

- Whether to commit iteration 2's work on the branch now (a local commit, nothing pushed).

## In progress

| ID | What | Who |
|---|---|---|
| IX-027 | Task 01: a restart in the middle of a match (measurement) | Claude |
| IX-033 | Task 03: weapon icons, the script and `weapons.json` | Agent |
| IX-025 | Task 02: replay builder, format 2 | Claude, after task 01 |

## Iterations

| # | Goal | Status |
|---|---|---|
| 1 | Research and plan: what exists, what the parser gives, map pictures, where the viewer plugs in, the wish list | Closed |
| 2 | Milestone 1: players moving on the map (walking skeleton) | Closed |
| 3 | Milestone 2: the weapon in hand, shots, hits, kills; replay format version 2 | Code |
| 4 | Milestone 2, second half: grenades, smokes, fires, flashes, the bomb | |
| 5 | Milestone 3: player and team panels, round clock, score, kill feed, timeline markers | |
| 6 | Milestone 4: every map's radar, two-floor maps | |
| 7 | Milestone 5: merge and deploy | |
| Later | 3D viewer (IX-017), CSGO demos (IX-019) | |
