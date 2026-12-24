# Iteration 4: milestone 2, second half, the grenades, smokes, fires, flashes and the bomb

**Status:** Closed · **Closed:** 2026-12-24 · **Started:** 2026-12-15 (plan approved by Marco the same day) · **Accepted:** 2026-12-15 on the local stack · **Merged into `main`:** 2026-12-15 (PR #205); deployed the same night

## Goal

On the map of iterations 2 and 3: every grenade's flight from the throw to where it lands; the smokes as clouds as realistic as the data allows, for as long as they last; the fires of molotovs and incendiaries as the areas that really burned; the flashes and HE explosions, with who was blinded; the bomb, from its carrier to a drop, the plant, the defuse or the explosion. Merged into `main` once Marco accepts it (process.md).

## Scope

| ID | Type | Title |
|---|---|---|
| IX-011 | Story | The grenades: flight, smokes, fires, flashes, HE explosions |
| IX-012 | Story | The bomb: carrier, drop, plant, defuse, explosion |
| IX-036 | Spike | The real shape of fires, through demoinfocs-golang (done) |
| IX-037 | Spike | Realistic smokes over the maps' navigation meshes (done) |

## Decisions already taken by Marco

- **Every extra read of the demo the layers need is fine** (2026-12-15): the grenade flights (`parseGrenades`), the dropped bomb's exact spot (`parseWeapons`), the bomb carrier from each frame's inventory.
- **Smokes and fires as realistic as possible** (2026-12-15), rather than plain circles.

## Decisions

Agreed with Marco on 2026-12-15: 1 as proposed (the floor fill), 2 as proposed (no Go program), 3: Claude drafts the issue, Marco posts it if he likes it ([draft](../upstream/demoparser2-inferno-and-smoke-shapes.md)).


1. **Smokes and fires spread over each map's walkable floor** ([ADR-005](../decisions/ADR-005-smokes-fires-on-nav-mesh.md), proposed; pictures in `C:\Users\marco\AppData\Local\Temp\claude\s\527174921483\scratchpad\ix037\pics\02-smokes-typical-places.png` and `03-fires.png`):
   - The game's navigation mesh of each map (the floor bots walk on) is extracted like the radars and shipped beside them.
   - The viewer spreads each smoke over that floor from where it landed, by walking distance, until it covers the area of a CS:GO smoke (144 units of radius), at most 250 units away: it fills a corridor, stops at walls and doors, stays on its floor.
   - It grows over about a second, stays 18.5 s, fades until it ends (22 s, or the round's end); an HE going off inside opens a hole for about 3 s.
   - Fires spread the same way, sized by type (a molotov reaches 150 units, an incendiary 110), from start to end (7 s or 5.5 s, sooner when a smoke puts them out).
   - Without a mesh (maps not installed on this PC, de_rooftop among them) or without floor under the burst: a circle.
   - The sizes are in one constants file, to tune by eye.
2. **No Go program for the real fire cells now** (IX-036): its library cannot read any game since the December 2026 patch. If one day a parser reads them, they come in without a format break.
3. **Ask demoparser2's author for the fire cells and the smoke voxels?** An issue on its GitHub would give the real shapes inside the reads we already do. Posting it is public: Claude drafts it, Marco posts it, or tells Claude to.

## Acceptance criteria

**IX-011, the grenades:**

1. Every grenade (HE, flash, smoke, molotov, incendiary, decoy) shows its flight from the throw to where it lands or bursts: a small marker of its type moving along its real path, with a short trail.
2. A smoke shows as a grey cloud over the floor around where it landed, not crossing walls, from its burst to its end, growing at the start and fading at the end; an HE going off inside it opens a short hole. On a map without a navigation mesh, a round cloud.
3. A molotov or incendiary shows as a burning area over the floor where it burst, sized by its type, from its start to its end (sooner when a smoke puts it out).
4. An HE grenade shows a short burst where it went off; a flash shows a short burst, and every player it blinded is marked for as long as they were blind.
5. Everything appears at the right moment at any speed, while dragging the timeline and after jumping to a round, never from another round; playback stays smooth at 8x in the busiest round of the largest demo, on the PC and on the phone.

**IX-012, the bomb:**

1. The player carrying the bomb is marked at every moment.
2. A dropped bomb lies where it really landed (moving there from the dropper in its first second) until someone picks it up.
3. A plant shows on the planter as progress over its 3 s; a plant started and stopped is visible as stopped; once planted, the bomb lies at its spot with the time left until it explodes.
4. A defuse shows on the defuser as progress over 5 s with a kit, 10 s without; a stopped defuse is visible; a defused bomb and an explosion are shown.
5. Nothing of the bomb from another round.

## Tasks

In pick-up order. Each has a `Done when` list the evaluator grades; the last column says whether the evaluator runs on it. From iteration 3's retrospective: the draw loop and the canvas sizing are already robust; robustness requirements name the inputs they cover; fractional pixel ratios are measured with Chromium's `--force-device-scale-factor`.

| # | Task | Evaluator |
|---|---|---|
| 01 | Replay builder: grenades, blinds and the bomb (parser) | Yes: against the demos' events and entities, eight demos, time and size |
| 02 | Navigation meshes (tool and files) | No: checked through the page in 04 and 06 |
| 03 | The page reads the new layers (React) | Checked with 06 |
| 04 | Grenade flights, HE bursts, flashes and the blinded (IX-011) | Checked with 06 |
| 05 | Smokes and fires over the floor (IX-011) | Checked with 06 |
| 06 | The bomb (IX-012) | Yes: both stories end to end, PC and phone |
| 07 | Docs | No: docs only |
| 08 | Code review and Marco's checklist; merge after his acceptance | No |

### 01 · Replay builder: grenades, blinds and the bomb (parser)

**Scope.** In `parsers/DemoParserCS2`, new fields of format version 2 (a page that does not know them ignores them; `FORMAT.md`, `format.ts` and the viewer's `replayInterfaces.ts` change together):

- **Reads added** ([IX-034](../research/IX-034-map-events.md) sections 4 to 9): `parseGrenades(path, ["m_bIsIncGrenade"], false)` (never without the `false`); `parseWeapons(path, null, <each drop tick + 64>)` for where a dropped bomb landed; `inventory_as_ids` in the frame read for the carrier; the events read gets the grenade, flash, smoke, fire, decoy and bomb events.
- **`grenades`:** type (HE, flash, smoke, molotov, incendiary, decoy), thrower, throw tick, detonation tick, effect end tick (a smoke's `smokegrenade_expired`, a fire's `inferno_expire`; null for the round's end), the burst point (x, y, z), and the path as points every 4 ticks plus the last, cut at the detonation. Molotov or incendiary from `m_bIsIncGrenade`. The October 2023 patch's generic HE and flash class resolved by its detonation event.
- **`blinds`:** tick, player, thrower, duration.
- **`bomb`:** the carrier per frame (a per-frame array on each player, or one array of player indexes: chosen in `FORMAT.md`), and the events: pickup, drop (with the landing spot from `parseWeapons`, or the dropper's position when not found), plant start, plant, defuse start (kit or not), defuse, explosion, each with tick, player, position, and the site letter (from the planter's `last_place_name`); a start without its end is an abort.
- **Tests** for the new rules on made-up inputs: the path cut at the detonation, a smoke ended by the round, the class resolution, the carrier, the aborts, the drop spot fallback.

**Done when.**
- On the eight local demos it writes the new layers with no error, each file under 1 MB, the largest demo built in under 8 s from the command line as dem-manager runs it.
- The grenades match the demo's detonation events one to one (type, thrower, tick, burst point), their paths start at the throw and end at the burst, and the effect ends match the expiry events or the round's end.
- The blinds match `player_blind`; the bomb events match the demo's bomb events, the carrier matches the inventory on every frame, a dropped bomb lies within 50 units of where `parseWeapons` finds it.
- The existing layers are unchanged (frames, rounds, shots, hits, kills equal to before on the eight demos); the tests pass; `tsc` passes; the stats parser's output is unchanged.

### 02 · Navigation meshes (tool and files)

**Scope.** `tools/navmesh/extract-navmesh.js` and its README (from IX-037's prototype and section 7): reads `maps/<map>.nav` from the official map packages and the Workshop items on this PC with Source 2 Viewer's command-line tool, writes `services/IxigoUi/src/reactapp/public/navmeshes/<map>.json.gz` (the areas as polygons with heights and their connections, in the shape the viewer loads) and an index. Every map with a mesh on this PC, the ones in our demos first (de_inferno, de_mirage, de_cbble, de_lake). `/navmeshes/` in the UI static folder's `.gitignore`. An addendum to ADR-002 is not needed: ADR-005 covers it.

**Done when.**
- One command extracts every mesh available on this PC; the files open in the viewer's format.
- Drawn on their radars, the meshes of de_inferno, de_mirage, de_cbble and de_lake lie on the floor (checked on a picture, and 96% or more of a demo's player positions on or within 16 units of the mesh, de_lake excepted for players in the water).
- The README says how to add a map and what to do for a map without a mesh.

### 03 · The page reads the new layers (React)

**Scope.** Types in `replayInterfaces.ts` (`readReplay` treats a missing layer as empty, as before); `ReplayIndex` answers: the grenades in flight at a tick and their position, the smokes and fires active at a tick, the blinded players and how long left, the bomb's state at a tick (carried by whom, dropped where, being planted or defused and how far, planted and time left, defused or exploded). Jest tests for each, on made-up replays, including round boundaries.

**Done when.** Checked with 06: the queries behave as the stories say at every moment; Jest passes.

### 04 · Grenade flights, HE bursts, flashes and the blinded (IX-011)

**Scope.** Under the players: each grenade in flight as a small marker of its type (colour or icon from `weapons.json`) at its interpolated position with a short fading trail; at its burst, an HE shows a short expanding ring, a flash a short white burst; a blinded player gets a white halo that fades over the blind's duration; a decoy a small marker while it plays.

**Done when.** Checked with 06: flights follow the demo's paths (a marker within a few px of the path at ten or more moments), bursts at the detonation's tick and spot, halos for exactly the blinded players and their durations.

### 05 · Smokes and fires over the floor (IX-011)

**Scope.** As [ADR-005](../decisions/ADR-005-smokes-fires-on-nav-mesh.md) decides: load the mesh of the replay's map (`public/navmeshes/<map>.json.gz`, decompressed in the browser like the replay), spread each smoke and fire once when it first shows (IX-037's rules, fires sized by type with IX-036's reaches), cache the shapes, draw them as a soft grey cloud or a burning area with the growth, the fade and the HE hole; the circle without a mesh, without floor under the burst, or when the mesh file is missing, not gzip, not JSON or lacks its areas. Sizes in one constants file.

**Done when.** Checked with 06: on de_inferno and de_mirage, smokes and fires are drawn over the floor and never on the far side of a wall from their burst point (checked against the mesh), from their burst to their end; the growth, fade and hole follow the rules; on a map without a mesh, and with each broken mesh file listed above, circles and no error; the first draw of a smoke costs under 20 ms on the PC.

### 06 · The bomb (IX-012)

**Scope.** The carrier: a small C4 mark by the dot; a dropped bomb: the C4 icon moving from the dropper to its spot in the first second, then lying there until picked up; a plant: a progress arc on the planter over 3 s, cut where a plant stops; the planted bomb: the C4 icon at its spot with a ring that empties over the 40 s; a defuse: a progress arc on the defuser over 5 or 10 s, cut where it stops; a defused bomb shown as defused; an explosion: a large burst.

**Done when.**
- At ten or more moments, the carrier mark and the bomb's place match the demo; a dropped bomb within a few px of its spot.
- Plants and defuses show their progress at the right speed (kit or not), stops are visible, the countdown matches the time left, the defused and exploded states show.
- Both stories' acceptance criteria pass end to end in Chrome on the PC and at 390 by 844 (and at a fractional pixel ratio through `--force-device-scale-factor`), and iterations 2 and 3's criteria still pass; 8x stays at 50 frames a second or more in the busiest round of the largest demo.

### 07 · Docs

**Scope.** The root `CLAUDE.md` (the new layers and reads; the meshes; a new recurring change: extract the mesh when a map is added to the picker), `docs/roadmap.md`, the tracking files.

**Done when.** A fresh session can find from `CLAUDE.md` what the replay holds now and how to add a map's mesh.

### 08 · Code review and Marco's checklist

A fresh agent reviews the change, reading only; then Marco's checklist (below, completed before the Test phase); then, once he accepts, the pull request into `main` (process.md).

**Review findings (2026-12-15, an agent that only read the code and ran scratch checks on the demos; most severe first) and what became of them:**

| # | Finding | What became of it |
|---|---|---|
| 1 | A plant or defuse stopped short was found only from the frames (a planter's C4 leaving the hand, a defuser moving away), so a planter flung away still holding the C4 was drawn planting, and a tap on defuse standing still would run to the end | Fixed in the builder: `is_defusing` read with the frames, and an optional `stopTick` on each `plant_start` and `defuse_start` that stops short (the defuser no longer defusing, the planter no longer holding the C4 or moved more than 16 units, or dead); the viewer uses it, and on older replays also treats a planter who moves as stopped. Checked on the eight demos: every unfinished plant and defuse shows stopped where the demo says, no completed one shows stopped. The review's two defuse examples were a misreading: the defuser let go and pressed again a few ticks later, and the second defuse finished |
| 2 | A broken mesh file with an area spanning the map would freeze the draw loop (1.3 s for one smoke) | Fixed: the spread cuts only the part of an area within its reach into cells, and a mesh with an area wider than 4096 units is refused (circles); the widest area of the shipped meshes spans 775 |
| 3 | Lists built by copying on every append in `grenades.ts` (124 ms instead of 4 on the largest demo) | Fixed |
| 4 | A helper in `drawGrenades.ts` recomputed the projection's `pixelsPerUnit` | Removed |
| 5 | A smoke's picture painted again on almost every frame while it grows or fades (unconfirmed cost) | Painted in at most 48 steps while it grows or fades |
| 6 | A comment in `format.ts` disagreed with FORMAT.md on when a bomb event has no player | Aligned |

## Test checklist (Marco, in the browser)

A first draft. On the local stack before the merge (`.\local-stack.ps1 up` in `docker\local`, then `http://localhost:8086/ixigoui/demfiles`), then on the live site.

1. **Grenades in flight:** do they fly where they were thrown and land where you remember?
2. **Smokes:** do they look like the smokes of the game, in corridors, doorways and open sites? Too big, too small, too long in corridors?
3. **Fires:** right size, right place, end when a smoke puts them out?
4. **Flashes and HE:** the burst and who was blinded.
5. **The bomb:** carrier, drops, plants and defuses (stopped ones too), the countdown, the explosion.
6. **On your iPhone.**
7. **What you would like different.**

## Retrospective

- **Worked:** the two spikes before the plan, each answering with measurements and pictures (the fire cells a Go parser cannot read on new demos, the smokes spread over the navigation mesh); the meshes and the spread given to an agent while the builder was written; the code review beside the end to end evaluation, which found the same weak spot (plants and defuses stopped short) from two sides; the robustness lessons of iteration 3 applied from the start (the draw loop, the canvas sizing, broken files named one by one), so the page's evaluation needed two rounds instead of three.
- **Cost more than it should:** two rules were guessed instead of read from the demos: the dropped bomb's spot 64 ticks after the drop (still falling, or already picked up) and the bomb's 40 s timer (41 s from `bomb_planted` in every game measured). Next time: before writing a rule with a number in it, measure the number on the demos (the share `X:\` now has every game).
- **Housekeeping:** the replays are rebuilt at every dem-manager start, so the evaluator always saw replays of the current builder; the local stack was rebuilt only between evaluation rounds, never under a running evaluator.
- **Next:** iteration 5, every map's radar (IX-041), moved up by Marco: the replays will show their real map instead of the walked area on Mirage, Cobblestone, Lake and the others.

## Research

- [IX-034](../research/IX-034-map-events.md) (iteration 3): what demoparser2 gives for the grenades, smokes, fires, flashes and the bomb, and what each costs.
- [IX-036](../research/IX-036-fire-cells.md): the fires' burning cells through demoinfocs-golang.
- [IX-037](../research/IX-037-nav-mesh-smokes.md): the navigation meshes as the walkable floor, and a smoke that spreads over it.

## Phase log

- 2026-12-15, Research. Iteration 3 closed (Marco: "all looks good", on the live site). Marco: do every extra read of the demo that is needed, and asked whether smokes and fires can look realistic. A web check: no parser decodes CS2's smoke voxels; demoinfocs-golang (Go) tracks the fires' burning cells and gives their outline for 2D maps. Two spikes given to agents at the same time: IX-036 (fire cells) and IX-037 (navigation meshes and the smoke fill).
- 2026-12-15, Research done. [IX-036](../research/IX-036-fire-cells.md): demoinfocs-golang v4.5.1 gives the fires' exact cells (at most 16, a molotov reaching 150 units and an incendiary 110, every burned player within 72 units of a cell) on demos up to November 2025, but fails on every demo since the December 2026 patch, and no release postdates it: no Go program now. [IX-037](../research/IX-037-nav-mesh-smokes.md): every official map and 21 of 22 Workshop maps here ship a navigation mesh (version 36, read by a small Node reader); smokes spread over it by walking distance fill corridors and stop at walls (65 smokes, median reach 166 units, about 5 ms each); fires the same, holding 30 of 32 burns against 24 for a circle.
- 2026-12-15, Plan. The plan above and [ADR-005](../decisions/ADR-005-smokes-fires-on-nav-mesh.md) (proposed) written for Marco's approval. No application code before it.
- 2026-12-15, Plan approved by Marco, with his three answers asked one by one: smokes and fires over the floor (ADR-005 accepted), no Go program for the fire cells, an upstream issue drafted by Claude for him to post. Task 02 (the meshes) given to an agent; Claude on task 01 (the builder).
- 2026-12-15, Code. **Task 01 code done:** `replay/grenades.ts` (projectiles from `parseGrenades(path, ["m_bIsIncGrenade"], false)` grouped by entity, split where an id is reused, matched to their burst and end events by entity id, a fire to the `inferno_startburn` just after its bottle's last row, the October 2023 generic class resolved by its burst event, the path one point every 4 ticks from the throw to the burst), `replay/bomb.ts` (the events with player, site letter and kit; a drop's landing spot from `parseWeapons` 64 ticks later by the bomb's entity; the carrier per frame from `inventory_as_ids`, taken from each frame's newest rows), the blinds in `events.ts`, `FORMAT.md` sections Grenades, Blinds, Bomb events. 37 builder tests. On the eight demos: every burst matches its event (he, flash, smoke, fire, decoy counts equal), every path ends at its burst, the blinds and bomb events equal the demo's, the carrier equal to the inventory read row by row on every frame, the earlier layers unchanged; the largest demo builds in 4.5 s from the command line, files 19 to 283 KB. Two drops have no dropper in the demo (bombs at a round's start in the T spawn): their landing spot is right and `fromX` is null. Evaluator round 1 running. Marco's wishes of the same day went to the backlog (IX-038 to IX-040), and he made the share `X:\` with every demo available, read-only.
- 2026-12-15, Code. **Task 03 code done and tasks 04 and 06 drawn:** the viewer's types and `readReplay` defaults; `playback/grenadeMoment.ts` (grenades in the air with their trail, HE and flash bursts, smokes, fires and decoys at work until their end or the round's, the blinded and how long left, nothing from before the round's start); `playback/bombState.ts` (the carrier, a dropped bomb falling to its spot in a second, a plant or defuse under way or stopped short, a planter who stops holding the C4 or a defuser who moves away or dies, the planted bomb's 40 s timer, defused, exploded); `canvas/drawGrenades.ts`, `canvas/drawBomb.ts`, and `canvas/drawEffects.ts` with circles until task 05 puts smokes and fires over the floor. 68 Jest tests, `tsc` clean.
- 2026-12-15, Code. **Task 01 evaluated:** round 1 [FAIL](../evaluations/IX-011-01-r1.md) on the drops alone: the landing was read 64 ticks after the drop, when a bomb thrown far is still falling, and a bomb picked up sooner fell back to the dropper's feet (6 of 72 drops more than 50 units off). Fixed: `parseWeapons` read every 16 ticks from 16 to 192 ticks after each drop, never at or after the next pickup, the latest read that finds the bomb's own entity wins. The evaluator's notes outside the contract fixed too: an end event counts only within 25 s of a smoke's burst, 10 s of a fire's, 20 s of a decoy's (a later grenade can reuse the entity id); two fires starting together go to their own throwers' bottles; FORMAT.md says what was missing (the October 2023 generic projectile that never went off, a flash's last point, pickups without a player). Round 2 [PASS](../evaluations/IX-011-01-r2.md): 69 of 72 drops within 1 unit of where the bomb rested, the other three in a demo's last second; everything else unchanged. Its one new note (another round's bomb could stand in for the dropped one) fixed after it: a drop takes only its own entity when the event names it, same output on the eight demos.
- 2026-12-15, Code. **Task 02 done** by the agent: `tools/navmesh/extract-navmesh.js` and its README, 42 meshes (22 official, 20 Workshop, 2.3 MB) and `navmeshes.json`, `/navmeshes/` in the UI static folder's `.gitignore`, and `src/contents/replay/floor/` (`navMesh.ts`, `spread.ts`, `floorConstants.ts`, tests). Player positions on or within 16 units of the mesh: Inferno 96.4% and 96.3%, Mirage 97.9%, Cobblestone 96.1%; Lake 93.5%, 96.6% without jumps (no position is in the water: the rest are on a house's spiral stairs and against the north building, where the game's own mesh is loose). The spread equals IX-037's prototype on all 122 smokes and fires of five demos; 1.4 ms median, 3.6 ms at most once warm.
- 2026-12-15, Code. **Task 05 done:** `floor/useNavMesh.ts` loads the map's mesh with the replay (the index first, a file that is missing, not gzip, not JSON or not a mesh gives circles); `canvas/floorShapes.ts` works out each smoke's and fire's shape once (over the floor, or a disc of the same cells without a mesh or without floor under the burst) and finds the HE grenades that open a hole in a smoke; `canvas/drawEffects.ts` paints each shape into a small canvas, one pixel per 8-unit floor cell with its margin, a light grey grain for smokes, yellow to deep orange for fires, painted again only while it grows or fades, drawn scaled and smoothed, the hole cut on a copy, the canvases let go when they leave the screen. A smoke or fire without an end event lasts until the round's end but never past its usual length (22 s, 7 s, 5.5 s, 15 s for a decoy). 91 Jest tests. **Task 07 done:** `CLAUDE.md` (the new layers and reads, the meshes, a new recurring change), `docs/roadmap.md`. Checked in Chrome on the local stack: Inferno of 2025-11-03 with fires filling corridors and stopping at walls, a smoke along a corridor, the defuse with a kit; Rooftop (no mesh) with discs; Cobblestone (mesh, no radar) with fires over the floor; 60 frames a second at 8x through the busiest stretch of round 4; no console error. Code review (task 08) given to a fresh agent; the end to end evaluation (task 06) next.
- 2026-12-15, Code. **Code review (task 08)** done, findings and fixes in the table under task 08: the stops of plants and defuses now come from the demo (`is_defusing`, the planter's C4 and movement) as an optional `stopTick` on `plant_start` and `defuse_start`; a mesh with a huge area can no longer freeze the page. **End to end evaluation (task 06), round 1 [FAIL](../evaluations/IX-011-06-r1.md):** the grenades story passed everywhere (flights within 2 px of the projectiles, bursts and halos exact, smokes and fires never across a wall against the evaluator's own walk over the mesh, growth, fade and holes, discs without a mesh and with 14 kinds of broken mesh answers, the first draw of a smoke at most 13.5 ms, 60 frames a second at 8x on the PC and the phone size); the bomb failed on the stops (already fixed by the review's `stopTick`) and on the countdown: the bomb goes off 41 s after `bomb_planted`, not 40 (five explosions in four games of 2024 to 2026, all 41.000 s), now 41. Its notes outside the contract fixed too: an HE opens a hole in every smoke whose drawn cloud it touches, the mesh requests give up after 10 s (the page no longer waits forever), the shapes are worked out in the background after the replay opens (a throttled phone paid up to 50 ms for a first draw). Local images rebuilt; round 2 running.
- 2026-12-15, Code done. **End to end evaluation, round 2 [PASS](../evaluations/IX-011-06-r2.md):** every defuse that stops short shows stopped 0 to 6 ticks after the demo's `is_defusing`, every plant 2 to 4 ticks after the planter moves, switches weapon or dies; the ring matches the time left to the explosion to the hundredth; an HE clears both overlapping smokes; a mesh request that never answers gives up after 10 s; everything else as in round 1, iterations 2 and 3 included, 60 frames a second at 8x on the PC and at phone size. Its notes for Marco: one plant (2025-11-03 Inferno, tick 652742) shows stopped 25 ticks (0.4 s) after the planter let go of the key, because the demos of 2026 have no buttons and movement is the only sign; on a phone emulated four times slower, 8x stays at 55 frames a second with some longer frames, and a smoke's first draw before the background has worked it out costs up to 92 ms. Phase: Test, Marco tries it on the local stack with the checklist below.
- 2026-12-15, Test. Marco tried it on the local stack: "Everything looks good". IX-011 and IX-012 accepted, with IX-036 and IX-037. Retrospective above. He asked to commit, push, open the pull request and merge it.
- 2026-12-15, Release. Pull request #205 opened and merged into `main` with the required review bypassed, as Marco asked (merge commit a66c44fc, 22:56 UTC). Jenkins build #14 deployed it in 27 minutes, SUCCESS (23:24 UTC).
- 2026-12-16, Release. Checked in Chrome on the live site: `navmeshes.json` lists the 42 meshes and they arrive as gzip; the replays of 2026-12-14 are built by the new builder (format 2 with the grenades, the blinds, the bomb's carrier and its events, a `stopTick` on both plants of Dust2 that stopped short); Dust2 draws a fire spreading over the floor and a smoke cut by a wall, with no console error. Left: item 6 of the checklist, Marco on his iPhone; the iteration closes with it.
- 2026-12-24, Test and Review. Marco: "close 4,7 and 14, all good", the check on the iPhone with it. Iteration 4 closed.
