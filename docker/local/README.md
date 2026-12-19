# Local stack

The services the 2D replay viewer and the automated tests (`tools/automated-tests`) need, built from the working tree and run on the development PC: Postgres, Config Server, Discovery, Proxy, dem-manager and UI, plus event-dispatcher and players-manager for the tests of the game night's events and of the team generation, and rcon-api for the tests of the commands sent to the game server. Nothing in it talks to production: every service registers `host.docker.internal` in the local Eureka, the Config Server reads the local `csgo_props` clone, dem-manager reads a folder of `.dem` files on this PC, and the event listeners the database is seeded with point at the local gateway (`IXIGO_LISTENERS_BASE_URL`), where no Discord bot, server-helper or notification service runs (the gateway answers an empty 200 for a service it does not know). `local-stack.ps1 up` refuses to start while `IXIGO_LISTENERS_BASE_URL` in `.env` does not point at this PC. `build`, `up`, `status` and `logs` start Docker Desktop first when its engine is not running, and wait for it (at most 4 minutes, `-DockerTimeoutSeconds`); after the PC restarts, the stack's containers start again by themselves with Docker, their data kept. `down` removes them and the demo folder (when it is inside `%TEMP%`, as by default), so the next `up` starts Postgres from the seed SQL with no game parsed and no demo: the automated tests' setup then downloads the demos it names from the live dem-manager (about a gigabyte, a minute and a half) and parses them once (`parse/all`, a minute or two), which the statistics pages need too.

## Use

From PowerShell, in this folder:

```powershell
.\local-stack.ps1 build                         # build the nine images (ixigo-local/ixigo/<image>:dev)
.\local-stack.ps1 build -Images dem-manager,ui  # rebuild some of them after a change
.\local-stack.ps1 up                            # start and wait until every container is healthy
.\local-stack.ps1 status
.\local-stack.ps1 logs -Service dem-manager
.\local-stack.ps1 down                          # stop and remove, the demo folder too (Postgres starts from the seed SQL next time)
```

The first run copies `env.example` to `.env` (ignored by Git); set `CSGO_PROPS_FOLDER` (the `csgo_props` clone) there. `LOCAL_DEM_FOLDER`, the demo folder (one subfolder per night, `yyyy-MM-dd`, as on the NAS), is `${TEMP}/ixigo-demfiles` by default, in Windows' temporary folder, so that no demo stays on the PC because someone forgot it: `down` removes it, Windows empties it with its other temporary files (Storage Sense), and the automated tests download again the demos they need. Compose, `local-stack.ps1` and the tests all read `${TEMP}` as the environment variable. Copy another demo into a night of it to watch its replay (`http://localhost:8086/ixigoui/replay/<demo file>`). To keep demos across a `down`, point `LOCAL_DEM_FOLDER` at a folder outside `%TEMP%`: `down` removes only a folder inside it.

Then open `http://localhost:8086/ixigoui/demfiles`. The gateway is `http://localhost:8763/ixigoproxy`, Eureka `http://localhost:8765/discovery`, dem-manager `http://localhost:8090/demmanager`, event-dispatcher `http://localhost:8081/eventsdispatcher`, players-manager `http://localhost:8082/playersmanager`, rcon-api `http://localhost:8083/rcon`. A `.env` made before event-dispatcher, players-manager and rcon-api joined lacks them in `COMPOSE_PROFILES` (and the `IXIGO_RCON_*` lines): copy those lines from `env.example`.

rcon-api sends every command to the game server that `IXIGO_RCON_HOST`, `IXIGO_RCON_PORT` and `IXIGO_RCON_PASSW` in `.env` name, never to the live one (the `localstack` profile reads only those). By default that is the automated tests' stand-in RCON server, which they start on this PC for their run (`host.docker.internal`, 27115, `local-stand-in`). To try the pages against a real CS2 server in Docker (the `docker/` folder of the `ixi_go` repository), put its address, port and RCON password there (`host.docker.internal` and 27015 for one on this PC), run `up` again, and put the stand-in's lines back before running the tests: they refuse to send a command anywhere else.

## How it differs from production

- `compose.local.yml` goes on top of `../compose.yml` under the project name `ixigo-local`: the Config Server uses its native backend on the `csgo_props` clone (uncommitted files included) plus `config/`, dem-manager mounts `LOCAL_DEM_FOLDER`, and `nas-gate` does not run.
- Every service runs with the profile `localstack` (dem-manager with `localstack,docker`), defined in `config/application-localstack.yml`: Postgres and the gateway at `host.docker.internal`. A property from the Config Server wins over an environment variable, so this profile is how they are changed.
- No stats are parsed at start: `POST http://localhost:8090/demmanager/parse/all` parses the local demos when the stats pages are needed.
