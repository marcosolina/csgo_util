# IX-082 CS2's RCON on our server

**Status:** done (the code and the public sources read, and CS2 measured, on 2026-12-18).

## Question

Why rcon-api cannot reach the CS2 server, which made the services type into the server's `screen` session through server-helper instead (2024); what CS2's RCON really sends (after the login, for a long answer, for an empty one, around a map change); how Steam Condenser 1.3.9 and a small client of our own behave on it; whether a maintained Java library exists; and what the services must change to use RCON again.

## Short answer

- Every RCON command of the services goes today through server-helper, which types the text into the game's console with `screen -X stuff` and never gets an answer back. rcon-api is still deployed, but its only live caller is the Discord bot's `!restart`, plus the UI's RCON page with a password typed by hand.
- rcon-api cannot work on CS2 whatever the password: measured on a CS2 server (1.42.0.2, in Docker), Steam Condenser 1.3.9's login always times out after about 1.1 s, because CS2 answers a login with one packet where Steam Condenser waits for two; and even past the login, every command with an answer times out, because CS2 answers its empty "terminator" packet with one packet where Steam Condenser waits for two. Only commands without output get through.
- CS2 itself is a well behaved RCON server: a login answered in about 30 ms, each answer in one packet however long (`cvarlist`, 361,362 bytes), the terminator answered under its own id, the connection kept across a map change, a wrong password answered with id -1.
- No Java library is both maintained and reported working on CS2. A client of our own, a few hundred lines on `java.net.Socket` written from Valve's protocol and these measurements, is the way; with it rcon-api can hold the address and the password itself, so that a request carries only the command.

## Findings

### How the services reach the CS2 server today

- **rcon-api** (`services/IxigoRconApi`, `POST /rcon/cmd`) takes the host, the port, the password and the command in each request's body, opens a new connection with Steam Condenser for each request, and answers 200 with the server's text or 502 `RCON00005`. It reads no RCON setting of its own. It logs the password and the answer at debug level, and its `application.yml` sets its package to debug.
- **server-helper's console route** (`POST /ixigohelper/cs2input`, since 2024-03-15) runs `screen -S cs2 -p 0 -X stuff "<text>^M"` on the game server's VM, where CS2 runs in the foreground of that `screen` session; it answers 200 with no body, so no output of the game ever comes back.
- **Callers.** The UI's CS2 server page sends every tile (the map picker's `map` and `host_workshop_map`, bots, restart) through server-helper and ignores the answer, so a failure is silent. The UI's RCON page and the Teams page post to rcon-api with the host and port read from server-helper and a password the user types; their errors show as snackbars. The Discord bot sends `ixigo_move` and `bot_kick` through server-helper (`!balance`, the warm-up's end) and only `!restart` (`mp_restartgame 5`) through rcon-api; its older RCON methods (`sm_list_players`, `sm_move_players`) are reached only from commented-out code.
- **Commands that CS2 lacks.** `sm_list_players` and `sm_move_players` belong to the CSGO SourceMod plugins; `map workshop/<id>/<name>` is CSGO's Workshop syntax. Our CS2 plugin has one console command, `ixigo_move <Steam IDs>`, which prints nothing back.
- **The password.** Only the Discord bot reads it from the configuration (`ixigo.ixigo-server.rcon-password: ${IXIGO_CSGO_PASSW:localtest}` in `csgo_props`), yet `docker/compose.yml` gives `IXIGO_CSGO_PASSW` to rcon-api's container only, so the bot most likely sends the default. On the VM the same name holds the players' join password, and since PR #14 the RCON password is `IXIGO_RCON_PASSW` there. The UI's RCON page keeps a typed password in the page's state and posts it with each command; the UI host logs every forwarded body at debug level, so a typed password lands in two logs.
- **Access.** None of these routes asks who is calling; who may send commands to the game server is a decision for the plan (details told to Marco, kept out of this public repository).
- **Tests.** Nothing tests rcon-api; the suite checks the CS2 server page's tiles with server-helper's route answered by the test itself. rcon-api, server-helper and the Discord bot are not in the local stack.

