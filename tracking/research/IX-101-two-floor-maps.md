# IX-101 Two-floor maps in the replay viewer

## Question

How should a replay show a map with more than one floor (Nuke, Vertigo, Palais and others), so that everybody can be followed and nobody seems to walk through a wall or stand in the dark?

## Short answer

Merge the floors into one picture: the main floor's picture, with the other floors drawn where the main one has nothing or is dimmed. The map keeps its full size, nothing switches by itself, and 88 to 99.7% of the players' positions stand on the floor they are really on. The few who are under or over what is drawn get a hollow dot with an arrow, down or up. A small floor switch shows one floor alone when that is what one wants to see.

## Findings

**Eight maps have more than one floor picture** in `public/radars/radars.json`, with the heights that separate them; the viewer draws only the `default` one today. All floors of a map have the same size, scale and offset, so nothing has to be aligned.

| Map | Floors | What the other pictures add |
|---|---|---|
| de_nuke | 2 | Bombsite B and the tunnels, under bombsite A and the yard |
| de_vertigo | 2 | The lower storey, about half the map |
| de_palais | 3 | Each picture dims what is not on its floor, almost to black: `default` is the lowest |
| de_thera | 2 | Passages dimmed on the main picture |
| ar_baggage | 2 | The lower hall |
| cs_militia | 2 | The house's ground floor; the rest of the two pictures is the same |
| de_train | 2 | One corridor and its stairs; the rest is the same |
| de_boulder | 2 | One passage; the rest is the same. Its overview names the lower picture `higher1`: the heights count, not the names |

**Our games, one demo a map** (alive players, every frame; a second Nuke game gives the same picture):

| Map | Positions off the `default` floor | Moments with living players on two floors or more | Hidden under or over the merged picture |
|---|---|---|---|
| de_vertigo (2026-01-05) | 36.5% | 80.6% | 11.5% |
| de_palais (2025-09-01) | 41.1% | 84.6% | 8.6% |
| cs_militia (2026-02-16) | 66.0% | 69.7% | 2.3% |
| de_thera (2024-05-13) | 15.0% | 37.2% | 5.2% |
| de_train (2026-12-07) | 97.5% | 6.7% | 0.3% |
| de_nuke (2026-12-14) | 0.7% | 3.4% | 0.4% |

- On Palais today, a player on the middle floor stands on a nearly black part of the picture 77.5% of the time.
- Players change floor 2 to 121 times a game, up to 22 of them coming back within a second (stairs, jumps): a mark that follows the height alone would flicker.
- ar_baggage has no CS2 game of ours, de_boulder none at all.

## Options

Drawn at real moments of our games for Vertigo, Palais, Nuke, Train, Militia and Thera.

| Option | Pros | Cons |
|---|---|---|
| A. One floor at a time, the one with most players, the others hollow | Close to the game's own radar | Changes by itself, up to 30 times in a game (Militia; 19 on Vertigo, 8 on Palais, none on Nuke and Train); on Palais most of the map is dark whichever floor is shown |
| B. Every floor side by side | Nothing hidden | Each map at half the size or less, on a phone too small to read; on Nuke for 3% of the moments; a player on the stairs jumps from one map to the other |
| C. The floors merged into one picture, with a floor switch | Full size, nothing changes by itself, the whole of Palais and Thera readable | A lower room beside an upper one looks as if on the same level; players under or over what is drawn need a mark |

## Recommendation

C. The merge is made in the browser when the replay opens, from the pictures the repository already has: no new file to keep in step, and the switch needs the single pictures anyway.

## What was chosen

Marco chose on 2026-12-22, from the drawings, a fourth way: the floor is chosen on the screen, drawn in colour with the others darker, and the players elsewhere hollow with an arrow ([iteration 14](../iterations/iteration-14-two-floor-maps.md)). Nothing changes by itself, and the floors are not mixed. The same mock-up showed that the navigation meshes and the radars are enough for a 3D view of 71 of the 72 radars (IX-102).

## Open points

- The merge's time and the pictures' memory on a phone: measured in task 01.
- The threshold that takes a pixel for dimmed (70 of 255 in the drawings) and the difference that counts as another floor: settled in task 01 on the eight maps.

## Sources

The repository's radars and eight demos of ours, measured on 2026-12-22 with throwaway scripts.
