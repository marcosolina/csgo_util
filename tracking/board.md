# Board

Last updated: 2026-12-16

## Current iteration

**Iteration 5: every map's radar (IX-041). Phase: Release.** [Iteration file](iterations/iteration-05-every-radar.md). Moved up by Marco on 2026-12-15, so that the replays show their real map instead of the walked area. Research: [IX-042](research/IX-042-every-radar.md) (39 radars from the files on the PC, 15 MB, lined up with our demos except de_chalice; two Workshop items named de_lake with different coordinates; 82% of our CS2 games covered). Marco chose on 2026-12-16 to pick the radar (and the mesh) by the demo's Workshop item when two items share a map name (option 1 of IX-042). Written up as [ADR-006](decisions/ADR-006-radars-by-workshop-item.md). Plan approved by Marco on 2026-12-16: pictures as PNG, lower floors committed, the tools in TypeScript; he subscribed to the 13 missing Workshop items; de_chalice gets its radar with numbers measured on our games (its scale was about twice too big).

Iteration 4 (grenades, smokes, fires, flashes, the bomb) is live: Marco accepted it on 2026-12-15 on the local stack ("Everything looks good"), pull request #205 merged it into `main` the same night and Jenkins build #14 deployed it; checked on the live site on 2026-12-16. It closes after Marco's check on his iPhone ([iteration file](iterations/iteration-04-grenades-bomb.md)).

## Waiting on Marco

- Iteration 4 on his iPhone, on the live site (`https://marco.selfip.net/ixigoui/demfiles`).

- Whether to post the issue drafted for demoparser2's author (fire cells and smoke voxels): [draft](upstream/demoparser2-inferno-and-smoke-shapes.md).

## In progress

| ID | What | Who |
|---|---|---|
| IX-041 | Iteration 5: tasks 01 to 05 and 07 done, the code review addressed; task 06 passed (round 2, on the rebuilt local stack); the fixes after it and the pause while the tab is hidden passed round 3; task 04b passed (the 13 maps Valve removed, from their Workshop items; Debris through an alias, Dogtown with corrected numbers); accepted by Marco on 2026-12-16; pull request and merge | Claude |
| IX-043 | The replay plays when it opens (Marco's wish of 2026-12-16), with the page's wait for the map limited to 10 seconds: passed with task 06 in round 2, the fixes after it and the pause while hidden in round 3 | Claude |

## Iterations

| # | Goal | Status |
|---|---|---|
| 1 | Research and plan: what exists, what the parser gives, map pictures, where the viewer plugs in, the wish list | Closed |
| 2 | Milestone 1: players moving on the map (walking skeleton) | Closed |
| 3 | Milestone 2: the weapon in hand, shots, hits, kills; replay format version 2 | Closed (on `main`, live since 2026-12-15) |
| 4 | Milestone 2, second half: grenades, smokes, fires, flashes, the bomb | Live since 2026-12-15 (PR #205); closes after the iPhone check |
| 5 | Every map's radar: the radars of all the maps on the development PC extracted, as the meshes were (IX-041); moved up by Marco on 2026-12-15, so that the replays show their real map | Release |
| 6 | The CS2 server page's map picker: every official map (Italy, Office, Dust2 and the others missing today) and the Workshop maps we play, the maps Valve removed (Palais and 12 more) loaded from their Workshop items, Canals; research first (IX-050), then the fix (IX-049), then three Claude skills that add a map, handle a CS2 update and fix a radar, with the radar scripts rewritten into `tools/` (IX-051); Marco's wishes of 2026-12-16 | Next |
| 7 | Automated tests: a Playwright suite run against the local stack, the replay viewer first from the evaluators' measurements, replacing `tools/IxigoIntegrationTests` (IX-045, Marco's wish of 2026-12-16) | |
| 8 | Getting to and from a replay: back from a replay to the Dem files page as it was left, the night open and the position kept (IX-047, Marco's wish of 2026-12-16); Watch buttons on the Stats page's recent matches (IX-038) and on a match's rounds (IX-039); links to a replay or to a moment of it, read from the address and shared from a dialog (IX-048) | |
| 9 | Realistic effects: smokes that roll out, billow, thin away and are shaded; fires that spread, flicker with sparks, leave a scorch mark and smoke; the flashbang burst (IX-044, Marco's wish of 2026-12-16) | |
| 10 | Milestone 3: player and team panels, round clock, score, kill feed, timeline markers | |
| 11 | Milestone 4: two-floor maps (IX-015) | |
| 12 | Milestone 5: what is left of merge and deploy (done early with iteration 3; each accepted iteration is now merged): the first view measured on the mini PC (IX-016), IX-029, IX-030 | |
| Later | 3D viewer (IX-017), CSGO demos (IX-019) | |
