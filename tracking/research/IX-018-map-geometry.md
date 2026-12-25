# IX-018: The maps' real geometry, and what a player sees

Spike of iteration 18, done on 2026-12-24 and 2026-12-25.

## Question

Can the replay show a map's real walls, stairs and crates in the browser, on a PC and a phone: where the geometry comes from, how large it is, whether Workshop maps have it, what to draw it with? And can it show what a selected player sees (IX-020): does a demo say enough of where they look?

## Short answer

Yes to both. The game's collision shape of each map (what stops players and bullets) is small and complete, and 58 of the 60 maps of our CS2 games have it on the development PC, Workshop ones included. Its colours can be taken from the game's own textures and, with the light worked out once, kept in one small picture per map: Mirage is 1.2 MB in all and reads as Mirage at a glance. It draws in under 1 ms a frame on the PC with our own WebGL2 code. A demo says where a player looks at every tick, how far they crouch and how far their scope zooms; the replay keeps the first at 8 times a second only, too few for a flick, and not the other two.

## Findings

### Where the geometry comes from

| Source in the map's package | Inferno | Verdict |
|---|---|---|
| The visual world (`world.vwrld_c`), without textures | 8.4 million triangles, 636 MB | Far too large, even made much simpler |
| The same with its materials and textures | 2.1 GB (Nuke 557 MB, Mirage 322 MB) | Not to be shipped, but where the colours are read from, once, on the development PC |
| **The collision shape** (`world_physics.vmdl_c`) | 2.6 million triangles, 8 MB packed | The one to use, made simpler where it is this dense |

