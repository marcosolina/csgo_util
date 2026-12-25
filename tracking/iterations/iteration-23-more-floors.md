# Iteration 23: the floors of Museum, and of seven maps like it

**Status:** Approved by Marco on 2026-12-25, no code written yet · **Started:** 2026-12-25

## Goal

On every map where our players use several storeys and the radar is one picture, you choose the floor to watch, in 2D and in 3D, as on Lake and Bank.

## Scope

| ID | Type | Title |
|---|---|---|
| IX-139 | Spike | Which maps have real storeys, counted on our games ([research](../research/IX-139-maps-with-storeys.md), done) |
| IX-138 | Story | The floors of Museum, Safehouse, Assault, Agency, Westwood, Minecraft, Codewise and Overpass |

Not in scope: Mission (nobody ever stood over other ground there, only roofs); maps whose radar has its own floors already.

## Decisions

Taken by Marco on 2026-12-25, on a mock-up with players from real moments of our games:

1. **The six maps proposed:** Museum, Safehouse, Assault, Agency, Westwood, Minecraft.
2. **Codewise too,** which Claude had left to him, proposing it as the last one.
3. **Overpass too,** which Claude had proposed to leave out (9% of the positions have other ground over or under them, and Valve's radar tints the two levels).

Proposed by Claude, in the plan he approved:

4. **The floors:** Museum 0 and 1 (the station and the rest of the map are part of 0), Safehouse 0 and 1, Assault 0, 1 and 2 (the roof), Agency 0 and 1, Westwood 0 and 1, Minecraft −1 and 0, Codewise −1, 0 and 1, Overpass −1 and 0. Their heights and walls are in the [research](../research/IX-139-maps-with-storeys.md#findings).
5. **How they are drawn:** Museum as Lake's house, Safehouse as Bank. The others by one new rule: a storey keeps the radar's picture where the radar shows it, and is drawn from the mesh only where the radar shows another one.
6. **The page's code should not change.** If it must, Marco is told first.

## Acceptance criteria

1. On each of the eight maps every floor of decision 4 can be chosen, in 2D and in 3D, and the replay opens on floor 0.
2. At moments the demos name, each living player on the floor shown is a full dot, and hollow with the right arrow when above or below it; no mark flickers on the stairs.
3. In 3D the open floor is the one chosen, on the real map too, and Follow opens the floor of the selected player.
4. Every other map's pictures, `radars.json` entries and flat view are as before, byte for byte.
5. The suite checks 1 to 3 on Museum, Safehouse and Westwood, each check seen failing once; the whole default suite passes.

## Tasks

| # | Task | Done when | Evaluator |
|---|---|---|---|
| 01 | The tool (`tools/lib/maps.ts`, `tools/radars/draw-floors.ts`, and `extract-radars.ts` for an official map): the entries of Museum and Safehouse, the new rule with whole-map floors, a storey the radar does not show, the other six entries, Codewise last | The tools' tests pass, with new ones for the rule; Lake's and Bank's pictures drawn again are the same byte for byte | In 04 |
| 02 | The pictures and `radars.json`, compared with the mock-up; Codewise's heights fitted; the eight maps looked at in 2D and 3D in Marco's Chrome | Criteria 1, 2 and 4 by a script over a game of each map | In 04 |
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

## Log

- 2026-12-25, Research. Started at Marco's word, on his second PC, a virtual machine without a graphics card. The first version of the plan was made from the radars and the meshes alone; nine demos then corrected it: Assault's roof is used, Mission has no storey anybody uses, and Codewise, first put down to a false sheet of the mesh, is a real tower.
- 2026-12-25, Plan. Approved by Marco ("I approve the plan, add codewise and include overpass"). The work goes on on the PC with the graphics card.
