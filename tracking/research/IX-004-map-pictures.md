# IX-004 Map pictures

**Status:** done (2026-12-13, task 02 of iteration 2; corrections in the addendum).

## Question

For each map we play, where does the top-down picture come from, and how is it aligned with the game's coordinates? What do we show for a map that has no picture?

## Findings so far

**How alignment works.** Valve ships, for each map, an overview file (`resource/overviews/<map>.txt`) with `pos_x`, `pos_y` (the game coordinate of the picture's top left corner) and `scale` (game units per pixel), and a radar picture (`<map>_radar`). A player at game position (x, y) is drawn at pixel ((x minus pos_x) / scale, (pos_y minus y) / scale). Maps with two floors (Nuke, Vertigo) have a second picture and a height that separates them.

**Official maps.** Overview files and radar pictures are inside the game's own packages in `E:\SteamLibrary\steamapps\common\Counter-Strike Global Offensive\game\csgo`. The pictures are in Valve's compiled texture format (`.vtex_c`); Source 2 Viewer's command-line tool converts them to PNG.

**Workshop maps.** Each downloaded map is one package in `E:\SteamLibrary\steamapps\workshop\content\730\<workshop id>\`. A scan of the 22 CS2 Workshop maps on this PC on 2026-12-13 (searching the package directory for overview and radar entries):

| Has an overview and a radar | Has neither |
|---|---|
| de_safehouse (3070550406), ar_dizzy (3070553020), de_stmarc (3070562370), de_lake (3070563536), gg_baggage (3070593234), de_shortdust (3070612859), st_mark door (3070852091), de_vandal (3071899764), gd_rialto (3085490518), cs_minecraft_landscape (3095875614), de_westwood (3108198185), cs2_whiterun (3114023815), de_ravine (3121051997), de_memento (3165559377), de_overpass workshop (3219506727) | de_brewery (3070290240), de_bank (3070581293), de_mutiny (3070766070), de_assembly (3071005299), cs_rush_d (3077752384), de_foroglio (3132854332), cs_museum_d (3276538015) |

Several of our most played maps are in the second column (Foroglio, Bank, Rush, Brewery), and some maps we played are not downloaded on this PC at all.

**Maps without a picture.** We have hundreds of demos: every position every player stood on draws the map's walkable area. Accumulated over all demos of a map (or over the demo being watched) it gives a recognisable floor plan, lit where people walk, for any map, including future ones.

## Open points

- Extract an official overview and radar with Source 2 Viewer and check the alignment against positions from a demo (the measurement task of the first iteration).
- Whether the Workshop overviews follow the official format.
- Where the footprint picture is computed (once per map in a script, or by the viewer from the demo's own positions) and how good it looks with one demo.

## Addendum 2026-12-13: measured (iteration 2, task 02)

Done by an agent with Source 2 Viewer's command-line tool 21.2 (MIT license, `cli-windows-x64.zip` from the project's GitHub releases), kept outside the repository. The extraction is a script, `tools/radars/extract-radars.js` (see its README).

- **de_inferno (official):** `resource/overviews/de_inferno.txt` and `panorama/images/overheadmaps/de_inferno_radar_psd.vtex_c` in `game/csgo/pak01_dir.vpk`; `pos_x` -2087, `pos_y` 3870, `scale` 4.9; a 1024 by 1024 picture with a transparent background. Of 9,179 positions from two de_inferno demos (patches 13952 and 14201), none falls outside the picture or on a transparent pixel; a scale 2% off misses 11 to 13%, so the numbers are the best fit. The formula of the findings above works unchanged. The September 2025 demo has 6% of its positions in a strip east of A site that today's radar does not draw, probably a map change since.
- **Correction: every one of the 22 Workshop maps on this PC has an overview and a radar.** The seven in the "has neither" column are split packages (`<id>_dir.vpk`), which the first scan missed. Also: 3070852091 is de_chalice, and 3219506727 is a second Lake, not Overpass.
- **Two Workshop items can share a map name.** Our de_lake demo was played on 3219506727 (the demo header's `addons` names it), whose overview aligns (`pos_x` -2419.096, `pos_y` -7451, `scale` 5.2; spawns and bomb plants land in their boxes); 3070563536 carries the old CSGO numbers and puts every position off the picture. The radar must come from the item the server plays; the viewer can compare the header's `addons` with the radar's Workshop id.
- **Workshop format:** the same KeyValues file and meaning; the texture name varies (`_radar_tga`, `_radar_png_<hash>`, `_radar_spectate_tga`) and so does the picture size (512, 1000, 2048). The formula works in the picture's own pixels (checked with spawn points on de_brewery's 2048 radar), not normalised to 1024.
- **Two floors:** `verticalsections` with `default` and `lower` in de_nuke (split at height -495), de_vertigo (11700), de_train (-50), ar_baggage and Workshop cs_militia; the lower picture is `<map>_lower_radar_psd`. Not yet checked against a demo.
- `radars.json` entries: `image`, `pos_x`, `pos_y`, `scale`, `width`, `height`, `source`, `game_version` (from the game's `steam.inf`, to compare with a demo's patch), `workshop_id` for Workshop maps, `floors` for two-floor maps.

The walked area (ADR-002, option B) matters less than expected: it stays for maps not downloaded on this PC and for future maps.
