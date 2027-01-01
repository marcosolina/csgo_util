# Iteration 25: The vote for the next map, with our own maps

**Status:** Plan approved by Marco on 2027-01-01, with every map in the vote; live since 2027-01-02 at his word; closes after the game night of 2027-01-04 · **Started:** 2027-01-01

## Goal

At the end of every match the game's own screen offers ten of our maps, none of them played that evening, each with its name and its picture, and the one with the most votes is loaded, a Workshop map like any other.

## Scope

| ID | Type | Title |
|---|---|---|
| IX-154 | Spike | How the game's vote can offer our maps ([research](../research/IX-154-map-vote.md)); done, tried with Marco in the game |
| IX-052 | Story | A vote for the next map among maps not played yet that evening |
| IX-086 | Story | One list of maps for the vote and for the site's CS2 server page |
| IX-155 | Story | A picture of each map on its tile |

Not in scope: a vote in the middle of a match, players proposing a map, a vote from the site.

## Decisions

Proposed by Claude, approved by Marco on 2027-01-01 with the change in 2 and 6:

1. **The way:** the game's own final screen, filled by our plugin (`plugins/IxigoPlugin`). No menu of another plugin.
2. **Ten maps in rotation** (Marco: "all the map should stay in the vote and rotated"): all the maps are shuffled once, as a deck of cards, and each match takes the next ten, so every map has been offered before any comes back. Those played that evening are passed over and keep their place, the current one too.
3. **Played that evening** means in the last twelve hours, remembered in a file with the deck, so that a server that falls in the middle of the evening does not forget.
4. **Nobody votes, or several are level:** the game draws one, as it does today.
5. **The time stays the game's:** 20 seconds to vote, the next map some 30 seconds after the last round.
6. **Which maps:** all 72 of the site's CS2 server page (Marco). Claude had proposed to leave out seven big ones not played since July 2025 and five small arenas.
7. **Pictures:** an add-on of ours on the Workshop, unlisted, with the pictures the site's page already shows, sent by MultiAddonManager to the players alone (`mm_client_extra_addons`, see the log). It is published from Marco's Steam account. The 12 maps the game does not know share one picture of ours, the logo, which takes the place of the game's. We do not replace the screen's script: Valve changes it with the game.
8. **The vote does not depend on the pictures:** when the guard of iteration 24 leaves MultiAddonManager out, the tiles are without them and the vote goes on.
9. **Live after Monday 2027-01-04,** which has two new things already, the security and the Quake sounds. So the first evening with the vote is 2027-01-11. Changed by Marco on 2027-01-01, after the try with the pictures: live at once, so 2027-01-04 is the first evening with the vote.

## Acceptance criteria

1. At the end of a match every player sees ten tiles with clean names, none of a map played in the last twelve hours; over eight matches in a row every one of the 72 has been offered, or played that evening.
2. The map with the most votes is loaded within ten seconds of the vote's end, official or from the Workshop; with no votes one of the ten is.
3. After a restart of the server the maps played before it are still left out.
4. A tile has its picture for every map the game knows by name (60 of 72).
5. A map added with the `add-map` skill is in the vote and on the site's page with one command.
6. Everything of a game night works as before: a map chosen from the site, the teams, the Quake sounds, the demos' upload, the statistics, the replay and its 3D view.

## Tasks

| # | Task | Done when | Evaluator |
|---|---|---|---|
| 01 | The add-on tried with three pictures, one of them in the place of `random.png`: how it is made, published, sent to the players | Marco sees the three in the vote, or it is known what cannot be done | No |
| 02 | The list: `tools/maps` writes, beside the site's `maps.json`, the plugin's own (name on the tile, map, Workshop item) | `--check` passes; its tests | In 06 |
| 03 | The plugin: what was played, the ten, the Workshop winner loaded; the choice in a class of its own with tests | Criteria 1 to 3 on the test server | In 06 |
| 04 | `ixi_go`: `gamemodes_server.txt` made from the plugin's list at each start, `+mapgroup mg_ixigo`, the pictures' item sent to the players; a Workshop item that cannot be had is left out at the start | Criteria 4 and 6 on the test server | In 06 |
| 05 | The pictures of all the maps, made by a tool of ours from the site's, and published; the `add-map` skill, READMEs, `CLAUDE.md`, an ADR | Criterion 4; read by somebody who does not know it | No |
| 06 | End to end on the test server and the local stack; code review | Criteria 1 to 6, as far as they can be seen without a player's screen | Yes |
| 07 | Release: both repositories merged, the CS2 server's image built again with nobody playing | Marco votes on the live server | No |

## What Marco does

- Installs Valve's Workshop Tools from Steam, if task 01 finds that they are needed, and publishes the add-on.
- Joins the test server for tasks 01 and 06.

## Checklist for Marco

On the live server, with one match played to its end:

