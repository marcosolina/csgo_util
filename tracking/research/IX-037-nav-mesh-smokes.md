# IX-037 Realistic smokes over the maps' navigation meshes

**Status:** done (2026-12-15, iteration 4, research phase).

## Question

CS2 stores a smoke as a 3D cloud of voxels, but no parser decodes it (demoparser2 0.42.3 returns one byte of `m_VoxelFrameData`, [IX-034](IX-034-map-events.md) section 5), and fire shapes are not returned either (IX-036 tries demoinfocs-golang for those). Marco wants smokes and fires as realistic as possible. The idea tested here: take each map's navigation mesh (the walkable floor the game ships for its bots) and draw a smoke as the floor reached from its burst point within the smoke's reach by walking distance, so it fills a corridor, stops at walls and does not leak into the next room. Is it feasible for our maps, does it look right, and what does it cost?

## Short answer

Feasible, cheap, and it looks right in most places.

- **Where:** every official map in the CS2 install ships its mesh as `maps/<map>.nav` inside `maps/<map>.vpk`, and 21 of the 22 Workshop maps on this PC carry one inside the map package nested in the item's package. Of the maps in our demos, Inferno, Mirage, Cobblestone and Lake have one; Rooftop is not installed on this PC. Of the 49 maps in the CS2 map picker, 17 have a CS2 mesh on this PC, 6 more only an old CS:GO mesh (also readable and aligned with their radars), 1 an empty file, and 25 are not on this PC.
- **Format:** CS2's nav version 36 (35 on some maps): polygons with heights, their connections, ladders. About 150 lines of Node read it, written after Source 2 Viewer's open source reader; the public Rust reader stops at version 35.
- **Floor:** the mesh matches the radar's floor. On four demos, 96 to 98% of player positions stand on it or within 16 units of it (the mesh keeps a player's radius from walls), and most of the rest are jumps above it; 90% on Lake, where some players seem to wade in the water.
- **Smoke:** spread from the burst point over the floor by walking distance until the cloud covers the floor area of a 144-unit circle (CS:GO's smoke, whose compact shape CS2 adopted in August 2023), never more than 250 units of walking. Corridors get long clouds (up to 203 units each way on Inferno), open sites round ones; walls, doorways, stairs and ledges are respected and other floors stay clear. About 5 ms per smoke in JavaScript.
- **Fire** (the fallback if IX-036 fails): the same with the area of a 140-unit circle, 190 units of walking, climbing at most 24 units. It holds 30 of 32 burned players; a circle of the same area holds 24.
- **Cost:** a mesh is 20 to 100 KB gzipped per map (Inferno 47 KB, the huge Whiterun 310 KB) and loads in 6 ms; storing the shapes in the replay instead would add 4 to 5 KB gzipped per game.
- **Recommendation:** compute in the browser, with the mesh shipped per map beside the radar, and draw the circle where a map has no mesh or a burst has no floor under it. Limits: nothing in the demo confirms a smoke's real shape (the kills through smoke cannot tell the fill from the circle), smoke over ground nobody can walk on is not drawn, and a smoke in a narrow alley full of boxes becomes a long strip. The size is to be tuned by eye.

## Method

Measured on 2026-12-15 on the development PC (Windows 11, Node 24.16.0; Python 3.14 with Pillow only for the pictures) with demoparser2 0.42.3 from `C:\Users\marco\AppData\Local\Temp\claude\s\527174921483\scratchpad\spike042\node_modules`. Source 2 Viewer's command-line tool 21.2 was used to list packages, to check the nav reader against its own summary, and through `tools/radars/extract-radars.js --out` to put the Mirage radar and seven Workshop radars into the scratch folder (the repository's radars were not touched). Everything is in `C:\Users\marco\AppData\Local\Temp\claude\s\527174921483\scratchpad\ix037\` (called `ix037\` below; it is not kept). Scripts that read demos run with `NODE_PATH=<spike042\node_modules>`.

Demos (read-only copies in `C:\Users\marco\ixigo-local\demfiles\`, keys as in IX-034): inferno25 (2025-11-03, 23 smokes, 16 fires), inferno26 (2026-12-07), mirage24 (2024-08-05, 31 smokes, 24 fires), cbble26 and lake26 (2026-12-07).

Scripts in `ix037\`:

- Reading the game files: `vpk.js` (a VPK reader that also opens a package stored inside another), `nav.js` (CS2 nav versions 30 to 36), `nav16.js` (CS:GO nav versions 10 to 16), `scan-workshop.js` and `extract-all.js` (every nav of the install and of the Workshop folder into `ix037\navall\`, with `summary.json`).
- The viewer's shape: `mesh-export.js` (hull 0, integer vertices, sizes of three encodings), `mesh16.js` (the same for CS:GO meshes, and their overlap with a CS2 mesh of the same map).
- Geometry: `navgeo.js` (the floor under a point, and the spread by walking distance).
- Demos: `demo-events.js` (smokes, fires, HE grenades, rounds, player positions every 32 ticks), `demo-kills.js` (kills with `thrusmoke`, fire damage), `places.js` (the callout of each burst).
- Measures: `floor-check.js`, `smokes.js` (spreads every smoke or fire of a demo, timed), `thrusmoke.js`, `burns.js`, `shapes-size.js`.
- Pictures: `render.py`, `final.py`, `contact.py`, `draw_floor.py`, `radar_check.py`, `debug_spot2.py`; output in `ix037\pics\`.

## Findings

### 1. Where the meshes are

**Official maps:** in the map's own package, not in `pak01_dir.vpk`. Each of the 22 playable maps in `game\csgo\maps\` (ar_baggage, ar_pool_day, ar_shoots, ar_shoots_night, cs_italy, cs_office, de_ancient, de_ancient_night, de_anubis, de_cache, de_cbble, de_debris, de_dust2, de_eldorado, de_inferno, de_mirage, de_nuke, de_overpass, de_poseidon, de_train, de_vertigo, rush_001) has `maps/<map>.nav`, from 237 KB (Eldorado) to 791 KB (Overpass), 2.4 MB for rush_001 (KB of 1,024 bytes throughout). Version 36 for all but ar_pool_day and cs_italy (35). The three `workshop_preview_*` maps carry an empty 247-byte file. de_cbble is an official map now, so Cobblestone comes from the install.

**Workshop maps:** the item's package holds `maps/<map>.vpk`, the map's own package, and the nav is inside that one. Source 2 Viewer's command-line tool lists the outer package but cannot open the inner one (its `vpk:` link answers that the inner path does not exist), so the spike reads VPK files itself: the inner package is a plain VPK stored as one file of the outer one, so its directory can be read in place (`vpk.js`, 90 lines). The 22 CS2 Workshop items on this PC:

| Item | Map | Nav in the map package | Format | Areas |
|---|---|---|---|---|
| 3070290240 | de_brewery | 337 KB | CS2, 35 | 1,811 |
| 3070550406 | de_safehouse | 736 KB | CS:GO, 16 | 1,307 |
| 3070553020 | ar_dizzy | 201 KB | CS:GO, 16 | 452 |
| 3070562370 | de_stmarc | 365 KB | CS2, 35 | 1,889 |
| 3070563536 | de_lake (the old item) | 1,594 KB | CS:GO, 16 | 2,668 |
| 3070581293 | de_bank | 214 KB | CS:GO, 16 | 1,375 |
| 3070593234 | cs_militia | 1,025 KB | CS:GO, 16 | 1,681 |
| 3070612859 | de_shortdust | 284 KB | CS:GO, 16 | 598 |
| 3070766070 | de_mutiny | 663 KB | CS2, 35 | 3,884 |
| 3070852091 | de_chalice | 247 bytes | empty | 0 |
| 3071005299 | de_assembly | 218 KB | CS2, 36 | 1,144 |
| 3071899764 | de_vandal | 208 KB | CS2, 35 | 1,436 |
| 3077752384 | cs_rush_d | 1,093 KB | CS2, 36 | 4,973 |
| 3085490518 | gd_rialto | 133 KB | CS:GO, 16 | 379 |
| 3095875614 | cs_minecraft_landscape | 419 KB | CS2, 35 | 2,882 |
| 3108198185 | de_westwood | 429 KB | CS2, 35 | 2,318 |
| 3114023815 | cs2_whiterun | 3,866 KB | CS2, 35 | 17,631 |
| 3121051997 | de_ravine | 150 KB | CS2, 35 | 852 |
| 3132854332 | de_foroglio | 205 KB | CS2, 36 | 1,231 |
| 3165559377 | de_memento | 247 KB | CS2, 35 | 1,529 |
| 3219506727 | de_lake (the one we play) | 1,236 KB | CS2, 35 | 5,688 |
| 3276538015 | cs_museum_d | 1,961 KB | CS2, 36 | 8,395 |

Three packages (Vandal, Ravine and Lake 3219506727) also carry a CS:GO-format nav outside the map package; the one to take is the one inside it. Lake's outer file is the old item's mesh, in other coordinates (section 2).

**The maps we play.** In our demos: de_inferno, de_mirage and de_cbble (official, version 36), de_lake (Workshop 3219506727, version 35), and de_rooftop, which is not in the current install (no mesh, no radar on this PC). The CS2 map picker (`useCs2ServerContent.ts`) has 49 active entries:

| Mesh on this PC | Entries |
|---|---|
| CS2 mesh (17) | Workshop: Brewery, Mutiny, de_museum, Vandal, Rush, Minecraft, St Marc, Ravine, Foroglio, de_memento, Whiterun, Westwood, Lake; de_assembly (Workshop package); official: ar_pool_day, de_overpass, de_debris |
| CS:GO mesh only (6) | Short Dust, ar_dizzy, Rialto, Safehouse, Bank, Militia (3070593234) |
| Empty (1) | Chalice |
| Not on this PC (25) | 13 Workshop items not downloaded (Biome, Bunker, Mission, Codewise, Dust, Lost Coast, Maginot, Highland, Sevirno, Cobblestone 3070293560, Assault, Agency, Militia 133256570); 12 official names missing from the current install (de_thera, de_mills, de_palais, de_basalt, de_edin, de_whistle, de_golden, de_rooftop, de_palacio, cs_shelter, de_fachwerk, de_boulder) |

The usual official maps played outside the picker (Inferno, Mirage, Dust2, Nuke, Ancient, Anubis, Vertigo, Train, Office, Italy and the others above) all have a mesh. This list is the picker plus the demos on this PC; the database holds the full list of maps played.

### 2. The format

A CS2 nav file (version 36, sub-version 1) is, in order, little-endian:

1. Header: magic `0xFEEDFACE`, version, sub-version (u32 each), an "analyzed" byte, a place-name list (u16 count; empty in CS2), a "has unnamed areas" byte.
2. Version 36 only: a binary KV3 block (`MovableMeshSettings`), aligned to 8 bytes.
3. Polygons (version 31 and later): a vertex count and that many x, y, z floats; a polygon count, each polygon a byte with its corner count, the corners as u32 vertex indexes and (version 35 and later) a u32 movable-mesh id; then (version 32 and later) a corner-gravity flag, with gravity vectors only when its bit 0 is set.
4. Version 35 and later: movable meshes (a count, each a name and a 3x4 matrix). Version 36: a second KV3 block (`GameData`).
5. Areas: a count, then per area its id (u32), attribute flags (i64), hull index (byte), the index of its polygon (u32), an unused float, for each corner the connections across that edge (a count, then target area id and edge id, u32 each), a hiding-spot count (byte, 0 in CS2), an encounter count (u32, 0), the ladders above and below (a count and ids each).
6. Ladders: id, width, top and bottom points, length, direction, and the areas at the top and bottom (7 ids from version 33).
7. Then transformed bounds, the generation settings and two more KV3 blocks (generation extras, the hiding spots as custom data), none needed here.

The KV3 blocks of step 2 and 4 are 129 bytes each in every official map; the reader skips each from its 8-byte aligned start to the KV3 end marker `0xFFEEDD00`. All 45 CS2-format files on this PC parse this way, and Inferno's area count matches Source 2 Viewer's own summary (2,739). Versions 30 to 35 differ only by the conditions above.

**Inferno:** 2,739 areas (1,693 triangles, 1,046 quads), 3,794 vertices, 7,068 one-way connections, no ladder (Mirage has 2, Nuke 6, Train 11), a single hull ("player"). The generation settings (printed by Source 2 Viewer) explain the shape: cells of 1.5 by 2 units, a player of radius 16 and height 71 that climbs 16 units and drops up to 157. The floor therefore stops 16 units short of every wall and around every box, and boxes a player can jump on are separate areas linked by one-way connections.

**CS:GO format (version 16):** rectangles given by their north-west and south-east corners and the heights of the other two, with connections per side (layout from gonav's reader). `nav16.js` reads every CS:GO file here, nine in all (each to within 4 to 424 bytes of its end, where the ladders are). Where a package has both formats, the CS:GO mesh agrees with the CS2 one: 77% of Vandal's CS:GO area centres lie on its CS2 floor (81% the other way), 86% on Ravine (94%), but 0% on Lake, whose outer file is the old item's mesh, in the old CS:GO coordinates [IX-004](IX-004-map-pictures.md) found for that item's radar. Drawn on their own Workshop radars, the CS:GO meshes of Bank, Rialto, Safehouse and Short Dust sit exactly on the floor (`pics\09-csgo-navs-on-workshop-radars.png`); these radars have no transparent background, so the check is by eye.

### 3. The floor in 2D

`pics\01-inferno-navmesh-on-radar.png` draws every Inferno area on the radar (aligned with `radars.json` as the README explains, coloured by height from -60 to 264): the mesh covers the radar's floor everywhere and keeps a dark border along the walls, the 16 units of the player's radius. `pics\01b-inferno-navmesh-detail.png` shows the edges around Top of Mid and A site: box tops are areas, with holes around them.

Player positions every 32 ticks against today's meshes:

| Demo | Positions | On an area (within 20 units of its height) | Outside it by at most 16 units | Above an area (jumps, props) | Elsewhere |
|---|---|---|---|---|---|
| inferno25 (patch 14119) | 13,130 | 85.0% | 11.8% | 1.5% | 1.7% |
| inferno26 (14201) | 977 | 86.8% | 9.6% | 3.6% | 0% |
| mirage24 (14023) | 14,454 | 89.9% | 7.9% | 2.0% | 0.2% |
| cbble26 (14201) | 6,551 | 90.4% | 6.3% | 2.8% | 0.5% |
| lake26 (14201) | 3,697 | 88.0% | 1.9% | 2.5% | 7.5% |

The mesh lies 3 to 4 units above the players' feet (median). On Lake, 6.5% of the positions are more than 20 units below an area, probably players wading in the lake (not checked); its houses also stack up to four floors over one spot. The 2024 Mirage demo fits today's mesh as well as the 2026 demos do.

**Size in the viewer's shape** (hull 0 only, vertices rounded to whole units and shared, each area a list of vertex indexes, neighbours as area indexes, JSON):

| Map | .nav file | Areas | JSON | Gzipped |
|---|---|---|---|---|
| de_inferno | 487 KB | 2,739 | 132 KB | 47 KB |
| de_mirage | 458 KB | 2,544 | 128 KB | 45 KB |
| de_cbble | 548 KB | 2,896 | 138 KB | 49 KB |
| de_nuke | 575 KB | 3,040 | 155 KB | 53 KB |
| de_overpass | 791 KB | 3,938 | 193 KB | 67 KB |
| de_lake (3219506727) | 1,236 KB | 5,688 | 290 KB | 100 KB |
| de_foroglio | 205 KB | 1,231 | 56 KB | 20 KB |
| cs_museum_d | 1,961 KB | 8,395 | 432 KB | 151 KB |
| cs2_whiterun | 3,866 KB | 17,631 | 890 KB | 310 KB |
| de_bank (CS:GO mesh) | 209 KB | 1,375 | 95 KB | 32 KB |

A binary encoding (int16 vertices, uint16 indexes) is only 7% smaller once gzipped (44 against 47 KB on Inferno), so JSON is fine. For comparison, Inferno's radar PNG is 134 KB. In the browser's engine (V8), gunzip, `JSON.parse` and building the lookup grid take 0.6 + 1.3 + 4.1 = 6 ms on Inferno and 19 ms on Whiterun.

### 4. The smoke prototype

**The spread** (`navgeo.js`, about 200 lines, no dependency):

1. **The floor under the burst point** (`smokegrenade_detonate`): the area whose outline contains the point and whose floor is at most 16 units above it, the highest one if several; but when that floor is more than 40 units below the burst (the point lies over a gap the mesh leaves in its own floor, as in Lake's houses), an area at about the burst's height within 64 units wins; with no area under the point, the nearest within 160 units. Bursts rest a median of 2 units from the floor found (90th percentile 5.7). No area: the circle.
2. **Candidate areas:** a search through the connections from that area, keeping areas within 250 units (by bounding box) and from 128 units below to 80 above the start floor.
3. **Cells:** those areas cut into 8-unit cells (cell centre inside the polygon, height from the polygon's plane).
4. **Walking distance:** Dijkstra over the cells with 16 neighbours (the 8 around plus knight moves, within 3% of the straight-line distance in the open). Two neighbouring cells join if they are on one area, on connected areas, or within 18 units of height: some areas are slivers too thin to hold a cell centre, and walls always leave at least 32 units between two meshes, more than any move, so this never crosses a wall. A move climbs at most 40 units; it drops further only along a connection (the mesh's drop-downs).
5. **The budget:** cells are taken in order of walking distance until the drawn area equals the area of a 144-unit circle, never beyond 250 units of walking. The drawn area counts each cell plus a 16-unit strip along each free side, because the drawing extends the cloud back to the walls.
6. **Islands:** if that fills less than half the budget (the grenade lies on a box top or a ledge with no link down), the rest of the cloud spills onto the nearest floor below within 96 units.
7. **Drawing:** each cell a disc of its size plus the 16-unit margin, a closing of 20 units (fills the holes boxes leave; it cannot cross a wall because the cloud is not on the other side), a blur of 9 units, grey with an opacity of 0.7 to 0.9 varied by noise.

On a flat test floor the drawn cloud is a circle of radius 144.0. In straight corridors (real width 128, 160, 224, 288 units) it reaches 248, 197, 144 and 128 units each way.

**Choosing the reach.** No CS2 radius is published, and the game data has none (`scripts/weapons.vdata` and `explosion_types.vdata` hold no smoke size; the volume's settings are in code). CS:GO's smoke is commonly given as 144 units of radius, and the CS2 patch of 15 August 2023 is reported to have changed CS2's smokes to "a more compact format that matches" CS:GO's. So 144 is the size on open ground. CS2's smoke is a volume that fills its surroundings, so the cloud keeps the floor area of that circle rather than its radius: a corridor gets a longer cloud, an open site a round one. The 250-unit cap (1.75 times 144) stops one narrow corridor from taking a 500-unit strip. The height window rarely matters: walking distance already keeps floors above and below out (reaching them means walking the stairs); the window only stops a drop-down onto a floor far below. On Inferno the 23 clouds span at most 31 units up and 23 down; the T Ramp smokes on Mirage flow 65 to 69 units down the ramp, the Connector stairs smoke climbs 45.

**Results** over 65 smokes in five demos: reach by walking 138 / 166 / 249 units (10th percentile, median, 90th), a median of 726 cells; 7 smokes stop at the 250 cap, 4 of them Mirage's window smoke landing in the narrow CT alley; 3 spill off a ledge (Mirage 6, 8, 10); 2 have no floor under them (Mirage 14 at height 210, probably on a roof, and Mirage 27 outside the mesh) and get the circle. On inferno25 alone: 131 / 151 / 203.

Pictures (each pair: the plain 144 circle, then the fill with the circle dashed):

- `pics\02-smokes-typical-places.png`: Inferno Middle corridor (reach 203: a band along the corridor where the circle crosses the wall), Inferno A site in the open (139, nearly the circle), Mirage Connector doorway (138, the cloud passes the door frame and continues on the other side), Mirage at the foot of the Connector stairs (156, through the doorway and partway up the stairs, at most 45 units higher, not through the walls), Mirage A on a platform (198, covers the platform and spills onto the site), Mirage CT alley (249, a long strip: the doubtful case).
- `pics\06-all-smokes-inferno-2025-11-03.png` and `pics\07-all-smokes-mirage-2024-08-05.png`: every smoke of both demos, labelled with its callout.

**Animation, as a rule the viewer can apply:**

- Growth: from `smokegrenade_detonate`, the cloud shows the cells whose walking distance is at most reach times (1 minus (1 minus t)³), t in seconds over the first second, so it pours along corridors; opacity rises from 0 to full in 0.25 s.
- Full until 18.5 s (public sources give about 18 s of opaque smoke).
- Fade from 18.5 s to 22 s: opacity to 0 while the reach shrinks by 12%; the smoke ends at `smokegrenade_expired` (22.1 s) or at the round's end (IX-034).
- `pics\04-smoke-animation.png`: one corridor smoke at 0.1, 0.3, 0.6, 1, 10, 18.5, 20.5 and 21.8 s.

**An HE inside a smoke:** an `hegrenade_detonate` within 24 units of a cell of a cloud that is up (and within 120 units of its height) opens a hole: a soft disc of 120 units around the explosion is removed from the cloud, fully open for 1 s, then closing evenly over 2 s. Public accounts give 2 to 4 s of clear view; the size and timing are estimates to check by eye. In the five demos, 8 of the 44 HE grenades that went off while a smoke was up landed inside its cloud. `pics\05-he-hole.png`: the corridor smoke with an HE 1.5 s after it, before, at +0.2, +1, +2 and +3 s. Bullets also cut thin holes in CS2 smokes; nothing in the demo marks them (IX-034), so they are not drawn.

**Checked against the game's own flag, inconclusive.** `player_death` carries `thrusmoke` when the killing shot crossed a smoke. Of 85 kills while a smoke was up, 7 went through smoke. The fill crosses the killer-victim line on 5 of the 7 (one through the cloud that spills off Mirage's A platform, which the circle misses) and on 3 of the other 78; the 144 circle on 4 and 2. In a sweep of sizes from 128 to 192 (run before the last two fixes of the floor lookup), both shapes traded misses for false crossings at about the same rate. The 2 misses pass 27 and 96 units outside the fill: the shot crossed smoke over ground the mesh does not cover (over a railing, a drop, boxes) or the real cloud is larger. Seven cases cannot choose a shape or a size: that is left to the eye.

**The fire** (the fallback for IX-036): the same spread with the area of a 140-unit circle, at most 190 units of walking, climbing at most 24 units, orange with more noise. Checked against the 32 times a player was hurt by a burning fire (`player_hurt` with weapon `inferno` while it burned; inferno25, mirage24, cbble26): the drawn fire (fill, plus the 16-unit margin and the player's 16-unit radius) holds 30 of them, a 140 circle 24. At equal area the fill always holds more: 23 against 15 at 110, 26 against 22 at 130, 31 against 25 at 150. The size 140 follows the burns (median distance from the centre 132 units here, 112 in IX-034's larger set). Animation: it spreads by walking distance over about 1 s, flickers, fades in the last 0.5 s and ends at `inferno_expire` (7 s for a molotov, 5.5 s for an incendiary, sooner when a smoke puts it out, IX-034). 1 of 56 fires has no floor under it (inferno25 fire 14, off the playable floor in the radar's bottom right corner) and gets the circle. Pictures: `pics\03-fires.png` (a Banana fire along the wall and an Apartments fire filling a cross of corridors, each next to the circle) and `pics\08-all-fires-inferno-2025-11-03.png`.

### 5. Where to compute it

| | In the browser | In the replay builder |
|---|---|---|
| What is shipped | one mesh per map beside the radar: 20 to 100 KB gzipped for usual maps (Inferno 47), 151 KB Museum, 310 KB Whiterun | nothing per map; the shapes in the replay |
| Replay size | unchanged | +3.6 KB gzipped for a game (inferno25, 38 shapes as runs of cells per row), +5.0 KB (mirage24, 53); +57 to 80 KB if each cell keeps its walking distance for the growth |
| Time | load 6 ms (Inferno), 19 ms (Whiterun); about 5 ms per smoke (median 4.6 over 65, 90th percentile 13, max 19), 4 ms per fire; all 55 smokes and fires of mirage24 in 264 ms from cold | the same few milliseconds per smoke in Node, negligible next to the build |
| Other | the format stays as it is; size and timing can be tuned with a page reload | the dem-manager image needs the meshes; a format change (FORMAT.md and `replayInterfaces.ts` together, ADR-004); every tuning means rebuilding the cached replays |

Times are from Node on the development PC (V8, the engine Chrome uses); phones are slower, and the drawing (cells into an offscreen canvas once per smoke, redrawn only while it grows or a hole changes, then reused with an opacity) was not measured in a browser.

### 6. Maps without a mesh

They get the circle, as do bursts with no floor near them (2 of 65 smokes, 1 of 56 fires). Today that is de_rooftop among our demo maps, de_chalice (empty file), and the 25 picker entries not on this PC until they are downloaded. The CS:GO meshes of six Workshop maps can serve once a demo of each confirms the alignment their radars show.

### 7. A script to keep

`tools/navmesh/extract-navmesh.js`, in the style of `tools/radars/extract-radars.js`, Node only and without Source 2 Viewer (it reads VPK files itself, nested ones included), about 300 lines:

- Arguments: `--cs2 <game/csgo folder>`, `--workshop <folder>`, `--out <folder>` (default `services/IxigoUi/src/reactapp/public/navmeshes/`), then official map names or Workshop ids.
- Official map: `maps/<map>.vpk`, file `maps/<map>.nav`. Workshop id: each `maps/<map>.vpk` inside the item's package, file `maps/<map>.nav` inside it; a nav outside the map package is ignored, an empty one (under 1 KB) reported.
- Reads versions 30 to 36 (CS2) and 16 (CS:GO, marked `"format": "csgo"` until a demo confirms it); fails loudly when counts do not add up (the KV3 skipping relies on the end marker).
- Keeps hull 0, rounds vertices to whole units, writes `<map>.json.gz` (the viewer decompresses it with `DecompressionStream`, as it does replays), and merges an entry into `navmeshes.json`: file, nav version, areas, `game_version`, `workshop_id`.
- Prints the area count and size, the share of area centres on the radar's floor when the radar has a transparent background, and with `--demo <file>` (needs demoparser2) the floor check of section 3.

The prototype it would start from is `ix037\vpk.js`, `nav.js`, `nav16.js`, `mesh-export.js` and `floor-check.js`; the viewer's side would port `navgeo.js` to TypeScript.

### 8. Surprises

- **Public readers stop at version 35.** The Rust crate cs2-nav 0.3.20 rejects anything above 35, and awpy's source pages were not reachable; Source 2 Viewer's reader (MIT) handles 36, with KV3 blocks in it.
- **Seven Workshop packages carry only a CS:GO mesh**, left over from their port; CS2's bots do not use version 16, but it still describes the floor.
- **The mesh has traps for a naive fill:** slivers too thin to hold a cell, box tops and ledges with no link down, a lookup that picks a box top over the floor when its tolerance is generous (40 units picked Mirage's boxes; 16 is right), and stacked floors where the point lies over a gap in its own floor (Lake's houses: the first lookup dropped two smokes 174 units into a basement).

## Options

| Option | Pros | Cons |
|---|---|---|
| A. Nav fill in the browser | format unchanged; tuned without rebuilding replays; same pattern as the radars (a tool script, a static file per map); 5 ms per smoke | 20 to 100 KB more per map view (310 KB on Whiterun); phones compute too |
| B. Nav fill in the builder, shapes in the replay | the viewer only draws; 4 to 5 KB per replay | meshes in the dem-manager image; format change; growth by walking distance costs 57 to 80 KB or needs a cruder circle clip; tuning needs rebuilds |
| C. Circles only | nothing to ship or compute | crosses walls and fills the next room; Marco asked for realistic |

## Recommendation

Option A. Ship each map's mesh as `public/navmeshes/<map>.json.gz` from a new `tools/navmesh/extract-navmesh.js` (section 7), compute a smoke's cells when it first appears with the parameters above (144 area, 250 cap, 80 up, 128 down; fires 140, 190, 24 up), draw them as a soft cloud with the growth, fade and HE hole rules of section 4, and fall back to the circle with no mesh or no floor. Keep the parameters in one constants file so Marco can tune them by eye. For fires, use IX-036's real cells if it succeeds; otherwise this same fill. If accepted, the choice is worth an ADR (a per-map asset beside the radar, the replay format unchanged).

## Open points

- **Size and cap by eye:** the kills through smoke cannot settle them. Marco watches a few rounds he remembers (or compares with CS2's own top view) and tunes 144, 250 and the HE hole (120 units, 1 s plus 2 s).
- **Smoke over ground nobody walks on** (over railings, drops, water) is not drawn, and smokes in narrow alleys with boxes (Mirage's window smoke) come out as long strips. Possible fixes: a lower cap, or letting the cloud cross small gaps; to judge on the viewer.
- **Maps not on this PC:** de_rooftop (in our demos) and 11 other official names are missing from the current install, and 13 Workshop items are not downloaded. They need a download in Steam, or Marco copies the files from the game server; until then, the circle.
- **The six CS:GO meshes** are aligned with their radars but not checked against a demo (no local demo on those maps).
- **Old demos on older map versions:** 98% of the 2024 Mirage positions fit today's mesh; IX-004's caveat on map changes applies here too.
- **The browser:** time on a phone and the drawing cost, measured once the viewer draws smokes.
- **Two-floor maps** (Nuke, Vertigo): the cloud carries its floor's height, so it can be drawn on the matching radar floor; not tried.
- **IX-036** decides whether fires use this fill.

## Sources

- ValveResourceFormat (Source 2 Viewer), `ValveResourceFormat/NavMesh/NavMeshFile.cs`, `NavMeshArea.cs`, `NavMeshConnection.cs`, `NavMeshLadder.cs`, https://github.com/ValveResourceFormat/ValveResourceFormat/tree/master/ValveResourceFormat/NavMesh (MIT), read 2026-12-15.
- cs2-nav 0.3.20, `nav.rs`, https://docs.rs/cs2-nav/latest/src/cs2_nav/nav.rs.html, read 2026-12-15 (versions 30 to 35).
- gonav, `parser.go`, https://github.com/mrazza/gonav (CS:GO nav layout; read only, AGPL-3.0), read 2026-12-15.
- "CS2 update changes smokes to match those in CS:GO", https://esports.gg/news/counter-strike-2/cs2-update-changes-smokes-to-match-those-in-csgo, from a search result summary on 2026-12-15 (not opened).
- Smoke grenade, https://csdb.gg/weapon/smoke-grenade ("lasting ~18 seconds"; no radius), read 2026-12-15.
- HE clearing smoke for 2 to 4 s: https://www.wepc.com/news/cs2-smokes-could-be-more-complex-than-we-think/ and https://dignitas.gg/articles/cs2-smokes-explanation-and-tips, from search result summaries on 2026-12-15 (not opened).
- Game files of the install on this PC (game version 1.42.0.1): `maps/*.vpk`, `pak01_dir.vpk` (`scripts/weapons.vdata`, `scripts/explosion_types.vdata`), the 22 Workshop packages; read 2026-12-15.
- The five demos above, read 2026-12-15 with the scripts in Method.
