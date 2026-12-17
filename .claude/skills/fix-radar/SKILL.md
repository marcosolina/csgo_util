---
name: fix-radar
description: Fix a radar of the 2D replay viewer that does not line up with the games, telling a wrong scale or offset in the map's overview apart from another version of the map, and correcting the numbers by fitting them to the map's navigation mesh. Use when a replay shows the note "does not match this game", when players are drawn off the map's floor, or when check-radars scores a map under 95%.
---

# Fix a radar

A radar is a picture plus three numbers from the map's overview file: a game position (x, y) is drawn at pixel `((x - pos_x) / scale, (pos_y - y) / scale)`. Some Workshop items ship wrong numbers: Chalice's scale was about twice too big (`tracking/research/IX-042-every-radar.md`), Dogtown's half what its picture needs (iteration 5's task 04b, `tracking/iterations/iteration-05-every-radar.md`). The fix is a line in `RADAR_FIXES` of `tools/lib/maps.ts`, which the radar tool applies to that item only.

## Rules

The same as the `add-map` skill: `X:\` read only, demos copied to the local stack's temporary demo folder `C:\Users\marco\AppData\Local\Temp\ixigo-demfiles\<night>\` first; no commit, push or pull request without Marco's go-ahead; show Marco in his Chrome and close the tabs.

## Paths

`CS2` = `E:/SteamLibrary/steamapps/common/Counter-Strike Global Offensive/game/csgo`, `S2V` = `C:/Users/marco/ixigo-local/s2v/Source2Viewer-CLI.exe`; `npm install` once in `tools/`.

## Steps

1. **Measure.** Find the map's games on `X:\` (one folder per night; the files are named `auto-<date>-<time>-<map>-...dem`, so `ls X:/*/*-<map>-*.dem` lists them, reading only), copy several nights' into `C:\Users\marco\AppData\Local\Temp\ixigo-demfiles\<night>\`, then

   ```bash
   node tools/radars/check-radars.ts C:/Users/marco/AppData/Local/Temp/ixigo-demfiles/<night> --picture <scratch folder>
   ```

   and look at the pictures it writes with the Read tool: green on the floor, red elsewhere on the picture, blue along the edge for positions outside it. A file's name can differ from its map (the tool reads the header). The tool walks sub-folders: given `C:/Users/marco/AppData/Local/Temp/ixigo-demfiles` itself, it measures every night there (the automated tests' named demos too).

2. **Tell the cause apart.**
   - **Wrong numbers:** the positions have the map's shape but shifted, squeezed or stretched against the drawn floor (Chalice), or most of them fall outside the picture, blue along its edge, so that their shape cannot be seen (Dogtown: 76% outside): go on.
   - **Another version:** the positions' shape does not match the drawing (old games on a map changed since, or two items with one name). Each item has its own entry (`<map>@<item>`, ADR-006); old games on a changed map get the walked area from the viewer's guard. Tell Marco; no numbers to fit.

3. **Fit.** The map needs its mesh in `navmeshes.json` (extract it first, `tools/navmesh`).

   ```bash
   node tools/radars/fit-radar.ts <entry>
   ```

   It scores the entry's numbers and the fitted ones both ways (the mesh on the drawn floor, the floor covered by the mesh) and prints a line for `RADAR_FIXES` with `<parts>` to fill in. Accept a fit when both shares are 95% or more, or when the mesh's share is 95% or more and the floor covered is lower only because the radar draws what the bots never walk, water above all (look at the radar; Canals: 99.5% and 93.7%), as the `add-map` skill says; otherwise tell Marco what you found. Without a mesh, say so: iteration 5 fitted Chalice on its games by hand, a method not kept as a tool.

4. **Apply.** Add the line to `RADAR_FIXES` in `tools/lib/maps.ts` with a reason someone new can follow (what was wrong, how it was fitted, the scores, the games checked), then run the radar tool for that map twice:

   ```bash
   node tools/radars/extract-radars.ts --cs2 "$CS2" --s2v "$S2V" <official map name, or the Workshop item's id>
   ```

   The radar and mesh tools take an official map by its name (`de_dust2`) and a Workshop map only by its item's id (`3257582863`): given a Workshop map's name, the radar tool says `no resource/overviews/<map>.txt` and the mesh tool `maps/<map>.vpk not found (not an official map of this install)`.

   The entry in `radars.json` now has `corrected` with the reason, and the second run gives the same files.

5. **Check.** `check-radars.ts` again on every game you copied, with `--min 95`: it must exit 0. Put the games and their shares in the fix's reason. `npm test` and `npm run check` in `tools/`.

6. **Look and hand over.** Rebuild the local stack's UI (`docker/local/local-stack.ps1 build -Images ui`, `up`), show Marco a replay of the map in his Chrome, tell him the numbers and the scores, and ask before committing (`tools/lib/maps.ts`, `public/radars/radars.json`).
