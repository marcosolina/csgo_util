---
name: add-map
description: Add a CS2 map to IxiGo, an official map or a Steam Workshop item, to the CS2 server page's map picker and, with its radar and navigation mesh, to the 2D replay viewer. Use when Marco asks to add a map or a Workshop map to the server page or the replay viewer, to keep a map Valve removed, or when a replay of a map shows the walked area because the map has no radar.
---

# Add a map

The map picker's list is written by `tools/maps/extract-maps.ts` ([ADR-007](../../../tracking/decisions/ADR-007-map-picker-list.md), `tools/maps/README.md`); a replay's radar and mesh come from `tools/radars` and `tools/navmesh` ([ADR-006](../../../tracking/decisions/ADR-006-radars-by-workshop-item.md)). This skill puts a map through all three and checks it.

## Rules

- **Steam, one request.** Find a Workshop item's number with a web search, then confirm the candidates with Steam's public item details in one request (below). Never open or fetch many Workshop pages in a row: on 2026-12-16 that got the PC blocked by Steam for a while. Open a Workshop page only for Marco to subscribe, one at a time, a few seconds apart.
- **Demos.** `X:\` is the NAS share with every demo: read it only, and only to copy the demos you need into the local stack's demo folder, `C:\Users\marco\AppData\Local\Temp\ixigo-demfiles\<night>\` (`%TEMP%\ixigo-demfiles`, `LOCAL_DEM_FOLDER` in `docker/local/.env`), where the local stack plays them too; work on the copies. That folder is temporary (`local-stack.ps1 down` removes it, and Windows empties it), so nothing stays behind; copy again what is gone. Never write to `X:\`.
- **Git.** No commit, push or pull request without Marco's go-ahead for each; the work goes on a branch, `main` takes pull requests only, and a merge deploys (Jenkins). Follow `tracking/process.md` when the map is part of an iteration.
- **Show Marco** in his Chrome (Claude in Chrome) and close the tabs afterwards.

## Paths on the development PC

- CS2 install: `E:/SteamLibrary/steamapps/common/Counter-Strike Global Offensive/game/csgo` (Steam must have updated it).
- Workshop downloads: `E:/SteamLibrary/steamapps/workshop/content/730/<id>/`.
- Source 2 Viewer CLI: `C:/Users/marco/ixigo-local/s2v/Source2Viewer-CLI.exe` (if it is missing, see `tools/radars/README.md` and ask Marco before downloading it).
- `npm install` once in `tools/` (TypeScript, `sharp`, demoparser2).

Below, `CS2` and `S2V` stand for the first and the third.

## Steps

1. **Which map.** An official map is in the install as `maps/<map>.vpk`. For a Workshop item, find candidates with a web search ("<name> CS2 Steam Workshop"), then check them all at once:

   ```bash
   curl -s -X POST https://api.steampowered.com/ISteamRemoteStorage/GetPublishedFileDetails/v1/ \
     -d itemcount=2 -d "publishedfileids[0]=<id1>" -d "publishedfileids[1]=<id2>"
   ```

   Keep an item with `result` 1, a `Cs2` tag, `visibility` 0 and `banned` 0. An item without a `Cs2` tag, or whose `filename` ends in `.bsp`, is a CS:GO item that CS2 cannot load. When a map has several items (a work in progress and the release, Dogtown for one), take the one our demos used (`addons` in their headers), else the newest release, and say which to Marco.

2. **The picker.** An official map needs nothing: the tool lists every official map of the install (less `SKIP` in `tools/maps/picker.ts`). A Workshop item gets a line in `tools/maps/workshop-maps.json`, in map order: `{ "id": "<id>", "map": "<map>" }`, where `map` is the name its demos give (`map_name` in a demo's header), with `"name"` only when the game has no name for the map or the item's title is poor. Before any game, the map's name is that of the map package inside the item, once subscribed (step 3): the item's own files are named by its id, so list the package: `"$S2V" -i E:/SteamLibrary/steamapps/workshop/content/730/<id>/<id>_dir.vpk -l -f maps/ -e vpk` (`<id>.vpk` when the item is not split) prints `maps/<map>.vpk` beside its skybox and prefab packages. Then:

   ```bash
   node tools/maps/extract-maps.ts --cs2 "$CS2" --s2v "$S2V"
   ```

   It refuses a bad item and writes nothing. Look at the new picture with the Read tool; to use another, put it in `services/IxigoUi/src/reactapp/public/maps/cs2/` under the same name and run the tool again.

   The same run puts the map in the **vote at the end of a match** (`plugins/IxigoPlugin/maps.json`, [ADR-013](../../../tracking/decisions/ADR-013-map-vote.md)). Look at its `tile` there: the map's own name when the game knows it, else plain words, and then its tile shows our logo. If the game knows an older name with the same words (the `maps` of `gamemodes.txt`), put it in `KNOWN_AS` of `tools/maps/vote.ts` and run the tool again. A Workshop map with a name the game knows needs its picture in our add-on: `node tools/maps/make-tiles.ts --cs2 "$CS2"`, then Marco publishes the add-on again (`tools/maps/README.md`, "The vote for the next map"). The vote has the new map once the CS2 server's image is built again after the merge (`ixi_go`, `docker/README.md`), which needs Marco's go-ahead and nobody playing.

   The Stats pages (a match's page, a map's page) take a map's picture from elsewhere: `services/IxigoUi/src/reactapp/public/maps/<map>.jpg`, by the name the demos give (a Workshop map named `workshop_<id>_<map>` reads `workshop-<id>-<map>.jpg`). When that file is missing, copy the picker's picture there under that name (Dogtown, the Cobblestone of CS:GO and Rush were added so in iteration 8); the automated tests' `tests/ui/stats/maps.ui.spec.ts` checks every match of the local statistics.

3. **Subscribe.** For a Workshop item, open `https://steamcommunity.com/sharedfiles/filedetails/?id=<id>` in Marco's Chrome and ask him to subscribe; Steam downloads it when it runs. Wait until `E:/SteamLibrary/steamapps/workshop/content/730/<id>/` has a `.vpk`.

