# Weapons

`extract-weapons.ts` takes the weapon icons of the CS2 HUD (the white silhouettes of the kill feed and the buy menu) and the game's item definitions out of the CS2 game files, for the 2D replay viewer. It writes `services/IxigoUi/src/reactapp/public/weapons/weapons.json`: each weapon's icon as SVG path data, and the table from a weapon's item definition index to its icon. Every run rewrites the whole file.

## What you need

Node 22.18 or later, which runs TypeScript files as they are (nothing to install), and Source 2 Viewer's command-line tool, the same one the radars use (see `tools/radars/README.md`); version 21.2 was used to write this script. The icons and the definitions come from the CS2 install on the PC (`pak01_dir.vpk`), so nothing has to be downloaded from the Workshop. To type-check the tools after changing them: `npm install` once in `tools/`, then `npm run check` there.

## Run

```bash
node tools/weapons/extract-weapons.ts \
  --cs2 "E:/SteamLibrary/steamapps/common/Counter-Strike Global Offensive/game/csgo" \
  --s2v "C:/tools/s2v/Source2Viewer-CLI.exe"
```

It takes about a second. It extracts `panorama/images/icons/equipment/` (decompiled to SVG) and `scripts/items/items_game.txt` from `pak01_dir.vpk` into a temporary folder, deleted at the end, and prints how many weapons the game defines and how many got an icon. `--out <folder>` writes somewhere else; `--decimals <n>` keeps n decimals in the path data (2 by default: more makes the file larger and draws no sharper at the viewer's sizes). A weapon whose icon is missing, or whose SVG holds something the script does not handle, is reported and left out, the others are still written, and the exit code is 1. The same game files always give the same file, byte for byte.

## weapons.json

```json
{
  "game_version": "1.42.0.1",
  "items": { "7": "ak47", "42": "knife", "45": "smokegrenade", "59": "knife_t", "507": "knife_karambit" },
  "icons": {
    "ak47": { "w": 88.5, "h": 32, "paths": [{ "d": "M86.47,4.43V8.46l1.42,.15c.09,.2...", "evenodd": true }] },
    "flashbang": { "w": 30, "h": 32, "paths": [{ "d": "M...", "opacity": 0.4 }, { "d": "M...", "evenodd": true }] }
  }
}
```

`game_version` is the `PatchVersion` of the CS2 install the icons came from (a demo header's `patch_version` 14201 is version 1.42.0.1).

`items` maps every item definition whose name starts with `weapon_` (66 today: every gun, the taser, the 23 knives, the 6 grenades, C4 and the Medi-Shot) from its index, as a string key, to its icon name. The icon name follows the game's own rule (the HUD's Panorama scripts use it): the definition name without `weapon_`, so `weapon_ak47` (index 7) is `ak47`, and the default knives `weapon_knife` (42) and `weapon_knife_t` (59) are `knife` and `knife_t`. A skin does not change the index; the knife models (Karambit, Butterfly and the others, 500 to 526) are definitions of their own, each with its own icon. Several indexes may share an icon name; every icon in `icons` is used by at least one index.

`icons` holds, for each icon name:

- `w` and `h`: the size of the SVG's viewBox, in the icon's own units (32 high for most, 31.5 to 39.1 for the others; 15 wide for the smoke and incendiary grenades, 109.5 for the AWP). The origin is the top left corner, and the weapon faces right.
- `paths`: drawn in this order. `d` is SVG path data in those units, ready for `new Path2D(d)`. `evenodd: true` means filling with the even-odd rule (`ctx.fill(path, "evenodd")`); when absent the rule is nonzero, the default. `opacity`, present only when it is not 1, is the path's alpha from 0 to 1 (parts of the decoy, flashbang and molotov). There is no colour: the game's icons are all white, the script accepts only white paths, and the viewer picks the colour it draws them in.

To draw an icon in a box of W by H pixels, scale it by `min(W / w, H / h)` on both axes, then fill each path with its rule and opacity. No transform is stored and none is needed.

The file is written with one line per item and per icon, so a game update shows in a diff as the lines of the icons that changed. The path numbers are rounded to 2 decimals, and a relative command's numbers are rounded against the pen position already rounded, so every point stays within 0.005 units of the game's own drawing (without that, the errors of the traced icons add up to half a unit). The file is about 460 KB, 118 KB gzipped; the UI host does not compress it, so the raw size is what the first visit downloads, after which the browser's cache serves it.

## From a demo to an icon

The replay gives the weapon each player holds as its item definition index (`item_def_idx`, the player property demoparser2 reads): the viewer looks it up in `items` and draws `icons[items[idx]]`. An index that is not in `items` draws no icon, and the player's name is drawn as before. Events name the weapon instead: `weapon_fire.weapon` is `weapon_<icon name>` and `player_death.weapon` is `<icon name>`, except for the kill causes (`world`, `worldent`, `trigger_hurt`, `inferno`, `planted_c4`), which have no icon here.

## When to run it again

After a CS2 update that adds a weapon or redraws an icon: until then a new weapon's index is not in `items` and the viewer draws no icon for it. Running it after any update does no harm, since the same files give the same output: `git status` shows whether `weapons.json` changed, and a changed file is committed like a radar.

The script refuses an icon whose SVG holds anything but `<path>` elements filled white inside plain groups (a transform, a style, a gradient, a stroke, another shape, an arc command, a viewBox that does not start at 0 0), because the path data alone would then draw it wrongly. If an update brings one, the script needs extending for it.
