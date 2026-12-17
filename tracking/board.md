# Board

Last updated: 2026-12-16

## Current iteration

**Iteration 7: automated tests (IX-045). Phase: Review: live since 2026-12-17.** Tasks 01 to 05, 07 and 08 done: `tools/automated-tests` runs 235 tests in about 3.5 minutes against the local stack (each seen failing once), the slow project sweeps the 111 local demos, the old Cucumber project is gone. Task 06's rounds 1 and 2 failed (round 1: the seeded users after a reparse, nine kept checks without a test, the event guard missing the parses; round 2: four kept checks still weak, and a real bug in the UI host's download, fixed in task 10 at Marco's choice); the code review's seven findings fixed; round 3 passed on 2026-12-17. Merged that night at Marco's word (PR #208, Jenkins #17 deployed 9c310ac9 in 27 minutes, checked live); his checklist is left for after the release. A Playwright suite in TypeScript run against the local stack before each release, replacing `tools/IxigoIntegrationTests`. [Iteration file](iterations/iteration-07-automated-tests.md). Started on 2026-12-16 while Jenkins deployed iteration 6. Research: [IX-059](research/IX-059-automated-tests.md) (the evaluators' checks worth keeping and the bugs each caught; 15 of the 17 Cucumber scenarios still worth having, two of them needing event-dispatcher and players-manager in the local stack; about 15 named local demos; the test ids and the small hook the pages lack). Plan approved by Marco on 2026-12-16 (test ids and a small hook in the replay page; event-dispatcher and players-manager join the local stack, with the suite refusing to dispatch while a listener points outside the PC).

**Iteration 6: the CS2 server page's map picker (IX-049, IX-051). Live since 2026-12-16:** merged with PR #207, deployed by Jenkins build #16 and checked on the live site (70 maps on the CS2 server page, a Nuke replay filling its space); Palais, Italy and a Workshop map loading from the page wait for the next game night (acceptance criterion 5 of IX-049). Plan approved by Marco on 2026-12-16 (the list written by a tool, every official map but Complex, the current pictures kept and made smaller, Canals only after he tries it). Added the same day at his request: the replay's map fills the space the page leaves it (IX-054, task 05; zoom and pan by hand left for later as IX-055). [Iteration file](iterations/iteration-06-map-picker.md). Started on 2026-12-16 after iteration 5's merge. Research: [IX-050](research/IX-050-map-picker.md) (a click types a console command into the game server and never reads the answer; 14 of the 50 entries cannot load: 13 maps Valve removed are sent by name and one entry is a CS:GO item; every removed map has a CS2 Workshop item; 17 official maps missing; Canals only as a 2023 port; the pictures 24 MB, about 3 MB at 640 by 360). The list becomes a data file written by a tool ([ADR-007](decisions/ADR-007-map-picker-list.md)), then the radar scripts into `tools/` and the three skills.

**Iteration 5: every map's radar (IX-041). Live since 2026-12-16:** merged with PR #206, deployed by Jenkins build #15 and checked on the live site (a Rooftop game draws its radar). [Iteration file](iterations/iteration-05-every-radar.md). Moved up by Marco on 2026-12-15, so that the replays show their real map instead of the walked area. Research: [IX-042](research/IX-042-every-radar.md) (39 radars from the files on the PC, 15 MB, lined up with our demos except de_chalice; two Workshop items named de_lake with different coordinates; 82% of our CS2 games covered). Marco chose on 2026-12-16 to pick the radar (and the mesh) by the demo's Workshop item when two items share a map name (option 1 of IX-042). Written up as [ADR-006](decisions/ADR-006-radars-by-workshop-item.md). Plan approved by Marco on 2026-12-16: pictures as PNG, lower floors committed, the tools in TypeScript; he subscribed to the 13 missing Workshop items; de_chalice gets its radar with numbers measured on our games (its scale was about twice too big).

Iteration 4 (grenades, smokes, fires, flashes, the bomb) is live: Marco accepted it on 2026-12-15 on the local stack ("Everything looks good"), pull request #205 merged it into `main` the same night and Jenkins build #14 deployed it; checked on the live site on 2026-12-16. It closes after Marco's check on his iPhone ([iteration file](iterations/iteration-04-grenades-bomb.md)).

## Waiting on Marco

- Iteration 4 on his iPhone, on the live site (`https://marco.selfip.net/ixigoui/demfiles`).

- Whether to post the issue drafted for demoparser2's author (fire cells and smoke voxels): [draft](upstream/demoparser2-inferno-and-smoke-shapes.md).

## In progress

| ID | What | Who |
|---|---|---|
| IX-045 | Iteration 7: live; Marco's checklist | Marco |

## Iterations

| # | Goal | Status |
|---|---|---|
| 1 | Research and plan: what exists, what the parser gives, map pictures, where the viewer plugs in, the wish list | Closed |
| 2 | Milestone 1: players moving on the map (walking skeleton) | Closed |
| 3 | Milestone 2: the weapon in hand, shots, hits, kills; replay format version 2 | Closed (on `main`, live since 2026-12-15) |
| 4 | Milestone 2, second half: grenades, smokes, fires, flashes, the bomb | Live since 2026-12-15 (PR #205); closes after the iPhone check |
| 5 | Every map's radar: the radars of all the maps on the development PC extracted, as the meshes were (IX-041); moved up by Marco on 2026-12-15, so that the replays show their real map | Live since 2026-12-16 (PR #206) |
| 6 | The CS2 server page's map picker: every official map (Italy, Office, Dust2 and the others missing today) and the Workshop maps we play, the maps Valve removed (Palais and 12 more) loaded from their Workshop items, Canals; research first (IX-050), then the fix (IX-049), then three Claude skills that add a map, handle a CS2 update and fix a radar, with the radar scripts rewritten into `tools/` (IX-051); Marco's wishes of 2026-12-16 | Live since 2026-12-16 (PR #207) |
| 7 | Automated tests: a Playwright suite run against the local stack, the replay viewer first from the evaluators' measurements, replacing `tools/IxigoIntegrationTests` (IX-045, Marco's wish of 2026-12-16) | Code |
| 8 | Getting to and from a replay: back from a replay to the Dem files page as it was left, the night open and the position kept (IX-047, Marco's wish of 2026-12-16); Watch buttons on the Stats page's recent matches (IX-038) and on a match's rounds (IX-039); links to a replay or to a moment of it, read from the address and shared from a dialog (IX-048) | |
| 9 | Realistic effects: smokes that roll out, billow, thin away and are shaded; fires that spread, flicker with sparks, leave a scorch mark and smoke; the flashbang burst (IX-044, Marco's wish of 2026-12-16) | |
| 10 | Milestone 3: player and team panels, round clock, score, kill feed, timeline markers | |
| 11 | Milestone 4: two-floor maps (IX-015) | |
| 12 | Milestone 5: what is left of merge and deploy (done early with iteration 3; each accepted iteration is now merged): the first view measured on the mini PC (IX-016), IX-029, IX-030 | |
| Later | 3D viewer (IX-017), CSGO demos (IX-019) | |
