# Iteration 23: the floors of Museum, and of twelve maps like it

**Status:** Written, reviewed and evaluated (round 2 passed on 2026-12-26), live since 2026-12-26 at Marco's word (PR #228); closes after his checklist · **Started:** 2026-12-25

## Goal

On every map where our players use several storeys and the radar is one picture, you choose the floor to watch, in 2D and in 3D, as on Lake and Bank.

## Scope

| ID | Type | Title |
|---|---|---|
| IX-139 | Spike | Which maps have real storeys, counted on our games ([research](../research/IX-139-maps-with-storeys.md), done) |
| IX-138 | Story | The floors of Museum, Safehouse, Assault, Agency, Westwood, Minecraft, Codewise and Overpass, and since the same evening of Dizzy, Rialto, Rush, St. Marc and Highland |

Not in scope: Mission (nobody ever stood over other ground there, only roofs); maps whose radar has its own floors already.

## Decisions

Taken by Marco on 2026-12-25, on a mock-up with players from real moments of our games:

1. **The six maps proposed:** Museum, Safehouse, Assault, Agency, Westwood, Minecraft.
2. **Codewise too,** which Claude had left to him, proposing it as the last one.
3. **Overpass too,** which Claude had proposed to leave out (9% of the positions have other ground over or under them, and Valve's radar tints the two levels).

4. **Dizzy too** ("also ar_dizzy is on multipe floors"), and every other CS2 map of the live site that has floors ("check how many of theses have floors so you can update them"): Rialto, Rush, St. Marc and Highland, by the [sweep](../research/IX-139-maps-with-storeys.md#every-map-on-the-live-site).

Proposed by Claude, in the plan he approved:

5. **The floors:** Museum 0 and 1 (the station and the rest of the map are part of 0), Safehouse 0 and 1, Assault 0, 1 and 2 (the roof), Agency 0 and 1, Westwood 0 and 1, Minecraft −1 and 0, Codewise −1, 0 and 1 (the roof), since 2026-12-26 −3 to 1 (IX-144), Overpass −1 and 0; of the later ones Dizzy, Rialto, Rush and St. Marc 0 and 1, Highland −1, 0 and 1. Their heights and walls are in the [research](../research/IX-139-maps-with-storeys.md#findings).
6. **How they are drawn:** Museum as Lake's house, Safehouse as Bank. The others by one new rule: a storey keeps the radar's picture where the radar shows it, and is drawn from the mesh only where the radar shows another one.
7. **The page's code should not change.** If it must, Marco is told first. It did in one place, the faint players of floor −1 in 3D, with his yes.

## Acceptance criteria

1. On each of the thirteen maps every floor of decision 5 can be chosen, in 2D and in 3D, and the replay opens on floor 0.
2. At moments the demos name, each living player on the floor shown is a full dot, and hollow with the right arrow when above or below it; no mark flickers on the stairs.
3. In 3D the open floor is the one chosen, on the real map too, and Follow opens the floor of the selected player.
4. Every other map's pictures, `radars.json` entries and flat view are as before, byte for byte.
5. The suite checks 1 to 3 on Museum, Safehouse and Westwood, each check seen failing once; the whole default suite passes.

## Tasks

| # | Task | Done when | Evaluator |
|---|---|---|---|
| 01 | The tool (`tools/lib/maps.ts`, `tools/radars/draw-floors.ts`, and `extract-radars.ts` for an official map): the entries of Museum and Safehouse, the new rule with whole-map floors, a storey the radar does not show, the other entries, Codewise last | The tools' tests pass, with new ones for the rule; Lake's and Bank's pictures drawn again are the same byte for byte | In 04 |
| 02 | The pictures and `radars.json`, compared with the mock-up; Codewise's heights fitted; the thirteen maps looked at in 2D and 3D in Marco's Chrome | Criteria 1, 2 and 4 by a script over a game of each map | In 04 |
| 03 | The suite: a Museum, a Safehouse and a Westwood game added to its named demos; code review | Criterion 5 | In 04 |
| 04 | End to end on the local stack | Criteria 1 to 5 | Yes |
| 05 | Docs: `CLAUDE.md`, the radar tool's README; the release, with Marco's go-ahead | The live site shows Museum's gallery | No |

The release changes the UI's files alone, so the deploy should be a quick one, the database kept. Where 60 frames a second or the look of the real maps are judged, the PC needs a graphics card.

## Marco's checklist

- [ ] Museum: the ground floor and the gallery, in 2D and in 3D with Follow.
- [ ] Safehouse: upstairs with the verandas and the garage's roof.
- [ ] Assault: the roof as floor 2, the road bridge on floor 1.
- [ ] Westwood: inside the houses on floor 0.
- [ ] Codewise and Overpass: are the floors a help, or in the way?
- [ ] Dizzy's passages, Rialto's and Rush's rooms under the roofs, St. Marc's upstairs, Highland's temple.

## Log

- 2026-12-25, Research. Started at Marco's word, on his second PC, a virtual machine without a graphics card. The first version of the plan was made from the radars and the meshes alone; nine demos then corrected it: Assault's roof is used, Mission has no storey anybody uses, and Codewise, first put down to a false sheet of the mesh, is a real tower.
- 2026-12-25, Plan. Approved by Marco ("I approve the plan, add codewise and include overpass"). The work goes on on the PC with the graphics card.
- 2026-12-25, Code, task 01. `DRAWN_FLOORS` takes maps without walls and the game's own maps, and says how each is drawn: whole inside its walls, as before, or beside what the radar shows (`radarShowsHighest`, with `notOnRadar` for a storey it leaves out and `radarShows` for a place where it shows another one). `extract-radars.ts` keeps the drawn floors of an official map too, and lets the game's own win should Valve draw some. Lake's and Bank's pictures are the same byte for byte.
- 2026-12-25, Code, task 02. Five maps more at Marco's word. Codewise's floors corrected and nearly black ground lifted a little, both found by looking at the maps in 3D and by counting the page's marks over a whole game of each map ([research](../research/IX-139-maps-with-storeys.md#corrections-found-in-3d-on-the-pc-with-the-graphics-card)).
- 2026-12-25, task 02 measured on the local stack, by temporary copies of the suite's own floor checks over a game of each of the thirteen maps: the marks on every floor and no flicker on the stairs pass on all thirteen, and so does the open floor of the real map with Follow. In the 3D view of a phone ten pass; the other three are the check's or a borderline moment: nobody on Rialto's roofs at the moments it picked; a death on a Westwood roof where the mesh has a hole (the page has it on the right floor); a player on a ledge between two storeys of Codewise. By `check-radars.ts`, on nine of the maps 95.2 to 100% of the positions are on the drawn ground of their own floor. 26 new pictures; no picture and no entry of another map has changed. Shown to Marco in his Chrome before the suite and the evaluator: "all good so far".
- 2026-12-25, Code, the page's one change, at Marco's word ("yes go ahead"): in 3D with a floor under the main one open, whoever is beside the building the floors are of is drawn in full, as in plain sight, and no longer faintly (Overpass, Highland, and Lake's boathouse, live so since iteration 18). `Levels.markOf` says where anything is against the open floor, for players, grenades and the bomb alike.
- 2026-12-25, Code, task 03. The suite plays Museum, Safehouse and Westwood: the marks on every floor, each floor's own picture by heights measured on our games, no flicker on the stairs (not Safehouse: nobody makes such a short change inside the house in that game), the men in the 3D view (Museum, Westwood) and the open floor of the real map with Follow; and Lake with its boathouse open. Each check was seen failing on a page broken for it: limits at other heights, one picture for every floor, the ground in another colour, marks that flicker, a Follow that does not follow, nobody faint, the rule of before, and floors that are not pulled apart.
- 2026-12-25, Code, task 03, the code review: four findings, all real, all put right. With floor −1 open the smokes and fires beside the building were still faint (`Levels.isOver` now decides for them too); who is killed within half a second of coming to another floor was faint there, brought in by the change of the same day; the suite's check of Rush's radar did not know that its main floor's picture is ours; and `check-radars.ts --picture` wrote pictures without positions for the eight maps with storeys all over them. The whole suite in visible windows: 828 passed, 30 failed, 25 of them bound to the window's size or to pictures, or too slow in visible windows; Rush (above) and Assault's plain sides, whose number was from when the map had one floor, each on the PC and on the phone; and one part of Vertigo's real map that came as a 500, put down as IX-142. After the fixes, on the page built again and hidden: 859 passed, 32 skipped, none failed. A new check, the smokes and fires beside Lake's house and in it, was seen failing on two broken pages.
- 2026-12-26, Evaluate, task 04, round 1: failed on criteria 2 and 5, the others passed ([report](../evaluations/IX-138-04-r1.md)). Criterion 2: 27 of 21,579 dots were full on a floor their player was not on, one of them for 20 seconds, where the two pictures even out in a square the page compares them by. Put right in the tool, not in the page: such squares are kept apart ([research](../research/IX-139-maps-with-storeys.md#corrections-found-in-3d-on-the-pc-with-the-graphics-card)), counted over whole games from 2,039 down to 194 of some 335,000, none of them longer than half a second. Criterion 5: no check chose a floor by its button in the 3D view of the three maps, so there is one now, seen failing with dead buttons, with the main floor always drawn and with the upper one always drawn; and Westwood's 20 seconds are a moment of the suite, seen failing on the pictures of before. The check of the marks on every floor, which had no failing run of its own on the three maps, was seen failing by the evaluator.
- 2026-12-26, the whole suite again, hidden, on the page and the pictures of the release: 862 passed, 35 skipped, none failed, in 27 minutes. Jest: 479 passed; the tools' tests: 41 passed.
- 2026-12-26, Evaluate, task 04, round 2: passed on all five criteria ([report](../evaluations/IX-138-04-r2.md)): 44,383 dots on the PC and 12,981 on the phone with none left unexplained, and 540 pairs of canvases of 15 replays of other maps without a pixel of difference. What it noted outside the criteria is in IX-143, and what the [research](../research/IX-139-maps-with-storeys.md) said wrongly of Codewise's sheet is corrected.
- 2026-12-26, Release, at Marco's word of the night ("if everything passes, commit, push, raise the PR and merge it"): PR #228, merged as `bdee2e33`, deployed by Jenkins #38 in about two and a half minutes (quick, the database kept, 1,436 matches before and after). Checked on the live site: all 116 files of the radars are the merged ones, and Museum's gallery and Assault's roof in 3D on the real map, Safehouse's upper floor and Westwood's floor 0 in 2D open as they should.
- 2026-12-26, Test. Marco, on the live site: on Codewise a player runs, right after the freeze time, to a floor lower than −1; "a 4 floors map, or 5", and a tower on the roof higher than the roof. Counted and looked at in 3D with four and with five ([research](../research/IX-139-maps-with-storeys.md#corrections-found-in-3d-on-the-pc-with-the-graphics-card)): five, since with four the rooms with the northern bomb site still hide whoever is in the passage under them. The tower stands over nothing of the roof's, so it stays on the roof's floor, drawn up to its top now (IX-144). By the evaluator's own scripts on the page built again: 3,275 dots on five floors with none left unexplained, no flicker, the five buttons inside the map and clear of each other on four sizes of phone. "Looks good now" (Marco). The whole suite: 860 passed, 2 failed, both of them waits too short for what they wait for (a map made for an arriving demo right after dem-manager's start; a 3D check on a PC in use), given the time they need. Live the same evening: PR #229, merged as `2e278448`, Jenkins #39 (quick, 1,436 matches before and after); on the live site all 118 files of the radars are the merged ones, and with that player followed the 3D view opens −2 in the passage and −3 in the tunnel.
