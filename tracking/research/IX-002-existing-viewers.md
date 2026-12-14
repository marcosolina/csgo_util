# IX-002 Existing 2D demo viewers

## Question

Is there a player we can use in the browser to watch our recorded games from above (players as dots on the map, shots, grenades, smokes, fires), as in the screenshot Marco shared on 2026-12-13?

## Short answer

Several exist, but none fits: they draw on Valve's official radar pictures, while most of our CS2 games are on Workshop maps, and none plugs into the IxiGo UI or reads the demos where they already are. We build our own, learning from them (see [IX-003](IX-003-parser-feasibility.md) for feasibility).

## Findings

| Viewer | Kind | Notes |
|---|---|---|
| CS2 Replays (cs2-replays.pages.dev) | Free, in the browser | Draws positions and events on Valve's official radars. Source not public. |
| DemoLens | Free, in the browser | Parses the demo inside the browser (WebAssembly), so nothing is uploaded. Source not public. |
| op.gg 2D replay | Commercial site | Only for matches on their site. |
| shuji-koike/csgo | Open source, in the browser | CS2 support marked experimental. |
| CS Demo Manager | Open source (MIT), desktop app | The closest to Marco's screenshot: positions, kills, shots, grenade effects; a custom map can be given its own radar and alignment. Not in the browser. |
| healeycodes write-up | Article | Rendering demos in the browser: parsing in the browser with WebAssembly was too slow for him; radar pictures extracted from the game files with Source 2 Viewer. |

Our maps (CS2 demos on the NAS on 2026-12-13, 533 in all): the most played are Workshop maps: de_foroglio 27, gd_rialto 25, de_shortdust 24, de_bank 24, cs_rush_d_prefab 23, de_lake 22, de_stmarc 21, de_brewery 20. Official maps account for roughly a fifth: de_inferno 52, de_nuke 29, de_dust2 12, de_train 10, de_mirage 8, de_overpass 7, de_vertigo 4 and a few others.

What to do better than them: every map we play shows something useful, Workshop maps included; it opens from the Dem files page with one click, no upload; the demo is parsed once on the server, so the browser only downloads a small file.

## Sources

Checked 2026-12-13: [CS2 Replays](https://cs2-replays.pages.dev/about/), [DemoLens](https://freedom251.com/apps/demolens/), [op.gg 2D replay](https://op.gg/cs2/2d-replay), [shuji-koike/csgo](https://github.com/shuji-koike/csgo), [CS Demo Manager](https://sourceforge.net/projects/cs-demo-manager.mirror/), [Rendering Counter-Strike demos in the browser](https://healeycodes.com/rendering-counter-strike-demos-in-the-browser).
