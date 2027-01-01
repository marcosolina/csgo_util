# IX-154 · A vote for the next map, with our own maps

**Status:** Done on 2027-01-01, tried with Marco in the game · **For:** iteration 25 (IX-052, IX-086)

## Question

How the players can choose the next map at the end of a match among all our maps, Workshop ones included, on the game's own final screen if that can be done (Marco, 2027-01-01), with a picture of each map on its tile.

## Short answer

- **The game's own vote can offer any of our maps.** A map group of ours in `gamemodes_server.txt`, as in the CSGO days, holds all 72 maps of the site's picker; at the end of a match the game draws 10 of them, different ones each time, on the "Vote for the next map" screen.
- **Our plugin has two things to do:** choose which 10 (the game draws at random and would offer a map just played), and load the winner when it is a Workshop map, which the game does not do by itself.
- **Names:** every tile can have a clean one.
- **Pictures:** the game has one for 21 of our maps. For 39 more the tile reads it from a fixed place that an add-on can fill, as the Quake sounds reach the players. For the last 12, which the game has never heard of, every tile shows one and the same picture, which may be one of ours.
- No ready-made plugin does this. The best one (GG1MapChooser) has a menu of its own.

## Findings

### What the server does today

It starts with Valve's group `mg_active`, so the vote offers the same seven official maps, also after a Workshop map. Of 10 whole matches looked at, from 2026-11 and 2026-12, 7 went on to the end of the vote: 4 were drawn among the seven, so nobody had voted, and 3 had a clear winner, so our players do use it. In the other 3 the map was changed from the site before.

Our nights since July 2025: 51, five games on a typical one and six at most, 45 different maps, a map played twice in one night three times. The first is nearly always Inferno, which the server starts on.

### The end of a match, measured

Seconds after the last round's end: 3, the final screen and the vote; 25, the vote closes; the winner is known at once when one map leads and the next map loads at 30; when several are level the game makes a little draw and loads it at 34. Nobody has to vote: the game then draws one of the ten. Nobody can know 30 seconds before the end that a match is ending (a round can decide it at any moment), so the wish of IX-052 for a vote 30 seconds before is answered by the final screen.

### The map group

`gamemodes_server.txt` in `game/csgo` is read when the server starts:

```
"GameModes_Server.txt"
{
	"gameTypes" { "classic" { "gameModes" { "competitive" { "mapgroupsMP" { "mg_ixigo" "" } } } } }
	"mapgroups" { "mg_ixigo" { "name" "mg_ixigo" "maps" { "de_dust2" "" "cs_assault" "" } } }
}
```

with `+mapgroup mg_ixigo` on the command line. `print_mapgroup_sv` lists all 72, and the group stays when a Workshop map is loaded. The players' game gets the list from the server: nothing to install.

### Choosing the ten, and loading the winner

On `cs_win_panel_match` the game has filled `EndMatchMapGroupVoteOptions` (ten places in the group, from 0) and `EndMatchMapGroupVoteTypes` (0, a map; -1, nothing). A plugin that writes others there at that moment changes what the players see: seen in Marco's game with ten maps of our choice. A click reaches the server (`endmatch_votenextmap 5`) and counts.

`EndMatchMapVoteWinner` says which of the ten won. An official map then loads by itself (`nextlevel`). For a Workshop map the log says "Not changing level" and the match starts again on the same map, so the plugin sends `host_workshop_map <item>` within those last seconds: Assault loaded 4.5 seconds after it won, Bank and Museum after the server had downloaded them (half a minute and a minute; the live server has all of them already).

### Names and pictures

The screen's script (`panorama/scripts/endofmatch-voting`, read from the installed game) asks the game for the name of each map and takes `map_icons/screenshots/360p/<map>.png` when the map is among those the game knows, else `random.png`, the old CS:GO picture.

| Our maps | How many | Name on the tile | Picture |
|---|---|---|---|
| Official | 21 | right | the game's |
| Workshop, which the game knows from CSGO or a past season | 33 | right | none: an empty tile |
| Workshop, unknown, but the game knows an older map of the same name: Aztec, Dust, Guard, Museum, Rush, Cobblestone | 6 | raw (`cs_museum_d`); right when the group says `cs_museum` | none: an empty tile |
| Workshop, unknown: Bunker, Codewise, Foroglio, Highland, Lost Coast, Maginot, Minecraft, Mission, Sevirno, Vandal, Westwood, Whiterun | 12 | raw; clean when the group says "Whiterun" | `random.png` |

Since the plugin loads the Workshop maps, their names in the group need not be real. Seen in the game: "Lost Coast", with its space, won and was asked for.

**The empty tiles can be filled.** On Assault, whose Workshop item carries `panorama/images/map_icons/screenshots/360p/cs_assault_png.vtex_c`, its own tile had its picture in Marco's game, while it was empty on Bank. So what an add-on brings is used, and MultiAddonManager, which our server has for the Quake sounds, can send one to the players alone (`mm_client_extra_addons`).

### How big the maps are

A player who does not have the winner downloads it when the map changes, while the others wait. The live server has all 51 Workshop maps (2027-01-01); together they are 48 GB. Half of them are under 720 MB. Eighteen are over 1 GB: Boulder 2.7, Fachwerk 2.4, Alpine 2.4, Jura 2.3, Thera, Bunker, Basalt, Shelter and Golden about 2, Palacio 1.8, Memento 1.7, Mills 1.6, Edin, Mutiny 1.4, Lost Coast 1.2, Palais, Whiterun and Rooftop 1.1. Of these, seven have not been played since July 2025: Boulder, Jura, Thera, Basalt, Mills, Edin, Mutiny.

### Not known yet

- Whether an add-on may replace a file the game has (`random.png`), for the 12 unknown maps (**it may**, 2027-01-01); or the script itself, which would give all of them their picture but break whenever Valve changes the screen. Nothing else can (looked at on 2027-01-01, when Marco asked for it): the game reads its list of maps, and the texts that name them, once as it starts, before any add-on; and of its 91 names that our maps do not use, only `de_coast`, "Coast", is near one of the twelve, Lost Coast.
- How we make and publish the add-on: with Valve's Workshop Tools, a part of CS2 one installs from Steam, or by writing the picture files ourselves (**Valve's tools**, 2027-01-01). It is published from a Steam account, so by Marco.
- Whether a demo names an add-on sent to the players alone, which dem-manager would then have to pass over, as it does the Quake sounds' (**it does not**, 2027-01-01).

## Ready-made plugins

| Plugin | What it does | Why not |
|---|---|---|
| [GG1MapChooser](https://github.com/ssypchenko/GG1MapChooser) 2.1.0 (2026-12-30, MIT) | A vote in a menu of its own, by keyboard or chat; a list with Workshop maps, the last played left out; five choices | Not the game's screen. Its picture menu needs an add-on made and published by us too |
| [cs2-native-mapvote](https://github.com/Kandru/cs2-native-mapvote) 26.05.1 (2026-05-30, GPL-3.0) | Fills the game's own vote, as we want to | Its maps come from one Workshop collection, so no official ones; it does not leave out what was played; its author calls it not finished |
| [cs2-rockthevote](https://github.com/abnerfs/cs2-rockthevote) 1.8.5 (2024-04-20) | Menus of its own | Not changed since 2024 |