1. Joining, the game asks once to download "IxiGo map tiles" (3.3 MB).
2. At the end of the match the screen has ten maps with their names, pictures of the maps or our logo, and the map just played is not among them.
3. The map with the most votes is loaded by itself, some ten seconds after the vote's end.
4. At the end of the next match there are ten other maps.

## Log

- **2027-01-01:** Marco: "let start to work on the map vote", then, while the research went on: "if there is a way to update the in game list that is shown at the end of a match it will be great", the custom map group he had in CSGO, and "it would be great if the tile shows a representative picture of the map". He joined the test server twice: the ten tiles of our choice were there, his clicks counted, Museum won and was loaded, and on Assault its tile had its picture. Then, on the plan: "all the map should stay in the vote and rotated", and for the pictures "you can use the pictures we have in the UI in the CS2 tab".
- **2027-01-01, tasks 02 to 04 written:** `tools/maps/extract-maps.ts` writes the plugin's list too (44 tests of the tools pass); the plugin fills the vote, remembers the rotation and loads a Workshop winner (`MapVote.cs`, `MapRotation.cs`, its tests in `plugins/IxigoPlugin.Tests`, which found that maps never offered were counted as offered once); in `ixi_go`, on the branch `marco/map-vote`, the map group is made at each start (`docker/map-group.py`, 10 checks). In a test server made from that image, with Marco in it: ten maps with clean names, then ten others, without the two just played.
- **2027-01-01, task 01, begun:** a tile's picture is a PNG in a small wrapper, which `tools/maps/make-tiles.ts` first wrote by itself. Marco installed the Workshop Tools, a free part of CS2 in Steam, needed to publish, so the tool now has Valve's own compiler make them: 39 maps and our logo for the unknown ones, 3.3 MB.
- **2027-01-01, task 01, done:** Marco published the add-on, item 3868202616, unlisted; Steam's moderators approve each new item and each new version, usually within the hour, a day at most, and until then only its author gets it. In his game: Aztec, Chalice, Cobblestone, Dust and Rush with our pictures, Office with the game's, and our logo in the place of the CS:GO picture on Bunker, Codewise, Minecraft and Vandal. His game asked him once to accept the download.
- **2027-01-01, two things learnt from the wait for the approval:** (1) with an item in `mm_extra_addons` that the server cannot download, MultiAddonManager loads the map again, and on a Workshop map it does so without end, every two seconds: `ixi_go`'s `docker/quake-sounds/packs.py` now leaves such an item out at the start, the Quake sounds' too. (2) Sent with `mm_client_extra_addons` the pictures reach the players all the same, the server has no need of them, and the demos do not name the item among their `addons`, as they do with the other setting: so dem-manager stays as it is, and the release has no deploy of the services, only the CS2 server's image.
- **2027-01-01, documentation written:** ADR-013, the READMEs of `tools/maps`, of the plugin and of `ixi_go`'s `docker/`, both `CLAUDE.md`, the skills `add-map` and `after-cs2-update`. Marco asked whether the 12 maps with the logo can have a picture of their own too: only by replacing the screen's script ([research](../research/IX-154-map-vote.md)). He chose to keep the logo.
- **2027-01-01, evaluation, round 1, failed** ([report](../evaluations/IX-052-06-r1.md)) on five points: Rush offered right after it was played, because its item's map has a newer name than our games; the rotation complete on the first evening only; the pictures left out at every start, because Steam's public details do not know an unlisted item; a vote without its winner when the rotation could not be written; an odd answer of Steam's that stopped the check. So the rotation is now a queue, the names are the server's, and the check has SteamCMD download the item as a stranger does.
- **2027-01-01, evaluation, round 2, passed** ([report](../evaluations/IX-052-06-r2.md)). Left as they are: most of the ten maps of a vote stay together from one round of the queue to the next (IX-156); a start takes three minutes more when Steam cannot be reached at all; a rotation file that cannot be read starts anew without a word.
- **2027-01-01, the automated suite:** 916 passed, none failed (the services did not change).
- **2027-01-02, released** at Marco's word of the evening ("push everything and go live"): csgo_util PR #232 (`89210a99`; Jenkins #43 found nothing to deploy), `ixi_go` PR #21 (`fb86653`), the CS2 server's image built again with nobody on it, the one before kept as `ixigo/cs2-server:before-it25`. On the live server: back within half a minute, the three image tests passed (49 checks), the map group with 72 maps, the plugin with 72 maps in rotation, the pictures' item in the players' settings, no call refused. No match has been played there yet.

## Risks

- **A long wait for a big map:** up to 2.4 GB for a map of the vote, when a player does not have it ([sizes](../research/IX-154-map-vote.md#how-big-the-maps-are)). The Join us page could tell the players to subscribe to the maps beforehand.
- **A CS2 update changes the vote:** the plugin then leaves the game's own choice alone; the evening has the vote with maps drawn by the game.
