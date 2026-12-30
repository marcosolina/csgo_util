# Map builder

Makes the files of a CS2 map as the game draws it (its walls, objects, textures, light and sky) for the 3D view of the replays and for the picture of what a player sees ([ADR-010](../../tracking/decisions/ADR-010-real-maps-on-demand.md)). dem-manager runs it when a map is first needed; it can also be run by hand. What it writes is described in [FORMAT.md](FORMAT.md), read by the page's `src/services/real-maps/` and drawn by `src/contents/replay/view3d/real/`: change them together.

Nothing of the game is in this repository or in an image: the files are made from a CS2 that is installed somewhere, and stay on the machine that made them.

## Run it

Node 22.18 or later runs the TypeScript as it is. `npm install` brings `sharp`. Source 2 Viewer's command-line tool ([s2v.app](https://s2v.app), MIT) reads the game's packages: on the development PC it is `C:\Users\marco\ixigo-local\s2v\Source2Viewer-CLI.exe`, in dem-manager's image `/s2v/Source2Viewer-CLI`.

```bash
npm install
# From a game installed on this machine
node build-map.ts --map de_mirage --game "<Steam>/Counter-Strike Global Offensive/game/csgo" --s2v <Source2Viewer-CLI> --out <folder>/de_mirage
node build-map.ts --map de_lake --workshop 3219506727 --game <game/csgo> --s2v <Source2Viewer-CLI> --out <folder>/de_lake@3219506727
# From a game on another machine, through its server-helper (what dem-manager does)
node build-map.ts --map de_mirage --helper http://<host>:8089/ixigohelper --s2v <Source2Viewer-CLI> --out <folder>/de_mirage
```

| Option | Meaning |
|---|---|
| `--map` | The map as the demos name it. An item can name its map otherwise (`cs_rush_d_prefab` is `cs_rush_d` in its item): the nearest name in the item is taken |
| `--workshop` | The Workshop item's number; without it the map is one of the game's own |
| `--game`, `--items` | The game's `game/csgo` folder, and the folder of its Workshop items (by default the one Steam has beside it) |
| `--helper` | Instead of `--game`: server-helper's address with its context path. It answers signed calls alone: the key is taken from `IXIGO_SECURITY_KEYS` ([docs/security.md](../../docs/security.md)) |
| `--out` | The map's own folder. It is made beside (`<out>.<some letters>.making`) and renamed at the end, so a build that stops half way leaves the old one |
| `--work` | Where the game's files are put meanwhile (one to five gigabytes): a temporary folder, removed at the end, unless one is named here; nothing in it is used again |
| `--if-changed` | Does nothing when the folder was made from the files the game has now, by the same version of the builder |

A map takes 30 seconds to 5 minutes, up to 8 GB of memory (give Node room: `--max-old-space-size=9000`) and 20 to 230 MB. The exit code is 5 when the Workshop item has no such map, 6 when server-helper went away or a download was cut, which can go well another time, and 1 for any other failure. A texture or a model that cannot be read is left out, and a Workshop item with a file whose name leads out of its folder is refused.

Large maps on a PC: `BUDGET` in `build-map.ts` says how much of the graphics card the pictures may take (1.5 GB); a map with more gets smaller ones.

## How it works

1. **The files** (`src/gameFiles.ts`): the map's package, and what it names in the game's shared ones (`csgo` and `core`), looked up until nothing is missing. A Workshop item's own textures come before the game's, and so do those of a community map that the game itself ships for now, which are in packages of their own (`csgo_community_addons/<map>`).
2. **The world** (Source 2 Viewer's glTF export, `src/gltf.ts`, `src/pieces3d.ts`): the surfaces with their materials; the tints and the light's coordinates, which the export leaves out, come from the map's own lists.
3. **The surfaces** (`src/surfaces.ts`, `src/simplify.ts`): gathered by material, dense ones thinned by no more than anybody can see, and once more for what is seen from far away. Every vertex keeps the height at which the cut from above takes it: small objects and boulders go whole.
4. **The light** (`src/light.ts`, `src/sky.ts`): the game's own pictures of it, and where the sun reaches. What is not on them (loose objects, plants) gets the light of the surfaces around it.
5. **The materials** (`src/materials.ts`, `src/textures.ts`): up to three layers mixed by their heights, corrected as the game corrects them. The arithmetic follows the shaders of [ValveResourceFormat](https://github.com/ValveResourceFormat/ValveResourceFormat) (MIT).
6. **The files written** (`src/write.ts`).

Raise `BUILDER` in `build-map.ts` when the maps should all be made again: dem-manager compares it, with the game's files, the first time each map is asked for after a start and then once a day.

## Tests

`npm test` (Node's own test runner) and `npm run check` (types). dem-manager's image build runs the type check. The routes, the making of a map and the page are checked by `tools/automated-tests`.
