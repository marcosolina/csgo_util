# Iteration 11: RCON back for the CS2 server

**Status:** Review: live since 2026-12-20, waiting for Marco's checklist; merged with task 09 (the RCON password asked again), which passed its round; task 06's three failed rounds, each fixed, were shown to Marco first · **Started:** 2026-12-18 (at Marco's word, "if this iteration is over, I would like to bring in the RCON as next one", after iteration 10's merge)

## Goal

The services reach the CS2 server by RCON again, so a command sent from the UI or the Discord bot gets the server's answer and can tell when it failed, instead of server-helper typing it into the game's console without ever hearing back.

## Scope

- IX-082 (spike): CS2's RCON measured on a real server, in Docker beside the local stack on this PC ([research](../research/IX-082-cs2-rcon.md)).
- IX-083 (story): rcon-api able to talk to CS2, the password no longer logged, and the callers back on RCON where it helps; the details come with the plan.
- Not in scope: the game night's commands on CS2 that build on it (listing and moving the players, the teams balanced by who is on the server, the Join us page: IX-078 to IX-081, iteration 18); moving the CS2 server from Azure to the mini PC (the other session's proof of concept in `ixi_go`).

## Decisions already taken by Marco

1. RCON is iteration 11, before the Stats pages' tables (now 12) and the rest (2026-12-18); before the game night's commands, which build on it (2026-12-18).
2. The spike runs on a CS2 server in Docker beside the local stack on this PC, set up together with the session that wrote the CS2 server's Docker version in `ixi_go`; Marco puts in a `.env` the keys and settings it needs. If CS2 cannot run in Docker on Windows, it runs in Docker on the mini PC, which he allows since it is not Monday (2026-12-18).

## Decisions

Claude's recommendations, approved by Marco on 2026-12-18 (he will play on the CS2 server in Docker for a proper test; access as today; the pull request when he asks for it), with decision 8 changed by his answer:

