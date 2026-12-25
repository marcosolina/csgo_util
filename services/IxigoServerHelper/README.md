# Ixigo Server Helper

This is a Spring Boot project used to monitor and perform some custom tasks on the same machine where the CSGO server is running. The mains tasks are:

- Upload the DEM files to the [Ixigo Dem Manager service](../IxigoDemManager/)
- Monitor the CSGO server and send events to the [Ixigo Event Dispatcher service](../IxigoEventDispatcher/) like:
  - Warmup Start / End
  - Round Start / End
- Hand out the game's files that a map is made of, to dem-manager's map builder ([ADR-010](../../tracking/decisions/ADR-010-real-maps-on-demand.md))

## The game's files

Read only, and only from the game's maps, its shared package and its Workshop items. Without a password for now (IX-133).

| Route (under `/ixigohelper`) | What it gives |
|---|---|
| `GET /gamefiles/map?map=<map>&workshop=<item>` | The files of the map's package (for a map of the community's that the game ships for now, also those with its textures, from `csgo_community_addons`), or of the Workshop item's: `{ files: [{ name, size, modified }] }`; 404 `HELP00002` when the game server does not have them, 400 `HELP00001` for what is no map name or item |
| `GET /gamefiles/map/package?map=&workshop=&file=<name>` | One of those files |
| `POST /gamefiles/shared` `{ "files": [...] }` | Up to 500 files of the shared package (`csgo/pak01_dir.vpk`, then the engine's own, `core/pak01_dir.vpk`), one after another in one stream: the length of each name (4 bytes), the name, its size (8 bytes), its bytes, and a length of 0 at the end (`gamefiles/PiecesStream.java`). Those it does not have are left out |
| `GET /gamefiles/players` | How many people are on the game server, asked as Steam's server browser does (A2S_INFO): `{ humans }`, null when it does not answer (while it changes map, for one), 0 when the settings name no server |

Settings (`com.ixigo.serverhelper.maps`): `root-folder`, the game's `maps` folder; `workshop-folder`, by default where the dedicated server downloads its items; `game-server-host` and `game-server-port`, by default `127.0.0.1` and 27015; an empty host means that there is no game server.
