# ADR-003 Drawing the replay: our own code on an HTML canvas, 3D later in its own epic

## Status

Accepted (2026-12-13), with Marco's approval of the plan.

## Context

The viewer draws a map picture and, about 60 times a second while playing, up to ten players with names and view directions, shots, grenade paths, smokes, fires and the bomb. The UI is React 18 with MUI 5 and has no drawing code today ([IX-007](../research/IX-007-code-integration.md)). Marco wants a 3D view later.

## Options

| Option | For | Against |
|---|---|---|
| A. HTML canvas 2D with our own small drawing code | No new dependency; fast for hundreds of shapes; full control of the look | We write the drawing, hit testing and zoom ourselves |
| B. SVG elements rendered by React | Easy styling and hover | React re-rendering hundreds of elements 60 times a second stutters |
| C. A 2D game library (Pixi.js) | Fast, sprites and effects | A large dependency for simple shapes |
| D. Three.js from the start, 2D as a camera from above | One engine for 2D and 3D | Much heavier now; the 3D map geometry is an unknown of its own |

## Decision

A. Two layers: the map picture drawn once into its own canvas, and the moving things drawn on top every frame. Playback time is a number in a small player module outside React (play, pause, speed, seek), which interpolates between the 8 samples a second, so movement stays smooth at any speed; React renders the controls and the panels from it a few times a second, not every frame. The pure parts (coordinates, interpolation, round lookup) get Jest tests.

3D is a separate epic, started with a spike on the map geometry (Source 2 Viewer can export a map's geometry to glTF) and Three.js. It reads the same replay files, which keep height and vertical aim (ADR-001).

## Consequences

- No new runtime dependency in the UI for the 2D viewer.
- The playback module is shared by the future 3D view.

## References

[IX-007](../research/IX-007-code-integration.md), iteration 2.