### Steam Condenser 1.3.9

Read in its source at tag 1.3.9 (commit 3d6245b, 2015-01-05, the last release; the repository archived on 2026-05-31):

- `rconAuth` sends the login, reads one packet (none means a ban), then always reads a second one and returns whether its id matches, without looking at its type. A server that answers the login with one packet makes the second read time out.
- `rconExec` sends the command and reads one packet; an empty body returns at once. Otherwise it sends an empty RESPONSE_VALUE with the same id and reads until it holds at least three bodies with the last two empty, which relies on old servers mirroring that packet and adding one whose body starts with a null byte.
- The timeout is a static one second for the connection and for each wait, changeable only for the whole JVM; text is encoded with the platform's default charset; a closed connection needs a new login, which rcon-api does anyway by connecting for each request.

### CS2's RCON, as reported

Reports from 2023 to 2026, not yet seen on our server:

- RCON needs `-usercon`, runs over TCP on the game port, and in Docker needs `+ip 0.0.0.0`.
- Each answer comes as one packet however long (`cvarlist` about 358 KB); packets arriving within one server frame are answered under the id of the last one, and an earlier answer can come again first. An empty output still gets a packet. A command over 510 bytes is not run; a packet larger than 1,024 bytes is treated as an attack and bans the address.
- After five wrong passwords CS2 closes every new connection without answering until it restarts.
- Setting `rcon_password` again, even to the same value, closes every logged-in connection; `server.cfg` runs at every map change, so the password belongs on the command line (as `ixi_go` does).
- `status` lists the players without their Steam IDs (`id time ping loss state rate adr name`), ending with `#end`.

### Java libraries

