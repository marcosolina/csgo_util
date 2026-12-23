# IX-109: The 3D view on the walkable floor

Spike of iteration 15, done on 2026-12-23.

## Question

The mock-up of 2026-12-22 (IX-102) showed how the 3D view should look on three maps with several floors. It left open: whether it is fast enough (it made 32 frames a second on Nuke, and no phone had tried it), whether it works on every map, how the smokes, the fires, the grenades, the shots, the kills and the bomb look in it, how the names keep clear of each other, and what to build it with.

## Short answer

It is fast: a frame takes under 1 ms of the page's work on the development PC and 3 to 5 ms on a processor slowed four times, at 60 frames a second. The 32 of the mock-up were the remote desktop's screen (32 Hz), not the drawing. It works on 71 of the 72 radars (Chalice has no navigation mesh). A prototype inside the real page draws everything the flat view draws, reusing its code for most of it, with about 15 KB more to download and no new library. What an iPhone makes of it is measured on Marco's phone with the prototype.

## Findings

### Speed

The prototype is a scratch copy of the UI (not in the repository) that plays real replays. Measured in Chromium with the PC's graphics card (GeForce RTX 2060 Super), 1920 by 1080, and as a phone of 390 by 664 at pixel ratio 3 with the processor slowed four times:

| Game | Work of a frame, PC (middle, 95%) | Work of a frame, slowed four times | Making the view, PC | Making the view, slowed four times | Triangles |
|---|---|---|---|---|---|
| Inferno, a smoke and three fires | 0.8 and 1.5 ms | 4.5 and 8.5 ms | 146 ms | 482 ms | 299,000 |
| Lake | 0.5 and 0.7 ms | 2.7 and 4.9 ms | 251 ms | 973 ms | 678,000 |
| Nuke | 0.7 and 0.9 ms | 3.2 and 4.4 ms | 105 ms | 378 ms | 231,000 |
| Vertigo | 0.4 and 0.6 ms | not measured | 109 ms | not measured | 286,000 |

- 60 frames a second on the PC, 50 to 59 slowed four times. The slowing touches the processor alone, not the graphics card: a phone's own is measured on a phone.
- **The mock-up's 32 frames a second** were the screen's: an empty page makes as many in the same Chrome, over a remote desktop session at 32 Hz.
- The view is made once, at the first press of 3D: the page opens as it does today for whoever never presses it.

### Every map

The ground is the navigation mesh cut into squares of 8 units (larger on the widest maps, at most 640 a side), widened 48 units to the walls the mesh stops short of, with a wall down wherever it ends or drops by more than 24 units, and the radar's picture laid on it from above.

- It was built for all 71 maps with a mesh: 118,000 (Palais) to 678,000 triangles (Lake), 2 to 13 MB on the graphics card.
- **Some meshes go on far beyond the radar** (44% of Mutiny's ground, 38% of Museum's, 8% of Debris's), and lay around the map as black slabs. Ground that the picture leaves dark, 48 units and more from anything lit, is left out: 53 of the 71 maps lose under 1%, and on the 13 maps with games at hand 7 of the players' 179,000 positions were on what goes (a player there is drawn all the same).
- **A building with several storeys and one radar picture** (Rush's houses) shows its roof, and whoever is inside shows through it as the faint shape already chosen for a player behind a wall.
- Lake's house comes apart in its three storeys, as in the flat view; the ground around it is one.

### What happens on the map

- **Smokes** are the flat view's own puffs (ADR-008), as balls standing on the floor and piled up to some 125 units in the middle. They roll out, sway, thin into wisps and are blown open by an HE as they do there. A player in one is veiled, not hidden.
- **Fires** are the flat view's picture laid over the ground, slopes and steps included, with flames standing on it; the scorch mark stays for its 4 seconds.
- **Shots, hits, kills, grenades, bursts, the bomb and its progress** are drawn by the flat view's own functions on the players' canvas, given a projection that takes heights: a bullet goes from the middle of one little man to another's. Two additions: a grenade in the air has a thin line down to its shadow, since its height cannot be told otherwise, and all its trail stays on the floor it is over.
- **Names** that would cover each other move up, past each other, and a thin line ties a name that went far to its player. They glide there, so they do not jump when two players cross.

### The switch and the hand

- At 0% of the movement the camera looks straight down, and the main floor lies exactly where the flat map draws it: the change of view is one movement of 0.6 seconds, with no cut.
- With the zoom of the mock-up only the middle of the map could be seen closely. The zoom now goes to the pointer, or to the middle of the two fingers, and two fingers or the right button move the map. Zoomed all the way out the whole map is always on the screen, however it is turned.

## Options: what to draw it with

| Option | For | Against |
|---|---|---|
| A. Our own WebGL2 code | About 15 KB, no new library; what Marco approved was made with it; the drawing is small (ground, little men, outlines, puffs, flames), all the rest stays on the canvas | Shaders and matrices to read; a map's real geometry (IX-018) would need a loader |
| B. Three.js | Well known; ready for IX-018's glTF geometry | 130 KB or more compressed for a tenth of it; a version old enough for the UI's TypeScript 4.9; the same shaders for the smoke and the flames all the same |
| C. CSS 3D or the canvas alone | No WebGL | No walls, no depth: not what was chosen |

## Recommendation

A, as [ADR-009](../decisions/ADR-009-own-webgl.md). IX-018 (iteration 18) looks at Three.js again, when there is geometry to load.

## Open points

- The frame rate and the look on an iPhone: Marco's phone on the prototype, before the plan is approved; then his checklist.
- Safari can take the graphics card's memory away from a page in the background: the view is made again when it comes back, or the page goes back to the flat map (acceptance criterion 10).
- Found on the way: the live site sends the UI's script whole, 1.7 MB, where compressed it would be a third (IX-110).

## Sources

The mock-up and its measurements of 2026-12-22; the prototype's of 2026-12-23, on 13 replays built from our demos; `public/radars` and `public/navmeshes`.
