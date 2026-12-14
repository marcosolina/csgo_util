# IX-035 Weapon icons

**Status:** done (2026-12-14, iteration 3, research phase).

## Question

For IX-033 (the weapon each player holds, as a small icon above the name, and the moment of each shot): where can the weapon icons come from, in what format, how do the weapon names a demo gives map to them, and how do they draw on the replay's canvas at the viewer's sizes, on a desktop screen and on a phone?

## Short answer

The game ships them: `panorama/images/icons/equipment/` in `game/csgo/pak01_dir.vpk` holds 101 vector icons, the ones the CS2 HUD uses for the kill feed and the buy menu, including every one of the 66 weapons the game defines (every gun, the taser, all 23 knives, the 6 grenades, C4, the Medi-Shot). Source 2 Viewer's command-line tool turns them into plain SVG in about a second: white silhouettes, 32 units high, nothing else. The name rule is the game's own: icon file = item definition name without `weapon_` (`weapon_ak47` is `ak47.svg`). The demo gives the held weapon's item definition index (`item_def_idx`), which `scripts/items/items_game.txt` turns into that name, so no hand-made table is needed; `weapon_fire` and `player_death` give the name directly. Drawn on the canvas they are sharp at device pixel ratio 1 and 3 and cost well under a millisecond a frame. Recommended: one `public/weapons/weapons.json` (the 66 icons as path data plus the index table, 463 KB, 112 KB gzipped) written by a script beside the radar script, drawn with `Path2D` in white with a 1 px dark outline, in a box of about 16 to 32 by 6 to 13 CSS pixels that follows the dot size; a shot is a short muzzle flash at the end of the facing line and the icon turning yellow, for about 120 ms of real time.

## Method

