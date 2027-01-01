# ADR-012 The Quake sounds: two ready-made add-ons, left out by themselves when they break the server

## Status

Accepted (2026-12-31): Marco heard them on the test server and chose to keep them as they are, from the research of IX-146.

## Context

Marco wanted the sounds of the CSGO days back on our CS2 server: "First Blood", "Headshot", "Godlike". CSGO's server gave each player loose sound files to download. CS2's cannot: a player's game gets new content from the Steam Workshop only. And our server updates itself every Monday at 17:30, an hour or two before we play, so whatever a CS2 update breaks, breaks on the evening it is needed.

## Options

| | Way | For | Against |
|---|---|---|---|
| **A** | MultiAddonManager has the players download a Workshop pack, the plugin cs2-quake-sounds plays it | Nothing of ours to write | The plugin's own rules; a native add-on that has to be built again for most CS2 updates |
| B | MultiAddonManager, and our own plugin plays the pack | Any rule and any volume | More to write and keep; the same native add-on |
| C | The sounds sent as somebody's voice | Nothing to download | A native add-on of ours to build at every update; nobody with voice off hears it |

## Decision

A, with settings of ours, and a guard.

- **What plays when** is in `ixi_go`, `docker/quake-sounds/QuakeSounds.json`, put on the server at every start; the players' own choices (`!qs`) are kept.
- **The kills are counted within a round.** The plugin cannot count until the player dies and say First Blood in every round too: it knows a round's first kill by the count being empty.
- **The pack's files are played, not its sound events,** which are heard only near the killer and tell where the killer is. So nobody can set how loud they are.
- **The guard:** when the server falls within five minutes of a start, or twice in six hours, with the sounds on, it starts again without the two add-ons, says so on Telegram, and tries them again at the next restart somebody asks for, the weekly one included, or when the mini PC restarts.
- **MultiAddonManager is the newest at every start,** since only a new one fits a new CS2; **cs2-quake-sounds is a fixed release,** since our settings are written for it.
- **No sound file in our repositories or images:** they belong to the old games' makers and stay on the Workshop.

## Consequences

- An update can cost us an evening's sounds, not the evening.
- Every player downloads 8 MB once, by themselves.
- A demo names the pack among its Workshop items, on a map of the game as the only one. dem-manager knows that item is no map (`RealMapName`); another item added to the server one day has to be named there too.
- No Last Man Standing: the plugin plays it to one team in place of the kill's own sound, so with three a side everybody else would hear nothing for nearly half of the kills. And a teammate killed by somebody whose count stands on a streak repeats the streak's sound. Option B stays open for these, for a volume and for other rules: the players would not notice the change.

## References

[Research](../research/IX-146-quake-sounds.md), [iteration 24](../iterations/iteration-24-quake-sounds.md), IX-145, IX-146, IX-150; `docker/README.md` of `ixi_go`, "The Quake sounds".
