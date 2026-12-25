# ADR-010 The real maps: made from the game's files when first needed, by dem-manager

## Status

Accepted (2026-12-25), with Marco's approval of iteration 18's plan.

## Context

The 3D view is to show a map's own walls and textures ([IX-018](../research/IX-018-map-geometry.md)). They come out of the game's packages: the map's own (170 to 440 MB) and, for Valve's maps, some 1,000 files of the shared one (54 GB; 163 MB of it for Mirage, 1.3 GB for Inferno). What the browser needs is 12 to 18 MB a map, about 1 GB for the 60 maps we have played on, too much for Git and for the UI's image; and it is Valve's and the Workshop authors' own work, which does not belong in a public repository. New Workshop maps come up on game nights. The packages are where a CS2 server runs: on the mini PC today, perhaps elsewhere one day.

## Options

| Option | For | Against |
|---|---|---|
| A. A script run by hand on the development PC, as for the radars, the files copied | Nothing new runs on the server | Every new map waits for somebody; the files need a way there |
| B. dem-manager makes them, reading the CS2 server's folder mounted in its container | Nothing to send | The two containers can never be on two machines |
| C. Server-helper makes them, beside the game | The files are at hand | Heavy work in the game server's container, during a game too; the maps cannot be had while that server is off; every change needs that container built again by hand |
| **D. dem-manager makes them from files that server-helper gives on request** | Works wherever the two run; the game server only reads and sends files; dem-manager already runs Node scripts one at a time, and deploys by itself | An API more, and up to 2 GB to send for a map, once |

## Decision

D, Marco's idea of 2026-12-25. Server-helper gives a map's package whole and single files of the shared package by name; dem-manager asks for what a map needs, runs the builder, keeps the result on the host's disk and deletes what it was sent. It makes a map when a demo on it arrives, or when a replay on it is opened, one at a time, never while somebody plays. The builder is one script (`parsers/MapBuilderCS2`), which also runs by hand on the development PC.

A map's files carry the size and the date of the package they were made from: when the game's file changes, the map is made again.

## Consequences

- A map is ready before anybody looks for it, and nobody has to remember to make it.
- At the best quality a map is 20 to 230 MB, not the 12 to 18 of the mock-ups, about 6 GB for them all (Marco, 2026-12-25: "The size is not a problem"). The browser asks for the large files in parts of 4 MiB, which it keeps for the next visit.
- Making one takes 1 to 6 minutes and up to 8 GB of memory: dem-manager's container needs 12 GB. The builder is the first that Linux stops when memory ends, and it gives way to everything else for the processor.
- "Nobody plays" must be sure: the game server says so twice, ten seconds apart, before a map is begun, and is asked again every minute while it is made. When it does not answer, that is not taken for nobody, until ten minutes have passed.
- A Workshop item is made by strangers: one with a file whose name leads out of its folder is refused.
- While the CS2 server is off no new map can be made: the replay plays with today's 3D view, and dem-manager tries again. A map that a demo needs waits as long as it takes, for the server, for the players to leave, and over dem-manager's own restarts (a `<map>.wanted` file beside the maps' folders).
- A Workshop item that does not have the map its demos name is looked into once (`<map>@<item>.lacking`): the game's own map of that name is made instead.
- Server-helper's new routes give away files of the game to whoever can reach them. Left without a password for now, at Marco's word; IX-133 secures all the services.
- dem-manager's image grows by Source 2 Viewer's command-line tool for Linux and `sharp`.
- The radars and the navigation meshes stay as they are, in the repository: the flat view and today's 3D view do not depend on any of this.

## References

[IX-018](../research/IX-018-map-geometry.md), [ADR-001](ADR-001-replay-data.md), [ADR-006](ADR-006-radars-by-workshop-item.md), [ADR-009](ADR-009-own-webgl.md), IX-127 to IX-130, IX-133.
