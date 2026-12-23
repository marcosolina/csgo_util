# Glossary

Terms this work uses, explained once. Added the first time a term appears.

| Term | Meaning |
|---|---|
| Demo (`.dem`) | The recording the game server makes of a map: every entity's state and every game event, tick by tick. The game can play it back; our parsers read it. |
| Tick | One step of the game server's simulation. CS2 runs 64 ticks a second, and a demo's tick numbers continue the server's count, so they do not start at zero. |
| demoparser2 | `@laihoe/demoparser2`, the Rust library with a Node binding that reads CS2 demos; our stats parser uses it. |
| Radar, overview | The top-down picture of a map that the game shows in the corner, and the file (`resource/overviews/<map>.txt`) that says where the picture sits in game coordinates (`pos_x`, `pos_y`, `scale`). |
| Workshop map | A map made by the community and downloaded from the Steam Workshop by its id. It may or may not include a radar. |
| VPK | Valve's package format: an archive of game files. Official maps live in the game's packages, each Workshop map in its own. |
| `.vtex_c` | Valve's compiled texture format, how pictures are stored in the packages; Source 2 Viewer converts it to PNG. |
| Source 2 Viewer | An open source tool (ValveResourceFormat) that opens Valve's packages and converts their files; it has a command-line version. |
| Footprint | Our fallback picture for a map without a radar: every position players stood on, drawn as the walkable area. |
| Walking skeleton | The thinnest version of a feature that goes through the whole chain from end to end, built first to prove the riskiest parts. |
| WebGL2 | How a web page draws with the graphics card: the page sends it shapes and pictures, and small programs of its own (shaders) say where each corner goes and what colour each pixel has. Every browser has it since 2021. The replay's 3D view is drawn with it. |
| Evaluator | The separate agent that checks a task against its `Done when` list on the running system ([evaluator.md](evaluator.md)). |
| Item definition index | The game's number for an item type (61 is the USP-S, 49 the C4), the same in every demo whatever the skin. The demo gives it for the weapon each player holds (`item_def_idx`) and for each bullet; the game's `items_game.txt` names it, and that name finds the weapon's icon. |
