# Iteration 16: a quicker first view, the 3D map without gaps, Bank's roof

**Status:** Closed · **Started:** 2026-12-23 · **Live since:** 2026-12-24 (PR #222) · **Closed:** 2026-12-24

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
4. **Asking for a replay:** every 0.3 seconds for the first 10, then every 1.5 as today (every half second in the plan: the page needs up to 0.4 s from the answer to the picture, so 5 could not hold at every moment; changed after round 1).
5. **Compression in the UI host,** in its `application.yml`, not in the reverse proxy, which is outside the repository.

## Acceptance criteria

1. On every map with a 3D view, from eight sides at the most level hold, no ground is seen under the map's edge (but for a storey pulled up over the eye, as Lake's and Palais's: one looks at it from below, whatever its sides).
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

- [x] Bank: the roof and the street in 2D, and in 3D.
- [x] Mission or Nuke in 3D, turned all the way around, held nearly level.
- [x] The site opened on the phone away from home.

## Retrospective

- **Worked:** the research measured before the plan, which dropped a piece of work (the streaming of IX-030) and moved two to where they belong; somebody killed at every one of the 435,718 places of 19 games, old rule against new, which showed in a minute and a half what a handful of chosen moments did not; the evaluators' scripts used again on the fix of what they found.
- **To do better:** the fix of round 2's finding went further than the finding, and the part that went further was what failed round 3, after which there was no round left to check its own fix. A fix covers the case that was found, and is compared with the page before it on every real place we have before an evaluator sees it. The code review's findings go into this file and the backlog the day they come: this time they were written down only at the closing.

## Log

- 2026-12-23, Research. Started at Marco's word ("yes, start iteration 16 with these six items"), stopped for the move of the repositories to drive C, and gone on from there; Bank added by Marco while it ran.
- 2026-12-23, Plan. Written; three looks of the edge for Marco to choose from. Approved by Marco the same day ("plan approved and go with option B").
- 2026-12-23, Code. Task 01: the edge's sides (`feetOf`) and the walls that close the holes (`surfaceOf`), the camera's outline on them, the sides plain (a picture of one pixel, no change to the shader). By a script that follows the eye's way from every fifth square of every map, eight sides, the most level hold: 17 of some 2.4 million looks go under an edge on the 67 maps without Lake and Palais, whose raised storeys are over the eye then (5,155 of all before). The first version made the first press of 3D 100 to 200 ms longer on a slowed processor; it now goes over each floor's own extent only, and the ground takes as long as before.
- 2026-12-23, Code. Task 02: Bank in `DRAWN_FLOORS`, its first storey `onRadar`: only the roof is drawn. Lake's pictures drawn again are the same byte for byte. No change to the page's code. Task 03: `server.compression` on the UI host, the page asking twice a second at first, `http-proxy-middleware` declared.
- 2026-12-23, Code. Task 04: the suite's checks, each seen failing on a page broken on purpose (sides too short, sides in the picture's colours, holes left, the slower asking, Bank without floors, with the roof's height wrong and with the radar's picture for the roof, no compression). Two of Bank's faults passed at first, since the checks took the floors from the same list as the page: a check with heights of its own was added.
- 2026-12-24, Evaluate. Task 05, round 1: FAIL on three points, each by a little ([report](../evaluations/IX-115-05-r1.md)). Fixed: whoever leaves the bank's roof along the wall north of it hung in the air on the roof's storey in 3D (two walks in nine games); now, more than 48 units out of the building the floors are of, they are on the main floor (the margin keeps a player on the eaves of Lake's house upstairs). The page asks every 0.3 s instead of 0.5: the worst of 63 moments by the evaluator's own script is 0.77 s, 0.87 before. The suite's check of it now takes the worst moment there is, a replay ready just after the page has asked, and holds it to 0.8 s; it fails on pages that ask every 0.5 s, 0.8 s or 0.1 s. Of what the report found beside the criteria, a grenade thrown over the bank no longer goes up to the roof's storey and down again (nine of 390 in nine games, for 1.0 to 1.7 s), and Lake's boathouse, behind the house's sides as the map is first held, is IX-118.
- 2026-12-24, Evaluate. Task 05, round 2: FAIL on criterion 3, by one case ([report](../evaluations/IX-115-05-r2.md)); the three points of round 1 are mended and the whole default suite passes (771 passed, 7 skipped). Whoever jumps off the bank's roof and is killed as they land had their outline in the air on the roof's storey, since a change of floor shorter than half a second counts as a jump (one of 303 deaths in the nine games). Fixed: who is killed lies on the floor they have just come down to, however short they were on it, and the glide down is over by then; in the air beside the building the floors are of they lie on the main floor, at any height (a height that bends as gravity bends it tells the air from a ledge). Three things the report found beside the criteria are IX-119 and IX-120.
- 2026-12-24, Evaluate. Task 05, round 3, the last: criteria 1 to 7 hold and the whole default suite passes (773 passed, 7 skipped); FAIL on the check that what was there still works ([report](../evaluations/IX-115-05-r3.md)). A part of round 2's fix, for who falls anywhere, laid whoever is killed as they drop onto the platform of Nuke's site A, a hole in the mesh, on site B's storey: none of the 677 real deaths of 19 games, about one in 6,000 if deaths fell evenly. That part is out again, and who has ground of their own floor right under them (a jump's height) now stays on it, also where two floors meet. Measured by the main session, not by a fourth evaluation, with the evaluator's scripts and a comparison of its own: the evaluator's cases on Nuke and both Lakes, and the bomb dropped there, are as on the released page; of 47 made-up drops onto the platform, killed at any moment, none lies below; with somebody killed at each of the 435,718 places of the 19 games, 1,607 lie elsewhere than before round 2's fix, 1,422 of them right where they were wrong, none wrong where they were right, 185 with no ground near to tell by. The suite has a check on Nuke's platform beside the one on Bank's roof; each fails on the page of the round before its fix. The whole default suite on the final page: 775 passed, 7 skipped (run in visible windows; the 24 checks that failed there for the window's size or a saved picture passed again hidden, and so did the new check of Bank's roof, on both screens, once its made-up fall was no quicker than the game's gravity). Left as it is: who is killed in the first quarter of a second off the edge of a roof can lie at the height they were at (4 of the 62 places where our players fell beside the bank, 35 before round 2's fix).
- 2026-12-24, Release. Merged into `main` at Marco's word of the night ("yes, and also turn off the computer", "if new problems arise fix them with your suggestions and then push, raise and complete the PR and turn off the PC"). PR #222, deployed by Jenkins #32 in about two and a half minutes, a quick deploy that replaced the UI alone and kept the database (1,436 matches). Checked on the live site on the PC: it serves the script that was tested, 552 KB compressed for 1.8 MB; Bank's round 7 in 2D on the roof and on the street, and in 3D with players on both; Nuke's round 6 in 3D turned and held low, on its grey sides; the Dem files and Stats pages.
- 2026-12-24, Test and Review. Marco went through the checklist on the live site: "all the checks are passing". IX-115, IX-112, IX-113, IX-110, IX-016 and IX-030 accepted, with IX-116. The code review of 2026-12-23 (before the first evaluation) had three small findings, none fixed, now IX-121. Retrospective above. Iteration 16 closed.
