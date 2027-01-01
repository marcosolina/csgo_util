# Iteration 24: Quake sounds on the CS2 server

**Status:** Released on 2027-01-01 at Marco's word; closes after the first game night with the sounds, Monday 2027-01-04 · **Started:** 2026-12-31

## Goal

On a game night a voice says "First blood", "Headshot", "Rampage" as in the CSGO days, whoever does not want it turns it off, and it never costs us the evening.

## Scope

| ID | Type | Title |
|---|---|---|
| IX-146 | Spike | How to have them ([research](../research/IX-146-quake-sounds.md)); its trial is task 01 |
| IX-145 | Story | The Quake sounds on our server |
| IX-150 | Story | A broken add-on never keeps the CS2 server from starting |

Not in scope: two kills within some seconds ("Double kill"), which the plugin does not know; a volume for each player; sounds in the replay viewer.

## Decisions

Proposed by Claude, approved by Marco on 2026-12-31 with the change in 3:

1. **The way:** the two ready-made add-ons, cs2-quake-sounds and MultiAddonManager, with settings of ours (option A of the research).
2. **Which sounds, for what:**

| When | Sound |
|---|---|
| First kill of the round | First Blood |
| Headshot | Headshot |
| Knife | Humiliation |
| Grenade | Perfect |
| 3 kills in the round, without dying | Triple Kill |
| 4 | Dominating |
| 6 | Rampage |
| 8 | Killing Spree |
| 10 | Monster Kill |
| 12 | Unstoppable |
| 15 | Godlike |
| Killing a teammate | Teamkiller |

   Last Man Standing was in the plan and was dropped by Marco on 2026-12-31, after round 1 of the evaluation: with this plugin nobody but that team hears anything for such a kill, nearly half of them with three a side.
