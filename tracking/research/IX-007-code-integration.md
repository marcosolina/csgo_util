# IX-007 Where the viewer plugs into the code

## Question

What in dem-manager, the UI's Spring host, the proxy and the React app shapes how a replay is built, cached, served and shown?

## Short answer

Five constraints shape the design. The browser reaches dem-manager through the UI's own forwarder, which reads any answer that is not a `.dem` file into memory, with a 16 MB cap. A request that waits on Node for more than 30 seconds times out. The way dem-manager runs Node today is unsafe for a large output. Only the demo volume survives a deploy, so a cache must live there. And the map name must come from the demo's header, never from the file name. Everything else fits the existing patterns.

## Findings

Read on 2026-12-13 by two read-only investigations (paths from the repository root; `RA` is `services/IxigoUi/src/reactapp`).

**The browser's path to dem-manager.** In production `window.srvContextPath` is `/ixigoui/services`, so the UI calls `/ixigoui/services/ixigo-dem-manager/demmanager/...`. `ForwardHttpReqCmdHandler` in IxigoUi relays the call through the gateway. A URL ending in `.dem` takes a binary branch (`toEntity(Resource.class)`, 100 MB limit). Any other URL goes through `IxigoWebClientUtils.performRequest(Object.class, ...)`: the JSON is parsed into Java objects and written again, with a 16 MB cap (`IxigoWebClientUtilsImpl.java:32,37`). A replay therefore needs a binary pass-through of its own in the forwarder, or must stay small and pay the parse.

**Timeouts.** dem-manager runs on the servlet stack, so a handler returning `Mono` gets Tomcat's default async timeout of 30 s. The proxy reads only its own `application.yml` (it does not use the Config Server): `ribbon.ReadTimeout` 120 s, Hystrix derived at 300 s. Nginx Proxy Manager sits in front with timeouts not in any repository. Long work today runs in the background and the call answers 202 (`DemFileParserImp.java:117`).

**Running Node.** `DemProcessorNodeJsLinux` and `...Windows` run `npx ts-node <script> <file>` through `ProcessBuilder` (`npx.cmd` on Windows). `CmdExecuterImpl` keeps all of stdout in one String, fails the call on any stderr output even with exit code 0, never checks the exit code, has no timeout and never kills the process; reading stdout before stderr can deadlock. Up to 6 parsers run at once during a reparse (`parallel-parsers` on the mini PC), inside the container's 3 GB limit (the JVM takes 40% of it); there is no global limit a new kind of Node process would share.

**Where demos live and how they are found.** `<root-folder>/<yyyy-MM-dd>/<file>.dem`, the folder computed from the file name. `load(name)` resolves that path directly (no search, no extension check, no guard against `../`; a name without a date token answers 500). The file list walks the whole root recursively and keeps names ending in `.dem`; `parse/all` queues them too. A cache folder inside the root is safe as long as no cache file ends in `.dem`.

**What survives a deploy.** Every deploy replaces the containers. The only volume of dem-manager is `demfiles` (the NAS share over NFS on the mini PC, written as `1026:100`); `/tmp` and `/app/logs` are lost. A new volume is possible but must be writable by `1026:100`.

**Configuration.** Parser settings are `ixigo.dem-manager.dem-file-props.*` (`DemFileManagerProps.java`), in `csgo_props` (`application.yml` for local Windows, `application-docker.yml` for the image). A new property needs entries in both, a change in another repository; a default derived from `parser-cs2-exec-path` (same folder) avoids that.

**The image.** The whole `parsers/DemoParserCS2/` folder is copied into the image and type-checked with `npx tsc --noEmit` under strict mode: a new script in that folder is included automatically and must compile, or the image build fails.

**Map name.** Today Java takes it from the file name (`Utils.getMapNameFromFile`, token 3 for CS2); `cs2DemoParser.ts` never reads the header. The sample demo named `gd_rialto` is on `de_inferno` according to its header ([IX-003](IX-003-parser-feasibility.md)).

**The React app.**

- Routes are in `RA/src/App.tsx` (`/:tabid/*` renders `BaseLayout`, whose tabs pick the page). A replay page needs its own route, `/replay/:fileName`, which React Router ranks above `/:tabid/*`; inside `BaseLayout` it would not switch.
- The Spring host lists the SPA routes in `MainController.java:25-42`; `/replay` and `/replay/**` must be added for deep links.
- Pages follow `src/contents/<page>/` with `index.ts`, `interfaces.ts`, `XxxContent.tsx`, `useXxxContent.ts`; service hooks are in `src/services/<service>/` on react-query 3; URLs in `SERVICES_URLS` (`RA/src/lib/constants/paths.ts`).
- The Dem files page (`RA/src/contents/dem-files/DemFilesContent.tsx:68-74`) lists each night's files in an accordion; the download button is the row's `secondaryAction`, where a Watch button fits. Rows carry `name`, `map_name`, `size`, `url`: no CS2 or CSGO flag, but CS2 names start `auto-` and end `Counter-Strike_2.dem`.
- Translations: only `RA/public/languages/en-GB.json`, keys under `page.<page>`.
- Theme: dark only. No canvas or animation code exists yet. Team colours are hard-coded in the stats pages (`#90caf9` and `orange`). Icons exist for CT, T, bomb, death, defuse, flashbang, headshot, and 42 weapons (`RA/src/assets/`).
- Map thumbnails are `RA/public/maps/cs2/<workshop id or map name>.jpeg`, keyed by `CS2_MAPS`, whose names do not match the demos' map names: radar pictures must be keyed by the header's map name.
- `npm run build` treats warnings as errors only when `CI` is set (it is not, in the image or in Jenkins); ESLint is clean today and TypeScript is strict. Jest comes with `react-scripts`; there are no tests. `React.StrictMode` runs effects twice in development, so an animation loop must cancel itself on cleanup.

## Recommendation

- Build the replay **in the background**: the first request starts the build and answers 202, the page polls until the replay is ready; later requests read the cache.
- **The script writes its own gzip file** next to nothing else, and Java runs it with a timeout, an exit code check and stderr logged rather than fatal, under its own limit of builds at a time.
- **Cache in the demo volume**, in a folder of its own (for example `<root>/replays/`), with a format version in the file name so a new viewer rebuilds old replays; never a name ending in `.dem`.
- **Serve the gzip bytes as a file** and let the browser decompress them (`DecompressionStream`), with a pass-through branch in the forwarder, so no hop parses or re-encodes the replay.
- **Map name from the header**; radar pictures keyed by it.
- **Script path derived** from `parser-cs2-exec-path`, so `csgo_props` needs no change.

These become ADRs in the plan of the first coding iteration.

## Open points

- Whether the forwarder's binary branch passes the content type through and how it streams (memory for a few MB is fine).
- Nginx Proxy Manager's timeouts (irrelevant with the 202 and polling design).
- How a local evaluation environment runs dem-manager and the UI (Config Server, Eureka, Postgres, or dem-manager standalone): the first measurement task.
