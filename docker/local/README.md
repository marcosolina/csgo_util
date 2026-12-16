# Local stack

The services the 2D replay viewer and the automated tests (`tools/automated-tests`) need, built from the working tree and run on the development PC: Postgres, Config Server, Discovery, Proxy, dem-manager and UI, plus event-dispatcher and players-manager for the tests of the game night's events and of the team generation. Nothing in it talks to production: every service registers `host.docker.internal` in the local Eureka, the Config Server reads the local `csgo_props` clone, dem-manager reads a local folder of `.dem` files, and the event listeners the database is seeded with point at the local gateway (`IXIGO_LISTENERS_BASE_URL`), where no Discord bot, server-helper or notification service runs (the gateway answers an empty 200 for a service it does not know). `local-stack.ps1 up` refuses to start while `IXIGO_LISTENERS_BASE_URL` in `.env` does not point at this PC.

## Use

From PowerShell, in this folder:

```powershell
.\local-stack.ps1 build                         # build the eight images (ixigo-local/ixigo/<image>:dev)
.\local-stack.ps1 build -Images dem-manager,ui  # rebuild some of them after a change
.\local-stack.ps1 up                            # start and wait until every container is healthy
.\local-stack.ps1 status
.\local-stack.ps1 logs -Service dem-manager
.\local-stack.ps1 down                          # stop and remove (Postgres starts from the seed SQL next time)
```

The first run copies `env.example` to `.env` (ignored by Git); set `CSGO_PROPS_FOLDER` (the `csgo_props` clone) and `LOCAL_DEM_FOLDER` (one subfolder per night, `yyyy-MM-dd`, as on the NAS) there.

Then open `http://localhost:8086/ixigoui/demfiles`. The gateway is `http://localhost:8763/ixigoproxy`, Eureka `http://localhost:8765/discovery`, dem-manager `http://localhost:8090/demmanager`, event-dispatcher `http://localhost:8081/eventsdispatcher`, players-manager `http://localhost:8082/playersmanager`. A `.env` made before event-dispatcher and players-manager joined lacks them in `COMPOSE_PROFILES`: copy that line from `env.example`.

## How it differs from production

- `compose.local.yml` goes on top of `../compose.yml` under the project name `ixigo-local`: the Config Server uses its native backend on the `csgo_props` clone (uncommitted files included) plus `config/`, dem-manager mounts `LOCAL_DEM_FOLDER`, and `nas-gate` does not run.
- Every service runs with the profile `localstack` (dem-manager with `localstack,docker`), defined in `config/application-localstack.yml`: Postgres and the gateway at `host.docker.internal`. A property from the Config Server wins over an environment variable, so this profile is how they are changed.
- No stats are parsed at start: `POST http://localhost:8090/demmanager/parse/all` parses the local demos when the stats pages are needed.
