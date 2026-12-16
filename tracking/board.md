# Board

Last updated: 2026-12-16

## Current iteration

**Iteration 5: every map's radar (IX-041). Phase: Research done, Plan next.** Moved up by Marco on 2026-12-15, so that the replays show their real map instead of the walked area. Research: [IX-042](research/IX-042-every-radar.md) (39 radars from the files on the PC, 15 MB, lined up with our demos except de_chalice; two Workshop items named de_lake with different coordinates; 82% of our CS2 games covered). Marco chose on 2026-12-16 to pick the radar (and the mesh) by the demo's Workshop item when two items share a map name (option 1 of IX-042). The plan comes next, for his approval.

Iteration 4 (grenades, smokes, fires, flashes, the bomb) is live: Marco accepted it on 2026-12-15 on the local stack ("Everything looks good"), pull request #205 merged it into `main` the same night and Jenkins build #14 deployed it; checked on the live site on 2026-12-16. It closes after Marco's check on his iPhone ([iteration file](iterations/iteration-04-grenades-bomb.md)).

## Waiting on Marco

- Iteration 4 on his iPhone, on the live site (`https://marco.selfip.net/ixigoui/demfiles`).

- Whether to post the issue drafted for demoparser2's author (fire cells and smoke voxels): [draft](upstream/demoparser2-inferno-and-smoke-shapes.md).

## In progress

| ID | What | Who |
|---|---|---|
| IX-041 | Iteration 5: the plan | Claude |

## Iterations

| # | Goal | Status |
|---|---|---|
| 1 | Research and plan: what exists, what the parser gives, map pictures, where the viewer plugs in, the wish list | Closed |
| 2 | Milestone 1: players moving on the map (walking skeleton) | Closed |
| 3 | Milestone 2: the weapon in hand, shots, hits, kills; replay format version 2 | Closed (on `main`, live since 2026-12-15) |
| 4 | Milestone 2, second half: grenades, smokes, fires, flashes, the bomb | Live since 2026-12-15 (PR #205); closes after the iPhone check |
| 5 | Every map's radar: the radars of all the maps on the development PC extracted, as the meshes were (IX-041); moved up by Marco on 2026-12-15, so that the replays show their real map | Research |
| 6 | Milestone 3: player and team panels, round clock, score, kill feed, timeline markers | |
| 7 | Milestone 4: two-floor maps (IX-015) | |
| 8 | Milestone 5: what is left of merge and deploy (done early with iteration 3; each accepted iteration is now merged): the first view measured on the mini PC (IX-016), IX-029, IX-030 | |
| Later | 3D viewer (IX-017), CSGO demos (IX-019) | |
