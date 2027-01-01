# IX-146 · Quake sounds on our CS2 server

**Status:** Done on 2026-12-31, its trial with Marco too: option A, see [ADR-012](../decisions/ADR-012-quake-sounds.md) · **For:** iteration 24 (IX-145)

## Question

How our CS2 server can play the Quake sounds of the CSGO days ("Headshot", "First blood", "Rampage"), what the players have to do for it, and what it can break.

## Short answer

- CS2 plays only sounds that are on the player's own PC. A server cannot send a sound file, so the sounds come in a Workshop item, which each player's game downloads by itself when joining: 7.7 MB, once.
- Two ready-made add-ons do it together: [cs2-quake-sounds](https://github.com/Kandru/cs2-quake-sounds) (CounterStrikeSharp, which our server has) decides when to play what, and [MultiAddonManager](https://github.com/Source2ZE/MultiAddonManager) (Metamod, which our server has) has the players download the item.
- **The risk is MultiAddonManager after a CS2 update.** It has to be built again for nearly every one, and until then the server can crash as it starts. It did after the update of Monday 2026-11-23, for a day. Our server updates every Monday at 17:30, before the game night, so it must start without the sounds by itself when they break it.
- Sounds without any download are possible, sent as if somebody were speaking, but not from our own plugin alone: CounterStrikeSharp cannot fill in that message. It would take a native add-on of ours, with the same trouble at every update.
- No old sounds of ours are left: neither the files nor a setting, in no repository and on no PC.

## Findings

### How a sound reaches a player

In CSGO the server had the players download loose files. CS2 has nothing like it: a player gets new content from the Workshop only. Our nights already use that for the maps. MultiAddonManager adds other items to the map's own. When somebody joins, their game downloads what is missing, one item at a time, and connects again after each.

The pack that goes with the plugin is item 3461824328, "Counterstrike 2 Quake Sounds": 7.66 MB, public, last changed on 2026-08-11, 942 subscribers (Steam's item details, 2026-12-31). It has some 60 sounds, a man's and a woman's voice, and the bomb's countdown. Its author writes that the files are not theirs: they come from the old arena games. So they stay where they are, on the Workshop, and none of them goes into our repositories.

### cs2-quake-sounds

Version 26.08.1 of 2026-08-11, GPL-3.0, one author, nine releases in 2026. It needs .NET 10, which the CounterStrikeSharp our server installs at every start brings along (1.0.381 today).

| What | How |
|---|---|
| Occasions | A number of kills, a headshot, the round's first kill, a kill with a given weapon (knife, grenade), a team kill, a suicide, the last one alive, the round's start and end, the bomb planted, defused, exploded and its last seconds |
| Not there | Two kills within some seconds (the old "Double kill"), clutches, whole matches |
| Counting | Kills without dying, set back at the round's start too unless told otherwise |
| Who hears it | Everybody, a team, or only the two involved, for each sound |
| Text | In the middle of the screen, in the chat, or not at all |
| A player's choice | `!qs` in the chat turns the sounds off and on for that player, and it is remembered |
| Volume | Set by us for each sound; no slider for the player |

It comes with nothing switched on: which sound plays when is all in its settings. Where two apply at once, one is played: special ones first, then the weapon's, then the streak's. The players' choices are saved in the same file as the settings, so our script must not write over it at every start.

One open issue: one sound of the pack plays too fast in the newest version.

### MultiAddonManager

Version 1.7.5 of 2026-11-24, GPL-3.0, for Linux too, active: 19 releases in 2026.

- **Updates.** Seven of the year's releases were builds for a CS2 update, usually out within a day of it. While it does not fit the game, the server can crash as it starts: [#92](https://github.com/Source2ZE/MultiAddonManager/issues/92), after the update of the 23rd of November, a Monday. CounterStrikeSharp had to be built again after the same update, so the risk is not new to us, but a second add-on doubles it.
- **Joining.** One more connection the first time. It can remember who has the item (`mm_cache_clients_with_addons`), else everybody connects twice at every map.
- **Maps from the Workshop** are supported, with the map's own item first. On three of the community maps that come with the game (Debris, Eldorado, Poseidon) the added item gets lost at the change of map ([#88](https://github.com/Source2ZE/MultiAddonManager/issues/88)): no sounds there until a player joins again.
- **Recorded demos.** Somebody cannot open demos recorded with it in the game itself ([#57](https://github.com/Source2ZE/MultiAddonManager/issues/57), no answer). Our replays read demos with a parser of their own. What changes for them is the demo's list of items: it may name the sounds beside the map, or instead of it on a map of the game. The replay page goes through all of them and then the map's name, and dem-manager tries the first one only and falls back on the map's name, after a useless attempt to make that map. To be looked at in a demo of the trial.

### Without a download

[Audio](https://github.com/samyycX/Audio) sends a sound to the players as a bot's voice. It is a native add-on too, its last release is of August 2025, it has no licence, and it needs ffmpeg on the server. The same idea works in other server frameworks today. Our own plugin cannot do it: the voice message has a message inside, and the calls of CounterStrikeSharp for those are commented out in its source (`UserMessage.cs`, 2026-12-31). Besides, whoever has the game's voice turned off, as people on Discord may, would hear nothing.

## Found while the trial was prepared (2026-12-31)

Both add-ons on the test server on the development PC (CS2 1.42.0.2, CounterStrikeSharp 1.0.381), with bots, nobody listening yet.

- **They work together.** The server fetches the pack by itself at the first start (Steam had to be logged on, a few seconds) and loads the map again with it. It stays through a change to a map of the game and to a Workshop map, whose own item is named first.
- **The pack's sounds have a place in the map.** The plugin plays them from the killer, and the pack makes them fade: half as loud at 400 units, next to nothing from 1,100 (28 metres). So most players would hear nothing, and whoever is near would hear where the killer is. The plugin can play the pack's files directly instead: for everybody, from nowhere, always at full volume, with no way to set how loud. The trial does that.
- **First Blood every round and kills counted across rounds do not go together.** The plugin knows the first kill by its counts being empty, and they are emptied at each round or never. With decision 3 of the plan, First Blood is heard once a map.
- **One sound a kill, for some of the players.** When a kill leaves one player of a team alive, only that team hears something ("Last Man Standing"); the killer's side hears nothing, not even a streak or a headshot, unless streaks go first. Streaks do go first in the trial, or a third kill by a headshot would say "Headshot".
- **A suicide is announced as "Teamkiller"** to everybody, unless it has a line of its own in the settings; the trial gives it a silent one. Not tried yet: whether our plugin's moves between the teams, which kill whoever is alive, count as one.
- **A demo names the sounds' item.** On a map of the game it is the only one (`3461824328`), on a Workshop map the second. So dem-manager would look for Dust II in the sound pack: task 04 is needed.
- **Not theirs:** the server fell when `sv_lan` was changed while it ran, at the next change of map, and does so without any add-on too. Nothing of ours changes it.

Our own plugin can do all of it (option B): `EmitSound` of CounterStrikeSharp plays a sound for one player, from that player, as loud as we say. The packages up to 1.0.368 still fit the .NET 8 our plugin is built for.

## Options

| | Way | For | Against |
|---|---|---|---|
| **A** | Both ready-made add-ons, and our settings | No code of ours for the sounds; as in the CSGO days; the item can be changed later | A native add-on that breaks at updates; 7.7 MB and one more connection the first time |
| B | MultiAddonManager, and our own plugin plays the sounds | Any rule we like, the old "Double kill" too | The same risk as A, and more to write and keep |
| C | Sounds as voice, a native add-on of ours | Nothing to download | C++ to write, and to build again after updates; nobody with voice off hears it |

## Recommendation

A, tried on the test server on the development PC first, with a guard that is worth having without the sounds too: when the server does not stay up after a start, it starts again without the add-ons that are not needed for the game night, and says so. B stays open: the plugin is one piece and can be replaced by ours later without the players noticing.

## Open points

All for the trial (task 01): what joining is like the first time and the next, whether the sounds survive a change between maps of the game and of the Workshop, what a demo says of its items, how loud the sounds are beside the game.

## Sources

Checked on 2026-12-31: [cs2-quake-sounds](https://github.com/Kandru/cs2-quake-sounds) with its releases, issues and source; [MultiAddonManager](https://github.com/Source2ZE/MultiAddonManager) with its releases and issues #56, #57, #70, #88, #91, #92; [Audio](https://github.com/samyycX/Audio) and its wiki; [CounterStrikeSharp](https://github.com/roflmuffin/CounterStrikeSharp)'s source; the game's messages at [SteamDatabase/Protobufs](https://github.com/SteamDatabase/Protobufs); Steam's details of item 3461824328.