1. **A Source RCON client of our own in rcon-api**, replacing Steam Condenser: measured on CS2, Steam Condenser's login always times out (it waits for a second packet CS2 never sends), and so does every command with an answer; no maintained Java library is reported working on CS2. Written from Valve's protocol and the measurements: the login read until its answer (an empty packet before it skipped, as old servers send one), a wrong password (id -1) reported and never retried, each command followed by the empty terminator and its answer read until the terminator's reply comes back, UTF-8, 5 s to connect and 10 s to answer, answers up to 4 MiB, commands up to 510 bytes.
2. **rcon-api holds the game server's address and the password**, from its settings in `csgo_props` (`ixigo.rcon-api.game-server.host`, `.port`, `.password`, from `IXIGO_RCON_HOST`, `IXIGO_RCON_PORT`, `IXIGO_RCON_PASSW`; in production the CS2 server in Docker on the mini PC, `192.168.1.24:27015`, since Marco moved the game nights there from the Azure VM on 2026-12-18; its RCON port is not forwarded on the router): a request carries only the command. The password leaves the browser, the requests and the logs; rcon-api no longer connects to whatever host a request names. `IXIGO_RCON_PASSW` is the VM's own name for it, which ends the clash with `IXIGO_CSGO_PASSW` (the players' password on the VM).
3. **One connection per command**: a login takes about 30 ms, and nothing stays open across a VM restart or a map change.
4. **Which callers move:** the UI's RCON page and CS2 server page (one route for every command, the server's answer shown, a failure in a message); the Discord bot's `!restart`, rcon-api's only caller there, follows the new request. The bot's game night commands (`ixigo_move`, `bot_kick`) stay on server-helper's console route until iteration 18 tries them with the plugin and players on the server; server-helper's route stays as it is.
5. **Who may send commands stays as today:** anyone who can open the UI can already type into the game's console through the CS2 server page; the RCON page, no longer asking for the password, joins it. Protecting the command routes is a separate item (IX-085).
6. **The commands for CS2:** `status` instead of the CSGO plugin's `sm_list_players`, `mp_pause_match` and `mp_unpause_match` instead of `pause` and `unpause`; its map tiles, in CSGO's Workshop syntax, go (the CS2 server page has the map picker). The Teams page's move stays for IX-078 (iteration 18).
7. **Tests:** JUnit tests of the client against a small server in the test (the Docker build skips tests; they run in the Maven image); the suite against a stand-in RCON server of its own that behaves as CS2 was measured (a real CS2 takes 60 GB), with rcon-api added to the local stack; the evaluator against the real CS2 server in Docker.
8. **The release:** Marco asks for the pull request himself, once the CS2 server in Docker answers the services by RCON and his test on it passes (he plays on it); `csgo_props` first (the old rcon-api ignores the new settings); Marco adds `IXIGO_RCON_PASSW` (the same value as the VM's) to `~/ixigo/.env` on the mini PC before the merge. Whether the mini PC reaches the Azure VM's TCP 27015 stays an open point for the first game night after the merge.

Changed by Marco on 2026-12-19, during task 06: the RCON tab is removed altogether (its page, its route, `/rcon` on the UI host); the CS2 server page is where commands are sent from, and shows an answer with text (the list players tile's) in the dialog the RCON page had. Added at his request the same day: the Join us page's steps to join the CS2 server from the game's console, his two screenshots (the join password typed in one of them blacked out, his Steam friends' corner blurred) and a video on turning the console on (IX-081, early).

## Acceptance criteria

1. On the CS2 server page, a tile reaches the CS2 server by RCON, and an answer with text shows (`status` lists the players), with no address, port or password asked anywhere (the RCON tab is gone, Marco's change of 2026-12-19).
2. The CS2 server page's map tiles change the map by RCON, and say so when the server cannot be reached or refuses.
3. A server that is off, a wrong password, a command too long and a server that does not answer each get their own message within 11 seconds; a wrong password is tried once, never again by itself.
4. The RCON password is in the services' settings only (`IXIGO_RCON_PASSW`): never in the browser, a request, a response or a log. (Superseded on 2026-12-20 by task 09, at Marco's word: callers give the password with each command, typed in the page and kept in the tab; it stays out of every log and answer.)
5. Discord's `!restart` works on CS2 by RCON.
6. The suite checks rcon-api and both pages against a stand-in server that behaves as CS2 was measured; the evaluator checks them against a real CS2 server.

## Tasks

| # | Task | Evaluator | State |
|---|---|---|---|
| 01 | The RCON client and rcon-api's new request | with 06 | Done |
| 02 | rcon-api in the local stack; the stand-in server | no | Done |
| 03 | The UI's RCON page and CS2 server page on rcon-api | with 06 | Done |
| 04 | The Discord bot's `!restart` on the new request | no (no Discord in the local stack: code review) | Done |
| 05 | The suite's checks | no | Done |
| 06 | End to end against the real CS2 server in Docker | yes | Three rounds failed, each fixed; with Marco |
| 07 | Docs and settings | no | Done |
| 08 | Code review; the merge; Marco's checklist on the live site | no | Review done; pull request open, not merged |
| 09 | The RCON password asked again (Marco, 2026-12-20) | yes | Done: round 1 passed |

### 01 · The RCON client and rcon-api's new request

`services/IxigoRconApi`: a `SourceRconClient` (decision 1) behind `RconService`, the game server from `GameServerProps` (decision 2), Steam Condenser removed from the POM; the contract `IxigoRconApiContract`'s request keeps only `rcon_command` (the old fields ignored if sent); error codes: `RCON00005` server unreachable, `RCON00010` no answer in time, `RCON00006` wrong password, `RCON00007` the server's answer broken or too large, `RCON00008` command too long or with a null byte, `RCON00009` no game server configured; the password and the answers no longer logged. JUnit tests with a small server in the test: both login forms, a wrong password, a long answer, the terminator's reply as CS2 sends it and as old servers do, silence, a connection closed mid answer.

**Done when:**
1. With rcon-api pointed at a CS2 server, `POST /rcon/cmd` with `{"rcon_command":"status"}` answers 200 within 2 seconds with the server's status (its `players` line), and `cvarlist` with more than 300,000 characters.
2. A command with no output answers 200 with an empty `rcon_response`.
3. A wrong password answers 502 `RCON00006`, after exactly one login seen by the server; a closed port answers `RCON00005` within 6 seconds, a server that never answers `RCON00010` within 11 seconds.
4. An empty command answers 400 `RCON00004`, one of 511 bytes 400 `RCON00008`; a request naming another host, port or password still goes to the configured server.
5. After all of the above, rcon-api's log holds neither the password nor any answer's text.

**Done (2026-12-18).** `rcon/SourceRconClient.java` with `RconFailure` and `RconException`, `GameServerProps`, `RconServiceSourceRcon` in place of `RconServiceSteamCondenser`, the request and the validator down to the command, the messages `RCON00004` to `RCON00010` (`RCON00010` added for a server that does not answer, apart from one that cannot be reached), Steam Condenser out of the POM; 12 JUnit tests in `SourceRconClientTest` (CS2's and older servers' answers, a wrong password after one login, a login closed, silence, a connection cut, an answer too large, a closed port, the commands refused). Against the CS2 server on the mini PC: `echo`, `status` with its players' section, `cvarlist` (361,352 characters in 0.27 s), an empty answer, 511 bytes refused, a closed port unreachable in 2 s; through the local stack's UI host the same, a request's own host and password ignored, and the password in none of the logs of rcon-api, the UI host and the gateway (only `health` is exposed by rcon-api's actuator; the Config Server holds the placeholder, never the value).

### 02 · rcon-api in the local stack; the stand-in server

