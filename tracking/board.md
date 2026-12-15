# Board

Last updated: 2026-12-15

## Current iteration

**Iteration 4: milestone 2, second half, the grenades, smokes, fires, flashes and the bomb. Phase: Release.** Accepted by Marco on 2026-12-15 on the local stack ("Everything looks good"); merged into `main` at his request. [Iteration file](iterations/iteration-04-grenades-bomb.md). Stories IX-011 and IX-012. Marco: every extra read of the demo the layers need is fine, and smokes and fires as realistic as possible. Both spikes done (IX-036: the Go parser cannot read the new demos, so no real fire cells for now; IX-037: smokes and fires spread over each map's navigation mesh). Plan approved by Marco on 2026-12-15 with [ADR-005](decisions/ADR-005-smokes-fires-on-nav-mesh.md) (smokes and fires over the floor). Every task done: the builder passed its evaluation in round 2, the code review's findings are fixed, the end to end evaluation passed in round 2. Marco tries it on the local stack with the checklist in the iteration file.

Iteration 3 (the weapon in hand, shots, hits, kills) is closed: Marco accepted it on 2026-12-15 on the live site ([iteration file](iterations/iteration-03-map-events.md)). The viewer is on `main` and live since that evening, with iterations 1 to 3; each accepted iteration is now merged.

## Waiting on Marco

- Iteration 4 on his iPhone, on the live site once deployed.

- Whether to post the issue drafted for demoparser2's author (fire cells and smoke voxels): [draft](upstream/demoparser2-inferno-and-smoke-shapes.md).

## In progress

| ID | What | Who |
|---|---|---|
| IX-011, IX-012 | Release: pull request into `main`, merge, deploy | Claude |

## Iterations

| # | Goal | Status |
|---|---|---|
| 1 | Research and plan: what exists, what the parser gives, map pictures, where the viewer plugs in, the wish list | Closed |
| 2 | Milestone 1: players moving on the map (walking skeleton) | Closed |
| 3 | Milestone 2: the weapon in hand, shots, hits, kills; replay format version 2 | Closed (on `main`, live since 2026-12-15) |
| 4 | Milestone 2, second half: grenades, smokes, fires, flashes, the bomb | Accepted, merging |
| 5 | Every map's radar: the radars of all the maps on the development PC extracted, as the meshes were (IX-041); moved up by Marco on 2026-12-15, so that the replays show their real map | Next |
| 6 | Milestone 3: player and team panels, round clock, score, kill feed, timeline markers | |
| 7 | Milestone 4: two-floor maps (IX-015) | |
| 8 | Milestone 5: what is left of merge and deploy (done early with iteration 3; each accepted iteration is now merged): the first view measured on the mini PC (IX-016), IX-029, IX-030 | |
| Later | 3D viewer (IX-017), CSGO demos (IX-019) | |
