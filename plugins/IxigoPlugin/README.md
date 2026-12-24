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

## Commands

- `meta`: Shows the metamod menu
- `meta list`: Lists all the plugins
- `css_plugins list`: Lists all the plugins

The plugin's own, from the server's console or by RCON only (a player's console is refused):

- `ixigo_players`: lists the humans on the server for the IxiGo services. A line `ixigo_players N`, then N lines, each a JSON object: `{"steam_id":"...","team":"T","user_name":"..."}`, `team` being `T`, `CT`, `SPECTATOR` or `NONE` (still choosing). ASCII only, whatever the names, a `%`, `:` or `=` in one escaped (rcon-api masks what follows `password:`); the game can write lines of its own between them. Read by the Discord bot (`teams/ServerPlayersAnswer.java`) and the Teams page (`contents/players/serverPlayers.ts`).
- `ixigo_move "<Steam IDs for T>" ["<Steam IDs for CT>"]`: comma separated 64-bit Steam IDs (`-` for nobody). With one list everybody else who plays goes to CT; with two, who is in neither stays where they are. Spectators are never moved, listed or not. Restarts the game in 10 seconds and answers `ixigo_move <how many were moved>`.

A change reaches the live server when its container is built again (`ixi_go`'s `docker/README.md`).