`docker/local`: rcon-api in `COMPOSE_PROFILES`, `IXIGO_RCON_HOST`, `IXIGO_RCON_PORT`, `IXIGO_RCON_PASSW` in `env.example` (empty by default, pointing at the suite's stand-in server when the suite runs, or at the CS2 container for the evaluator); `local-stack.ps1` builds it. `tools/automated-tests/lib/rcon/`: a stand-in RCON server in TypeScript started by the tests, answering as CS2 was measured (one login packet, id -1 for a wrong password, one packet per answer, `00 01` for the terminator) and able to stay silent or close mid answer.

**Done when:** `local-stack.ps1 build` and `up` start rcon-api healthy beside the other services; with the stand-in server running, `POST /ixigoui/services/ixigo-rcon-api/rcon/cmd` answers through the UI host; `down` leaves nothing of rcon-api running.

**Done (2026-12-18).** `docker/compose.yml` and `.env.example` (`IXIGO_RCON_PASSW` for rcon-api), `docker/local/compose.local.yml` (`IXIGO_RCON_HOST`, `IXIGO_RCON_PORT`), `env.example` (rcon-api in the profiles, the stand-in's address, port and password), `config/application-localstack.yml` (rcon-api's game server only from `.env`, never the live one of `csgo_props`), `local-stack.ps1` (rcon-api among the images); `csgo_props`' `ixigo-rcon-api.yml` with the production settings, not pushed yet. The suite's stand-in: `tools/automated-tests/lib/rcon/standIn.ts`, started for the whole run by `lib/rcon/globalSetup.ts`.

### 03 · The UI's RCON page and CS2 server page on rcon-api

`services/IxigoUi/src/reactapp/src`: the request `{ rcon_command }` only; the RCON page without its address, port and password fields, the answer in its dialog, an error in a message with its text; the CS2 server page's tiles through rcon-api, a failure in a message; the commands of decision 6; the server-helper hook (`useRconCs2.ts`) no longer used by the pages. Jest tests where the logic allows.

**Done when:**
1. (Changed 2026-12-19 with the RCON tab's removal.) No page asks for an address, port or password; on the CS2 server page the list players tile shows the server's answer in a dialog.
2. Every tile of the CS2 server page, the map tiles included, posts `{"rcon_command": <its command>}` to rcon-api's route and nothing to server-helper's.
3. With the game server off or the password wrong, the CS2 server page shows a message naming the failure; nothing is shown as sent.
4. The CS2 server page offers no `sm_` command and no CSGO Workshop map tile; there is no RCON tab.

**Done (2026-12-18).** The request down to `{ rcon_command }`; the RCON page with its command field only, no RCON maps section (`RconMaps.tsx` removed); every tile through rcon-api (`useRconCs2.ts` and server-helper's console route in `paths.ts` removed); a success message on every page that sends a command, rcon-api's error otherwise; `status`, `mp_pause_match`, `mp_unpause_match`; a Jest test of the tiles' request and commands. Found on the way: the UI host's forwarder replaced every error but a 400 with its own 502 (`IXIGO0000`, naming the gateway's address), so rcon-api's messages never reached the page; rcon-api's command route now passes through as it is, as the replays do (`ForwardHttpReqCmdHandler.forwardAsItIs`).

### 04 · The Discord bot's `!restart` on the new request

`services/IxigoDiscordBot`: `IxigoRconServiceImpl` sends only the command to rcon-api; `ixigo.ixigo-server.rcon-password` no longer read; `!restart` answers "Done" only on a 200 from rcon-api. Checked by the build and the code review: the bot cannot run in the local stack without Discord.

**Done when:** the bot builds; its requests to rcon-api carry only the command (read in the code review); nothing in the bot reads the RCON password.

**Done (2026-12-18).** `IxigoRconServiceImpl` sends only the command; the bot's `CsgoServerProps` removed (nothing else read it); `!restart` answers "Sorry, I was not able to do that" on an error too, where an error left it silent.

### 05 · The suite's checks

`tools/automated-tests`: rcon-api's endpoint against the stand-in server (answers, an empty answer, each refusal and its code, the configured server used whatever the request names, the password absent from the answers); the RCON page and the CS2 server page through rcon-api (the existing map picker spec moved from server-helper's route); each check seen failing once.

**Done when:** the new checks pass, each seen failing on a breakage of its own; the whole default suite passes.

**Done (2026-12-19).** `tests/api/rcon-api/cmd.api.spec.ts` (rcon-api's route: answers, `status` and `cvarlist` masked, refusals and their codes, the configured server whatever the request names), `tests/ui/cs2-server/commands.ui.spec.ts` (the list players dialog and its rules, CS2's commands only, no RCON tab, the last tile clear of the messages, the empty 200), `map-picker.ui.spec.ts` through rcon-api (the waiting, dimmed tiles), `tests/ui/join-us/steps.ui.spec.ts` (the steps, the video only on Play, nothing sent to YouTube), against the stand-in `lib/rcon/standIn.ts` (which answers `cvarlist` with passwords in clear since round 3). On the final code each was seen failing: 37 of 37 breakages on bundle `main.5078d9ea.js` and rcon-api's answers (through a proxy rewriting the bundle or the answers), then on the final `main.b3143536.js` the new room and the passwords left in clear (both caught, the control passing). The whole default suite: 419 passed in 6.2 minutes.

### 06 · End to end against the real CS2 server in Docker

The evaluator, with the local stack's rcon-api pointed at the CS2 container (the other session's, on the mini PC or on this PC): tasks 01 and 03's `Done when` lists, the map changed from the CS2 server page and seen in the server's `status`. Then Marco plays on that server: `status` on the RCON page lists him, a map tile changes his map, the restart tile restarts his game.

**Marco's test (2026-12-18), on the CS2 server in Docker on this PC with Metamod, CounterStrikeSharp 1.0.381 and our plugin:** "everything worked". He joined with the server's join password (refused twice without it, as the server's log shows), `status` on the RCON page listed him, a map tile changed his map, the bot and restart tiles worked, and `ixigo_move` with his Steam ID, typed on the RCON page, moved him to T. Round 1 of the evaluator started after it.

**Round 1 (2026-12-18): fail** ([report](../evaluations/IX-083-06-r1.md)). Every `Done when` of tasks 01 and 03 and acceptance criteria 1 to 4 and 6 held against the real CS2 server, through the real UI host and gateway (a wrong password tried exactly once, each failure its own code within 10.5 s, the password in no request, response, bundle or log); it failed on the waiting state: the CS2 server page showed nothing for the 5 to 10 s a slow or off server takes, and a second click sent the command again. Outside the contract: a server still starting behind Docker's port forwarding read as a wrong password; a blank command got the "too long" code; refusals echoed the command; the answer dialog opened empty.

**The code review (task 08, run beside round 1) and what became of it:**

| # | Finding | What becomes of it |
|---|---|---|
| 1 | The answer dialog opens on a failure with the previous answer, and again on the RCON page for a command sent from the CS2 server page (the provider is shared) | Fixed: the provider clears the answer when sending and on a failure; the dialog opens only for a new answer with text, never for one present when the page opened |
| 2 | "The game server ran the command" when rcon-api is not registered (the gateway's empty 200) | Fixed: the UI host turns an empty 2xx on rcon-api's route into 503 `UI00002`; the page treats a 200 without an answer as a failure; the bot's `!restart` too |
| 3 | The Teams page sent the CSGO plugin's `sm_move_players` and now showed a false success | Fixed: it sends our plugin's `ixigo_move` with the T team's Steam IDs (`moveCommand.ts`, with a Jest test), as the bot does |
| 4 | A connection closed at the login reported as a wrong password | Fixed: its own failure and code, `RCON00011` (a server starting, or an address shut out) |
| 5 | The read timeout restarted at each read (35 s at worst; endless with other ids) | Fixed: one deadline for the whole exchange after the connection; JUnit tests for both |
| 6 | A blank command got `RCON00008` | Fixed: `RCON00004` |
| 7 | UTF-8 decoded per packet | Fixed: decoded once; a JUnit test with a character split between packets |
| S1 | `status` readable by anyone through the open route, the players' addresses with it | Marco chose to mask them: every IPv4 address in an answer becomes `x.x.x.x` (`AddressMask`, with its tests); access stays IX-085 |
| S2 | The password over the internet to the Azure VM | Moot: the CS2 server runs on the mini PC from 2026-12-21, RCON on the LAN only |
| 8 | The forwarder's route match by `endsWith` | Fixed: the gateway's path and the route, exactly |
| 9 | An empty `IXIGO_RCON_PORT` stopping rcon-api in the local stack | Fixed: `${IXIGO_RCON_PORT:-27115}` |
| 10 | A suite assertion that could not fail; the cumulative size limit untested; no test of failure after success, the empty 200 or the Teams page | The assertion dropped; tests added (JUnit, Jest, the suite's dialog, waiting and empty 200 checks) |
| 11 | Stale docs (no Java unit tests, eight services), dead code (the server maps list, the server config hook), a wrong comment, files rewritten with other line endings | Fixed |

**Fixes for round 2, besides the review's:** the tiles disabled while a command waits, with "Sending the command to the game server..." (the evaluator's failure); refusals no longer echo the command. Marco also moved the CS2 server into Docker on the mini PC for the game night of 2026-12-21, so rcon-api's production target is `192.168.1.24:27015`, and server-helper now runs all week: the deploy's game night check becomes "all Monday, or human players in CS2's status" (his choice), in `docker/ci-deploy.sh`.

**Round 2 (2026-12-19): fail** ([report](../evaluations/IX-083-06-r2.md)). Round 1's failure is fixed: the message shows about 0.1 s after a click, every tile is disabled until the outcome, and no second try sends a second command, on a PC and on a phone. Every `Done when` of tasks 01 and 03 and acceptance criteria 1 to 4 and 6 held again against the real CS2 server (criterion 5 not verified, as planned), and the Join us page, the deploy's game night check and the code review's fixes held too. It failed on three narrow points: a server sending its answer a byte at a time held rcon-api for 56 s and the page for 30 s (the deadline was checked between packets only); the address mask left some forms of address readable (followed by a slash or by a dot and a port, glued to a word, zero padded), none of which CS2's own answers held; on a phone the message lay over the last map tile at the bottom of the page for about 5 s after each command. Outside the contract: the tiles looked enabled while disabled, so closing the waiting message left the page silent; the failure messages name the game server's host and port (in production its LAN address, already in this repository); the dialog opened for an answer of blank text and after every map change (CS2 answers a map change with a few lines); the bot's CSGO-era calls (`sm_list_players`, `sm_move_players`, its old bot kick) now reach CS2 through rcon-api, but only from the event handler's CSGO block, which is commented out, so nothing calls them (iteration 18 replaces them, IX-078 to IX-080); the UI host's log file was named after rcon-api's.

**Fixes for round 3** (at Marco's word of the night: "If needed apply your suggestions so you can complete the iteration"): the deadline is checked before every read, a byte at a time included (a JUnit test); every run of four dotted numbers of one to three digits is masked whatever surrounds it, except right after the word "version" (JUnit tests with each form the evaluator found); room below the last tile, so that it can be scrolled clear of the messages; the tiles dimmed while a command waits; the dialog only for an answer with visible text from a command that is not a map change; the UI host's and the Discord bot's log files named after their own services (the bot's was named after dem-manager's). The suite checks each (the last tile tapped while a message shows, the dimmed tiles, no dialog for a map change or blank text).

**Round 3 (2026-12-19), the last the process allows: fail** ([report](../evaluations/IX-083-06-r3.md)). Round 2's deadline failure is fixed (a server sending its login answer, its answer or the terminator's reply a byte at a time ends with `RCON00010` at 10.0 s, the page at 10.2 s), and so are the dimmed tiles, the dialog's rules and the log file names; every `Done when` of tasks 01 and 03 and acceptance criteria 1, 2, 3 and 6 held against the real CS2 server. It failed on three points: **acceptance criterion 4**, the most serious: rcon-api's answer to `cvarlist` (task 01's own command) carried the values of CS2's `rcon_password` and `sv_password` (the join password) in clear, through the UI host's open route, so a merge would have shown both on the public site; the address mask still let a few made-up forms through (after a word ending in "version", after a long number and a dot, a second address joined by a dot); on a phone, after a failure, the error message stood above the leaving "Sending" message over the last tile for about half a second. Outside the contract: the failure messages still name the game server's host and port; the UI host logs every forwarded request body at debug level, so a command that sets a password would land in its log (unchanged by this iteration); an answer of a zero-width space alone opens a blank dialog (CS2 answers no tile like that); a scratch file of round 2 held the RCON password, deleted that night with one of the spike's (no file of the scratchpad holds either password now).

**Fixed after round 3, without a fourth round** (the process allows three; the failures go to Marco first): rcon-api masks the passwords in every answer (`rcon/SecretMask.java`): its own RCON password wherever it appears, and the value of every cvar named with "password" in the three ways CS2 prints one (cvarlist's `name : value : flags`, a query's `name = value` or `"name" = "value"`, find's table row); checked by JUnit tests in CS2's exact layouts and by hand against the real CS2 server in Docker, sixteen commands (`cvarlist` and its filters, `find password`, `find pass`, `help`, the cvars queried by name), direct and through the UI host: neither password in any answer (`find`'s table, missed at first, is what that check found). The address mask takes any run of four dotted numbers, whole numbers only, and excepts only the whole word "version". The room below the last tile on a phone is 280 px, enough for the two messages standing together. The suite's stand-in answers `cvarlist` with both passwords in clear, and the API spec checks they come back masked; the last tile's check samples its centre every 50 ms for 1.5 s after a success and after a failure with rcon-api's longest message.

**Left for Marco** (the pull request is open, not merged): whether to merge with these fixes checked by the tests and by hand but by no fourth evaluator; whether the failure messages may name the game server's LAN address (`192.168.1.24:27015`, already in this public repository); the UI host's debug log of request bodies (with IX-085, which protects the command routes: anyone who reaches the UI can still send any console command, as before this iteration, though no longer read the passwords).

### 07 · Docs and settings

`csgo_props`: rcon-api's settings (decision 2) and the bot's unused password removed; `docker/compose.yml` and `docker/.env.example`: `IXIGO_RCON_PASSW` for rcon-api instead of `IXIGO_CSGO_PASSW`; `CLAUDE.md` (rcon-api, the local stack's services, the Tests paragraph), `docker/local/README.md`, the suite's README, `docs/roadmap.md`, IX-082's research file completed, the backlog and the board.

**Done when:** every file above says what the code does; no password value in any of them; no spaced dash.

**Done (2026-12-19).** `CLAUDE.md` (rcon-api, its masks, the CS2 server page, the deploy's game night check, the CS2 server in Docker on the mini PC), `docker/local/README.md`, the suite's README, `docs/jenkins-pipeline.md`, `docs/roadmap.md`, IX-082's research, the backlog (IX-079 resolved, IX-081 partly done, IX-084 to IX-086 added) and the board. Every changed file scanned for the RCON password, the join password and the Steam token (none), for public addresses (two real-looking sample addresses in a test replaced with documentation ones) and for spaced dashes (none but the page's own messages quoted in the evaluators' reports).

### 09 · The RCON password asked again

Marco on 2026-12-20, reading round 3: "why you decided to remove the input field for the password in the RCON UI? If we keep it there we can be sure that only people that actually know the password can send RCON commands to the server and not everybody. And at the same time the cvarlist is not a problem anymore." Then, to Claude's proposal (the check in rcon-api, not in the page, since rcon-api's route is reachable without the UI; the bot's game night commands moved to rcon-api; server-helper's console route closed): "yes, do everything". This replaces decisions 2 (a request carries only the command) and 5 (access as today), and settles IX-085 for the routes that reach the game server's console.

rcon-api refuses every command without the right password (`rcon_passw`) with 401 `RCON00012`, before any connection, so guesses never reach CS2 (which shuts an address out after a few wrong logins); the password it expects is its RCON password, or `ixigo.rcon-api.game-server.command-password` when set (in the local stack only, so that an evaluator can use a real CS2 server without knowing its RCON password). The UI asks for it on the CS2 server page and the Teams page, keeps it in the tab's sessionStorage only and sends it with each command; the tiles and the Teams page's button wait for it. The bot sends its own setting's (`ixigo.discord-bot.rcon-api.password`, from `IXIGO_RCON_PASSW`) with every command, and its game night commands (`ixigo_move`, `bot_kick`, the restart) go through rcon-api, a failure no longer stopping the rest of the flow; server-helper's console route `POST /ixigohelper/cs2input` is removed. The deploy's game night check sends the password from `~/ixigo/.env`. The UI host no longer logs request bodies. The masks stay.

**Done when:**
1. A command with no password, an empty one or a wrong one answers 401 `RCON00012` and reaches no game server (no login seen); with the right one every command runs as before; the password is checked before the command (a wrong password and an empty command: 401).
2. On the CS2 server page nothing can be sent until the password is typed (the tiles disabled and dimmed, a note says why); typed, every tile's post carries it; a wrong one shows `RCON00012`'s message and nothing reaches the game server; the Teams page asks for it too and shares the tab's.
3. The password is kept for the tab only: through a reload, not in another tab, not in localStorage or a cookie.
4. Neither the typed password nor rcon-api's RCON password is in any log of rcon-api, the UI host or the gateway, nor in any answer or error.
5. Server-helper has no console route left and nothing in the repository calls it; the bot's commands carry its password (read: no Discord in the local stack); the deploy's game night check reads `status` with the password from `.env` (its block run against the local rcon-api).

**Built (2026-12-20).** rcon-api: `rcon_passw` in the request, `command-password` in `GameServerProps`, the check in `RconServiceSourceRcon` (constant time, the password before the command), `RCON00012`. UI: `RconPassword.tsx` on the CS2 server page and the Teams page, the provider's password in sessionStorage, the tiles disabled and dimmed without it. Bot: `RconApiProps`, every command with the password, the game night commands by `sendCs2Command` through rcon-api. Server-helper: the console route, its command, handler and screen service removed, and `Cs2InputModel` from its contract. `docker/compose.yml` (the bot's `IXIGO_RCON_PASSW`), `ci-deploy.sh`, the UI host's body logging removed, `csgo_props` (the bot's password, rcon-api's command password). The suite: the API spec's refusals (no password, empty, wrong, a space after it, checked before the command), the CS2 server page's password tests (nothing sent before it, a wrong one, kept for the tab only, shared with the Teams page), every other command test with the password; the stand-in unchanged. The whole default suite before the review's fixes: 430 passed, 2 failed, both in the Stats rounds tab's picture of a round where two players died at the same moment, listed in the other order after tonight's Postgres was parsed again (events of the same time have no fixed order: IX-089, not this change). After the fixes, the changed specs (the API spec, the CS2 server page's two) passed, and each new check was seen failing on a breakage of its own: the tiles not waiting for the password, the password not sent, kept in localStorage, the Teams page without its field, the right password added to every request by a proxy (5 of 5 caught, the control passing). Docker Desktop's engine hung that evening and came back from a forced restart with its image list empty: the stack's nine images were built again from the build cache; the CS2 server's image is gone from this PC, so task 09 is evaluated against the stand-in, its check being made before any connection.

**The code review and what became of it:**

| # | Finding | What becomes of it |
|---|---|---|
| 1 | The CS2 server's container on the mini PC keeps server-helper's old jar, console route included, until it is rebuilt: Jenkins does not touch that Compose project | For Marco after the merge (task 08): rebuild `cs2-server`, then check the route answers 404 or 405 |
| 2 | Checked before any connection, the password can be guessed without CS2's ban as a brake | Each refusal answers after a second; the password should be long and random (Marco) |
| 3 | The bot's `/discordbot/events` and `PUT /discordbot/config` and event-dispatcher's intake are open, so anyone can make the bot kick the bots and move players with its password | Existed before through the console route; IX-087 |
| 4 | The bot without `csgo_props` pushed sends an empty password and fails quietly; removing `post-cs2input` breaks a rollback | `csgo_props` pushed before the merge; the bot warns when its password is blank; `post-cs2input` kept one release |
| 5 | The deploy's check goes on when rcon-api refuses the password, and reads `.env` less carefully than Compose | It fails on a 401; quotes and a carriage return stripped |
| 6 | Stale docs: the roadmap, the Jenkins pipeline, acceptance criterion 4 | Fixed |
| 7 | The browser offers to save the password | `autocomplete="off"` |
| 8 | Any player can run our plugin's `ixigo_move` from their console | IX-088 (needs the plugin built and tried) |

**Round 1 (2026-12-20): pass** ([report](../evaluations/IX-083-09-r1.md)). Every `Done when` held against the suite's stand-in: no, empty, wrong or nearly right passwords refused with 401 `RCON00012` in about a second through rcon-api, the UI host and the gateway, the password checked before the command, and no login with any other password among the stand-in's 94; a command password on a throwaway copy of rcon-api; the CS2 server page's 78 tiles disabled and dimmed until the password is typed, each post then carrying it, a wrong one refused with nothing sent; the Teams page sharing the tab's; the password through a reload, not in a new tab, localStorage or a cookie; neither password in any log or answer; server-helper, built from the working tree, answering 404 on its old console route; the deploy's check counting the stand-in's humans with the password from `.env` (quotes and a carriage return stripped) and failing on a wrong one. Outside the contract: the second's delay is per request, so guesses sent in parallel go about 36 a second (none reaching CS2): the RCON password must be long and random; a window the page itself opened with `window.open` would get a copy of the password (the app opens none); a command password (local stack only) is not masked in answers.

### 08 · Code review; the merge; Marco's checklist on the live site

A fresh agent reviews the change, reading only; then, when Marco asks for it, `IXIGO_RCON_PASSW` in the mini PC's `.env` (Marco), `csgo_props` pushed, the pull request and its merge; Jenkins's deploy; a look on the live site; the first VM after it checked by RCON from the mini PC.

**Done when:** the review's findings fixed or in the backlog; the live site's RCON page answers `status` from the first VM up after the merge.

After the merge (task 09's review, finding 1): the CS2 server's container on the mini PC (Compose project `cs2-server`, from `ixi_go`'s `docker/` folder) is built from the `server-helper` image and keeps the old jar, console route included, until it is rebuilt: Jenkins pushes the new `server-helper:latest` but does not touch that project. Rebuild it (`docker compose build --pull && docker compose up -d` in that folder, when nobody plays), then check that `POST /ixigoproxy/ixigo-server-helper/ixigohelper/cs2input` answers 404 or 405. Only then is the console closed to people without the password.

## Test checklist (Marco)

On the local stack, playing on the CS2 server in Docker (before the pull request), then on the live site with a CS2 VM up:

1. The CS2 server page: the list players tile shows the server's status; a tile (restart) works. The Join us page: the three steps and the video.
2. The CS2 server page: a map tile changes the map in the game.
3. Discord: `!restart` restarts the game.
4. With the VM off: both pages say the server cannot be reached.

## Research

- [IX-082](../research/IX-082-cs2-rcon.md): every command goes today through server-helper's typing into the console; measured on a CS2 server in Docker, Steam Condenser 1.3.9's login always times out (CS2 sends one login packet, it waits for two) and so does every command with an answer (one packet for its terminator, where it waits for two); CS2 answers each command in one packet however long and keeps the connection across a map change; no maintained Java library reported working on CS2, so a client of our own.

## Phase log

- 2026-12-18, Research. Started at Marco's word after iteration 10's merge, while Jenkins deployed it. Two agents read, one the code and the configuration of every route to the CS2 server (this repository, `csgo_props`, `ixi_go`), one the protocol's public sources (Steam Condenser's code, Valve's page, reports on CS2, the Java libraries). Marco chose a CS2 server in Docker beside the local stack, set up with the other session.
- 2026-12-18, Research. The other session put a plain CS2 server in Docker on the mini PC (Docker Desktop's disk on this PC has 20 GB free, the install takes 60 GB; it tries the install from E: meanwhile). Measured on it: the login, a wrong password, short and long answers, the terminator, a map change, Steam Condenser's calls (see IX-082).
- 2026-12-18, Plan. Written with Claude's recommendations; waiting for Marco's approval.
- 2026-12-18, Plan. Approved by Marco: he will play on the CS2 server in Docker for a proper test, access stays as today (IX-085 later), and he asks for the pull request once that server answers the services by RCON (decision 8). Code: task 01 started.
- 2026-12-18, Code. Tasks 01 to 04 done (see each); task 05's specs pass against the stand-in (the API route, the RCON page, the map picker through rcon-api); docs of task 07 written (`CLAUDE.md`, the local stack's and the suite's READMEs). The other session's CS2 server in Docker now runs on this PC with Metamod, CounterStrikeSharp 1.0.381 and our plugin loaded (the plugin built for .NET 8 loads on its .NET 10); the local stack's rcon-api points at it: `status`, `meta list` and `css_plugins list` answer through the UI host. Marco's test on it next.
- 2026-12-18, Evaluate. Marco played on the CS2 server in Docker and tested the pages: everything worked (see task 06). Task 06 round 1 started, with the code review of task 08 beside it; `csgo_props`' bot password setting, now read by nothing, removed in the local clone.
- 2026-12-18, Code. Round 1's failure and the review's findings fixed (see task 06); Marco chose to mask the addresses in the answers and to refuse deploys all Monday or with human players on the CS2 server; the suite's new checks seen failing on 27 of 28 breakages (the one missed, an earlier answer kept on a failure, cannot be seen on the page, whose dialog opens only for a new answer).
- 2026-12-19, Code. At Marco's word the RCON tab is removed (its page, its route, `/rcon` on the UI host) and the CS2 server page shows the list players tile's answer in a dialog; the Join us page gets the steps to join the CS2 server, with his two screenshots (the join password blacked out, his friends' corner blurred) and a video on turning the console on, loaded only on a click. The whole default suite: 412 passed. The address mask's JUnit test used two real-looking public addresses as samples: replaced with documentation addresses (RFC 5737) before any commit. Marco asked to commit, push, raise the pull request, merge it and turn the PC off once done.
- 2026-12-19, Evaluate. Task 06 round 2 started against the CS2 server in Docker on this PC. Marco went to sleep: "If needed apply your suggestions so you can complete the iteration and turn off the pc", then "After the pr merges dont wait for jenkis, directly turn off the pc".
- 2026-12-19, Evaluate. Round 2 failed (a slow server, the address mask, the phone's messages); fixed with its outside items; the suite 414 of 416 (a new test's own wording, fixed) and 37 of 37 breakages. Round 3 failed: `cvarlist` showed CS2's RCON and join passwords through the open route, the mask's last gaps, half a second of the phone's messages. Fixed (the passwords masked in every answer, checked against the real CS2 server by hand), without a fourth round. The local CS2 server stopped (`docker stop cs2-server`) and the local stack back on the stand-in; the session that set the CS2 server up could not be found to tell it.
- 2026-12-19, Release held. With the third round failed on the passwords, the process sends the open failure to Marco first: the pull request is opened and not merged, `csgo_props` committed and not pushed, and the PC turned off. Marco decides on the merge.
- 2026-12-20, Code. Marco asked why the password field went and proposed to keep it: only people who know the password may send commands. Task 09 added at his word ("yes, do everything ... commit and push everything, csgo_props included and complete the PRs"): built, reviewed (8 findings, see task 09), the suite and 5 breakages run. Docker Desktop's engine hung and was restarted by force: its image list came back empty; the stack rebuilt from the cache, the CS2 server's image lost from the list (Marco told).
- 2026-12-20, Evaluate. Task 09 round 1 started against the stand-in, at 22:55, to merge before Monday: passed.
- 2026-12-20, Release. `csgo_props` pushed, the pull request (#213) updated and merged at Marco's word ("commit and push everything, csgo_props included and complete the PRs"); Jenkins deploys it. After it: the CS2 server's container on the mini PC rebuilt (task 08), Marco's checklist.
- 2026-12-20, Release. Pull request #213 merged at 23:08 (`39615ec4`), deployed by Jenkins #22 (SUCCESS at 23:38). At Marco's word the CS2 server's container on the mini PC was rebuilt at 23:16 with nobody on it, on that commit's `server-helper` image: `/ixigohelper/cs2input` answers 404 on the LAN and through the public gateway, the service's health 200, and CS2 answers `status` through rcon-api with the password. Left: Marco's checklist on the live site.
