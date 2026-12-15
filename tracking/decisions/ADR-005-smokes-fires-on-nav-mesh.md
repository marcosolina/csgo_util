# ADR-005 Smokes and fires drawn over each map's navigation mesh, in the browser

## Status

Accepted (2026-12-15), with the plan of iteration 4: Marco chose the fill over the floor after seeing IX-037's pictures.

## Context

Marco wants smokes and fires as realistic as possible, not plain circles. CS2 records a smoke as a 3D cloud of voxels and a fire as up to 16 burning cells, but the parser our builder uses (demoparser2 0.42.3) returns neither. The Go parser demoinfocs-golang returns the fire cells, but it cannot read any demo since the December 2026 patch, so not one new game ([IX-036](../research/IX-036-fire-cells.md)). No parser decodes the smoke voxels.

Every official map, and 21 of the 22 Workshop maps on the development PC, ship a navigation mesh: the walkable floor as polygons with heights, which bots use. A smoke or a fire spread over that floor by walking distance from its burst point fills a corridor, stops at walls and stays on its own floor ([IX-037](../research/IX-037-nav-mesh-smokes.md)).

## Options

| Option | For | Against |
|---|---|---|
| A. Circles around the burst point | Nothing to add | Cross walls, leak into the next room, look wrong in corridors |
| B. The mesh shipped per map like the radars; the spread computed in the browser when a smoke or fire first shows | Replay format unchanged; a better mesh or tuned sizes apply to every replay at once, cached ones included; 20 to 100 KB gzipped per map, about 5 ms per smoke | A second per-map asset to extract and keep; the computation runs on the phone too |
| C. The mesh in the dem-manager image; the shapes computed by the builder and stored in the replay | Nothing computed in the browser | 3.6 to 5 KB more per replay; a size change needs every replay rebuilt; the builder needs the meshes of every map |
| D. The real shapes through demoinfocs-golang | Exact fires | No demo since December 2026 readable; no smokes; a second parser and 4 s more per build |

## Decision

Option B. A script in the repository, `tools/navmesh/extract-navmesh.js`, reads each map's `.nav` from the game files (with Source 2 Viewer's command-line tool, as the radars) and writes `public/navmeshes/<map>.json.gz` beside `public/radars/`. The viewer loads the mesh of the replay's map, spreads each smoke and fire over it from its burst point (the rules and sizes of IX-037, fires sized by type from IX-036), caches the shape, and draws it as a soft cloud or a burning area with its growth, fade and, for smokes, the hole an HE grenade opens. Without a mesh, or without floor under the burst point, it draws the circle. The sizes live in one constants file so that Marco can tune them by eye.

## Consequences

- Easier: the replay stays as it is; tuning a size is a change in the UI only.
- Harder: a map added to the picker needs its mesh extracted too (a recurring change in the root `CLAUDE.md`), and maps not installed on the development PC (de_rooftop among them) show circles until they are downloaded.
- The fires can switch to their real cells later without a format break, if demoparser2 or a demoinfocs release reads the new demos: a new optional field of format version 2.

## References

[IX-036](../research/IX-036-fire-cells.md), [IX-037](../research/IX-037-nav-mesh-smokes.md), [ADR-002](ADR-002-map-pictures.md) (the radars, extracted the same way), [ADR-004](ADR-004-replay-format-2.md), iteration 4.
