# Iteration 16: a quicker first view, the 3D map without gaps, Bank's roof

**Status:** Approved by Marco on 2026-12-23, in progress · **Started:** 2026-12-23

## Goal

A replay opens sooner, away from home above all, the 3D map stands on the ground from every side, and Bank shows who is on the roof and who is inside.

## Scope

| ID | Type | Title |
|---|---|---|
| IX-116 | Spike | The research ([file](../research/IX-116-iteration-16.md), done) |
| IX-115 | Story | Bank's roof as a floor of its own, in 2D and in 3D (Marco, 2026-12-23) |
| IX-112 | Bug | High ground at the map's edge floats over a gap in 3D |
| IX-113 | Bug | Small holes in the 3D ground where a slope meets a wall |
| IX-110 | Task | The UI's files sent compressed |
| IX-016 | Story | The first view measured on the mini PC (done), and the page asking more often |
| IX-030 | Task | Its second half, `http-proxy-middleware` declared; the streaming dropped, by measurement |

Moved to iteration 17, which changes dem-manager anyway: IX-029 (unknown names) and IX-117 (the replay builder compiled beforehand, 0.7 s less for each first view). So this release changes the UI alone and keeps the database.

Not in scope: the lower of two storeys of the same floor in 3D (IX-111).

## Decisions

The first by Marco on 2026-12-23, the others proposed by Claude and approved with the plan:

1. **The edge's look:** a plain dark grey side all around, the same on every map ("go with option B" of the three pictures).
2. **The edge's depth:** down to where nothing lower can be seen under it at the most level hold.
3. **Bank:** floor 1 is the roof, floor 0 the street and the inside, on which the replay opens. The roof is drawn plain from the mesh; floor 0 keeps the radar's picture.
4. **Asking for a replay:** every half second for the first 10 seconds, then every 1.5 as today.
5. **Compression in the UI host,** in its `application.yml`, not in the reverse proxy, which is outside the repository.

## Acceptance criteria

1. On every map with a 3D view, from eight sides at the most level hold, no ground is seen under the map's edge.
2. No two neighbouring squares of any map leave a gap between them.
3. On Bank the buttons 1 and 0 choose the roof or the street; at moments the demos name, each player is on the right one, with the arrow in 2D and on the right ground in 3D. Every other map's pictures and flat view are as before, pixel for pixel.
4. A browser gets the UI's script, texts and lists compressed, a client that does not ask for it gets them whole; pictures, meshes, replays and demo downloads arrive byte for byte as before, and a second visit gets no file again.
5. The page shows a replay within 0.8 s of its being ready.
6. The bounds of iteration 15 hold: the first press of 3D at most 0.5 s on the PC and 1.2 slowed four times, 95% of the frames at most 4 and 12 ms.
7. The suite checks 1 to 5, each check seen failing once; the whole default suite passes.

## Tasks

| # | Task | Evaluator |
|---|---|---|
| 01 | The ground: the edge's depth and look, the holes closed, the camera's outline with the deeper edge (`view3d/ground.ts`, `world.ts`, `shaders.ts`, `Scene.ts`), Jest | In 05 |
| 02 | Bank: a building whose main storey keeps the radar's picture (`tools/lib/maps.ts`, `tools/radars/draw-floors.ts`), its pictures and `radars.json`, the tools' tests | In 05 |
| 03 | Compression (`application.yml` of the UI), the page's asking (`useReplay.ts`), the declared package | In 05 |
| 04 | The suite's checks; code review | In 05 |
| 05 | End to end on the local stack, PC and phone | Yes |
| 06 | Docs: `CLAUDE.md`, `docs/roadmap.md`, the suite's and the radar tool's README | No |

**Done when,** for 05: every criterion holds by the evaluator's own scripts; the whole default suite passes.

## Marco's checklist

On the live site, on the PC and the iPhone:

- [ ] Bank: the roof and the street in 2D, and in 3D.
- [ ] Mission or Nuke in 3D, turned all the way around, held nearly level.
- [ ] The site opened on the phone away from home.

## Log

- 2026-12-23, Research. Started at Marco's word ("yes, start iteration 16 with these six items"), stopped for the move of the repositories to drive C, and gone on from there; Bank added by Marco while it ran.
- 2026-12-23, Plan. Written; three looks of the edge for Marco to choose from. Approved by Marco the same day ("plan approved and go with option B").