- Steam Condenser 1.3.9: above.
- `com.ibasco.agql:agql-source-rcon` 1.2.2 (2024-03, Apache 2.0, Netty): an open bug on packet types since 2023, no CS2 report.
- `nl.vv32.rcon:rcon` 1.2.0 (2022, GPL 3.0, which our project's licence would have to allow): reads one packet per command, no timeout seen, no CS2 report.
- Smaller ones (RconCore on JitPack, rcon-java for Minecraft): unmaintained or for another game.
- Clients reported working on CS2 in other languages: gorcon/rcon (Go, MIT; skips an empty packet at login, reads one packet per command), kldzj/rcon (TypeScript, tested on CS2 in Docker in December 2026: one packet in flight at a time), Simple-RCON-Tool (Python; turns the terminator off for CS2 and reads until 0.3 s of silence).

## Measurements

On 2026-12-18, against a plain CS2 dedicated server (version 1.42.0.2, Linux, in Docker on the mini PC, started with `-usercon +ip 0.0.0.0 +rcon_password`, LAN only, no plugins), set up by the session that wrote the CS2 server's Docker version in `ixi_go`. A probe in Node logged every packet with its time; Steam Condenser 1.3.9 ran in the Java 11 image the builds use.

| What was sent | What CS2 sent back |
|---|---|
| Login, right password | One packet in about 30 ms: AUTH_RESPONSE (type 2) with the login's id, empty body. No empty RESPONSE_VALUE before it. |
| Login, wrong password (once) | One packet: AUTH_RESPONSE with id -1. The connection stays open. |
| `echo hello` | One RESPONSE_VALUE (type 0) under the command's id, body `hello` and a line break, in about 20 ms. |
| `status` | One packet of 1,667 bytes: the server's lines, then `---------players--------`, a header `id time ping loss state rate adr name`, one line per player (bots with `BOT` as their time), `#end`. Its `udp/ip` line shows the network's public address, so samples of it stay out of this repository. |
| `cvarlist` | One packet of 361,362 bytes, arriving in nine reads of the socket within 30 ms. |
| `mp_restartgame 0` (no output) | One packet with an empty body. |
| The empty RESPONSE_VALUE terminator, after an answer | One packet under the terminator's id, body `00 01` (then the two closing null bytes): not an empty mirror followed by a second packet, as older servers send. |
| A command and the terminator back to back; two commands back to back | Each answered under its own id, in order; no batching of the two seen. (Seen on 2026-12-24: both in one frame are answered under the second's id, [IX-122](IX-122-game-night-cs2.md); rcon-api sends the terminator after the answer, so it is not touched.) |
| `changelevel de_dust2` | Answered at once (`Changelevel to de_dust2` and the loading lines); the same connection kept answering every 10 seconds for a minute after. |
| Nothing for 10 minutes after the login, then `echo` | Answered at once: CS2 keeps an idle connection open. |

Steam Condenser 1.3.9 against the same server:

| Call | Result |
|---|---|
| `rconAuth(right password)` | `TimeoutException` after 1,116 ms (it waits for a second login packet). |
| `rconExec("mp_restartgame 0")`, the client marked logged in | Returns an empty answer in 29 ms. |
| `rconExec("echo hello")`, `rconExec("status")` | `TimeoutException` after 1,062 ms each (it waits for two empty packets after its terminator); the command did run. |

## Options

| Option | For | Against |
|---|---|---|
| A. Keep Steam Condenser, work around it (a second login packet faked by reflection, the timeout raised) | Smallest change | Cannot be fixed from outside: its login and its end of answer both wait for packets CS2 never sends; archived since 2026-05-31 |
| B. Another Java library (`agql-source-rcon`, `nl.vv32.rcon`) | Written already | None reported on CS2; one has an open packet bug since 2023, the other is GPL 3.0 and has no timeout; a dependency to watch |
| C. A client of our own on `java.net.Socket` | Written for what CS2 was measured to do, tolerant of both login forms; timeouts and limits of our choosing; testable with a small server in a JUnit test | A few hundred lines to write and keep |

## Recommendation

Option C, with rcon-api holding the game server's address and the password from its settings so that a request carries only the command (the password then leaves the browser, the requests and the logs). One connection per command: a login costs about 30 ms, and nothing stays open across a VM restart. The client sends each command followed by the empty terminator and reads until the terminator's reply comes back, which works on CS2 and on older servers alike; it reports a wrong password once and never retries it (CS2 is reported to shut out an address after about five). The plan is in [iteration 11](../iterations/iteration-11-rcon.md).

## Open points

- Whether the VM's TCP 27015 is reachable from the mini PC (the pipeline's network rules are not in these repositories): checked on the next VM before the merge.
- The ban after repeated wrong passwords, reported but not measured (it would shut out the test server until a restart).
- `host_workshop_map` over RCON on a server with a Game Server Login Token, and `ixigo_move` with players on the server: iteration 18.

## Sources

Checked on 2026-12-18.

- Steam Condenser Java, tag 1.3.9: `https://github.com/koraktor/steam-condenser-java` (`SourceServer.java`, `RCONSocket.java`, `SteamSocket.java`, `RCONPacket.java`); issue #169 on reconnecting.
- Valve, Source RCON Protocol: `https://developer.valvesoftware.com/wiki/Source_RCON_Protocol` (read through search extracts: the site refuses automated reading).
- CoreRcon issue #45 (2023-10, packet size on CS2); Simple-RCON-Tool pull request #46 (2026-10); kldzj/rcon's README and `src/protocols/source.ts` (2026-12); gorcon/rcon `rcon.go` and `packet.go` (v1.4.0); cbrgm/rcon v0.2.4; joedwards32/CS2 issue #39 (2023); gamedig issue #387 (CS2's `status`, 2023-10); a CS2 hosting guide on RCON (hanhosting.com, 2026-08, updated 2026-11).
- Maven Central: `com.github.koraktor:steam-condenser`, `com.ibasco.agql:agql-source-rcon`, `nl.vv32.rcon:rcon`.
