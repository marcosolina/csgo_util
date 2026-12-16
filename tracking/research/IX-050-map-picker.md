# IX-050 The CS2 server page's map picker: why maps fail, which are missing, where the pictures come from

**Status:** done (2026-12-16, iteration 6, research phase).

## Question

The map picker of the CS2 server page (`/cs2server`, the list `CS2_MAPS` in `services/IxigoUi/src/reactapp/src/contents/cs2-server/useCs2ServerContent.ts`) changes the game server's map with one click. Marco reported on 2026-12-16 that some maps no longer load (Palais), that official maps are missing (Italy, Office) and that Canals is not there. Before the plan: how a click changes the map; for each of the 50 entries, whether it loads; which official maps are missing; which Workshop item replaces each map Valve removed; where Canals is; where the pictures and the names can come from; and whether the list could be generated instead of kept by hand.

## Short answer

- **A click types a console command into the game server:** `map <name>` for an entry marked official, `host_workshop_map <id>` for a Workshop entry. Server-helper sends it with `screen -X stuff`, so the page never sees the server's answer and reports every click as sent, even when the map does not load.
- **14 of the 50 entries cannot load today.** 13 are sent as `map <name>` for maps Valve shipped for a while and removed since (Palais, Rooftop, Assembly, Thera, Mills, Basalt, Edin, Whistle, Golden, Palacio, Shelter, Fachwerk, Boulder): `map` only finds maps in the server's install, which steamcmd brings up to date at every start. One is a 2013 CS:GO Workshop item (the second Militia, 133256570) that CS2 cannot load. The other 36 are fine: 4 official maps in today's install and 32 CS2 Workshop items, all public and not banned according to Steam's public item details.
- **Every removed map has a CS2 Workshop item** that `host_workshop_map` loads: Palais 3257582863, Rooftop 3536622725, Assembly 3071005299, Thera 3121217565, Mills 3152430710, Basalt 3329258290, Edin 3328169568, Whistle 3308613773, Golden 3286163323, Palacio 3249860053, Shelter 3737179295, Fachwerk 3442040035, Boulder 3663186989.
- **17 official maps of today's install are missing,** Italy and Office among them, and Dust2, Inferno, Mirage, Nuke, Train, Vertigo, Ancient, Anubis, Cache, Cobblestone, Poseidon, the night versions and the arms race maps. Three maps we played are missing too: Jura, Dogtown and Alpine, removed by Valve and on the Workshop.
- **Canals** is not in CS2: Valve dropped it when CS2 came out. The only CS2 port on the Workshop is item 3070598534 (2023, public according to the API), with reports of its bomb sites swapped on the radar; whether it still loads can only be seen in the game.
- **Pictures:** today's 50 pictures weigh 24 MB (up to 2560 by 1440 pixels, 1.9 MB each) and the page loads them all at once. The game ships a screenshot of every official map (640 by 360 pixels: 40 KB as JPEG), and Steam's image server gives any Workshop item's preview at 640 by 360 (Palais: 30 KB): about 3 MB for 70 maps.
- **The list can be generated** from the install and a short list of our Workshop items, like the radars: recommended, as a data file written by a tool (option B).

## Method

