# Navigation meshes

`extract-navmesh.ts` takes each map's navigation mesh (the walkable floor the game ships for its bots, as polygons with heights and their links) out of the CS2 game files and the Workshop packages on the PC, for the 2D replay viewer, which spreads smokes and fires over that floor ([ADR-005](../../tracking/decisions/ADR-005-smokes-fires-on-nav-mesh.md), [IX-037](../../tracking/research/IX-037-nav-mesh-smokes.md)). It writes `<entry>.json.gz` (the map name, or `<map>@<item>`, see below) into `services/IxigoUi/src/reactapp/public/navmeshes/` and merges an entry per map into `navmeshes.json` in the same folder, keeping the entries already there.

## What you need

Node 22.18 or later, which runs TypeScript files as they are (nothing to install), and Source 2 Viewer's command-line tool, the same one the radars use (see `tools/radars/README.md`); version 21.2 was used to write this script. To type-check the tools after changing them: `npm install` once in `tools/`, then `npm run check` there.

The maps must be on the PC: official maps come from the CS2 install (`game/csgo/maps/<map>.vpk`), Workshop maps from `steamapps/workshop/content/730/<id>/`, so subscribe to a Workshop map in Steam (or start it once) before extracting it.

## Run

```bash
node tools/navmesh/extract-navmesh.ts \
  --cs2 "E:/SteamLibrary/steamapps/common/Counter-Strike Global Offensive/game/csgo" \
  --s2v "C:/tools/s2v/Source2Viewer-CLI.exe" \
  de_inferno de_nuke 3219506727
```

Each argument is an official map name or a Workshop id. With no argument it extracts every map with a mesh: every `maps/*.vpk` of the install and every Workshop item with a `.vpk` (CS:GO-era items without one are skipped). On the development PC that is 69 meshes (22 official, 47 Workshop) in about 60 seconds, 3.8 MB in all: from 8 KB (gd_rialto) and about 45 KB for the usual maps (de_inferno 47 KB, de_lake 100 KB) to 310 KB (cs2_whiterun). `--out <folder>` writes somewhere else, `--workshop <folder>` overrides the Workshop folder, which is otherwise found next to the CS2 install. A map that fails is reported and skipped, the others are still written, and the exit code is 1. The same game files always give the same files, byte for byte.

Where each mesh comes from:

- **Official map:** `maps/<map>.nav` inside `maps/<map>.vpk`.
- **Workshop item:** the item's package holds each map's own package as `maps/<map>.vpk`, and the mesh is `maps/<map>.nav` inside that one. Source 2 Viewer cannot open a package inside a package, so the script extracts the inner one to a temporary folder first (deleted at the end). A `.nav` lying outside the map package is ignored: Lake 3219506727 carries one, the old Workshop item's mesh in other coordinates. When the item has radar overviews (`resource/overviews/<map>.txt`), only the maps they describe are taken: Lake's package also carries `testmap01`, `untitled_1` and `untitled_2`, Whiterun's a `temp` map.
- **Empty meshes:** a file under 1 KB holds no playable floor (the empty files of the three `workshop_preview_*` maps and of de_chalice, the four areas of the lobby_mapveto lobby) and is reported and skipped.
- **Formats:** CS2 nav versions 30 to 36 (all official maps are 36, a few 35), read after Source 2 Viewer's own reader, and the CS:GO version 16 that nine Workshop ports still carry instead of a CS2 mesh (de_bank, de_safehouse, de_shortdust, ar_dizzy, gd_rialto, cs_militia, cs_agency, cs_assault and the older de_lake, 3070563536), marked `"nav_format": "csgo"`. The first six lie on their radars (IX-037 section 2). A file whose counts do not add up stops with an error for that map.

**Two maps with the same name.** Entries are keyed by the map name a demo's header gives, as in `radars.json`, and two Workshop items with the same map name (there are two `de_lake` on the development PC, in different coordinates) each keep their own mesh ([ADR-006](../../tracking/decisions/ADR-006-radars-by-workshop-item.md)): the official map owns the plain entry of a name the install has (`maps/<map>.vpk`); otherwise the item whose radar has the plain entry in `../radars/radars.json`, since a mesh must be in its radar's coordinates, then the item already in `navmeshes.json`, then the newest item; every other item gets `<map>@<item>` (`de_lake@3070563536.json.gz`), and an item that loses the plain entry without being extracted again moves there with its file. The rule is in `tools/lib/maps.ts`, shared with the radar tool; run the radar tool first when a map is new, so the mesh follows it. The aliases of that file apply here too (`cs_rush_d_prefab` names the same file as `cs_rush_d`). A demo header's `addons` field names the Workshop item the server played, and the viewer takes `<map>@<item>` for it when there is one.

## Adding a map

