# ADR-009 The 3D view: our own WebGL2 code, over the walkable floor

## Status

Accepted (2026-12-23), with Marco's approval of iteration 15's plan.

## Context

The replay gets a 3D view (IX-102): the radar's pictures laid on the walkable floor's real heights, the players as little men, everything the flat view shows. ADR-003 put 3D in an epic of its own with Three.js, thinking of a map's real geometry; this view needs none, only the navigation mesh and the pictures the UI already has. The drawing on the graphics card is small: the ground, the men, the chalk outlines, the smokes' puffs, the fires and their flames. The rest (names, weapons, shots, kills, grenades, the bomb) stays on the players' canvas.

## Options

| Option | For | Against |
|---|---|---|
| A. Our own WebGL2 code | About 15 KB more to download; no new library to keep up to date; proven by the mock-up and by a prototype inside the page | Shaders and matrices for whoever reads it; no loader for a map's geometry |
| B. Three.js | Well known, documented; the way to IX-018's geometry | 130 KB or more compressed; a version old enough for the UI's TypeScript 4.9; the smoke and the flames need our shaders in it too |

## Decision

A. The code is in `src/contents/replay/view3d/`, the parts with no WebGL in them (the camera, the ground's surface, the floors, the names' places) apart and tested with Jest. The flat view's drawing functions are shared through the projection, which takes heights.

IX-018, when there is a map's geometry to load, looks at Three.js again; the camera, the floors and the shared drawing stay as they are.

## Consequences

- One drawing of the shots, grenades and bomb for both views: a change to one is a change to the other.
- The view needs WebGL2 (every browser since 2021) and the map's mesh: without either there is no 3D button.
- The automated tests cannot read what the graphics card draws through the canvas probe: the page's test hook tells where each man stands on the screen, and the pixels there are checked.

## References

[IX-109](../research/IX-109-3d-view.md), [ADR-003](ADR-003-drawing.md), [ADR-008](ADR-008-effects-from-noise-textures.md), IX-102, IX-018.