4. **Radar and mesh.**

   ```bash
   node tools/radars/extract-radars.ts --cs2 "$CS2" --s2v "$S2V" <official map name, or the Workshop item's id>
   node tools/navmesh/extract-navmesh.ts --cs2 "$CS2" --s2v "$S2V" <official map name, or the Workshop item's id>
   ```

   The radar and mesh tools take an official map by its name (`de_dust2`) and a Workshop map only by its item's id (`3257582863`): given a Workshop map's name, the radar tool says `no resource/overviews/<map>.txt` and the mesh tool `maps/<map>.vpk not found (not an official map of this install)`. Read the printed lines: the entry it took (`<map>` or `<map>@<item>` when another item already has the name), the picture's size, anything skipped. An item with no radar in its package keeps the walked area: tell Marco. If the demos name the map differently from the item, an alias goes in `ALIASES` of `tools/lib/maps.ts` (Rush and Debris are there).

5. **Check the radar.**
   - With games of the map: copy them from `X:\` (step "Demos" above), then

     ```bash
     node tools/radars/check-radars.ts C:/Users/marco/AppData/Local/Temp/ixigo-demfiles/<night> --min 95 --picture <scratch folder>
     ```

     95% or more of the positions on the floor passes on every game. Under 95%, look at the picture: positions shifted or squeezed against the drawn floor, or blue marks along the picture's edge (positions outside it), mean wrong numbers: use the `fix-radar` skill. A recording whose file name names another map than its header is measured by its header.
   - Without a game yet: `node tools/radars/fit-radar.ts <entry>`: the entry's own numbers should put 95% or more of the mesh on the drawn floor and cover 95% or more of the floor. When the mesh lies on the floor (95% or more) but covers less of it, look at the radar before anything else: a radar also draws what the bots never walk, water above all (Canals' canals leave 6% of its floor uncovered, 93.7%), and that is no fault when the fitted numbers stay close to the entry's. Only a mesh off the floor, or fitted numbers far from the entry's, calls for `fix-radar`.

   The map's real walls for the 3D view need nothing: dem-manager makes them when the first demo of the map arrives, or when a replay of it is opened, from the CS2 server's own files.

6. **Checks.** In `tools/`: `npm test`, `npm run check`, and `node maps/extract-maps.ts --cs2 "$CS2" --s2v "$S2V" --check`, which must exit 0. Running the radar tool again must give the same files.

7. **Look.** Rebuild the local stack's UI and start it (`docker/local/local-stack.ps1 build -Images ui`, then `up`; see `docker/local/README.md`), then show Marco `http://localhost:8086/ixigoui/cs2server` and a replay of the map, `http://localhost:8086/ixigoui/replay/<demo file>`, in his Chrome. Never rebuild the stack while an evaluator or another session is using it: wait, or look at the files instead. A map never played has no replay to show: look at its radar picture with the Read tool (the whole map drawn, bomb sites and spawns where they should be) and show it to Marco.

8. **Hand over.** Tell Marco what changed (the picker's line, the radar and mesh entries and their scores) and ask before committing. The files: `tools/maps/workshop-maps.json`, `plugins/IxigoPlugin/maps.json`, `services/IxigoUi/src/reactapp/public/maps/cs2/`, `public/radars/`, `public/navmeshes/`, and `tools/lib/maps.ts` if an alias or a fix was added.
