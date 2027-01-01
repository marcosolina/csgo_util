# ADR-013 The vote for the next map: the game's own screen, filled by our plugin

## Status

Accepted (2027-01-01): Marco approved the plan and voted on the test server, from the research of IX-154.

## Context

At the end of a match CS2 shows "Vote for the next map", ten tiles and 20 seconds. On our server it offered Valve's own maps, and whoever had the RCON password then chose one of ours by hand. Marco wanted that same screen to offer our maps, as his map group did in CSGO: all 72 of them in rotation, ten a match, each with its picture.

The screen belongs to the game on each player's PC. The server sends it only places in a map group; the player's game writes a tile's name from the group's text, and looks for its picture by that name.

## Options

| | Way | For | Against |
|---|---|---|---|
| **A** | Our map group at the server's start, and our plugin writes the ten places as the screen opens | The game's own screen, clicks, count and winner; little code | The plugin writes into the game's rules, which an update can move; a Workshop winner has to be loaded by us |
| B | A ready-made plugin with a menu (GG1MapChooser and others) | Kept by somebody else | Not the game's screen: a menu by keyboard or chat |
| C | A screen of our own, as an add-on | Any look | Breaks with the game's updates, for every player |

## Decision

A.

- **One list.** `tools/maps/extract-maps.ts` writes the site's map page and the plugin's `maps.json` from the same maps. The server makes its map group (`gamemodes_server.txt`) from the installed plugin's list at every start, so a place in the vote means the same map to the game and to the plugin; when the two do not agree the plugin leaves the vote to the game.
- **The rotation:** the maps stand in a queue, shuffled at the start. Each vote takes the first ten, without the current map and those of the last twelve hours, which keep their place, and puts them at the end in another order. So any eight votes in a row offer every map that was not played that evening. It is kept in a file on the server.
- **The winner:** an official map is loaded by the game; for a Workshop one the plugin sends `host_workshop_map` with its item, because the game does not know where it comes from.
- **Names:** because we load Workshop maps by their item, the name in the group is free. It is the map's own when the players' game knows it, an older name with the same words when there is one (`KNOWN_AS` in `vote.ts`), and plain words otherwise.
- **Pictures:** an unlisted Workshop item of Marco's, 3868202616, fills the places where the game looks for them, and replaces the one picture it has for every map it does not know with our logo. `tools/maps/make-tiles.ts` makes it from the site's pictures, with Valve's compiler.
- **The players get it, the server does not** (`mm_client_extra_addons` of MultiAddonManager): this way the demos do not name it among their `addons`, so nothing that reads them has to know it.
- **The vote goes on without pictures,** and the evening without the vote: without the add-on the tiles have names only, and on any error of ours the game's own choice stays.

## Consequences

- A map added to the site's page is in the vote with the same command; its picture needs the add-on published again, by Marco, and Steam's moderators to approve it, usually within the hour. Until then the version before it stays.
- The 12 maps the game does not know by any name share one picture. Two pairs have the same words on their tiles, which are the game's: the two Ancients and the two Cobblestones; only the picture tells them apart.
- Each player is asked once to download 3.3 MB.
- MultiAddonManager brings the sounds and the pictures: when the guard of ADR-012 leaves it out, both are missing.
- An item the server itself has to download and cannot makes MultiAddonManager load a Workshop map again without end, so the start script leaves out any item that SteamCMD cannot download as a stranger (`docker/quake-sounds/packs.py` in `ixi_go`).
- After a CS2 update the screen or the game's rules can change: `after-cs2-update` has a step for it.

## References

[Research](../research/IX-154-map-vote.md), [iteration 25](../iterations/iteration-25-map-vote.md), IX-052, IX-086, IX-154, IX-155; [ADR-007](ADR-007-map-picker-list.md), [ADR-012](ADR-012-quake-sounds.md); `docker/README.md` of `ixi_go`, "The vote for the next map".