- Source 2 Viewer, the tool the radars and the meshes already use, exports it as glTF in seconds, each piece with its material (plaster, wood, metal...) and what it stops, so the invisible walls for players, grenades and bots are left out by name.
- **Size.** 74 of the 75 maps with a navigation mesh were measured (Rush's package names its map otherwise: an alias, as for its radar). Half have under 450,000 triangles (Mirage 123,000, Nuke 171,000, Lake 58,000); some maps, Valve's newer ones among them, use the visual walls as collision (Inferno 2.6 million, Boulder 5.1).
- **Making it simpler** (points closer than 4 units made one, tiny pieces left out, then edges collapsed while the surface stays within 4 units) takes Inferno from 2.6 million to 496,000 triangles in 9 seconds, with nothing missed by eye. What nobody can see (faces against each other) goes too.

### Colours and light

Three looks were tried on the same moments of our games:

| Look | What it takes | How it looks |
|---|---|---|
| A colour per material | Nothing more | The shapes are clear, the colours wrong: Train all wood, Nuke all blue metal |
| Each triangle the average colour of what the game shows there | The visual world read once per map | Right colours in ragged triangles |
| **One picture laid over the shape**, a texel every 8 to 10 units, with colour and light in it | The same, and rays for the light: 30 to 75 seconds a map | The map as we know it, a little blurred: Inferno's orange houses, Nuke's yellow beams |

**A Workshop map's own textures** are in its item's outer package, not in the map's: the tool finds them only when that package is unpacked beside the map and named in a `gameinfo.gi` of ours, with the game's folder after it. Without them 36% of Bank's surfaces and 57% of Lake's had no colour; with them nearly every one has.

With the light in the picture the browser works out none, which is what a phone needs.

| Map | Triangles | Shape | Picture | A frame, 1280 by 720, graphics card included |
|---|---|---|---|---|
| Mirage | 117,000 | 592 KB | 565 KB | 0.8 ms |
| Nuke | 148,000 | 606 KB | 999 KB | 0.6 ms |
| Lake (Workshop) | 56,000 | 402 KB | 508 KB | 0.8 ms before its colours |
| Bank (Workshop) | 219,000 | 1.1 MB | 622 KB | not measured alone |
| Inferno | 468,000 | 3.9 MB | 1.5 MB | 1.0 ms |

Measured on the development PC (GeForce RTX 2060 Super). A phone's own graphics card is measured on a phone. Inferno's shape is still too large: its picture is cut in 155,000 patches, and each cut doubles points; to be worked on, aiming at 3 MB in all for the densest maps.

### The game's own walls and textures

Asked by Marco on 2026-12-25, after the first mock-up ("as close as possible to the 3D quality that the players sees during the actual game"). The visual world itself, its pieces joined by material, its textures made 512 pixels a side, the light worked out by us (rays for the sky and the corners, a sun with sharp shadows):

| Map | Triangles | Shape, packed (estimate) | Textures at 512 | Textures at 192 |
|---|---|---|---|---|
| Mirage | 1.3 million | 4.0 MB | 14.2 MB | 2.3 MB |
| Lake (Workshop) | 0.8 million | 3.0 MB | 8.5 MB | 1.3 MB |
| Bank (Workshop) | 0.7 million | 2.6 MB | 9.9 MB | 1.4 MB |
| Nuke | 3.6 million | 7.8 MB | 5.5 MB | 0.9 MB |

It is the map as players know it, down to the posters: 3 ms a frame for Mirage on the PC, the graphics card included. Inferno (8.4 million) and Train (8.0) need fewer triangles first.

- **Not as in the game:** the materials' shine and relief, the game's own light, water, glass, the painted marks on walls and floors; on Nuke some crates and cables come out black (their colour is made by the game from a mask). Most of these can be brought nearer; the game's exact picture cannot.
- **A phone** cannot hold it as it is: Mirage's 345 textures at 512 take some 460 MB of graphics memory unpacked, at 256 some 115. Smaller ones, or a format the graphics card reads packed (ASTC on phones, BC7 on PCs).
- **Where to keep it:** some 10 to 25 MB a map, about 1 GB for all 60: not in Git nor in the UI's image, but on the mini PC's disk (247 GB free).
- **Whose it is:** these are Valve's and the Workshop authors' own textures and models, not something worked out from them. They do not go in the public repository.

### What a player sees

- Drawn from the eyes of whoever got the kill, 2 ticks before it, the victim is at the middle of the picture in nearly every moment looked at: the aim in the demo is the real one.
- **8 looks a second are too few for a flick.** Between two of them the real aim is 0.03 degrees away in the middle, 1.8 in the worst 5% of the moments, 8 in the worst 1%, 35 at most (two minutes of a Mirage game). At 16 a second the worst 1% is 2.6 degrees, at 32 it is 1.0.
- **What more it costs** in the replay (three games of 13 to 25 minutes, 121 to 302 KB today): 16 looks a second add 19 to 44 KB, 32 add 45 to 107 KB, and up to a second of building. Crouching and zoom add 1 or 2 KB.
- **The eyes' height:** 64 units standing, 46 crouched; `m_flDuckAmount` says how far down, from 0 to 1. **The zoom:** `m_iFOV` while scoped (45 the AUG and the SG 553, 40 and 10 the AWP), else 90.
- Smokes and flashes must be in it, or it would show what the player could not see. The replay has both already.

### From above

The same shape can take the place of the ground in the 3D view (IX-102): cut 110 units over the walkable floor, so that roofs and upper floors do not hide anybody, it looks like a doll's house, with real walls, stairs, crates and cars. The cut needs only the navigation mesh, which the view already has. The floors pulled apart (Nuke, Vertigo) are not tried yet, and the cut follows the highest floor of a place: Lake's house keeps its roof, and Bank's inside is under its walkable roof. A second mock-up answers it: one floor open at its real height, everything above it taken away, by the buttons of the flat view, following the selected player's floor (Marco's choice for the default, 2026-12-25), and the floors pulled apart as today as the other way. Lake's water shows white dashes that are not in the game, to be looked into.

### Which maps

Our 542 CS2 games were played on 60 maps: 10 maps cover half of them, 20 cover 74%, 30 cover 86%, 40 cover 94%. Rush (23 games) needs its alias; Chalice (15 games) has no navigation mesh, which the cut and the measuring lean on, and is not tried.

All 60 would take some 80 to 110 MB in the repository and in the UI's image (the radars take 15 today), the 20 most played some 30 to 40.

## Is there a real demo player to use instead?

Asked by Marco on 2026-12-25. Only the game itself plays a `.dem` file with its real graphics; no player for the browser was found. CS2 Replays has a 3D view of Dust II alone, its map built by hand, the camera behind the player. CS Demo Manager, a free desktop app, starts CS2 at a tick on a given player and records clips from a demo, on a Windows PC with the game. demotracer plays a demo's rounds inside CS2 with bots. What could be added cheaply is a button that copies the console commands that open the moment in CS2 (`playdemo`, `demo_gototick`), for whoever has the game on their PC; not tried.

## Options: what to draw it with

| Option | For | Against |
|---|---|---|
| **A. Our own WebGL2 code**, as the 3D view (ADR-009) | One shader and one picture: little more than what is there; the same canvas for both views | The packed files and their reader are ours |
| B. Three.js | Reads glTF | 130 KB or more compressed for one mesh and one picture; two ways of drawing side by side |

## Recommendation

The collision shape, simpler where dense, with colour and light in one picture per map, drawn by our own code (A). The replay gets the crouch, the zoom and a finer aim. A mock-up with three real rounds shows both uses to Marco before the plan: the map from above with its real walls, and the picture of what the selected player sees.

## Open points

- Which of the two uses Marco wants, how the picture is opened and where it sits on a PC and a phone: after the mock-up.
- How many maps to start with, and whether files of this size belong in the repository.
- An iPhone's speed and memory: Marco's phone on the mock-up.
- The floors of Nuke, Vertigo, Train and the others in the view from above with real walls.
- The repository is public: these are shapes and colours worked out from the game's maps, as the radars and the navigation meshes already there are.

## Sources

The players, checked 2026-12-25: [CS2 Replays' 3D viewer](https://cs2-replays.pages.dev/guides/3d-viewer/), [CS Demo Manager](https://cs-demo-manager.com/docs), [demotracer](https://github.com/unicbm/demotracer). The measurements: the CS2 install and the Workshop items on the development PC (build 14202), Source 2 Viewer's command-line tool, eight replays and five demos of our games, the live site's list of demos, all on 2026-12-24 and 2026-12-25.
