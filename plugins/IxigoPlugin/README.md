# Ixigo Plugin

These plugins is used to export CS2 events and to move the players to a different team.
These plugins are based on the [Counter Strike Sharp](https://docs.cssharp.dev/index.html) framweork.

## Installation

- Donwload [MetaMod](https://www.sourcemm.net/downloads.php?branch=dev)
- Download the runtime build from the [git hub release page](https://github.com/roflmuffin/CounterStrikeSharp/releases)
- Unzip metamod and copy the `addons` folder to the game/csgo directory on the server
- Do the same for the runtime build
- In the game/csgo there is a gameinfo.gi file, open it with a text editor and add the line "Game csgo/addons/metamod" after the line "Game_LowViolence csgo_lv", it should look like this:
  ```
  Game_LowViolence	csgo_lv // Perfect World content override
  Game	csgo/addons/metamod
  ```

[Video Tutorial](https://www.youtube.com/watch?v=FlsKzStHJuY)

## The vote for the next map

At the end of a match the plugin fills the game's own screen with ten of our maps, in rotation: they stand in a queue, each vote takes the first ten, and none played in the last twelve hours is offered ([ADR-013](../../tracking/decisions/ADR-013-map-vote.md)). `MapRotation.cs` chooses them, `MapVote.cs` writes them into the game's rules and loads a Workshop map that won.

- `maps.json` is written by `tools/maps/extract-maps.ts`: do not edit it by hand.
- It works only when the server was started with the map group `mg_ixigo`, made from the same list (`ixi_go`, `docker/map-group.py`). Otherwise the log says why, and the vote is the game's.
- The queue and what was played are in `configs/plugins/IxigoPlugin/map-rotation.json` on the server. To start again, delete it while the server is stopped: a running one writes it back.
- The log has a line for each vote, with the ten maps, and one for the winner.

The rotation's tests need no package and no server: `dotnet run` in `plugins/IxigoPlugin.Tests`, or, without the .NET 8 SDK, from the repository's root:

```bash
docker run --rm -v "C:/Workspaces/github-marco/csgo_util/plugins:/src:ro" mcr.microsoft.com/dotnet/sdk:8.0 sh -c "cp -r /src /tmp/p && cd /tmp/p/IxigoPlugin.Tests && dotnet run"
```

## Commands

- `meta`: Shows the metamod menu
- `meta list`: Lists all the plugins
- `css_plugins list`: Lists all the plugins

The plugin's own, from the server's console or by RCON only (a player's console is refused):

- `ixigo_players`: lists the humans on the server for the IxiGo services. A line `ixigo_players N`, then N lines, each a JSON object: `{"steam_id":"...","team":"T","user_name":"..."}`, `team` being `T`, `CT`, `SPECTATOR` or `NONE` (still choosing). ASCII only, whatever the names, a `%`, `:` or `=` in one escaped (rcon-api masks what follows `password:`); the game can write lines of its own between them. Read by the Discord bot (`teams/ServerPlayersAnswer.java`) and the Teams page (`contents/players/serverPlayers.ts`).
- `ixigo_move "<Steam IDs for T>" ["<Steam IDs for CT>"]`: comma separated 64-bit Steam IDs (`-` for nobody). With one list everybody else who plays goes to CT; with two, who is in neither stays where they are. Spectators are never moved, listed or not. Restarts the game in 10 seconds and answers `ixigo_move <how many were moved>`.

A change reaches the live server when its container is built again (`ixi_go`'s `docker/README.md`).
