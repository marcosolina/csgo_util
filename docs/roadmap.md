# Roadmap

Open work after the move to Docker (cutover on 2026-11-16). The plan of that move and its progress log are in git history: `DOCKERIZATION_PLAN.md`, deleted in the commit that added this file.

## Plan B

- [ ] **B1 Replace Zuul with an nginx container** keeping the same URLs: `/ixigoproxy/<service-id>/...` to `http://<host>:<port>/...` from an env-templated config, with the 500 MB upload limit, 120 s timeouts and CORS headers. No change for the UI, the listener rows, the VM scripts or `csgo_props`. Removes `IxigoProxy` (Spring Boot 2.3 / Hoxton, end of life). It also fixes a Zuul quirk: with `zuul.servlet-path: /`, any path without a route gets an empty 200, so the proxy healthcheck only proves that Tomcat answers, and the event dispatcher counts a post to a service that is not registered (server-helper while the VM is off) as a success.
- [ ] **B2 Drop Eureka**, only if server-helper can be routed statically: nginx would proxy `ixigo-server-helper` to the DynDNS name `ixigo.selfip.net:8084` (re-resolved with a `resolver` and a variable `proxy_pass`). This needs DynDNS to be reliable on the Azure VM (server-helper updates it at startup since PR #194); otherwise keep Eureka for server-helper only. Then disable the client, remove the starter from `IxigoParent`, delete `IxigoDiscovery`, and stop exposing `/discovery` publicly.
- [ ] **B3 Postgres 11 to a supported major** (16 or 17). Low risk, since the database is rebuilt on every deploy.
- [ ] **B4 (optional) CI build and push** from GitHub Actions, with the registry credentials as repository secrets.

Keep the Config Server: it centralizes the profiles and holds the encrypted values in `csgo_props`.

## server-helper as a Docker image

Today server-helper is a jar built with Maven on every new Azure VM (`ixi_go/Scripts/jenkins/cs2.tokenised.sh`). The `server-helper` image already exists: the VM could `docker run` it instead, with no JDK, Maven or git build on the VM (faster provisioning). It needs Docker on the VM, mounts for the CS2 folder and `/run/screen/S-<user>`, the CS2 user's uid so `screen -S cs2 -X stuff` works, and `EUREKA_INSTANCE_IP_ADDRESS` set to the VM's public IP. The screen socket from inside the container is the part to test first.

## 2D replay viewer

In progress, on `main` since 2026-12-14: watch a CS2 demo in the browser, the players moving on the map round by round with the weapon in hand, the shots, hits and kills; iteration 4 adds the grenades (smokes and fires spread over each map's walkable floor), the flashes and the bomb; iteration 5 every map's radar, and the replay plays as it opens (live since 2026-12-16); iteration 6 the CS2 server page's map picker (every official map, the maps Valve removed loaded from the Workshop; IX-049) and a replay's map drawn as large as the screen allows (IX-054), live since 2026-12-16; iteration 7 an automated test suite in Playwright run against the local stack before each release (`tools/automated-tests`, IX-045), merged on 2026-12-17 with a fix to the Dem files page's download (IX-061); iteration 8 getting back from a replay to where you were on the Dem files page, Watch buttons on the Stats pages and links that open a replay at a given moment, shared from a dialog (IX-047, IX-038, IX-039, IX-048; merged on 2026-12-18); iteration 9 more realistic smokes, fires and flashbang bursts (smokes as clusters of puffs that thin into wisps, fires with moving flames, sparks and a scorch mark, a flashbang's glare with rays; IX-044, merged on 2026-12-18); iteration 10 the replay page on a phone held sideways, the controls in a column beside the map (IX-062, merged on 2026-12-18); then the Stats pages' tables kept as left after a replay (IX-073), player panels, two-floor maps, the CSGO demos, a 3D view (with a picture in picture of what a player sees), RCON back for the CS2 server (IX-082, IX-083), then the game night's commands on CS2 built on it (moving and listing the players on the server, the teams balanced by who is on it, the Join us page's steps for the CS2 server and its password; IX-078 to IX-081), and last a restyle of the whole UI. Planned and tracked in `tracking/` (start from `tracking/board.md`); the backlog there also holds the ideas for later (a player's field of view).

## Known issues

- [ ] Two CS2 demos from 2026-05-04 (`de_cache` and `de_safehouse`) are real matches, but the parser finds their rounds and no players, so they have no player stats.
- [ ] 21 demos are `PROCESS_FAILED` on the live site (11 CSGO, 10 CS2 from 2024 to 2026): to find out why, and whether they failed before the parser upgrade of 2026-12-13 too (IX-024 in `tracking/backlog.md`).
- [ ] Remove `ixigoservices.lan` from Pi-hole if it was added by hand (the VM is deleted).

## Not planned

Spring Boot 3 / Java 17+ (springfox and `javax` to `jakarta`), schema migrations, unit tests for the Java services.
