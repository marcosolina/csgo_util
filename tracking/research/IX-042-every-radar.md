# IX-042 Every map's radar: what the game files give and whether it lines up with our demos

**Status:** done (2026-12-16, iteration 5, research phase).

## Question

Iteration 5 (IX-041) extracts the radar of every map on the development PC, as iteration 4 did for the navigation meshes. Before the plan: how many radars the game and Workshop files give, how big they are, whether each one lines up with the positions in our demos, and what to do when two Workshop items share a map name.

## Short answer

- `tools/radars/extract-radars.js`, run on every official map and every Workshop item on the PC, gives 39 radars (44 pictures with the lower floors) in 30 seconds, 15 MB in all: from 60 KB (ar_baggage's lower floor) and about 150 KB for the official maps to 1.4 MB (cs2_whiterun). Every picture is 1024 pixels wide except de_brewery (2048), de_chalice (1000), de_westwood and cs_minecraft_landscape (512).
- They line up with our demos: on one recent demo per map, 98 to 100% of the player positions fall on the drawn floor of Inferno, Dust2, Mirage, Train, Vertigo, Anubis, Ancient, Office, Italy, Cache and every Workshop map but one. Nuke, Overpass and Cobblestone score lower on the automatic check only because their dark floors look like the background; drawn on the radar, they line up (Cobblestone has a few positions just past its north and south ends).
- **de_chalice does not line up** with the item's numbers: the games land in the picture's top left corner, outside the drawn building. The picture is right and the scale about twice too big: measured numbers fit three games (see the addendum).
- **Two Workshop items named de_lake:** 19 games (2024-04-15 to 2026-04-13) are on item 3070563536, 3 (since 2026-04-27) on 3219506727. They have different coordinates: the older games fall 100% outside the newer item's radar, and 100% on their own. A demo's header names the item in `addons`, but the replay does not carry it yet.
- **Names:** the radar of Workshop item 3077752384 is `cs_rush_d`, but its demos name the map `cs_rush_d_prefab` (24 games); the radar must be stored under the name the demo gives. ar_pool_day keeps its radar in its own map package (`maps/ar_pool_day.vpk`), not in `pak01_dir.vpk`. de_poseidon, de_debris and de_eldorado ship no radar at all (only menu icons and screenshots).
- **Coverage:** of our 584 CS2 games, 478 (82%) get a radar with the item-aware lookup and the Rush name; 435 by plain map name. The other 106: 15 on de_chalice, 59 on 13 Workshop items not on the PC that Marco could subscribe to, 32 on official or community maps the game no longer ships.

## Method

- **Extraction:** the current `extract-radars.js` (Source 2 Viewer CLI 21.2) with every map name of `game/csgo/maps/*.vpk` and every folder of `workshop/content/730`, written to a scratch folder; CS2 version 1.42.0.1.
- **Demos:** the header (`parseHeader`) of each of the 1,453 demos on `X:\` (read only), keeping the 584 CS2 ones (`PBDEMS2`), grouped by map name and `addons`.
- **Alignment:** for each map with a radar, the newest demo of each (map, item) pair; player positions every 128 ticks from the first freeze end to the last round end, projected with the radar's `pos_x`, `pos_y`, `scale` (and the floor by altitude for two-floor maps); a position counts as on the radar when a pixel within 2 of it is drawn: not transparent and, for opaque Workshop pictures, more than a small distance from the colour of the picture's border.
- **Pictures:** for the maps that scored under 95%, the positions drawn over the radar (green on the drawn floor, red elsewhere) and looked at.

## Findings

### 1. What the files give

| Where | Radars | Notes |
|---|---|---|
| Official maps (`pak01_dir.vpk`) | 18 | ar_baggage, ar_shoots, ar_shoots_night, cs_italy, cs_office, de_ancient, de_ancient_night, de_anubis, de_cache, de_cbble, de_dust2, de_inferno, de_mirage, de_nuke, de_overpass, de_train, de_vertigo, rush_001; lower floors for ar_baggage, de_nuke, de_train, de_vertigo |
| An official map's own package | 1 | ar_pool_day (`maps/ar_pool_day.vpk`): the script does not look there yet |
| Official maps without a radar | 3 | de_poseidon, de_debris, de_eldorado |
| Workshop items with a package | 22 | 21 map names, de_lake twice; cs_militia has a lower floor; leftovers without a picture skipped (de_vandal_radar, de_minecraft_landscape, de_ravine_skybox) |
| Workshop items without a package | 67 | CS:GO-era items, nothing to read |

The Inferno picture extracted today is 134 KB against 137 KB in the repository (same numbers): the bytes differ, probably from the version of Source 2 Viewer, so a full run rewrites it.

### 2. Alignment

On the drawn floor, one demo per map (positions every 128 ticks):

| Score | Maps |
|---|---|
| 99.5 to 100% | de_inferno, de_dust2, de_mirage, de_train, de_anubis, de_ancient, de_ancient_night, de_cache, cs_office, de_assembly, de_shortdust, gd_rialto, de_bank, cs_rush_d (prefab), de_stmarc, de_brewery, de_lake (each on its own item), de_ravine, de_safehouse, de_vandal, cs2_whiterun, de_memento, ar_dizzy, de_mutiny, de_westwood, cs_museum_d |
| 97.7 to 99.2% | de_foroglio, cs_minecraft_landscape, cs_militia, cs_italy (0.7% outside the picture), de_vertigo |
| 56 to 85% (checked by eye: they line up) | de_nuke, de_overpass, de_cbble |
| 24% (does not line up) | de_chalice |

Official maps played while a Workshop item was loaded (de_nuke, de_mirage, de_dust2, de_inferno, de_overpass, de_train with the items of Shortdust, Foroglio, Vandal and others in `addons`) line up with the official radar just as well: the item in `addons` is not always the map's own.

de_memento's 5 games without `addons` (2024-07 to 2024-10) line up with the Workshop item's radar (99.3%).

de_chalice: the positions span 2,600 by 1,800 units and land in the picture's top left corner, on the dark grid, while the drawn floor is a building in the middle and the bottom right. A search over the three numbers finds a "perfect" fit only by shrinking the games into the building's largest room: not credible. The item's radar is probably of another version of the map. Chalice has no navigation mesh either (its file is empty).

### 3. Two items with one name

Only de_lake among our demos: 19 games on 3070563536, 3 on 3219506727. The radar and the mesh in the repository today are from 3219506727. A replay keyed by map name alone draws the 19 older games off the map. The mesh must follow the radar, or smokes and fires spread over the wrong floor.

### 4. Size

15 MB for the 44 pictures, against 2.4 MB for the 42 meshes. A replay loads one radar (two on a two-floor map): at most 1.4 MB (cs2_whiterun), most under 700 KB. Re-encoding (WebP, quantized PNG) would need a tool the scripts do not have today.

## Options

How to choose the radar (and the mesh) when two Workshop items share a map name:

| Option | How | For | Against |
|---|---|---|---|
| 1. By the demo's Workshop item | The builder copies the header's `addons` into the replay (a new optional field, ADR-004); the tools keep the item the server plays now under the map name and the other one under `map@item`; the viewer looks up `map@item` first, then the map name | Exact for all 22 Lake games; covers a map republished as a new item later | A change in the builder, the viewer's lookup and both tools |
| 2. By date | `radars.json` records the day the server changed item (2026-04-27); the viewer picks by the demo's date | No builder change | A guess: wrong if an old item is played again |
| 3. By fit | The viewer tries each radar of that name and keeps the one most positions land on | Nothing to record | A heuristic, more work at load, overlapping versions could fool it |
| 4. One per name, with a guard | Keep today's item only; when most positions fall outside the picture, draw the walked area | Simplest; never a wrong map | The 19 older Lake games keep the walked area |

The guard of option 4 is worth having with any option, for old demos of a map that has changed since.

## Recommendation

Option 1, with the guard. Extract every radar with an all-maps mode like the meshes' (the official maps' own packages included), store each under the map name its demos give, give de_chalice measured numbers (addendum), and keep the pictures as PNG (15 MB). Marco chose option 1 on 2026-12-16.

## Open points

- The two-floor maps (de_nuke, de_train, de_vertigo, cs_militia, ar_baggage) get both pictures now; using the lower floor stays with IX-015 (iteration 11).
- 13 Workshop items of our demos are not on the PC (bunker 3085200029, de_cbble_csgo 3070293560, pertormancer_test_coastline 3181655247, cs_assault 3070594412, cs_agency 3070584943, de_maginot 3195399109, de_mission 3084661017, de_thera 3121217565, de_highland 3150246494, de_biome 3075706807, de_codewise_cs2 3100864853, de_dust_hr 3127729110, de_sevirno_prefab 3157804628): 59 games. Marco can subscribe to them in Steam, then the same run extracts them.
- de_palais (12 games), de_edin, de_mills, de_whistle and the community maps named by name in `addons` (de_rooftop, de_jura, de_palacio, de_golden, cs_shelter, de_dogtown, cs_alpine, de_fachwerk, de_debris) are not in the install: walked area.

## Addendum 2026-12-16: Cobblestone

The evaluation of iteration 5's task 04 showed section 2 misread Cobblestone: its positions past both ends and in a passage fall on transparent pixels, not on a dark floor. The game ships two Cobblestone radars, `de_cbble_radar_psd` and `de_cbble_radar_tga`, and its overview says `"autogenerated_tga" "1"`: the `_tga` puts 100% of the 2026-12-07 game on its floor with the same numbers, the `_psd` 77%. The tool now takes the `_tga` picture when the overview has that flag. Nuke and Overpass do line up.

## Addendum 2026-12-16: Chalice

Marco asked whether Chalice's radar can be had after all. Drawn side by side, the walked area and the radar have the same shape (the long corridor across the bottom with its spur, the slanted wall on the left, the curved edge at the top right), and the games span 2,570 by 1,750 units, which fills the drawn floor (871 by 583 pixels) at about 3.0 units a pixel: the picture is right and the overview's scale, 6.22, about twice too big. A search anchored on the two outlines (the scale within 8% of 2.975, the offset within 48 pixels), scored on the share of positions on the floor and checked on the share of the floor within 64 units of a position (so it cannot shrink the games into one room), gives **pos_x -1512, pos_y 1585, scale 3.091**: on two games (2026-10-05 and 2024-05-20) 98.8% of the positions on the floor and 98.3% of the floor walked, against 4.0% and 2.1% with the item's numbers; on a third game the fit did not see (2025-01-06), 97.3% on the floor, the rest in the dark square at H6 to H7. Chalice gets its radar with these numbers (iteration 5, decision 3).

## Addendum 2026-12-16: Nuke and Overpass

Iteration 6 (IX-051) found that Nuke and Overpass scored low for another reason than the one in section 2: their pictures are transparent around the map, but the check took a colour for the background from the picture's border anyway, from Nuke's faint frame (a quarter opacity) and from four stray pixels at Overpass's edge, and dropped every pixel close to it, a third of Nuke's floor. `tools/radars/check-radars.ts` takes a background colour only from a border with next to no transparent pixel (the Workshop radars, which paint theirs); with it, both score 100% on every game of the development PC, and no other share moves. The conclusion stands: both radars line up.

## Sources

- Game files of CS2 1.42.0.1 and the Workshop items on the development PC, read with Source 2 Viewer CLI 21.2 (2026-12-16).
- The 584 CS2 demos on `X:\`, read only (2026-12-16).
- Scripts in the session's scratch folder (`iter5/demo-maps.js`, `align.js`, `overlay.js`, `fit.js`), not kept.
