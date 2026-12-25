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
| cs_museum_d | 3276538015 | 400, 325, 682, 562 | `default` −400 to 64, `higher1` 64 to 400 | Both from the mesh, as Lake's house |
| de_safehouse | 3070550406 | 370, 464, 648, 706 | `default` 0 to 330, `higher1` 330 to 480 | `default` is `onRadar`, as Bank |
| de_overpass | official | 400, 15, 606, 278 | `lower` −50 to 380, `default` 380 to 600 | The new rule, inside the walls |
| cs_assault | 3070594412 | whole map | `default` −1000 to −700, `higher1` −700 to −500, `higher2` −500 to −300 | The new rule; the radar does not show `higher2`, the roof |
| cs_agency | 3070584943 | whole map | `default` 200 to 450, `higher1` 450 to 600 | The new rule |
| de_westwood | 3108198185 | whole map | `default` 0 to 130, `higher1` 130 to 420 | The new rule |
| cs_minecraft_landscape | 3095875614 | whole map | `lower` 300 to 495, `default` 495 to 1100 | The new rule |
| de_codewise_cs2 | 3100864853 | whole map | `lower` −500 to 100, `default` 100 to 440, `higher1` 440 to 900 | The new rule; the heights are a first try |

**The new rule,** pixel by pixel (inside the walls when there are any), from the storeys' ground on the mesh:

1. No storey has ground there (a wall, the outside): every floor's picture keeps the radar's pixel, so all of them look the same.
2. The radar is taken to show the highest storey that has ground there, leaving out a storey marked as not on the radar (Assault's roof). That storey keeps the radar's pixel.
3. Another storey with ground there is drawn plain: `GROUND` and `EDGE`, as `drawStorey` does.
4. A storey without ground there, where another has some, gets the page's background, and the page shows the other storey at 38% by itself (`composeFloor`).

A map drawn over its whole picture has no `floors_within` in `radars.json`, like Nuke. The page's own `alikeCells`, `meshCells` and `composeFloor` drew the mock-up from such pictures with no change to them.

**What each radar shows.** Safehouse: the ground floor's rooms, so it stays as floor 0. Westwood: the roofs, so the inside of the houses is what has to be drawn. Minecraft: nothing of the tunnels. Overpass: both levels, tinted by Valve. Museum: too dark in the building to tell the storeys apart, so both are drawn; the same rule as the other maps' was tried there and reads worse.

**Codewise is a tower.** The street (−384) goes on under the building as a passage, stairs lead up to the main storey (320), and there is another one over it (440 to 640), with a roof to the north at 640. Part of the mesh is a flat sheet at height 964 that ends in a straight line across the map, where nobody ever is: it must not count as ground when the pictures are drawn.

## Open points

- **Codewise:** the heights between the storeys, on the stairs above all, and whether the sheet at 964 disturbs the page, which reads the mesh by itself (`meshCells`, `cutFloors`, `levels.ts`).
- **Small pieces:** a table, a crate or a lorry's roof just over a storey's limit is drawn as a speck of the storey above (Agency, Assault).
- **Overpass is an official map:** an entry of `DRAWN_FLOORS` names a Workshop item today, and `extract-radars.ts` keeps the drawn floors by that item.
- **Overpass's walls** cut the way down from site A towards the water: in 3D, where the floors are pulled apart, whoever crosses that line changes floor.
- **Westwood:** 4% of the positions are in upper rooms with a roof over them, on the same floor as the roofs.
- **3D:** nothing of this was looked at in 3D yet.

## Sources

The repository's radars and navigation meshes, and nine demos of ours, read on 2026-12-25 with throwaway scripts: Museum 2026-10-19 19:09, Safehouse 2026-09-14 19:23, Assault 2025-06-23 18:32, Agency 2025-03-31 18:46, Westwood 2026-04-06 18:56, Minecraft 2025-11-17 20:16, Overpass 2026-12-21 19:48, Codewise 2025-07-07 18:27, Mission 2025-03-31 18:31. The games of each map counted on the live list of the same day (542 CS2 games).