Done on 2026-12-14 on the development PC, read-only on the game and the demos, everything in the session scratchpad folder `C:\Users\marco\AppData\Local\Temp\claude\s\527174921483\scratchpad\ix035\` (called `ix035\` below; it is not kept).

- **Tools:** Source 2 Viewer's command-line tool 21.2 (`21.2.7894+b995fe6e`, MIT), the CS2 install in `E:\SteamLibrary\steamapps\common\Counter-Strike Global Offensive\game\csgo` (`steam.inf` PatchVersion 1.42.0.1), demoparser2 0.42.3, Chromium 148.0.7778.96 through playwright-core 1.66, Node.
- **Listing:** `Source2Viewer-CLI.exe -i "<game/csgo>/pak01_dir.vpk" -l` (145,191 entries, under a second), searched for `.vsvg_c` and weapon names. `--vpk_search "icons/equipment/" -f panorama/` found the game scripts that load the icons.
- **Extraction:** `Source2Viewer-CLI.exe -i "<game/csgo>/pak01_dir.vpk" -f panorama/images/icons/equipment/ -o <out>/ -d -q` wrote 101 SVG files in 1.3 s. All 101 are kept as samples in `ix035\extract\panorama\images\icons\equipment\`. `-f scripts/items/items_game.txt` (no `-d`, it is already text, 8.8 MB) gave the item definitions.
- **Names:** `ix035\names.js` read 8 CS2 demos copied from the NAS (`C:\Users\marco\ixigo-local\demfiles\`, October 2023 to December 2026, patches 13952 to 14201, de_inferno, de_mirage, de_rooftop, de_cbble, de_lake): the player prop `active_weapon_name` every 16 ticks for living players, and the `weapon` field of every `weapon_fire` and `player_death`. `ix035\defidx.js` checked `item_def_idx` against `active_weapon_name`, and `ix035\spray.js` measured the gaps between a player's shots. demoparser2's own weapon table (`WEAPINDICIES` in `src/csgoproto/src/maps.rs` of its repository) was compared with `items_game.txt` by `ix035\mapping.js`.
- **Drawing:** `ix035\www\mock.html` draws players as `drawPlayers.ts` does (same dot radius and font formulas, canvas sized for the device pixel ratio as in `ReplayCanvas.tsx`) on crops of `public/radars/de_inferno.png`, with the icon above the name. `ix035\run.js` serves it locally and measures it at device pixel ratio 1 and 3, 5 cold runs each; `ix035\zoom.js` takes crops enlarged without smoothing; `ix035\path2d.js` measures the `Path2D` variant; `ix035\minify.js` and `ix035\compare.js` measure a lighter SVG and check it draws the same.
- **Script prototype:** `ix035\extract-weapons.js` does the whole extraction in one command and wrote `ix035\proto\weapons.json`.

Screenshots, all in `ix035\shots\`: `mock-dpr1.png` and `mock-dpr3.png` (the whole mock), `zoom-sceneA/B/C/D-dpr1.png` and `-dpr3.png` (the three styles and the larger box on de_inferno's A site), `zoom-light-*.png` (pale backgrounds), `zoom-shot-*.png` (a shot frame by frame), `zoom-phone-*.png` (phone size), `path2d-all-icons-dpr1.png` and `-dpr3.png` (every icon, white and in team colours, on the radar's grey and on a pale floor), `ak47-direct-dpr3.png` and `ak47-upscaled-dpr3.png` (the sharpness test).

## Findings

### 1. Where the icons are and what they look like

**`panorama/images/icons/equipment/*.vsvg_c` in `pak01_dir.vpk`, 101 files** (893 B to 55 KB compiled). They are the HUD's icons: the game's Panorama scripts load them as `file://{images}/icons/equipment/<name>.svg` (`loadout_grid.js`, `playerstats.js`, `hudwinpanel.js`, the kill feed layout `huddeathnotice.xml`). Nothing else in the packages fits: the other weapon pictures are coloured inventory renders (`panorama/images/econ/weapons/base_weapons/`, 68 files of about 135 KB, and 6,852 skin renders in `econ/default_generated/`), and there is no other weapon icon set.

What is in the folder:

| Group | Icons |
|---|---|
| Pistols (10) | glock, hkp2000, usp_silencer, p250, elite, fiveseven, tec9, cz75a, deagle, revolver |
| SMGs (7) | mac10, mp9, mp7, mp5sd, ump45, p90, bizon |
| Rifles and snipers (11) | famas, galilar, m4a1, m4a1_silencer, ak47, aug, sg556, ssg08, awp, scar20, g3sg1 |
| Heavy (6) | nova, xm1014, mag7, sawedoff, m249, negev |
| Knives (23) | knife (CT default), knife_t, knifegg (golden), bayonet, knife_css, knife_flip, knife_gut, knife_karambit, knife_m9_bayonet, knife_tactical, knife_falchion, knife_survival_bowie, knife_butterfly, knife_push, knife_cord, knife_canis, knife_ursus, knife_gypsy_jackknife, knife_outdoor, knife_stiletto, knife_widowmaker, knife_skeleton, knife_kukri |
| Grenades (6), C4, taser, Medi-Shot | flashbang, hegrenade, smokegrenade, molotov, decoy, incgrenade, c4, taser, healthshot |
| Armour and kit (8) | kevlar, armor, helmet, armor_helmet, assaultsuit, assaultsuit_helmet_only, heavy_armor, defuser |
| Kill causes (8) | inferno, planted_c4, prop_exploding_barrel, movelinear, stomp_damage, and world, worldent, trigger_hurt (these three are empty pictures) |
| Variants and other (22) | usp_silencer_off, m4a1_silencer_off, p2000, knife_bowie, knife_twinblade; loadout and menu pictures (clothing_hands, customplayer, melee, pet, spray0, flair0, disconnect); old game modes (ammobox, ammobox_threepack, dronegun, firebomb, grenadepack, grenadepack2, flashbang_assist) |

**Format:** `-d` gives the original SVG back as text (most are Adobe Illustrator 16 exports, the grenades, C4 and defuse kit a newer export), 103 B to 54 KB, 815 KB for the 101. They are **white silhouettes** (`fill="#FFFFFF"` or `white`), facing right, on a transparent background, 32 units high (a few 29 to 40) and 15 (smoke grenade) to 109.5 (AWP) units wide. A few grenade parts are half transparent (`fill-opacity` 0.4 to 0.85). The 66 weapon icons use only `<path>` elements (groups carry only ids, no transforms), which makes them easy to turn into canvas paths. Thirteen of them are auto-traced with very dense points (bizon, hegrenade, negev, scar20, mp7, ssg08, mag7, nova, sg556, tec9, sawedoff, mp9, p250) and make up two thirds of the bytes.

### 2. The names in the demo and the icon for each

**The game's own rule** (`GetDefName` in `loadout_grid.js`, the stats page in `playerstats.js`): the icon is `icons/equipment/<item definition name without "weapon_">.svg`. `items_game.txt` defines exactly 66 `weapon_*` items, and every one has its icon under that rule; none is missing.

**What the demo gives:**

- **Held weapon, player prop `active_weapon_name`:** a display name from demoparser2's own table keyed by item definition index (`AK-47`, `Desert Eagle`, `High Explosive Grenade`, `C4 Explosive`), except the default knives, which come out as `knife` and `knife_t`, and the golden knife as `Knife` (capital K). Never empty for a living player in 110,968 samples.
- **Held weapon, player prop `item_def_idx`:** the held weapon's item definition index (7 for the AK-47, 59 for the T knife). On de_cbble it pairs one to one with `active_weapon_name` (28 pairs, no conflict). `items_game.txt` maps that index to the definition name, so the icon follows with no table of our own. demoparser2's table (74 entries) covers the same 66 weapons, with the same indexes.
- **`weapon_fire.weapon`:** the class name, `weapon_ak47`, `weapon_knife_t`, `weapon_hegrenade` (grenade throws and knife swings are shots too). Strip `weapon_` and it is the icon file. The event also carries `user_active_weapon_name` and `silenced`.
- **`player_death.weapon`:** already without the prefix (`ak47`, `knife_t`), plus the kill causes `world`, `worldent`, `trigger_hurt`, `planted_c4`, `inferno`: exactly the kill feed's icon names.

**Every name seen on the 8 demos** (36 held weapons; 35 names in 6,236 shots; 33 in 348 kills): all have an icon.

| `active_weapon_name` | `item_def_idx` | Icon (= `weapon_fire` without `weapon_`, = `player_death`) | Shots | Kills |
|---|---|---|---|---|
| USP-S | 61 | usp_silencer | 454 | 17 |
| knife | 42 | knife | 175 | 1 |
| knife_t | 59 | knife_t | 94 | 1 |
| SG 553 | 39 | sg556 | 619 | 28 |
| Glock-18 | 4 | glock | 349 | 15 |
| M4A1-S | 60 | m4a1_silencer | 788 | 37 |
| AK-47 | 7 | ak47 | 613 | 32 |
| AWP | 9 | awp | 81 | 40 |
| AUG | 8 | aug | 360 | 27 |
| P90 | 19 | p90 | 510 | 16 |
| Desert Eagle | 1 | deagle | 134 | 11 |
| SSG 08 | 40 | ssg08 | 41 | 10 |
| XM1014 | 25 | xm1014 | 64 | 10 |
| C4 Explosive | 49 | c4 | 0 | 0 |
| SCAR-20 | 38 | scar20 | 173 | 22 |
| Flashbang | 43 | flashbang | 108 | 0 |
| Tec-9 | 30 | tec9 | 163 | 8 |
| Smoke Grenade | 45 | smokegrenade | 79 | 0 |
| P250 | 36 | p250 | 170 | 6 |
| FAMAS | 10 | famas | 122 | 4 |
| High Explosive Grenade | 44 | hegrenade | 104 | 2 |
| Incendiary Grenade | 48 | incgrenade | 49 | 0 |
| Negev | 28 | negev | 416 | 6 |
| Galil AR | 13 | galilar | 151 | 4 |
| P2000 | 32 | hkp2000 | 30 | 1 |
| Five-SeveN | 3 | fiveseven | 95 | 7 |
| R8 Revolver | 64 | revolver | 30 | 6 |
| Molotov | 46 | molotov | 29 | 0 |
| G3SG1 | 11 | g3sg1 | 76 | 2 |
| MP5-SD | 23 | mp5sd | 63 | 2 |
| MP9 | 34 | mp9 | 38 | 3 |
| Sawed-Off | 29 | sawedoff | 12 | 2 |
| MAC-10 | 17 | mac10 | 21 | 0 |
| Decoy Grenade | 47 | decoy | 13 | 0 |
| Nova | 35 | nova | 4 | 1 |
| Dual Berettas | 2 | elite | 8 | 0 |

Kill causes seen only in `player_death`: `world` 23 (falls and the like), `inferno` 1 (molotov and incendiary fire), `planted_c4` 1, `trigger_hurt` 1, `worldent` 1. The other 30 weapons not seen on these demos (M4A4, the other SMGs and heavy weapons, CZ75-Auto, taser, Medi-Shot, the golden knife and the 20 knife models) follow the same rule and all have an icon.

**Names without an icon:** none for anything a player can hold today. **Skins** do not matter: a skin is a paint on the same item definition, so the index and the icon stay the weapon's. **Knife models** (Karambit, Butterfly and the others) are their own definitions (500 to 526) and each has its own icon; on our server everyone holds the default `knife` or `knife_t`. A future weapon, or an index missing from the table because the script was not run again after a game update, should simply draw no icon (the name stays, as today), and the builder's `check-replays` could list unknown indexes.

### 3. Drawing on the canvas

**Loading** (40 icons, the most held first, as `Image` objects from a local HTTP server, cold cache): 87 to 122 ms, median about 102 ms, 571,555 bytes; `decode()` afterwards takes 0.1 to 0.3 ms, so they are ready when loaded. The `Path2D` variant (one JSON with all 70 icons tried) took 9 ms to fetch and 4.4 to 4.8 ms to build every path. Chromium rounds an SVG's `width="88.5px"` to a natural width of 89, so the aspect ratio should come from the `viewBox` (0.6% off otherwise).

**Sharpness.** Drawn with `drawImage` on a canvas sized in device pixels, Chromium re-rasterises the SVG at the drawn size. For the AK-47 at 24 CSS px wide at device pixel ratio 3, 32% of its pixels are soft edges (185 of 576), against 97% for the same icon rasterised at 1x and enlarged (989 of 1,016): `ak47-direct-dpr3.png` against `ak47-upscaled-dpr3.png`. `Path2D` is vector drawing, sharp by construction (`path2d-all-icons-dpr3.png`). Both are sharp at ratio 1 and 3; nothing must be pre-rasterised at a fixed size.

**Cost per frame** (10 icons on a 900 by 900 canvas, 300 frames, with a pixel read after each batch so the work is really done):

| Way of drawing | Ratio 1 | Ratio 3 |
|---|---|---|
| SVG image with a shadow blur (as the names) | 0.17 ms | 0.54 ms |
| SVG image, plain | 0.07 ms | 0.08 ms |
| Outlined bitmap, cached per icon and size | 0.11 ms | 0.63 ms |
| `Path2D`, dark stroke then white fill | 0.22 ms | 0.63 ms |
| Only the 10 names, for comparison | 0.014 ms | 0.024 ms |

All under 1 ms of a 16.7 ms frame.

**Legibility** (`zoom-scene*`, `zoom-light-*`, `zoom-phone-*`):

- At ratio 3 (the iPhone, a laptop at 300%) icons 16 to 24 px wide are crisp and every weapon is recognisable, even at phone size (dot radius 4, a 16 px box).
- At ratio 1 a rifle 24 px wide is only about 8 px high: the kind reads (rifle, pistol, knife, grenade, C4), but an AK-47 and an M4A1-S look alike. A box of 32 by 12 (`zoom-sceneD-dpr1.png`) tells them apart. Grenades are narrow (15 by 32 units), so they reach the box's height, not its width.
- **Style.** A: white with the names' shadow blur reads on the dark radar but fades on a pale floor (and so do the names there). B: white with a 1 px dark outline reads everywhere tried: the radar's greys, the white arch at B site, a #d9d9d9 floor, a well walked area. C: team colour with outline reads too, but repeats the dot's colour and gives up the white that matches the names. B is the one to use.

**The moment of a shot** (`zoom-shot-dpr3.png`, frames at 0, 40, 80, 120 and 200 ms): a small pale yellow cone with a soft orange glow just past the end of the facing line, fading over about 150 ms, together with the icon drawn yellow for 120 ms. Both show clearly at desktop and phone size. Measured on the 8 demos (median gap between a player's consecutive shots with the same weapon), a spray fires every 7 ticks (109 ms) with the AK-47, M4A1-S and SG 553 and every 5 ticks (78 ms) with the P90 and Negev, so during a spray the flash stays lit, which reads as "spraying". The duration should be in real time, not game time: at 8x speed 150 ms of game time is under 20 ms on screen, one frame or none. Knife swings and grenade throws are also `weapon_fire` events: they should get no muzzle flash (a throw is IX-011's flight; a swing could get a short arc, or nothing). `silenced` could make the flash smaller for the USP-S and M4A1-S.

### 4. What to ship, and the licence

| Option | Files in `public/` | Size (raw / gzipped) | For | Against |
|---|---|---|---|---|
| A. The 66 SVG files as extracted, drawn as `Image` | 66 `.svg` | 705 KB / 204 KB | The game's files untouched; any `<img>` can show them too | 66 requests (about 40 per replay); asynchronous loading; the outline needs an off-screen tinting pass, cached per size |
| B. As A, with the Illustrator metadata dropped and numbers rounded to 2 decimals | 66 `.svg` | 470 KB / 123 KB | Same drawing (0.19% of pixels differ at 96 px high, mean over 101 icons) | Same as A |
| C. One `weapons.json`: the index table plus each icon's path data (2 decimals), drawn with `Path2D` | 1 `.json` | 463 KB / 112 KB | One request, loaded with the radars; drawing is synchronous; tint and outline are just `fill` and `stroke`; React panels (IX-013, a kill feed) can render the same paths as inline `<svg>` | All 66 icons load even if a replay uses 25; not the game's file format |
| D. PNG at a fixed size | 66 `.png` | About 57 KB at 32 px high, 190 KB at 96 px (measured on 70) | Small | Needs a rasteriser in the script; blurry when drawn larger than made, or large when made for ratio 3 |

The UI's Spring host does not compress (no `server.compression` in `csgo_props` or in the UI's resources), so raw sizes are what a browser downloads on the first visit; after that the browser's cache serves them. A replay itself is about 0.15 to 1 MB gzipped (IX-003).

**The script** would sit in `tools/weapons/extract-weapons.js` with a README, like the radars, and needs only Node and Source 2 Viewer:

```bash
node tools/weapons/extract-weapons.js \
  --cs2 "E:/SteamLibrary/steamapps/common/Counter-Strike Global Offensive/game/csgo" \
  --s2v "C:/tools/s2v/Source2Viewer-CLI.exe"
```

It extracts `panorama/images/icons/equipment/` (with `-d`) and `scripts/items/items_game.txt` into a temporary folder, takes every `weapon_*` definition from `items_game.items`, keeps `<name without weapon_>.svg` for it, refuses an icon that has anything but plain paths (so a change by Valve is noticed), rounds the path numbers, and writes `public/weapons/weapons.json`:

```json
{
  "game_version": "1.42.0.1",
  "items": { "1": "deagle", "7": "ak47", "59": "knife_t", "507": "knife_karambit" },
  "icons": { "ak47": { "w": 88.5, "h": 32, "paths": [{ "d": "M86.47,4.43V8.46l1.42,.15...", "evenodd": true }] } }
}
```

The prototype (`ix035\extract-weapons.js`, 113 lines, the KeyValues reader of `extract-radars.js`) did all of it in 1.7 s: 66 definitions, 66 icons, none missing. It needs running again only when a game update adds a weapon or redraws an icon; that would become a recurring change in the root `CLAUDE.md`, beside "Add a radar".

**Licence, in ADR-002's terms.** The same situation as the radars: Valve's artwork from the game's own files, extracted once on the development PC with Source 2 Viewer (whose MIT licence covers the tool, not what it extracts), kept in the UI of a private, non-commercial viewer for a group of friends. The package carries no licence text for them. Icons downloaded from community sites would raise the licensing question of ADR-002's option C, with no gain: these are the icons every CS2 player knows from the kill feed.

## Recommendation

1. **Source:** the game's HUD icons, extracted by a script `tools/weapons/extract-weapons.js` (option C above), one `public/weapons/weapons.json` beside `public/radars/`. ADR-002's decision covers it; a short addendum to ADR-002 (or a line in the iteration file) is enough, no new ADR.
2. **Names:** the replay builder records the held weapon as `item_def_idx` (a small integer per player and frame, cheap in a columnar format), and each shot as tick plus player; the UI looks the index up in `weapons.json`'s `items`. No hand-made table, skins and knife models included. If IX-034 prefers to keep `active_weapon_name`, the builder can map it through demoparser2's index table instead, at the cost of a 66-line table to maintain when demoparser2 is bumped. The format change goes into `FORMAT.md` and `replayInterfaces.ts` together, as IX-034 proposes for version 2.
3. **Drawing:** in `drawPlayers.ts`'s name pass, above the name: the icon fitted in a box `clamp(16, 3.5 × dot radius, 32)` CSS px wide and 0.4 of that high (about 29 by 11 on a desktop window, 16 by 6.4 on a phone), stroked dark (2 px divided by the scale, round joins) then filled white, each path's opacity respected. Build each `Path2D` on first use, not at module load (Jest's jsdom has no `Path2D`; the current tests only cover pure functions). Unknown index: no icon.
4. **A shot:** the muzzle cone at the end of the facing line and the icon in yellow, for about 120 ms of real time whatever the speed; guns and the taser only.
5. **Check on Marco's iPhone** in the iteration's evaluation, as for iteration 2.

## Open points

- **Safari:** `Path2D` from SVG path data, and stroke and fill on it, are standard and the iPhone drew everything else of iteration 2, but this spike only ran Chromium. To check on the iPhone in iteration 3.
- **Size:** 13 auto-traced icons are two thirds of the 463 KB. A path simplifier (for example SVGO's path conversion, a dev dependency of the script only) or 1 decimal for those 13 (up to 16% of pixels differ at 96 px high, not measured at the drawn 30 px) could halve the file. Only worth it if the first load feels slow on the phone.
- **Where `item_def_idx` costs:** its time and size in the builder are IX-034's measurement.
- **Knife skins in `weapon_fire`:** whether a Karambit's shot says `weapon_knife_karambit` or `weapon_knife` is not seen on our demos (everyone has default knives). Irrelevant if the icon comes from the held weapon's index.
- **Later stories:** the kill feed (IX-010) can use `player_death.weapon` directly plus `inferno` and `planted_c4`; the team panel (IX-013) wants `kevlar`, `assaultsuit`, `defuser`. The script can take a list of extra icon names when those stories come.

## Sources

- Game files: `pak01_dir.vpk` of the CS2 install, PatchVersion 1.42.0.1, read on 2026-12-14: `panorama/images/icons/equipment/`, `scripts/items/items_game.txt`, `panorama/scripts/loadout_grid.vjs_c`, `panorama/scripts/stats/playerstats.vjs_c`, `panorama/layout/hud/huddeathnotice.vxml_c`.
- Source 2 Viewer command-line tool: https://s2v.app/ValveResourceFormat/guides/command-line.html (from the tool's help, 21.2).
- demoparser2's weapon table and `weapon_name` code: https://github.com/LaihoE/demoparser, `src/csgoproto/src/maps.rs` (`WEAPINDICIES`) and `src/parser/src/second_pass/collect_data.rs` (`find_weapon_name`), checked on 2026-12-14.
