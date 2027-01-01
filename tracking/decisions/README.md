# Decisions

Architecture decision records (ADRs): one file per significant technical choice, named `ADR-NNN-short-title.md`. An ADR is never rewritten after it is accepted; if the decision changes, a new ADR supersedes it. A later detail that leaves the decision as it is goes in a dated addendum at the end.

## Index

| ADR | Title | Status |
|---|---|---|
| [ADR-001](ADR-001-replay-data.md) | Replay data: built on demand from the demo, kept only in a small temporary cache | Accepted (2026-12-13) |
| [ADR-002](ADR-002-map-pictures.md) | Map pictures: radars from the game files, the walked area when there is none | Accepted (2026-12-13) |
| [ADR-003](ADR-003-drawing.md) | Drawing the replay: our own code on an HTML canvas, 3D later in its own epic | Accepted (2026-12-13) |
| [ADR-004](ADR-004-replay-format-2.md) | Replay format version 2: the new layers in version 1's shape, built in two reads | Accepted (2026-12-14) |
| [ADR-005](ADR-005-smokes-fires-on-nav-mesh.md) | Smokes and fires drawn over each map's navigation mesh, in the browser | Accepted (2026-12-15) |
| [ADR-006](ADR-006-radars-by-workshop-item.md) | Radars and meshes picked by the demo's Workshop item when two items share a map name | Accepted (2026-12-16) |
| [ADR-007](ADR-007-map-picker-list.md) | The CS2 server page's map list as a data file written by a tool | Accepted (2026-12-16) |
| [ADR-008](ADR-008-effects-from-noise-textures.md) | Smokes, fires and flashbang bursts drawn from noise textures, moved by the replay's time; smokes as puffs since its amendment | Accepted (2026-12-18), amended the same day |
| [ADR-009](ADR-009-own-webgl.md) | The 3D view: our own WebGL2 code, over the walkable floor | Accepted (2026-12-23) |
| [ADR-010](ADR-010-real-maps-on-demand.md) | The real maps: made from the game's files when first needed, by dem-manager | Accepted (2026-12-25) |
| [ADR-011](ADR-011-who-may-call-us.md) | Who may call us: a signature between our programs, Steam for people, a list for the site | Accepted (2026-12-26) |
| [ADR-012](ADR-012-quake-sounds.md) | The Quake sounds: two ready-made add-ons, left out by themselves when they break the server | Accepted (2026-12-31) |
| [ADR-013](ADR-013-map-vote.md) | The vote for the next map: the game's own screen, filled by our plugin | Accepted (2027-01-01) |

## Format of an ADR

1. **Status:** Proposed, Accepted (with date) or Superseded by ADR-NNN.
2. **Context:** the problem and the constraints, explained for someone new to the topic.
3. **Options:** each option considered, with pros and cons.
4. **Decision:** what was chosen.
5. **Consequences:** what becomes easier, what becomes harder, what is now ruled out.
6. **References:** related research files and work items.
