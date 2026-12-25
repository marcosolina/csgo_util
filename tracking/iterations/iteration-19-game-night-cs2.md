# Iteration 19: game night on CS2, the teams of who is on the server

**Status:** Live since 2026-12-24, closes after Marco's checklist · **Started:** 2026-12-24

## Goal

The bot makes the teams of who is really on the CS2 server, tells what it did, and the Join us page says only what is true of CS2.

## Scope

| ID | Type | Title |
|---|---|---|
| IX-122 | Spike | The research ([file](../research/IX-122-game-night-cs2.md)); its one measurement is task 01 |
| IX-080 | Story | The teams balanced by who is on the CS2 server |
| IX-088 | Bug | Any player can run the plugin's `ixigo_move` from their own console: the same file, so it goes along |
| IX-081 | Story | The Join us page without CSGO's leftovers |

Not in scope: balancing again by itself when somebody joins after the warm-up (`!balance` does it on request); the open event routes (IX-087); the end of match map vote (IX-052, IX-086).

## Decisions

Proposed by Claude, approved by Marco on 2026-12-24:

1. **Who is on the server:** a new plugin command, `ixigo_players`, answers with each human's Steam ID, name and side. The bot asks it by RCON.
2. **Who is counted:** everybody on T, on CT or still to choose; spectators are left where they are. `ixigo_move` takes a second list, the Counter-Terrorists, and leaves alone who is in neither; with one list, as the Teams page sends it, everybody else who plays goes to CT. Marco's rule of the same day, after trying it: only active players are balanced and moved, so `ixigo_move` never moves a spectator, listed or not, whoever sends it.
3. **A player without statistics** goes to the team with fewer players.
4. **The voice channels follow the game's teams,** made once. Who is in the channel and not on the server stays where they are.
5. **When the server's list cannot be had** (an older plugin, the server off) the bot does what it does today, from the voice channel, and says so. The voice channels move only when the game took the teams (Marco, the same day, after round 1): before, they moved even when the game did not.
6. **`!balance` answers with the two teams,** or with what went wrong.
7. **The Teams page** gets a button that picks who is on the server, instead of ticking them one by one.
8. **The Join us page's server card** stays, with a line saying that it works once the game knows the password (after the first join with the steps below).
9. **The CSGO way** in the bot is deleted.

## Acceptance criteria

1. On a CS2 server with players on both sides and a spectator, `ixigo_players` over RCON answers with every human, none of the bots, each with the right Steam ID and side; a player's own console may run neither command. `ixigo_move` leaves a spectator where they are, with one list and with two, even when a list names them.
2. `!balance`, and the end of the warm-up, make the teams of who the server lists, whoever is in the voice channel; every one of them ends in one of the two teams, whose sizes differ by one at most when somebody has no statistics.
3. The voice channels get the same teams as the game.
4. With the server off or an older plugin, the bot uses the voice channel as today, and says so in the chat.
5. On the Teams page, one press picks the players on the server; who has no statistics page is named in a message.
6. The Join us page asks for none of the six old pictures and they are gone from the build; the card says when it works.
7. The suite checks 5 and 6 and the commands the pages send; JUnit tests check 2 to 4 without Discord; the whole default suite passes.

## Tasks

| # | Task | Evaluator |
|---|---|---|
| 01 | Measure a plugin's answer over RCON on the CS2 test server on this PC (option B of the research if it does not come back) | No |
| 02 | The plugin: `ixigo_players`, `ixigo_move` with two lists, both for the server's console and RCON only | In 06 |
| 03 | The Discord bot: the server's list, the teams made once, the fallback, the answers; the CSGO way deleted; JUnit | In 06 |
| 04 | The Teams page's button; the Join us page | In 06 |
| 05 | The suite's checks, the stand-in RCON server answering `ixigo_players`; code review | In 06 |
| 06 | End to end: the UI on the local stack, the plugin on the CS2 test server, the bot by its tests and its code (it needs Discord, which the local stack does not have) | Yes |
| 07 | Docs: `CLAUDE.md`, the plugin's and the suite's README, `docs/roadmap.md` | No |

**Release.** A merge replaces the Discord bot and the UI alone (quick, the database kept). The plugin reaches the live server only when its container is built again on the mini PC, on a day other than Monday with nobody playing: it restarts the server. Until then the bot falls back on the voice channel, so the order does not matter.

## Marco's checklist

- [x] On the test server, joined with the game (2026-12-24): `ixigo_players` lists you with the right Steam ID, name and side, your own console may run neither command, and the move puts you on the side it says.
- [x] On the test server, as a spectator (2026-12-24): a move with one list, as the Teams page sends it, leaves you a spectator.
- [ ] On the next game night: `!balance` answers with the teams, and the voice channels match them.
- [ ] The Join us page.

## Retrospective

- **Worked:** Marco on the CS2 test server while the code was still open: trying the move as a spectator is what brought the rule that spectators are never moved, before anything was live. The evaluator's breakages of round 1 taken over as they were to try the new tests on.
- **To do better:** the first evaluation was started while Marco was still trying the plugin, and had to be stopped: a person's test comes before the evaluator when both look at the same thing. Round 1's main failure was a criterion of our own (the voice channels) that no test looked at: each criterion that names a test is ticked against the test's name before the evaluator is called.

