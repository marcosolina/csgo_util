# Local stack

The services the 2D replay viewer needs, built from the working tree and run on the development PC: Postgres, Config Server, Discovery, Proxy, dem-manager and UI. Nothing in it talks to production: every service registers `host.docker.internal` in the local Eureka, the Config Server reads the local `csgo_props` clone, and dem-manager reads a local folder of `.dem` files.

## Use

From PowerShell, in this folder:

```powershell
.\local-stack.ps1 build                         # build the six images (ixigo-local/ixigo/<image>:dev)
.\local-stack.ps1 build -Images dem-manager,ui  # rebuild some of them after a change
.\local-stack.ps1 up                            # start and wait until every container is healthy
.\local-stack.ps1 status
.\local-stack.ps1 logs -Service dem-manager
.\local-stack.ps1 down                          # stop and remove (Postgres starts from the seed SQL next time)
```

The first run copies `env.example` to `.env` (ignored by Git); set `CSGO_PROPS_FOLDER` (the `csgo_props` clone) and `LOCAL_DEM_FOLDER` (one subfolder per night, `yyyy-MM-dd`, as on the NAS) there.

Then open `http://localhost:8086/ixigoui/demfiles`. The gateway is `http://localhost:8763/ixigoproxy`, Eureka `http://localhost:8765/discovery`, dem-manager `http://localhost:8090/demmanager`.

## How it differs from production

- `compose.local.yml` goes on top of `../compose.yml` under the project name `ixigo-local`: the Config Server uses its native backend on the `csgo_props` clone (uncommitted files included) plus `config/`, dem-manager mounts `LOCAL_DEM_FOLDER`, and `nas-gate` does not run.
- Every service runs with the profile `localstack` (dem-manager with `localstack,docker`), defined in `config/application-localstack.yml`: Postgres and the gateway at `host.docker.internal`. A property from the Config Server wins over an environment variable, so this profile is how they are changed.
- No stats are parsed at start: `POST http://localhost:8090/demmanager/parse/all` parses the local demos when the stats pages are needed.
