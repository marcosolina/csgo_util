# Radars

`extract-radars.js` takes a map's top-down radar picture and its alignment numbers out of the CS2 game files or a Workshop package, for the 2D replay viewer. It writes `<map>.png` into `services/IxigoUi/src/reactapp/public/radars/` and merges the numbers into `radars.json` in the same folder, keeping the entries already there.

## What you need

Node (any recent version, no `npm install`) and Source 2 Viewer's command-line tool: download `cli-windows-x64.zip` (or the build for your OS) from https://github.com/ValveResourceFormat/ValveResourceFormat/releases and unzip it anywhere outside the repository. It is MIT licensed; version 21.2 was used to write this script.

The maps must be on the PC: official maps come from the CS2 install, Workshop maps from `steamapps/workshop/content/730/<id>/`, so subscribe to a Workshop map in Steam (or start it once) before extracting it.

## Run

```bash
node tools/radars/extract-radars.js \
  --cs2 "E:/SteamLibrary/steamapps/common/Counter-Strike Global Offensive/game/csgo" \
  --s2v "C:/tools/s2v/Source2Viewer-CLI.exe" \
  de_inferno de_nuke 3219506727
```

Each argument is an official map name (read from `pak01_dir.vpk`) or a Workshop id (every overview in that package that has a radar picture). `--out <folder>` writes somewhere else, `--workshop <folder>` overrides the Workshop folder, which is otherwise found next to the CS2 install. A map that fails is reported and skipped, the others are still written, and the exit code is 1.

## radars.json

```json
{
  "de_nuke": {
    "image": "de_nuke.png", "pos_x": -3453, "pos_y": 2887, "scale": 7, "width": 1024, "height": 1024,
    "source": "official", "game_version": "1.42.0.1",
    "floors": [
      { "name": "default", "image": "de_nuke.png", "altitude_min": -495, "altitude_max": 10000 },
      { "name": "lower", "image": "de_nuke_lower.png", "altitude_min": -10000, "altitude_max": -495 }
    ]
  }
}
```

A player at game position (x, y) is drawn at pixel ((x minus pos_x) / scale, (pos_y minus y) / scale) of the picture, in the picture's own pixels: most radars are 1024 pixels wide, but some Workshop radars are 512, 1000 or 2048, and their numbers already match that size. `floors` is there only for maps whose overview has `verticalsections` (Nuke, Vertigo, Train, Militia and a few others): pick the floor whose altitude range holds the player's Z.

`game_version` is the `PatchVersion` of the CS2 install the picture came from (a demo header's `patch_version` 14201 is version 1.42.0.1). Old demos can be on an older version of a map, so a few positions may fall outside the current picture. `workshop_id` is the Workshop item the picture came from: a demo header's `addons` field names the item the server played, and two Workshop items can share a map name (there are two `de_lake` on this PC, with different numbers), so extract the one the server uses.

The script reads only the keys it needs from `resource/overviews/<map>.txt` (`pos_x`, `pos_y`, `scale`, `verticalsections`); the picture is `panorama/images/overheadmaps/<map>_radar_psd.vtex_c`, or `_radar_tga`/`_radar_png` in Workshop packages, and `<map>_<floor>_radar_*` for the other floors.
