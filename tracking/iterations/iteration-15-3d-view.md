# Iteration 15: the replay in 3D

**Status:** Closed · **Started:** 2026-12-23 · **Live since:** 2026-12-23 (PR #221) · **Closed:** 2026-12-24

## Goal

One button turns the replay's flat map into a 3D view with real heights, every floor and everything that happens in it, on a PC and on a phone.

## Scope

| ID | Type | Title |
|---|---|---|
| IX-109 | Spike | The 3D view's speed, every map, smokes and shots in it, what to draw it with ([research](../research/IX-109-3d-view.md), done) |
| IX-102 | Story | The 3D view of a replay |

Not in scope: a map's real geometry (IX-018), what a player sees (IX-020), selecting or following a player (IX-021), zoom and pan on the flat map (IX-055), floors for more buildings with one radar picture.

## Decisions taken by Marco

On 2026-12-22, from the mock-up ("little man", "I like it. let's do it"):

1. **One button,** "3D" or "2D", in the bottom right corner of the map, which never moves.
2. **Every floor in full colour,** always pulled apart (700 units), without the floor numbers.
3. **The players are little men,** 27 px high, with a solid arrow and a ring; a faint shape where something hides them.
4. **A killed player** falls over under a red ring and leaves the chalk outline.
5. **Share** opens the replay at the exact time and in the view shown.

## Decisions

Proposed by Claude, all to be seen in the prototype:

1. **Our own WebGL2 code,** no new library ([ADR-009](../decisions/ADR-009-own-webgl.md)).
2. **The smokes stand up** as heaps of the flat view's puffs; a player in one is veiled, not hidden. **The fires** lie on the ground with flames standing on them.
3. **A grenade in the air** has a thin line down to its shadow, to tell its height.
4. **The names never cover each other:** they move up, tied to their player by a thin line when far.
5. **The zoom goes to the pointer or between the fingers,** up to six times; two fingers or the right button move the map. Zoomed out, the whole map is always on the screen.
6. **No 3D button** without the map's mesh (Chalice), its radar, or WebGL2. A shared 3D link opens the flat map there, and says so.
7. **The angle is not shared:** a 3D link opens the view as it first opens for everybody.
8. **Smaller men on a phone** (20 px), where 27 would cover too much of the map.
9. **Browser only:** no change to the replay's format, the builder or the database. The deploy is a quick one.

## Acceptance criteria

On a PC, an upright phone and a phone held sideways:

1. On every map with a radar and a mesh the button is in the map's bottom right corner, at the same place in both views; on Chalice, on a map drawn from the walked area and on Pool Day (added while coding, see the log) there is none. Until 3D is pressed the page draws as it does today.
2. In 3D every floor is in full colour, 700 units apart, without the floor numbers; back in 2D the floor chosen before is shown.
3. At moments the demos name, each living player's little man stands where the demo puts them, at their height and on their floor, looking where they look; each death of the round has its outline.
4. Everything the flat view shows at a moment (shots, hits, kills, grenades in the air, bursts, smokes and an HE's hole in them, fires and their scorch marks, decoys, the blinded, the bomb carried, dropped, planted, defused and exploded) is in the 3D view at its place.
5. No name or weapon covers another name, and nobody is lost: behind a wall, or in a smoke, a player still shows.
6. A drag turns and tilts, the wheel and a pinch zoom where they point, two fingers and the right button move the map, and the keyboard does all of it; zoomed out, the whole map is on the screen at any angle.
7. A moment shared from the 3D view opens in it, at the exact time; one shared from the flat view opens as today. Where there is no 3D view, a 3D link opens the flat map with a warning.
8. The first press takes at most 0.5 seconds on the PC and 1.2 on a processor slowed four times. Playing in 3D, 95% of the frames take at most 4 ms of work on the PC and 12 slowed four times, at 1x and at 8x. The flat view and the page's opening cost no more than today.
9. Paused, the picture stays still, and the same moment always looks the same.
10. When the browser takes the graphics card's memory away, the view comes back, or the page goes back to the flat map; it never stays black.
11. The suite checks criteria 1 to 7 and 9, each check seen failing once; the whole default suite passes.

## Tasks

| # | Task | Evaluator |
|---|---|---|
| 01 | Heights: the players' samples, the shots, the kills; the projection that takes them; a smoke's puffs and a fire's picture on their own | In 06 |
| 02 | The camera, the ground's surface, the floors apart, the names' places: no WebGL, with Jest | In 06 |
| 03 | The scene in WebGL2, and a moment of the replay put into it | In 06 |
| 04 | The button, the hand and the keyboard, the change of view, the address and Share, what happens without WebGL2 or when it is taken away | In 06 |
| 05 | The suite's checks; code review (before 06) | In 06 |
| 06 | End to end on the local stack, PC and phone | Yes |
| 07 | Docs: `CLAUDE.md`, `docs/roadmap.md`, the suite's README, the glossary | No |

### 01 · Heights

`playback/replayIndex.ts`, `playback/moment.ts`, `canvas/projection.ts`, `canvas/drawEvents.ts`, `drawGrenades.ts`, `drawBomb.ts`, `drawEffects.ts`, `drawDeath.ts`, `effects/smokePuffs.ts`.

**Done when:** the UI's gates pass; the flat view draws the same pixels as before at the moments the suite names, on three screens.

### 02 · Camera, ground, floors, names

`view3d/camera.ts`, `ground.ts`, `levels.ts`, `labels.ts`.

**Done when:** Jest covers them: seen from straight above the main floor lies where the flat map draws it, at any angle the whole map is on the canvas, a point under the pointer stays there while zooming, no two labels overlap, every map's ground builds.

### 03 · The scene

`view3d/Scene.ts`, `bodies.ts`, `View3d.ts`.

**Done when:** criteria 2 to 5, 8 and 9 hold on the local stack.

### 04 · The button and the hand

`view3d/ViewSwitch.tsx`, `useView3d.ts`, `ReplayCanvas.tsx`, `ReplayViewer.tsx`, `playback/addressStart.ts`, `share/`, the texts.

**Done when:** criteria 1, 6, 7 and 10 hold on the local stack.

### 05 · The suite's checks

The page's test hook tells where each man stands on the screen; the checks compare it with the demo's positions through a projection of their own, and the pixels there with the side's colour.

**Done when:** each check was seen failing with the page broken; the whole default suite passes.

### 06 · End to end

A fresh evaluator with the acceptance criteria and the lists above.

**Done when:** every criterion holds by the evaluator's own scripts; the whole default suite passes.

## Marco's checklist

Before the plan, on the prototype: the iPhone's frame rate and the look.

On the live site, on the PC and the iPhone, after the release:

- [x] Nuke, Inferno and Lake in 3D: turning, zooming with two fingers, a round at 8x.
- [x] A smoke, a fire and a kill in 3D.
- [x] Share a moment from the 3D view, open it on the phone.

## Log

- 2026-12-23, Research. Started at Marco's word ("start the next iteration"). The mock-up's 32 frames a second were the remote desktop's screen. A prototype of the whole view inside a scratch copy of the page plays 13 real games on 13 maps; the ground of all 71 maps built; the smokes, fires, shots and the bomb drawn in it.
- 2026-12-23, Plan. Written, with the prototype for Marco to try on the PC and his iPhone. Approved by Marco the same day.
- 2026-12-23, Code. Tasks 01 to 04 and the suite's checks (three.ui.spec.ts). The checks found two faults: near the seam of two floors, and under another storey of the same floor (Nuke's rafters), a player was drawn on the wrong floor. Of some 164,000 positions of seven games, six (Militia, where both floors have the same height) are left. The men are drawn in one go (instancing): one by one they were most of a slow phone's work.
- 2026-12-23, Code review: nine findings, all fixed, each with a check that fails on the page as it was. (1) A player who had ended the last round on another floor slid to their spawn's. (2) On the floors above and below the main one the wheel and the pinch did not zoom where they point. (3) The bomb, the rings and the shots left a player who was going from one floor to another. (4) Pool Day opened as a speck: its mesh is two whole pool houses 8,192 units over each other, with spawns in both, so it has no 3D view; no other map is like it. (5) Zoomed out, edges of some maps were off the canvas: the camera now looks at the ground's outline (none is off on 70 maps, four canvases, 72 angles). (6) The flames and the ground's picture were worked out with too few digits for a phone's graphics card. (7) Specks around a smoke that grows, thins or is blown open. (8) After the memory was taken away the page still had the 3D view's controls, and a press of the button then took it away for good. (9) A finger put down on the kill feed did not reach the map.
- 2026-12-23, measured after the fixes. The flat view against the live page's build: 336 moments of eight maps on three screens, all alike but the first of one, which shows both of its two pictures on either page while it loads. The first press: 0.2 s on the PC, 0.6 to 1.0 slowed four times. 95% of the frames in 3D: 1.8 ms on the PC, up to 11 slowed four times (Inferno with a smoke and three fires). 26 pages broken on purpose, each seen by a check. The whole default suite: 718 passed, 3 skipped (a wheel on a phone, fingers on a PC), in 15 minutes.
- 2026-12-23, Marco tried Share on a recording of a warmup alone, with no rounds: it offers the replay's link only, as since iteration 8, in 2D too. With rounds the moment's link holds the time and the view. Marco: leave it as it is.
- 2026-12-23, Evaluate, round 1: failed ([report](../evaluations/IX-102-06-r1.md)). Eight criteria hold. Criterion 5: a player behind a wall with a smoke before it was not seen at all (2 of 60 moments looked for by hand), and names lay over each other for up to 67 ms while it plays. Criterion 10: after the browser's whole graphics process ends, the flat map stayed black, as on today's live page. Criterion 11: the suite believed the page's word for what it drew.
- 2026-12-23, Marco, on a Nuke game: the planter, their outline and the planted bomb were drawn between the two floors. The planter crouched against a box, where the mesh has a hole, and the rule took the ground of the floor 365 units below. The measure behind "six of 164,000 positions" was wrong in the same way, since it took the mesh for the truth. By a better one (feet on a floor's ground, and on it until they stand on another's) 2,742 of 207,000 positions of eight games were on the wrong floor; now 20, on Militia's ledges between two floors.
- 2026-12-23, fixed after both: who or what is on a floor stays on it until near another one's ground (players, the dead, the bomb, grenades, which no longer jump from floor to floor as they fly); a hidden player is drawn through the smoke; a name gives way at once; the canvases are drawn again after a crash; the suite looks at the pixels of the smokes, flames, scorch marks, outlines, arrows, falling men and hidden men, at names while it plays, and at a page whose graphics process has ended. Eleven pages broken on purpose and the page of round 1, each seen.
- 2026-12-23, Evaluate, round 2: failed ([report](../evaluations/IX-102-06-r2.md)), nine criteria holding, all that failed in round 1 among them. Criterion 4: 10 of 269 throws on the maps with several floors left the hand on another floor than their thrower's, 100 to 200 px away: a grenade's first stretch, when shorter than a quarter of a second, was given the floor that came after it. Criterion 11: the whole default suite passes (729), but it also passed a page whose bullets, hit rings and bursts were all 400 units off, and one with every grenade, smoke and fire on the main floor.
- 2026-12-23, fixed: a grenade leaves from where its thrower is drawn, also when they are between two floors, glides from there, and is on the floor it goes off on by then; a dropped bomb falls from the feet of who had it (it was given the height it lands at from the start); a grenade that passes low over another floor and comes back within a second stays on its own (9 flights on Train and the old Lake went there and back). None of the 269 throws is away from its hand now, by the evaluator's own script. The suite checks the place of everything it counted (`lib/threePlaces.ts`), the throws, flights, smokes, fires, bursts and bombs on three maps with floors, the outlines' floor, and Pool Day's missing button. 24 more pages broken on purpose and the page of round 2, each seen.
- 2026-12-23, Marco, while the suite ran: a black gap under Nuke's silo. A wall went down to the ground beside it but never more than 220 units, and the silo's roof is 370 over the yard, so it floated. 45 of the 70 maps had a place like it (Mission, Assault, Museum, Rialto). A wall now goes down to the ground however deep, with a check of the silo's foot on the screen.
- 2026-12-23, Evaluate, round 3: pass, on all eleven criteria ([report](../evaluations/IX-102-06-r3.md)); the whole default suite 749 passed, 6 skipped. Three things it saw outside the contract went to the backlog: high ground at a map's outer edge still floats over nothing, seen from outside (IX-112), small holes where a slope meets a wall (IX-113), a smoke whose grenade fell off the map drawn on the ledge, in 2D too (IX-114).
- 2026-12-23, Release. Merged into `main` at Marco's word of the day ("if it passes, commit, push, raise the PR and merge it"). PR #221, deployed by Jenkins #31 in about two minutes, a quick deploy that replaced the UI alone and kept the database (1,436 matches). Checked on the live site on the PC: it serves the script the evaluator tested; Nuke's round 6 opened in 3D from its address, the silo on the yard, to 2D and back, turned by a drag; an Inferno game in 3D; the Dem files and Stats pages.
- 2026-12-24, Test and Review. Marco went through the checklist on the live site, with iteration 16's: "all the checks are passing". IX-102 accepted, with IX-109. Iteration 15 closed.