- **Install:** the map packages in `game/csgo/maps/` of CS2 1.42.0.1 (build 27215354, updated on 2026-12-16) on the development PC; the game server installs the same release at every start (below).
- **Workshop items:** Steam's public `ISteamRemoteStorage/GetPublishedFileDetails` in one request for the picker's 34 ids and the 15 items of iteration 5, then two more for the candidates of Basalt, Boulder and Canals found with a web search (result, title, file name, tags, last update, size, visibility, ban). No Workshop page read.
- **Games:** the map name and the `addons` of the 584 CS2 demos on `X:\`, read in iteration 5 (`demo-maps.txt` of IX-042).
- **Server:** `ixi_go` (`Scripts/jenkins/startCs2ServerAzure.sh`, `cs2.tokenised.sh`, README) and server-helper (`Cs2InputController`, `Cs2SendInputsScreen`, `MapsController`, `DemFilesServiceImp.getServerMaps`).
- **Pictures and names:** the list of `pak01_dir.vpk` under `panorama/images/map_icons/`, one screenshot decoded with Source 2 Viewer CLI and made a JPEG with ffmpeg in a scratch folder; the size of a Workshop preview from the headers of Steam's image server; the English names in `resource/csgo_english.txt`.

## Findings

### 1. How a click changes the map

The page posts the command to server-helper (`POST /ixigohelper/cs2input`), which runs `screen -S cs2 -p 0 -X stuff "<command>^M"`: it types the command into the console of the game server, started in a `screen` session named `cs2`. The answer stays in that console, so a map that fails to load shows "sent" on the page and nothing changes in the game. The game server is an Azure VM started for a game night; `startCs2ServerAzure.sh` runs `steamcmd +app_update 730` before each start, so its official maps are always those of the current release (the same as the development PC once Steam has updated it), and it starts on `+map de_inferno` with `+mapgroup mg_active`. Workshop maps are downloaded by the server itself the first time `host_workshop_map` asks for them; nothing needs subscribing on the server.

Server-helper also has a `GET /ixigohelper/maps` that lists the maps of the server's install, but it looks for CS:GO `.bsp` files and finds none in CS2 (maps are `.vpk` packages there).

### 2. The 50 entries today

| Group | Entries | Loads? |
|---|---|---|
| Official, sent by name, in today's install | ar_pool_day, de_overpass, de_eldorado, de_debris | Yes |
| Workshop items, CS2 maps | Agency, Assault, Bank, Biome, Brewery, Bunker, Chalice, Cobblestone (the CS:GO layout, `de_cbble_csgo`), Codewise, Dizzy, Dust (`de_dust_hr`), Foroglio, Highland, Lake (3219506727), Lost Coast (`pertormancer_test_coastline`), Maginot, Memento, Militia (3070593234), Minecraft, Mission, Museum, Mutiny, Ravine, Rialto, Rush, Safehouse, Sevirno, Short Dust, St Marc, Vandal, Westwood, Whiterun | Yes: 32 items, all public and not banned; each was played on our server, the last between 2025-01 and 2026-12 |
| Sent by name, removed from the game | de_assembly, de_thera, de_mills, de_palais, de_basalt, de_edin, de_whistle, de_golden, de_rooftop, de_palacio, cs_shelter, de_fachwerk, de_boulder | **No:** not in today's install |
| Workshop item of CS:GO | Militia 133256570 (2013, `cs_militia.bsp`, 0.9 MB, no CS2 tag) | **No:** CS2 loads only CS2 items |

The by-name entries were right when they were written: these maps were in the game for a season. Our last games on them: Palais 2025-09-01, Rooftop 2025-12-29, Palacio 2025-11-03, Golden 2025-10-27, Shelter 2026-07-27, Fachwerk 2026-07-20; Basalt and Boulder were never played. Two entries carry a wrong id that does no harm while they are sent by name: de_mills has Memento's 3165559377 (its picture is Mills), de_assembly and de_thera have the right ones. The ixi_go README lists another Assault item (3079872050, "CS2 Assault"); our games are on 3070594412, the picker's.

### 3. Official maps missing from the picker

Today's install has 22 map packages: the 4 above plus ar_baggage, ar_shoots, ar_shoots_night, cs_italy, cs_office, de_ancient, de_ancient_night, de_anubis, de_cache, de_cbble, de_dust2, de_inferno, de_mirage, de_nuke, de_poseidon, de_train, de_vertigo (17 missing) and rush_001. rush_001 ("Complex" in the game) is a map of the 3v3 Rush mode (towers, 8 rounds), not for our 5v5 games. We played 13 of the 17 without the picker (Inferno 61 games, the server's first map; Nuke 32; Dust2 18; Mirage 11; Train 10; Italy 7; Vertigo 4; Anubis 3; Ancient 2; Office 2; Ancient night, Cache and Cobblestone 1; counting the games where a Workshop item was also loaded). The arms race maps (Baggage, Shoots and its night version) have no bomb sites; Pool Day and Dizzy, also arms race maps, are in the picker and were played.

### 4. The removed maps and their Workshop items

Each map Valve removed is still on the Workshop as a CS2 item, the same item iteration 5 extracted the radars from (IX-041 task 04b) where we had games:

| Map | Item | Last update | Size |
|---|---|---|---|
| de_assembly | 3071005299 | 2026-09-30 | 0.7 GB |
| de_thera | 3121217565 | 2024-06-25 | 2.1 GB |
| de_mills | 3152430710 | 2024-10-10 | 1.6 GB |
| de_palais | 3257582863 | 2026-10-25 | 1.2 GB |
| de_basalt | 3329258290 | 2025-03-07 | 2.1 GB |
| de_edin | 3328169568 | 2026-08-29 | 1.5 GB |
| de_whistle | 3308613773 | 2024-11-12 | 1.0 GB |
| de_golden | 3286163323 | 2025-10-10 | 2.0 GB |
| de_rooftop | 3536622725 | 2026-01-12 | 1.2 GB |
| de_palacio | 3249860053 | 2026-09-07 | 1.9 GB |
| cs_shelter | 3737179295 | 2026-07-31 | 2.0 GB |
| de_fachwerk | 3442040035 | 2026-09-28 | 2.6 GB |
| de_boulder | 3663186989 | 2026-11-13 | 2.8 GB |
| de_jura (played, not in the picker) | 3261289969 | 2026-08-10 | 2.4 GB |
| de_dogtown (played, not in the picker) | 3414036782 | 2025-08-01 | 0.9 GB |
| cs_alpine (played, not in the picker) | 3221491619 | 2026-06-02 | 2.6 GB |

The same map can have several items: Boulder has a work in progress item (3299256638, gone: the API answers "not found"), Dogtown one (3273728973), Debris is both in the install and on the Workshop (3539217452; the install's stays in use). The game server downloads an item the first time it loads it: the first load of a 2 GB map on a game night takes a few minutes.

### 5. Canals

Canals (`de_canals`, "Canals" in the game's names) was a CS:GO map that did not come to CS2. The Workshop has a CS:GO item (951287718, 2017, a `.bsp`: CS2 cannot load it) and one CS2 port, 3070598534 "Canals" (updated 2023-12-06, 0.7 GB, public and not banned according to the API; a web search result calls it removed, and comments report the bomb site letters swapped on the radar). Ports made in 2023 can stop loading after engine changes; only opening it in CS2 tells. A copy on ModDB is not a Workshop item, so `host_workshop_map` cannot load it, and installing it on the server would need a change in `ixi_go`.

### 6. Pictures

The 50 pictures in `public/maps/cs2/` weigh 24 MB: from 637 by 358 to 2560 by 1440 pixels, 1.1 to 1.9 MB for the largest. Each tile is 200 pixels high (100 on a phone) and at most about 640 pixels wide, and the page sets the pictures as CSS backgrounds, which the browser loads all at once: 24 MB for one visit, on the phone too. They are good screenshots of the right maps (checked on Mills and Memento).

- **Official maps:** the game ships a screenshot of each in `panorama/images/map_icons/screenshots/{360p,720p,1080p}/<map>_png.vtex_c`, which Source 2 Viewer decodes to PNG. Dust2's 360p is 640 by 360 pixels, 415 KB as PNG and 40 KB as JPEG (quality 5 of ffmpeg). The removed maps have no screenshot in the game any more.
- **Workshop items:** each item's preview image is in Steam's item details (`preview_url`); Steam's image server returns it resized on request (`?imw=640&imh=360&ima=fit&impolicy=Letterbox`): Palais 30 KB.
- **Size:** at 640 by 360, about 30 to 60 KB a picture, about 3 MB for 70 maps.
- **Encoding:** the tools of `tools/` have no picture encoder. `sharp` (an npm package with prebuilt binaries, resizing and JPEG) would be a development dependency of `tools/` on the PC only; ffmpeg is installed on the development PC but is not a dependency of anything.

### 7. Names

The picker shows `map_name`, which mixes item titles (Brewery, Biome CS2) and map file names (de_museum, ar_dizzy), and sorts them as text, so `de_*` gather in the middle. The game's English names (`"SFUI_Map_<map>"` in `resource/csgo_english.txt`) cover every official map and most removed ones (Palais, Rooftop, El Dorado, Dust II, Shoots (Night), and Ancient for both Ancient and its night version); the Workshop titles cover the rest, sometimes with extra words ("Rush (CS2) (unofficial port)").

### 8. Radars and meshes

The replay viewer has a radar and a mesh for every map of the list above except: de_poseidon and de_eldorado (the game ships no radar; meshes yes), de_cbble_csgo and pertormancer_test_coastline (their items ship no radar; meshes yes), and Basalt, Boulder and Canals (not subscribed on the development PC: neither). A game on one of these shows the walked area, as today. The recurring change in `CLAUDE.md` asks for the radar and the mesh whenever a map is added to the picker, so Basalt, Boulder (and Canals) need subscribing first.

## Options

How the picker's list is kept:

| Option | How | For | Against |
|---|---|---|---|
| A. Fix the hand list | Correct `CS2_MAPS` in `useCs2ServerContent.ts`: the 13 removed maps as Workshop items, the CS:GO Militia out, the 17 official maps and Jura, Dogtown, Alpine in, with their pictures | Smallest change | Goes stale at the next CS2 update that adds or removes a map, as it did; pictures and names chosen by hand each time |
| B. A data file written by a tool | `public/maps/cs2/maps.json` (name, map, Workshop item, picture) written by a tool in `tools/maps/` from the install (official maps, their names and screenshots) and a short hand-kept list of our Workshop items (their titles, map names and previews from Steam's item details, in one request); the page reads the file, as the replay reads `radars.json` | One command after a CS2 update, run by the skill of IX-051; every item checked against Steam on each run; pictures small and alike; the map vote of IX-052 could read the same file | A new tool and its dependency (`sharp`); the page reads a file instead of a constant |
| C. Live from the game server | Server-helper lists the maps of the server's install (its `/maps` fixed for `.vpk`) and the Workshop items it has downloaded | The server's true list | Only while the VM runs; no picture or name for a new map; a Workshop map never loaded never appears; changes in Java and `ixi_go` |

## Recommendation

Option B. A tool writes `maps.json` and the pictures from the install and a list of Workshop ids; the page reads the file. The 13 removed maps load through their Workshop items, the CS:GO Militia goes, the 17 official maps (rush_001 left out) and Jura, Dogtown and Alpine come in, Basalt and Boulder stay with their items, Canals only if it loads in the game. Names from the game where it has them, else the item's title; pictures at 640 by 360, the current screenshots kept and made smaller, new maps from the game's screenshot or the item's preview. The choice of a data file over a constant is an ADR in the plan.

## Open points

- **Canals:** whether item 3070598534 still loads and is worth having; Marco can subscribe and open it from CS2's Workshop maps before it goes in the list.
- **Radars of Basalt, Boulder and Canals:** they need subscribing on the development PC (2.1, 2.8 and 0.7 GB) to be extracted with the tools of iteration 5.
- **Every official map, or a choice:** the arms race maps (Baggage, Shoots, Shoots night) and the night version of Ancient are official; whether Marco wants them in the picker.
- **The click that fails silently:** the page cannot know whether a map loaded, because server-helper types into the console without reading it. Reading the console after a map command (the `screen` log, or RCON, which CS2 supports) would let the page say "loaded" or "failed"; outside this spike, a backlog item if Marco wants it.
- **The check on the game server:** loading a map changes the live server, so the checks there are done with Marco, on a game night or with the VM started for it.

## Sources

- Game files of CS2 1.42.0.1 (build 27215354) on the development PC, read with Source 2 Viewer CLI (2026-12-16).
- Steam's public item details, `https://api.steampowered.com/ISteamRemoteStorage/GetPublishedFileDetails/v1/`, three requests (2026-12-16).
- The demos' map names and Workshop items from IX-042's reading of `X:\` (2026-12-16).
- `github.com/marcosolina/ixi_go`, local clone at commit 55b5d0b (2026-12-16).
- Valve Developer Community, [List of CS2 maps](https://developer.valvesoftware.com/wiki/List_of_CS2_Maps) (Canals removed at CS2's release), seen through a web search on 2026-12-16.
- Workshop items found through web searches on 2026-12-16 and checked in the API: [Basalt](https://steamcommunity.com/sharedfiles/filedetails/?id=3329258290), [Boulder](https://steamcommunity.com/workshop/filedetails/?id=3663186989), [Canals](https://steamcommunity.com/sharedfiles/filedetails/?id=3070598534).