## Log

- 2026-12-24, Research. Started at Marco's word ("let's do 19 and after 18"). On the game night of 2026-12-21 the bot's moves used the right players, as far as the log and the recordings show: the gain is for the nights when the voice channel and the server differ, for players without statistics, and for answers that say what happened.
- 2026-12-24, Plan. Approved by Marco ("yes approved"), with the Teams page's button and the CS2 test server built again and updated on this PC.
- 2026-12-24, Code. Task 01: a plugin's answer comes back over RCON ([measurements](../research/IX-122-game-night-cs2.md)). Task 02: `ixigo_players`, `ixigo_move` with two lists, both refused to a player's console. Task 03: `TeamBalancer` and its parts in the bot, JUnit tests; `!balance` no longer depends on the automatic balance being on (it said "Done" and did nothing with it off); `!moveToChannel` follows the sides the players are on, where it used to make teams of its own. Task 04: the button and the card's text; six pictures (4.1 MB) and their texts gone. Task 05: the stand-in answers `ixigo_players` as the plugin does.
- 2026-12-24, Code review: two findings, both fixed, each with a test. (1) Without our plugin on the server (a CS2 update can stop it from loading) the bot said that the match restarts though nobody had moved, since any answer passed for success: it now reads the plugin's own `ixigo_move N`, and leaves the voice channels alone when the game did not take the teams. (2) With one or two players on the server the Teams page picked them and left the teams of the earlier choice on the screen: they go, and the message says how many players it takes. The suite's own find before it: a quote in a player's name came out as `&quot;`.
- 2026-12-24, Marco on the CS2 test server: `ixigo_players` and `ixigo_move` refused in their own console; listed with the right Steam ID, name and side; moved to T and back to CT, the side kept through the restarts, the answer `ixigo_move 1`; as a spectator listed as `SPECTATOR` and left alone by a move with two lists (`ixigo_move 0`), but taken to CT by one with a single list, as before the iteration.
- 2026-12-24, Marco: "let's live the spectators to spectate. We move / balance only active players". The rule went into the plugin, the one place every caller goes through: `ixigo_move` skips whoever is spectating, listed or not, which also covers who goes to spectate between the list and the move. The first evaluation was stopped at Marco's word to make the change (457 of the suite's checks had passed, none failed, no report written), the test server built again with the new plugin, and round 1 started anew.
- 2026-12-24, Marco on the test server with the new rule: as a spectator, left alone by a move with one list that does not name them, by one that does and by one with two lists (`ixigo_move 0` each time, still a spectator after the restarts); as a Terrorist, taken to CT by the Teams page's move (`ixigo_move 1`).
- 2026-12-24, [round 1](../evaluations/IX-080-06-r1.md): FAIL, the whole suite green (789 passed, 7 skipped). (1) No test looked at the voice channels, nor at the Teams page's button that sets the teams: now `IxigoBotImplTest` runs the bot with Discord mocked, and `set-teams.ui.spec.ts` presses the button and follows the command to the stand-in server. (2) A move of nobody (`ixigo_move 0`) was told as made, and the voice channels followed it: now it counts as not moved.
- 2026-12-24, what round 1 found outside the contract, fixed at Marco's word: the Teams page tells how many players our plugin moved, where it said "The game server ran the command" whatever the answer, and has no button before there are teams to send; with spectators alone the bot and the page say that nobody is playing; a player's name that ends in `password:` no longer costs the whole list (the plugin escapes `:` and `=`), and Discord shows a name as it is; on an upright phone the messages stay above the button; a setting changed while the page waits for the server counts. The voice channels stay as they are when the game does not take the teams, Marco's choice.
- 2026-12-24, the new checks tried on what they should catch: the bot broken in seven ways and the page in eight, each seen by at least one of them.
- 2026-12-24, Marco joined the test server once more, as a Terrorist: the plugin's new way of writing a player's line reads the same Steam ID and name as the one before it.
- 2026-12-24, [round 2](../evaluations/IX-080-06-r2.md): PASS, with the whole default suite (801 passed, 7 skipped). What it found outside the contract is in the backlog: IX-124 (a name with an address in it), IX-125 (the messages on a phone held sideways), IX-126 (four small ones).
- 2026-12-24, Release. Merged into `main` at Marco's word ("if it passes, commit, push, raise the PR and merge it"): PR #223, deployed by Jenkins #33, a quick deploy that replaced the Discord bot and the UI and kept the database (1,436 matches). Checked on the live site: the script that was tested, the Teams page's button, the Join us page without the six pictures and with the card's new text; the bot connected to Discord without errors.
- 2026-12-24, the live CS2 server, at Marco's word ("once it's merged, rebuild the live CS2 server too"): nobody on it, its image built from `main` and its container replaced on the mini PC. The plugin is loaded, `ixigo_players` answers through rcon-api as the bot asks it (`ixigo_players 0`), server-helper is up. The image before it is kept there as `ixigo/cs2-server:before-it19`, to be removed once a game night went well.
