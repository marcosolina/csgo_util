# IX-139 Which maps with one radar picture have real storeys

## Question

Museum has a gallery over its ground floor, and one flat picture shows both (IX-138). Eight other maps have ground over other ground on their navigation meshes. On which of the nine do our players really stand on several storeys, at which heights do they part, and what does each radar already show?

## Short answer

Eight of the nine have storeys our players use. Only Mission has none: what lies over its rooms is roofs, and nobody ever stood on them. Museum, Safehouse and Overpass are one building each, drawn as Lake's house or Bank's roof. Assault, Agency, Westwood, Minecraft and Codewise have their storeys all over the map and need one new rule in `tools/radars/draw-floors.ts`.

## Findings

**Where the living players stood,** in the newest CS2 game of each map, four times a second, without the warm-up and the freeze time. "Other ground" is ground of the mesh 90 units or more over or under the player, within the same square of 16 units.

| Map | CS2 games | Other ground over or under | Standing over it | On each storey |
|---|---|---|---|---|
| cs_museum_d | 3 | 38.6% | 28.6% | In the building 63.7% of all: ground floor 29.0%, gallery 34.6% |
| de_safehouse | 16 | 28.4% | 19.6% | Inside the walls below 55.6% of all: ground 17.2%, upstairs 38.3% |
| cs_assault | 6 | 50.4% | 31.5% | Ground 56.0%, gangways, offices and bridge 30.6%, roof 13.4% |
| cs_agency | 6 | 22.4% | 18.0% | Lower level 38.8%, offices and gallery 61.2% |
| de_westwood | 5 | 31.3% | 17.5% | Street and inside the houses 59.2%, upstairs 40.9% (balconies and upper rooms 15.2%, roofs 25.7%) |
| cs_minecraft_landscape | 7 | 26.4% | 9.3% | Tunnels 11.2%, the rest 88.8% |
| de_codewise_cs2 | 3 | 64.4% | 36.2% | By height: under 20 28.3%, 20 to 300 12.6%, 300 to 440 29.3%, over 440 29.6% |
| de_overpass | 8 | 9.2% | 5.7% | Inside the walls below 22.0% of all: under site A 14.9%, site A 7.1% |
| de_mission | 3 | 24.3% | 0.0% | One storey, under roofs |

**The storeys,** as drawn in the mock-up Marco approved. `walls` are left, top, right, bottom in pixels of the radar; the heights are game units.

| Map | Workshop item | Walls | Storeys | Drawn |
|---|---|---|---|---|
| cs_museum_d | 3276538015 | 400, 324, 684, 564 | `default` −400 to 64, `higher1` 64 to 400 | Both from the mesh, as Lake's house |
| de_safehouse | 3070550406 | 368, 464, 648, 708 | `default` 0 to 330, `higher1` 330 to 480 | `default` is `onRadar`, as Bank |
| de_overpass | official | 400, 12, 608, 280 | `lower` −50 to 380, `default` 380 to 600 | The new rule, inside the walls |
| cs_assault | 3070594412 | whole map | `default` −1000 to −700, `higher1` −700 to −500, `higher2` −500 to −300 | The new rule; the radar does not show `higher2`, the roof |
| cs_agency | 3070584943 | whole map | `default` 200 to 450, `higher1` 450 to 600 | The new rule |
| de_westwood | 3108198185 | whole map | `default` 0 to 130, `higher1` 130 to 420 | The new rule |
| cs_minecraft_landscape | 3095875614 | whole map | `lower` 300 to 495, `default` 495 to 1100 | The new rule |
| de_codewise_cs2 | 3100864853 | whole map | `lower3` −530 to −380, `lower2` −380 to −140, `lower` −140 to 100, `default` 100 to 400, `higher1` 400 to 940 | The new rule; the radar does not show `higher1`, the roof, and shows `lower` in one room (see the corrections) |
| ar_dizzy | 3070553020 | whole map | `default` 7900 to 8140, `higher1` 8140 to 8500 | The new rule |
| gd_rialto | 3085490518 | whole map | `default` 0 to 340, `higher1` 340 to 700 | The new rule |
| cs_rush_d | 3077752384 | whole map | `default` −200 to 40, `higher1` 40 to 260 | The new rule |
| de_stmarc | 3070562370 | 700, 588, 852, 732 | `default` 0 to 120, `higher1` 120 to 260 | `default` is `onRadar`, as Safehouse |
| de_highland | 3150246494 | 208, 140, 320, 252 | `lower` 300 to 480, `default` 480 to 780, `higher1` 780 to 1030 | `default` is `onRadar`, as Safehouse: its radar has 512 pixels, and by the new rule 12% of those on another floor passed for being on −1 |

**The new rule,** pixel by pixel (inside the walls when there are any), from the storeys' ground on the mesh:

1. No storey has ground there (a wall, the outside): every floor's picture keeps the radar's pixel, so all of them look the same.
2. The radar is taken to show the highest storey that has ground there, leaving out a storey marked as not on the radar (Assault's roof). That storey keeps the radar's pixel.
3. Another storey with ground there is drawn plain: `GROUND` and `EDGE`, as `drawStorey` does.
4. A storey without ground there, where another has some, gets the page's background, and the page shows the other storey at 38% by itself (`composeFloor`).

A map drawn over its whole picture has no `floors_within` in `radars.json`, like Nuke. The page's own `alikeCells`, `meshCells` and `composeFloor` drew the mock-up from such pictures with no change to them.

**What each radar shows.** Safehouse: the ground floor's rooms, so it stays as floor 0. Westwood: the roofs, so the inside of the houses is what has to be drawn. Minecraft: nothing of the tunnels. Overpass: both levels, tinted by Valve. Museum: too dark in the building to tell the storeys apart, so both are drawn; the same rule as the other maps' was tried there and reads worse.

**Codewise is a tower.** The street (−384) goes on under the building as a passage, stairs lead up to the main storey (320), and over it is the building's pitched roof (420 at its edge to 640), with flat roofs to the north at 640. Part of the mesh is a flat sheet at height 964 that ends in a straight line across the map, where nobody ever is: it must not count as ground when the pictures are drawn.

## Every map on the live site

Marco, 2026-12-25: "loop through all the CS2 maps we have in live ... and check how many of theses have floors so you can update them". The newest replay of each of the 60 maps of the 542 CS2 games on the live site, asked from dem-manager (11 MB, three minutes; no demo downloaded), measured as above. A map has storeys worth choosing when our players stand both over and under other ground, and not on one bridge alone.

- **Added to the eight:** Dizzy (named by Marco the same day; over other ground 5.9%, under 7.9%), Rialto (2.1%, 4.9%), Rush (1.8%, 5.3%), St. Marc (2.7%, 2.0%, all in one house) and Highland (4.4%, 2.8%, nearly all in its temple).
- **One bridge or crossing alone,** which most of these radars mark with black stripes; a floor would darken a whole map for it: Italy, Golden, Assembly, Debris, Fachwerk, Cache, Dust2 (Short over the CT side).
- **Nobody on one of the two levels:** Mission (only roofs over the rooms), Whiterun (nothing used under its high part).
- **Not to be had:** Pool Day (one place twice, 8,192 units apart), Chalice (no mesh), Coastline and the Cobblestone of CS:GO (no radar).
- All the others: under 2% over other ground.

## Corrections, found in 3D on the PC with the graphics card

- **Codewise's highest storey is the roof,** and the lit room of the radar, with the bomb site, is the main storey under it: the mock-up had each one's picture on the other. The roof is marked `notOnRadar`, as Assault's, and the limit is 400: 440 cut the roof's lowest part in two (32 changes of floor back within two seconds, 15 at 400).
- **In one room of Codewise,** the northern bomb site, the radar shows the inside at the street's height (36) and not the flat roofs over it (303 to 413): `radarShows` names such a place.
- **Nearly black ground.** The page takes two pictures no farther apart than 25 for the same ground, so where a radar is nearly black, "nothing of this storey here" looked the same as the other storey's ground, and whoever stood there passed for being on the floor shown (Codewise 15% of those elsewhere, Minecraft 6%). What is darker than 70 under a storey's ground is now drawn between 50 and 70, its shades kept: 3.7% and 2.4%, and at most 2.2% on the other maps drawn by the rule, but for Dizzy (6.4%, on boxes and rails where the mesh has holes) and Highland's floor −1 (6.5%, a few places at the pagodas' edges: one square of the page is 85 units there).
- **Squares that even out** (found by the first round of the evaluation). The page compares two pictures by squares of four pixels, by the mean of four of them. At a roof's edge the two can even out though they show other things, and a player who stood in Westwood's street for 20 seconds was a full dot on the roofs' floor too. Counted with the page's own code over one game of each map (two of Westwood), Lake and Bank included: 2,039 of 334,604 times somebody was on another storey, 0.6%, and 4% on Highland, whose walls ended in the middle of a square. Since then the tool keeps such squares apart (`keepApart`), and the walls are in multiples of four (the table above has them so): 194 times are left, none longer than half a second. Not counted: places where neither storey has ground on the mesh (a box, a roof's rail), where the two pictures are the same and the page cannot tell, as on every map with floors; the longest is a player who waits 43 seconds on Assault's roof.
- **The sheet at 964** disturbs nothing: it is not in the pictures, and the 3D views do not show it. But the limit of 900 that leaves it out leaves out real ground too, at 902 to 932, found by the second round of the evaluation: in our game a player stood on it once, for 6 seconds at a height of 908 (round 6, 32 s), with nothing drawn under them on floor 1 and a full dot on floor 0 as well. The limit is 940 since then.
- **Codewise has five storeys** (found by Marco on the live site, 2026-12-26). Under the main storey floor −1 held three levels over each other: the tunnel (−448, 2.7% of the positions), the street with the passage under the building (−360 to −256, 41%) and the rooms with the northern bomb site (36, 4%). In 3D the rooms hid whoever ran through the passage. A split of the tunnel alone leaves 9.8% of the positions with other ground of their own floor over or under them, both splits 5.4%, against 14.5% before. The limits are where the fewest cross them and come back: −380, over a jump in the tunnel and the lift's lowest stop (−400) and under the street (−372); and −140, on the stairs. The air duct under the roof (499), where a few players waited, has no ground on the mesh and stays on the roof's floor.

## Open points

- **Small pieces:** a table, a crate or a lorry's roof just over a storey's limit is drawn as a speck of the storey above (Agency, Assault).
- **Overpass's walls** cut the way down from site A towards the water: in 3D, where the floors are pulled apart, whoever crosses that line changes floor.
- **Westwood:** 4% of the positions are in upper rooms with a roof over them, on the same floor as the roofs.

## Sources

The repository's radars and navigation meshes, and nine demos of ours, read on 2026-12-25 with throwaway scripts: Museum 2026-10-19 19:09, Safehouse 2026-09-14 19:23, Assault 2025-06-23 18:32, Agency 2025-03-31 18:46, Westwood 2026-04-06 18:56, Minecraft 2025-11-17 20:16, Overpass 2026-12-21 19:48, Codewise 2025-07-07 18:27, Mission 2025-03-31 18:31. The games of each map counted on the live list of the same day (542 CS2 games).