3. **Kills are counted within the round** (Marco's choice; the plan had proposed until you die, across rounds, but with this plugin First Blood is then heard once a map).
4. **No bomb countdown.** The pack has one, but it would tell everybody the exact second the bomb goes off.
5. **Everybody hears them,** with a short text in the middle of the screen, in the warm-up too. `!qs` in the chat turns them off for whoever writes it.
6. **The guard:** when the server falls within five minutes of a start, or for the second time in six hours (added while writing it: an add-on can also fail when the first player joins, long after 17:30), the next start leaves the sounds' two add-ons out, the log and Telegram say so, and the following weekly restart tries them again. The bot's teams, the uploads and the statistics do not depend on them.
7. **No sound file in our repositories:** they stay in the Workshop item.
8. **Live on 2027-01-01, the first evening with the sounds Monday 2027-01-04** (Marco, 2027-01-01). The plan had proposed a day after that Monday, which is also the first game night with the services secured: one new thing at a time.

## Acceptance criteria

1. A player who has never had the pack joins with the usual address, waits for one short download, and hears the sounds; the next time there is no wait.
2. Each line of decision 2 plays its sound, once, for everybody, on maps of the game and of the Workshop, also after a change of map. Known and accepted: a teammate killed by somebody whose count stands on a streak repeats the streak's sound instead of Teamkiller (2 of 2,683 kills in our demos were of a teammate).
3. `!qs` turns them off for one player only, and it is still so after a restart of the server.
4. With a sounds' add-on broken on purpose the server is up again within ten minutes of a start, without the sounds, with our plugin working, and Telegram has said so.
5. Everything of a game night works as before: the teams, the moves, the upload, the statistics.
6. A demo recorded with the sounds plays in the replay viewer, on its radar and in 3D.

## Tasks

| # | Task | Done when | Evaluator |
|---|---|---|---|
| 01 | The trial on the test server on the PC, with Marco in the game: the two add-ons and the pack | He has heard them; the open points of the research are answered in it; he says go on, change or stop | No |
| 02 | The settings of decision 2 in `ixi_go`, put in place at a start without losing the players' choices | Criteria 2 and 3 on the test server | In 06 |
| 03 | `entrypoint.sh` installs the two add-ons, and the guard | Criterion 4 on the test server, each add-on broken in turn | In 06 |
| 04 | What the demos need, if the trial shows it: the sounds' item left out when a map is looked for | Criterion 6 on a demo of the trial | In 06 |
| 05 | Docs: `ixi_go`'s README, `CLAUDE.md`, an ADR for the way chosen, a line on the Join us page about `!qs` | Read by somebody who does not know it | No |
| 06 | End to end on the test server and the local stack; code review | Criteria 2 to 6, as far as they can be seen without ears: the plugin's log, the demo, the settings | Yes |
| 07 | Release: `ixi_go` merged and the CS2 server's container built again, with nobody playing; csgo_util only if task 04 or the Join us page changes it (a quick deploy) | Marco hears them on the live server | No |

## What Marco does

- Says whether decisions 2, 3 and 5 are as he remembers them.
- Joins the test server for a quarter of an hour (task 01), then again at the end.
- Tells his friends about the download and `!qs` before the first evening.

## Log

- **2026-12-31:** Marco: "yes these are the sounds, I am happy to do a first trial on the test server on this PC", with the downloads for it. Both add-ons and the pack run on the test server on the development PC, checked with bots; nobody has listened yet. What came out of it is in the [research](../research/IX-146-quake-sounds.md#found-while-the-trial-was-prepared-2026-12-31). Three points touch the decisions: the pack's sounds are heard only near the killer unless its files are played directly, at a volume nobody can set (5); First Blood every round and a count across rounds do not go together in this plugin (2 and 3); and when a kill leaves one of a team alive, the others hear nothing (2). Our own plugin could do all three (option B). **To decide with Marco after the trial.** Task 04 is needed: a demo of an official map names the sounds' item alone.

- **2026-12-31, the trial:** Marco heard every sound of the kills on Inferno, up to Godlike, and `!qs` off and on, all as wanted. He did not go through all of it (Last Man Standing, Teamkiller, a change of map with somebody on the server) and chose: "it looks good. We can keep it as it is", so option A, the ready-made plugin. Which count, each round or until death, is still to be confirmed: with a count until death a kill in the warm-up uses up First Blood before the match.
- **2026-12-31:** Marco asks for bots in the warm-up, gone when the match starts (IX-151), and changes his mind the same evening: dropped, nothing was written for it.

- **2026-12-31, tasks 02 to 05:** on the branch `marco/quake-sounds` of `ixi_go`, and here dem-manager's `RealMapName` and the Join us line. Tried on the test server with the new image: MultiAddonManager broken on purpose with no new one to download, playable again without the sounds 67 seconds after the start; the sounds' plugin broken on purpose, left out too; a fall without the sounds changes nothing and is not told again; a gateway that answers an error is asked again at the next start; `docker restart` brings the sounds back; the players' choices kept.

- **2026-12-31, task 06, round 1:** a code review with a fresh eye (six small findings, all fixed: a stop during a long update is heard at once, the log has the game's real code and its last lines, `QUAKE_SOUNDS=no` works too) and the [evaluation](../evaluations/IX-145-06-r1.md): **failed on criterion 2 alone**, on two rules of the ready-made plugin. A teammate killed by somebody whose count stands on a streak repeats the streak's sound instead of Teamkiller, and a kill that is a streak and leaves one of a team alive has the streak's sound for all, not Last Man Standing. It also counted how often Last Man Standing takes a kill's own sound from everybody else: with three a side, 1,130 of the 2,447 kills of our statistics. Marco, the same evening: "drop Last Man Standing and run the second evaluation"; the repeated streak is left as it is.

- **2027-01-01, task 06, [round 2](../evaluations/IX-145-06-r2.md):** both failures of round 1 settled; failed on one check, no room under the Join us page's new line (a margin that the page's scrolling does not count; padding now, with a check in the suite seen failing on the page as it was).
- **2027-01-01, task 06, [round 3](../evaluations/IX-145-06-r3.md):** that settled, every criterion holds; failed on one check again: a number that is no Steam ID, written by hand as a player's language in the plugin's file, kept the plugin from loading. Fixed after the round and seen on the test server with the input that had failed. Marco had said "if it passes, commit and push, go live", and it was the last round, so the release waited for his word.
- **2027-01-01, the suite:** the first full run had one failure of 914, a 502 when making two teams (IX-153), in code this iteration does not touch and not seen again; the second full run passed, 916 of 916.
- **2027-01-01, the release:** Marco, told that round 3 had failed on that one check and that only Claude had seen the fix work: "yes, go live". csgo_util PR #231 (`9d7a56e1`, Jenkins #42, full, 27 minutes, 1,436 matches as before) and `ixi_go` PR #20 (`bc664d1`); the CS2 server's image built again with nobody on it (the one before kept as `ixigo/cs2-server:before-it24`), up in 18 seconds with both add-ons, the pack downloaded, no fall in its first minutes. Nobody has heard the sounds on the live server yet.
- **Noted for later:** CS2 fell by itself on Assault with bots on the test server, at three to six times the speed: five times in round 2 and three in round 1, with the sounds and without, none in round 3. Such a fall is blamed on the sounds while they are on.

## The trial (task 01)

On the development PC, in `C:\Users\marco\ixigo-local\quake-trial`: `node trial.mjs start`, and without a word it lists the rest. In CS2's console: `connect 192.168.1.25:27015`.

| # | Do | See or hear |
|---|---|---|
| 1 | `start`, then join | One short download, the first time only |
| 2 | `targets`, join T, kill the bots without dying | Triple Kill at 3, Dominating 4, Rampage 6, Killing Spree 8, Monster Kill 10, Unstoppable 12, Godlike 15; Headshot, the knife's Humiliation, a grenade's Perfect in between. How loud beside the game? |
| 3 | `game`, a few rounds with bots | A bot's kills from far away as loud as yours; Last Man Standing; shoot a teammate for Teamkiller |
| 4 | `round`, a few more rounds, then `life` | `round`: First Blood every round, the count from zero each time. `life`: the count goes on, First Blood once a map. Which one? |
| 5 | `!qs` in the chat, twice | Off, and on again |
| 6 | `map de_dust2`, then `map 3070594412` (Assault) | The sounds are still there, and joining again asks for no download but the map's |

## Risks

- **A CS2 update on a Monday breaks an add-on:** the guard, and that evening is without sounds.
- **The pack disappears from the Workshop:** no sounds, or a slower join. Seen in the trial by naming an item that does not exist.
- **The sounds get on somebody's nerves:** `!qs`, and fewer lines in decision 2.
