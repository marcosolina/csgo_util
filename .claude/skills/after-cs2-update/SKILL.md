---
name: after-cs2-update
description: Bring IxiGo up to date after a Counter-Strike 2 update, checking the maps Valve added or removed (the CS2 server page's map list), the radars and navigation meshes that changed, the weapon icons, and the demo parser. Use when Marco says CS2 updated, a new season or operation came out, maps were added to or removed from the game, or a replay or the stats parse broke after an update.
---

# After a CS2 update

Each part of IxiGo that comes from the game files has a tool that reads them again; this skill runs each one in a mode that only compares, then writes what changed. The game server needs nothing: it installs the current CS2 at every start (`ixi_go`, `startCs2ServerAzure.sh`).

## Rules

The same as the `add-map` skill: Steam's item details in one request, never many Workshop pages; `X:\` read only, demos copied to the local stack's temporary demo folder `C:\Users\marco\AppData\Local\Temp\ixigo-demfiles\<night>\` first; no commit, push or pull request without Marco's go-ahead; show Marco in his Chrome and close the tabs.

## Paths

`CS2` = `E:/SteamLibrary/steamapps/common/Counter-Strike Global Offensive/game/csgo`, `S2V` = `C:/Users/marco/ixigo-local/s2v/Source2Viewer-CLI.exe`; `npm install` once in `tools/`. Scratch output goes in the session's scratchpad, never in the repository.

## Steps

1. **Is the PC up to date?** Steam must have finished updating CS2 and the subscribed Workshop items: `E:/SteamLibrary/steamapps/appmanifest_730.acf` has `"StateFlags" "4"` (installed, nothing pending), `E:/SteamLibrary/steamapps/downloading/` has no `730` folder, and `E:/SteamLibrary/steamapps/workshop/appworkshop_730.acf` has `"NeedsUpdate" "0"` and `"NeedsDownload" "0"`. If not, ask Marco to start Steam and wait. The version is `PatchVersion` in `$CS2/steam.inf` (the radars record it as `game_version`), the build `buildid` in the manifest.

2. **The map list.**

   ```bash
   node tools/maps/extract-maps.ts --cs2 "$CS2" --s2v "$S2V" --check
   ```

   It exits 0 when nothing changed. Otherwise it prints one line per change, the map's name and its command in brackets (`new: Italy (map cs_italy)`):
   - `new: ... (map <map>)`: an official map Valve added; the next run adds it with the game's screenshot.
   - `gone: ... (map <map>)`: an official map Valve removed. To keep it in the picker, find its Workshop item and add it to `tools/maps/workshop-maps.json`, as step 1 of the `add-map` skill says (Valve's removed maps are on the Workshop as their authors' items; IX-050 lists those of 2026).
   - `changed: ... -> ...`: a map whose name or picture changed (the game renamed it, for one); check the new name.
   - `picture <file>: ...`: a picture to make, shrink, rename, or no longer used; the run does it.
   - An `error:` line for an item refused (not found, banned, not CS2), and nothing written: take it out of the list or replace it.
   - `left out lobby_mapveto: ...` and `left out rush_001: ...` come with every run: the maps `SKIP` in `tools/maps/picker.ts` keeps out of the picker, not a change.

   Then run it without `--check` and look at the new pictures.

3. **Radars and meshes.** Run both tools with no map named into scratch folders and compare with the repository:

   ```bash
   node tools/radars/extract-radars.ts --cs2 "$CS2" --s2v "$S2V" --out <scratch>/radars
   node tools/navmesh/extract-navmesh.ts --cs2 "$CS2" --s2v "$S2V" --out <scratch>/navmeshes
   ```

   Compare them with the repository: `git diff --no-index --stat services/IxigoUi/src/reactapp/public/radars <scratch>/radars`, and the same for `public/navmeshes`, lists the files that differ and exits 1, or exits 0 when they are the same (a run on unchanged game files gives the same bytes); on this PC it also prints `LF will be replaced by CRLF` warnings, which are not differences. `diff -rq` on the two folders says the same without them. When something changed or a map is new, run them again without `--out`, then check the changed maps with `check-radars.ts` on recent games (the `add-map` skill, step 5).

   The maps of `DRAWN_FLOORS` (`tools/lib/maps.ts`) always differ from a scratch folder: their `_main`, `_lower` and `_higher` pictures, and `floors` in `radars.json`, are drawn by us and not in the game's files. When the radar or the mesh of one of them changed, run `node tools/radars/draw-floors.ts` after the extraction and look at its floors. If the extraction says that a map has floors from the game now, take it out of `DRAWN_FLOORS`.

   The **real walls** of the 3D view need nothing: dem-manager compares each map with the game's files the first time it is asked for in a day, and makes a changed one again. A map that comes out wrong after an update (white surfaces, no sky) is looked into with the builder by hand (`parsers/MapBuilderCS2/README.md`): it says which files nobody has.

4. **Weapon icons.** `node tools/weapons/extract-weapons.ts --cs2 "$CS2" --s2v "$S2V" --out <scratch>/weapons` (see `tools/weapons/README.md`); if its `weapons.json` differs from `services/IxigoUi/src/reactapp/public/weapons/weapons.json`, a weapon was added or an icon changed: run it again without `--out`.

5. **The parser.** Copy one or two demos recorded after the update from `X:\`. In `parsers/DemoParserCS2`, run `npm install` once if it has no `node_modules` (never `npm ci`: the root `CLAUDE.md` says why); without it, the next commands fail with `Cannot find module '@laihoe/demoparser2'`, which is not a parser break. Then `npx ts-node cs2DemoParser.ts <demo>` (the stats JSON) and `npm run check-replays -- <folder>` (the replay). A crash or empty output means the update changed the demo format: bump `@laihoe/demoparser2` as the root `CLAUDE.md` says ("Bump the CS2 demo parser"), as in IX-008.

6. **The vote for the next map** ([ADR-013](../../../tracking/decisions/ADR-013-map-vote.md)). Step 2 also compares the vote's list: `the plugin's list ... changes` means a map came or went, or that the game now knows a map by name. The vote itself can only be seen in a game: after the first match on the updated server, its log should say `Map vote:` with ten maps and then the winner; an error of ours, or Valve's maps on the tiles, means that the update moved something the plugin writes to (`plugins/IxigoPlugin/MapVote.cs`).

7. **Checks.** `npm test` and `npm run check` in `tools/`; the UI's tests if code changed; `--check` of the map list exits 0.

8. **Hand over.** Tell Marco what the update changed and what you wrote; show the CS2 server page and a replay on the rebuilt local stack (`docker/local/local-stack.ps1 build -Images ui`, `up`); ask before committing. The merge deploys.
