# IX-122 · The game night's teams on CS2

**Status:** Done on 2026-12-24 · **For:** iteration 19 (IX-080, IX-081, IX-088)

## Question

How the Discord bot makes the teams on CS2 today, where that goes wrong, how it can know who is on the server (IX-080), and what is left of CSGO on the Join us page (IX-081).

## Short answer

- The bot takes the players from the Discord voice channel, not from the server. On the game night of 2026-12-21 it moved the players five times by itself, and in the four that a round followed, the teams were those of the people playing.
- It goes wrong when the two differ: who sits in the channel without playing is counted, and who plays without being in the channel is put with the Counter-Terrorists by our plugin, whatever the teams. A player without statistics is left out of both teams and ends there too.
- CS2 does not say the players' Steam IDs over RCON (`status` lists names only), so our plugin has to: a command that answers with them. Its answer comes back over RCON, measured on the test server.
- The Join us page still ships six CSGO screenshots (4.1 MB) and their texts, shown by nothing since before iteration 11.

## Findings

### How the teams are made today

- **When.** By itself at the end of the warm-up (event-dispatcher makes `WARMUP_END` of the first `round_start` after a `round_announce_warmup`), and at `!balance` in the chat.
- **Who.** `IxigoBotImpl.balanceTheTeamsCs2` takes the members of any voice channel, turns them into Steam IDs through `users_map`, and asks players-manager for two teams by the average of the last matches.
- **How.** It sends `ixigo_move <Steam IDs of the first team>`: the plugin puts those on T, every other human on CT, spectators too, and restarts the game in 10 seconds. Then the voice channels: `makeTeamsAndMoveToVoiceChannel` makes the teams a second time from the same channel, so the two agree only as long as nobody comes or goes between.
- **A player without statistics** gets no score, and players-manager leaves out whoever has none (`PartitionTeamsIxigo`): they are in neither team, so on CT.
- **`!balance` always answers "Done",** also when the command failed.
- **The CSGO way** (`balanceTheTeams`, `sm_list_players`, `sm_move_players`) is still in the code and called by nothing but a commented-out block.
- **Any player can run `ixigo_move`** from their own console (IX-088): the command does not say who may.

### The game night of 2026-12-21

From the live server's log and the four recordings, the players as letters:

| Move (UTC) | Sent to T | On the server in the next round | Right |
|---|---|---|---|
| 19:32 | B | A, B | Yes |
| 19:50 | B, D | B, C, D, E | Yes |
| 19:59 | B, D | B, C, D, E | Yes |
| 20:15 | B, D | (the map changed before a round was played) | |
| 20:19 | B, D | B, C, D, E | Yes |

The log shows the first team only, so that nobody else was counted is read from the teams being two against two.

In the first game three more players came after the warm-up, so its teams were never balanced by the bot: they chose a side by themselves. That is what `!balance` is for; with the server's own list it would work for whoever is there.

### How the bot can know who is on the server

| Option | For | Against |
|---|---|---|
| A. A plugin command that answers with the players (`ixigo_players`: Steam ID, name and side of each human), sent by RCON | One command, one answer; the Teams page can use it too | None found: measured below |
| B. The plugin writes the players to a file, server-helper serves it | Certain to work | Two more pieces, a file always a little late, a new route through the gateway |
| C. `status` and the names in it | No plugin change | Names are not unique and change at will |

A.

### Measured on the CS2 test server (task 01)

CS2 in Docker on the development PC, CounterStrikeSharp 1.0.381, our plugin 0.1.0 built on 1.0.228, on 2026-12-24:

- What a plugin says with `ReplyToCommand` comes back in the RCON answer: `ixigo_players` answers `ixigo_players 0` on a server with bots alone, `css_plugins list` its list, a command short of arguments its usage.
- 25 commands one after the other, a connection each as rcon-api makes them: all answered, 87 to 94 ms. Three at once, six times: all answered, up to 125 ms.
- A command and the empty terminator that reach the server in the same frame are answered under the terminator's id (15 of 20 pairs that were answered): seen here, not in [IX-082](IX-082-cs2-rcon.md). rcon-api sends the terminator only after the first answer, so it is not touched by this.
- Ten connections opened at once: about half got no answer within 0.7 s. Nothing of ours does that.

### The Join us page

- `public/jointheserver/1.png` to `6.png` and the texts `page.serverInfo.pictures.1` to `6`: used by nothing.
- The "CS2 Server" card opens `steam://connect/ixigo.selfip.net`. Players report on Steam's forums that CS2 does not ask for the password that way: it answers "Bad password", unless the game remembers the password from an earlier `password` in the console. So the card works for who has joined once with the steps under it, and nothing says so.

## Open points

- The list and the move with people on the server: with Marco on the test server.

## Sources

Checked on 2026-12-24: the code of the Discord bot, players-manager, event-dispatcher and the plugin; `ixi_go`'s `docker/README.md`; the live server's log and the replays of 2026-12-21; [IX-082](IX-082-cs2-rcon.md) for RCON; CounterStrikeSharp's API, `ReplyToCommand` (`https://docs.cssharp.dev/api/CounterStrikeSharp.API.Modules.Commands.CommandInfo.html`: the answer goes where the command came from, RCON not named); Steam's forum on joining a server with a password (`https://steamcommunity.com/discussions/forum/14/7119694909423654798`, 2024).
