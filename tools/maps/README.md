# Map list of the CS2 server page

`extract-maps.ts` writes the list of maps the CS2 server page (`/cs2server`) offers, and a picture for each: `maps.json` and `<map>.jpeg` or `<item>.jpeg` in `services/IxigoUi/src/reactapp/public/maps/cs2/`. A click on a map sends `host_workshop_map <item>` to the game server when the map is a Workshop item, `map <map>` otherwise ([ADR-007](../../tracking/decisions/ADR-007-map-picker-list.md)).

The same run writes `plugins/IxigoPlugin/maps.json`, the maps of the vote at the end of a match ([below](#the-vote-for-the-next-map), [ADR-013](../../tracking/decisions/ADR-013-map-vote.md)).

## What you need

Node 22.18 or later, the CS2 install up to date, Source 2 Viewer's command-line tool (as for the radar tool, see [radars/README.md](../radars/README.md)), and `npm install` once in `tools/`: the pictures are made with `sharp`, a development package of `tools/` (on the PC only; nothing of it is deployed). The tool asks Steam's public item details (`api.steampowered.com`, one request for every item) and, for a new Workshop map, downloads its preview picture from Steam's image server. It never reads Workshop pages: many in a row get the PC blocked by Steam for a while.

## Run

```bash
node tools/maps/extract-maps.ts \
  --cs2 "E:/SteamLibrary/steamapps/common/Counter-Strike Global Offensive/game/csgo" \
  --s2v "C:/tools/s2v/Source2Viewer-CLI.exe"
```

`--check` writes nothing: it prints what a run would change (a map new in the install or gone from it, a name changed, a picture to make, shrink, rename or remove) and exits 1 when anything would change, 0 when the files agree with the install and the list. `--out <folder>` writes somewhere else, `--list <file>` reads another list of Workshop maps, `--vote <file>` writes the vote's list somewhere else. On the development PC it gives 72 maps and about 3 MB of pictures; a run takes a few seconds once the pictures are there, and a second run changes no file.

## Where the maps come from

- **Official maps:** every map package of the install (`game/csgo/maps/<map>.vpk`, the `_vanity` ones left out) that the game has a screenshot for, which leaves out the editor's and preview packages, less a short list in `picker.ts` (`SKIP`, with the reason: `rush_001` is Complex, a map of the 3v3 Rush mode; `lobby_mapveto` is the lobby of the game's map vote). Sent as `map <map>`. When Valve removes a map from the game, it disappears from the list at the next run; add its Workshop item to keep it (below).
- **Workshop maps:** the items of `workshop-maps.json`, one line each, sorted by map: `{ "id": "3257582863", "map": "de_palais" }`, with `"name"` when the game has no name for the map or the item's title is not a good one (`"Rush"` for "Rush (CS2) (unofficial port)"). `map` is the map name the demos give (the key of `radars.json`). Sent as `host_workshop_map <id>`: the game server downloads the item the first time, nothing to subscribe there.

Before anything is written, every item is checked in Steam's item details: one that is not found, not public, banned, of another game or not tagged CS2 (a CS:GO item, which CS2 cannot load) stops the run with the reason, and nothing changes.

## Names

An official map takes the game's English name (`SFUI_Map_<map>` in `resource/csgo_english.txt`: Dust II, Shoots (Night)), or `NAME_OVERRIDES` in `picker.ts` when the game's would clash (the game calls both Ancients "Ancient"; the night one is "Ancient (night)"). A Workshop map takes its line's `name`, else the game's name for its map (most maps Valve once shipped: Palais, Rooftop, Bank), else the item's title. Two maps with the same name stop the run: give one a `name`. The page sorts by name.

## Pictures

640 by 360 pixels, JPEG, cut to fill (each tile is 200 pixels high, 100 on a phone):

- a picture already in the folder is kept; one larger than 640 by 360 is made that size (the screenshots chosen for the page before this tool were up to 2560 by 1440, 24 MB in all);
- a map that changes from official to Workshop item keeps its picture, renamed (`de_palais.jpeg` became `3257582863.jpeg`); a Workshop map Valve makes official takes the game's screenshot, like any official map (take its line out of `workshop-maps.json` first: the run stops on the two entries' shared name);
- a new official map gets the game's own screenshot (`panorama/images/map_icons/screenshots/360p/<map>_png.vtex_c`), a new Workshop map its item's preview picture from Steam;
- a picture no longer in the list is removed.

To use another picture for a map, put it in the folder under the entry's name (`<item>.jpeg` or `<map>.jpeg`, any size) and run the tool: it makes it 640 by 360.

## Add a Workshop map

1. Find the item's number: a web search for the map's name and "Steam Workshop", then Steam's item details for the candidates in one request (the tool's check does the same). Never browse many Workshop pages.
2. Add `{ "id": "<id>", "map": "<map name>" }` to `workshop-maps.json`, in map order, with a `"name"` if needed.
3. Run the tool, then look at the new picture and at the page.
4. Add its radar and mesh for the replay viewer (subscribe in Steam, then the radar and mesh tools: [radars/README.md](../radars/README.md), [navmesh/README.md](../navmesh/README.md)).

## The vote for the next map

The screen at the end of a match offers ten of these maps, the official ones and the Workshop ones alike. `vote.ts` gives each its `tile`, the name it has in the server's map group, from which the player's game makes the tile's text and looks for its picture:

- the map's own name, when the players' game knows it (`gamemodes.txt`, 151 names);
- else an older name with the same words (`KNOWN_AS`: Museum is `cs_museum`, not `cs_museum_d`);
- else plain words, the name on the site. Such a tile never has a picture of its own.

**The pictures** of the Workshop maps, and the one that all the maps the game does not know share, are an add-on of ours on the Workshop, item [3868202616](https://steamcommunity.com/sharedfiles/filedetails/?id=3868202616), unlisted, which the CS2 server has every player download. To make it again, after a Workshop map was added or a picture changed:

1. Once: install the Workshop Tools (Steam, Counter-Strike 2, Properties, DLC).
2. `node tools/maps/make-tiles.ts --cs2 <game/csgo folder>`: it writes the add-on `ixigo_map_tiles` into the CS2 install (40 pictures, 3.3 MB) and `preview.jpg` for its page.
3. Start CS2 with the Workshop Tools and the add-on `ixigo_map_tiles`, open the Workshop Manager from the Asset Browser, choose the item "IxiGo map tiles" and submit it again. Only its owner, Marco, can.
4. Steam's moderators approve each version, usually within the hour. The players keep the version before it until then.

## After a CS2 update

Run with `--check`. A map new in the install is added by the next run; a map gone from the install needs its Workshop item in `workshop-maps.json` to stay in the list (Valve's removed maps have one: their authors' items); an item gone from Steam must be taken out of the list.

## Tests

`npm test` in `tools/` runs `picker.test.ts` and `vote.test.ts` with the others: which packages are maps, the names, the order, the refusals, the picture's source, what `--check` reports; the names of the vote.