When a map is added to the CS2 map picker (see the root `CLAUDE.md`), extract its mesh along with its radar: download the map in Steam if it is a Workshop item, run the script with its name or Workshop id, look at the printed line (areas, size, which item it took), and commit `<map>.json.gz` and `navmeshes.json`. To check the alignment, draw the areas on the map's radar with the radar's numbers (`radars.json`): the polygons cover the radar's floor and stop about 16 units short of every wall.

## A map without a mesh

The viewer draws a smoke or a fire as a plain circle (the `radius` of its parameters in `floorConstants.ts`: 144 units for a smoke, 166 for a molotov, 137 for an incendiary) when the replay's map has no entry in `navmeshes.json` (a map not installed on the development PC, de_rooftop among our demos, or an empty mesh like de_chalice), when the file is missing, not gzip, not JSON or not of the shape below, and when a burst has no floor under it or within 160 units. Nothing else changes, and once the mesh is extracted every replay of that map uses it, cached ones included, since the shapes are computed in the browser.

## navmeshes.json

```json
{
  "de_bank": {
    "file": "de_bank.json.gz", "source": "workshop", "workshop_id": "3070581293",
    "nav_format": "csgo", "nav_version": 16, "areas": 1375
  },
  "de_inferno": {
    "file": "de_inferno.json.gz", "source": "official", "game_version": "1.42.0.1",
    "nav_format": "cs2", "nav_version": 36, "areas": 2739
  },
  "de_lake": {
    "file": "de_lake.json.gz", "source": "workshop", "workshop_id": "3219506727",
    "nav_format": "cs2", "nav_version": 35, "areas": 5688
  },
  "de_lake@3070563536": {
    "file": "de_lake@3070563536.json.gz", "source": "workshop", "workshop_id": "3070563536",
    "nav_format": "csgo", "nav_version": 16, "areas": 2668
  }
}
```

Keys are map names as a demo's header gives them, or `<map>@<item>` for a second Workshop item with the same map name (see above); an alias entry has `alias_of`, the entry whose file it shares. `source` is `official` or `workshop`; `game_version` (official maps only) is the `PatchVersion` of the CS2 install the mesh came from, and `workshop_id` (Workshop maps only) the item it came from, as in `radars.json`. `nav_format` is `cs2` or `csgo` (see above), `nav_version` the version of the `.nav` file, `areas` the number of areas in the file. Old demos can be on an older version of a map: on a November 2025 Inferno demo 96% of the player positions still lie on today's mesh, but 1.3% of them stand on a patch at the map's east edge that lies outside today's radar floor, probably ground the map has lost since.

## The mesh file

`<map>.json.gz` is one JSON object, gzip compressed. The viewer fetches the bytes, decompresses them with `DecompressionStream("gzip")` as it does the replays, parses the JSON and passes it to `buildNavMesh` in `services/IxigoUi/src/reactapp/src/contents/replay/floor/navMesh.ts`, which returns null for anything not of this shape:

```json
{
  "format": 1,
  "map": "de_inferno",
  "vertices": [33, -47, 42, -64, -47, 30, -64, -152, 36, "..."],
  "areas": [[0, 1, 2, 3], [4, 5, 6], [4, 6, 7, 8], "..."],
  "links": [[6, 16, 3], [2], [1, 5], "..."]
}
```

- `format`: the shape of the file, 1. A file of another shape is refused (the viewer draws circles), so a change of shape takes a new number here and in `NAV_MESH_FORMAT`.
- `map`: the map name, the same as the file's.
- `vertices`: the corners of every area as one flat list of x, y, z triples in game units (the coordinates of the demo's positions and of `radars.json`), rounded to whole units and shared between the areas that meet there. Corner k is `vertices[3k]`, `vertices[3k + 1]`, `vertices[3k + 2]`; z is the floor's height at that corner.
- `areas`: one entry per area, a convex floor polygon given as 3 or more corner indexes in the game's order (CS2 meshes hold triangles and quadrilaterals, Inferno 1,693 and 1,046; CS:GO meshes rectangles in the order north-west, north-east, south-east, south-west). The floor's height at a point inside an area is interpolated from its corners (a fan of triangles from its first corner). The areas stop 16 units short of every wall and around every obstacle (a player's radius), and a box a player can stand on is an area of its own. Only the player's hull is kept (hull 0; every mesh on the development PC has only that one).
- `links`: as many entries as `areas`; `links[i]` lists, without repeats, the areas a player can move to from area i, walking across a shared edge or dropping off a ledge. They are one way, as the game stores them: a drop-down is listed only in the upper area's entry (144 of Inferno's 7,068 links have no way back). The viewer makes them two way and only asks whether two areas are linked: a step up of more than 40 units is never taken, and a step down of more than 40 only between linked areas.
- Left out of the game's file: other hulls, ladders (a smoke does not climb them), area flags, hiding spots, place names and the generation settings.

The spread that uses it is `spread.ts` beside `navMesh.ts` (IX-037's rules: the floor under the burst point, 8-unit cells, walking distance over 16 neighbours, the area of a circle with a walking cap, islands), with the sizes and timings in `floorConstants.ts`.
