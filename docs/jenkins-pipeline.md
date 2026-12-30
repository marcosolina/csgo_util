# Automatic deploy with Jenkins

Every merge into `main` is built and deployed to the mini PC by the Jenkins job `IxiGoDeploy`, with no manual step. The job builds the images and pushes them to the registry, then does one of two deploys, chosen from the files that changed since the last one (IX-100):

- **Quick**, when nothing that makes the statistics changed: only the containers whose code changed are replaced, and the database stays as it is. A few minutes, most of them the build.
- **Full**, for everything else: every container is replaced, the database starts empty and dem-manager rebuilds the stats from the `.dem` files. About 30 minutes, almost all of it the reparse, and the stats are incomplete until it ends.

## Quick or full

| Changed since the deployed commit | What the deploy does |
| --- | --- |
| Only files on the skip list (`*.md`, `docs/`, `tools/`, `docker/local/`, ...) | Nothing: "Not deploying" |
| `services/IxigoUi/`, `IxigoRconApi/`, `IxigoPlayersManager/`, `IxigoDiscordBot/`, `IxigoEventDispatcher/`, `IxigoNotification/`, `IxigoProxy/`, `IxigoDiscovery/` | Quick: that service's container |
| The replay builder: `parsers/DemoParserCS2/replay/`, `cs2ReplayBuilder.ts` | Quick: dem-manager's container (replays are built on demand and never stored in the database) |
| The map builder: `parsers/MapBuilderCS2/`, `parsers/DemoParserCS2/mapOf.ts` | Quick: dem-manager's container (the maps are kept in the `real-maps` volume, and made again when the builder's number is raised) |
| `services/IxigoServerHelper/` | Quick, with no container here: only its image |
| Anything else: the seed SQL (`docker/postgres/`), the statistics' parsers and their packages, `services/IxigoDemManager/`, `services/IxigoConfigServer/` (every service reads its settings from it as it starts), `libs/`, the root `pom.xml`, the Dockerfile, `compose.yml`, `.env.example`, a new folder | Full |

The list is in `container_of` of `docker/ci-deploy.sh`. A path it does not name is always a full deploy, so something forgotten costs time and never leaves a database that does not match the code. The deploy is full as well when the database is not known to be complete: the last full deploy did not end (`~/ixigo/.database-incomplete` is there), Postgres does not answer, it holds no match or a file saved twice, or files still wait to be parsed after 10 minutes. `REBUILD_DB` asks for a full one.

A deploy that fails after it began replacing containers leaves its commit in `~/ixigo/.tried-commits`. The next one counts what changed from that commit too, so it replaces those containers again even when the change was taken back. A quick deploy that replaces dem-manager waits until it has parsed what was just uploaded, and fails without touching anything when that takes more than 10 minutes. After it, the matches must not be fewer than before and no file saved twice: else the next deploy is a full one.

A quick deploy keeps what a full one resets: rows added to the database by hand, the settings the Discord bot saved, and an event listener switched off after repeated failures. A player added to the seed SQL still means a full deploy. A setting changed in `~/ixigo/.env` or in `csgo_props` reaches a service only when it starts: after such a change use `REBUILD_DB`, or restart the services that read it (`docker compose up -d --force-recreate --no-deps <service>` in `~/ixigo`).

`bash ~/ixigo/ci-deploy.sh --plan <commit>` on the mini PC says which of them a commit would be, and why, and does nothing. The script has tests, `docker/test/ci-deploy.test.sh` (57 cases, run in a container with stand-ins for Docker; the command is at its top): run them after a change to it, since Jenkins uses a changed script at the very merge that brings it.

## The pieces and where they run

```mermaid
flowchart TB
    merge(["Merge a PR into main"]) --> gh["GitHub<br/>marcosolina/csgo_util"]
    gh -- "push webhook" --> npm["Nginx Proxy Manager<br/>marco.selfip.net/jenkins"]
    npm --> job

    subgraph minipc["Mini PC 192.168.1.24"]
        subgraph jc["Jenkins container"]
            job["Job IxiGoDeploy<br/>runs docker/Jenkinsfile"]
        end
        subgraph host["Host, user marco"]
            ci["~/ixigo/ci-deploy.sh"]
            src["~/ixigo-src<br/>build clone"]
            deploydir["~/ixigo<br/>compose.yml, deploy.sh, .env"]
            engine["Docker engine<br/>buildx and compose"]
        end
        stack["12 IxiGo containers"]
    end

    job -- "SSH to the host, user marco" --> ci
    ci --> src
    ci --> deploydir
    ci --> engine
    engine -- "push :commit and :latest" --> reg[("Registry<br/>docker-registry.marco.selfip.net")]
    reg -- "pull" --> engine
    engine --> stack
    stack -- "NFS, .dem files" --> nas[("Synology NAS<br/>/volume1/ixigo-dem-files")]
```

Jenkins builds nothing itself: its container has no Docker. Each build connects over SSH from the Jenkins container to the host it runs on, and a script there does the work with the host's Docker. Jenkins therefore needs nothing but an SSH key, the build cache stays on the host between builds, the Jenkins container gets no control over the host's Docker, and the same script can be run by hand.

## Files and locations

In this repository:

| File | Used from | What it is |
| --- | --- | --- |
| `docker/Jenkinsfile` | Read by Jenkins from `main` at the start of each build | The pipeline: trigger, parameters and the two SSH calls. No deploy logic. |
| `docker/ci-deploy.sh` | Copied by each build to `~/ixigo/ci-deploy.sh` on the mini PC and run there | All the deploy logic, see [Steps](#steps-of-ci-deploysh). Can also be run by hand. |
| `docker/compose.build.yml`, `docker/Dockerfile` | `~/ixigo-src/docker` on the mini PC | How the 12 images are built. |
| `docker/compose.yml`, `docker/deploy.sh` | Copied to `~/ixigo` by `ci-deploy.sh` | How the 12 containers run (the 11 services plus `nas-gate`, which starts dem-manager once the NAS answers after a boot), and the pull, restart and reparse script. |
| `docker/.env.example` | Compared with `~/ixigo/.env` | The settings every host's `.env` must have. |

On the mini PC (`marco@192.168.1.24`):

| Path | What it is |
| --- | --- |
| `~/jenkins` | The Jenkins container: `docker-compose.yml` and `Dockerfile` from Marco's `docker` repository (folder `jenkins/`), data in `~/jenkins/jenkins_home` (`/var/jenkins_home` inside the container). |
| `~/jenkins/jenkins_home/jobs/IxiGoDeploy/config.xml` | The job: "Pipeline script from SCM", this repository, branch `*/main`, script path `docker/Jenkinsfile`, GitHub push trigger. Everything else comes from the Jenkinsfile. |
| `~/jenkins/jenkins_home/.ssh/` | The SSH key the jobs use (the Azure VM job too) and `known_hosts` with the mini PC host key pinned. |
| `~/.ssh/authorized_keys` | The Jenkins public key, limited with `from="172.16.0.0/12"`: accepted only from Docker containers on the mini PC, refused from the LAN. |
| `~/ixigo-src` | The build clone of this repository. Each deploy checks out its commit (detached) and removes untracked files. |
| `~/ixigo` | The running stack: `compose.yml`, `deploy.sh`, `.env` (secrets, never in git, never overwritten), `ci-deploy.sh`, `.deployed-commit` (the last commit deployed successfully), `.database-incomplete` and `.tried-commits` (only while a deploy runs, or after one that failed) and `.deploy.lock`. |

Images go to `docker-registry.marco.selfip.net/ixigo/<image>` with two tags: the short commit (8 characters, for example `:0f3b822d`) and `:latest`.

## What happens on a merge

```mermaid
sequenceDiagram
    autonumber
    participant GH as GitHub
    participant J as Jenkins container
    participant H as Mini PC host (ci-deploy.sh)
    participant R as Registry
    participant S as IxiGo containers

    GH->>J: push webhook (a PR was merged)
    J->>GH: poll main, a new commit is found
    J->>GH: clone main into the job workspace
    J->>H: SSH: copy docker/ci-deploy.sh to ~/ixigo
    J->>H: SSH: bash ixigo/ci-deploy.sh with the commit
    H->>GH: fetch, check out the commit in ~/ixigo-src
    H->>S: game night check: is it Monday, or does CS2's status (through rcon-api) show human players?
    H->>R: build the 12 images, push them as :commit
    H->>R: move :latest to :commit
    alt quick: nothing that makes the statistics changed
        R->>H: pull :commit of the changed services
        H->>S: replace their containers, wait until all are healthy
    else full
        H->>S: stop and remove every container, drop the Postgres data
        R->>H: pull :commit
        H->>S: start every container, then call parse/all
        loop every 10 seconds, up to 5 minutes
            H->>S: is every container healthy?
        end
        loop every 30 seconds, up to 60 minutes
            H->>S: files left in dem_process_queue?
        end
    end
    H->>H: write .deployed-commit, prune old images
    H-->>J: exit code 0 is SUCCESS, anything else FAILURE
```

- The webhook reaches Jenkins through Nginx Proxy Manager at `https://marco.selfip.net/jenkins/github-webhook/`. GitHub sends it for every push to the repository; Jenkins then checks `main` and starts a build only when `main` has a commit it has not built yet, so pushes to other branches do nothing.
- One build runs at a time: a merge during a deploy waits in the queue, and that build deploys everything merged until it starts.
- The Jenkinsfile has one stage, "Build and deploy on the mini PC". Before it, Jenkins runs its own "Declarative: Checkout SCM" stage, which clones `main` into the job workspace (`/var/jenkins_home/workspace/IxiGoDeploy`); the `ci-deploy.sh` that gets copied comes from there.

## Steps of ci-deploy.sh

```mermaid
flowchart TD
    start(["ci-deploy.sh with a commit"]) --> lock{"Is ~/ixigo/.deploy.lock free?"}
    lock -- "no" --> f1["FAIL: another deploy is running"]
    lock -- "yes" --> source["Source: check out the commit in ~/ixigo-src"]
    source --> skip{"Anything outside the skip list changed<br/>since .deployed-commit?<br/>(not checked with force, rebuild-db or build-only)"}
    skip -- "no" --> s1(["SUCCESS: not deploying"])
    skip -- "yes" --> kind["Choose quick or full from the changed files<br/>and the state of the database"]
    kind --> game{"Monday, or human players on the CS2 server?<br/>(not checked with force or build-only)"}
    game -- "yes" --> f2["FAIL: a game may be on"]
    game -- "no" --> build["Build the 12 images for amd64,<br/>push them as :commit and check them"]
    build -- "build error" --> f3["FAIL: production unchanged"]
    build --> bo{"build-only?"}
    bo -- "yes" --> s2(["SUCCESS: images pushed, nothing else changed"])
    bo -- "no" --> latest["Move :latest to :commit"]
    latest --> which{"Quick or full?"}
    which -- "quick" --> some["Replace the containers of the changed services,<br/>wait until all 12 are healthy,<br/>write .deployed-commit"]
    some --> prune
    which -- "full" --> files["Check .env against .env.example,<br/>copy compose.yml and deploy.sh to ~/ixigo"]
    files -- ".env lacks a variable" --> f4["FAIL: containers unchanged"]
    files --> wipe["Stop and remove every container<br/>with the Postgres data"]
    wipe --> up["deploy.sh --reparse with TAG=commit:<br/>pull, start, parse/all"]
    up --> health["Wait until all 12 containers are healthy"]
    health --> parse["Wait until the parse queue is empty,<br/>report the counts, write .deployed-commit"]
    parse --> prune["Prune images and build cache older than a week"]
    prune --> s3(["SUCCESS: Deployed commit"])

    classDef safe fill:#e3f2e3,stroke:#4a8a4a,color:#1a1a1a
    classDef live fill:#fbe3e3,stroke:#b04a4a,color:#1a1a1a
    class source,skip,kind,game,build,bo,latest,which,files safe
    class some,wipe,up,health,parse,prune live
    classDef failed fill:#fff1cc,stroke:#a67c00,color:#1a1a1a
    classDef ok fill:#dde9f7,stroke:#3d6fa8,color:#1a1a1a
    class f1,f2,f3,f4 failed
    class s1,s2,s3 ok
```

Green steps leave the running stack as it is, so a failure there changes nothing for the users. From the first red step on, the containers are being replaced: a failure there leaves the stack down or partly parsed (in a quick deploy, only the replaced services) until the job is rerun, a fix is merged, or an older commit is deployed. Yellow boxes are the failures, blue ones the successful endings.

Each step prints a line `=== hh:mm:ss <step>` in the Jenkins console. That time is the mini PC's local time; the timestamps Jenkins adds in brackets are UTC.

| Step in the log | What it does | When it fails |
| --- | --- | --- |
| `Source: <commit>` | Fetches this repository in `~/ixigo-src`, checks out the commit and prints it. Then, without a line of its own, compares it with `~/ixigo/.deployed-commit`: if every changed file is on the skip list, it prints them and "Not deploying", and the build ends with SUCCESS. Else it prints the changed files and a line `QUICK deploy ...` with the containers to replace, or `FULL deploy ...` with the reason ([Quick or full](#quick-or-full)). Skip list: `*.md`, `docs/`, `legacy/`, `tools/`, `plugins/` (the plugin is built by the CS2 server's image in `ixi_go`, or on the Azure VM fallback), `docker/test/`, `docker/local/`, `.claude/`, `.gitignore`, `docker/Jenkinsfile`, `docker/ci-deploy.sh`, `docker/build-and-push.ps1`. | A `COMMIT` that does not exist. |
| `Game night check` | Refuses all Monday (the game night, in the mini PC's local time). Any other day, asks rcon-api on the host (`localhost:8083`) for CS2's `status`, with the RCON password and the services' key read from `~/ixigo/.env` (`IXIGO_RCON_PASSW`, which rcon-api asks of every caller since iteration 11), and refuses while it counts human players, or when rcon-api refuses that password (401); when the status cannot be read otherwise (the server off, or an rcon-api older than iteration 11) it goes on. server-helper runs all week beside the CS2 server in Docker since 2026-12-18, so whether it answers no longer counts. | The build fails before anything is touched. Rerun it after the game, or use `FORCE`. |
| `Build and push the images as :<commit> (amd64)` | `docker buildx bake -f compose.build.yml --push` from `~/ixigo-src/docker`, amd64 only; checks that every image is in the registry, then moves `:latest` to the new images (no rebuild). About 1.5 minutes from the cache, 3 minutes from an empty one. | Production is unchanged. Fix it with a new PR. |
| `Replace the changed containers with :<commit>, the database kept` | Quick deploy only: `docker compose pull` and `up -d --no-deps` of the services it named, then the wait for every container to be healthy, and the number of matches in the database before and after. | Names the containers that are not healthy. The others and the database are untouched; the next deploy tries again. |
| `Update the deploy files in /home/marco/ixigo` | Full deploy only, like the parse and the wipe after it. Checks that `.env` has every variable of `docker/.env.example`, then copies `compose.yml` and `deploy.sh` into `~/ixigo`. | Add the missing variable to `~/ixigo/.env` by hand and rerun. `:latest` already points at the new images, but the containers still run the old ones. |
| `Stop every container and drop the Postgres data` | `docker compose rm --stop --force --volumes`: removes the containers and their anonymous volumes, which hold the Postgres data. The named `demfiles` volume (the `.dem` files on the NAS) is never removed. | |
| `Start :<commit> and re-parse the .dem files` | `TAG=<commit> sh deploy.sh --reparse`: pulls, starts every container (Postgres runs the seed SQL on its empty data folder), then the `reparse` service waits for dem-manager and calls `parse/all`. | |
| `Wait until every container is healthy` | Polls `docker compose ps` every 10 seconds, up to 5 minutes, against the services of this host's `.env`, so a container that stopped counts as well. In both kinds of deploy. | Names the containers that are not healthy. Check `docker compose logs <service>` in `~/ixigo`. |
| `Wait for dem-manager to parse every .dem file` | Polls `dem_process_queue` every 30 seconds (a progress line every 2 minutes), up to 60 minutes. Then prints the parsed, failed, match and duplicate counts and writes `.deployed-commit`. About 25 minutes for 1,443 files. 23 of them fail to parse today: that is known and does not fail the build. | Files still queued after 60 minutes, or a `.dem` file saved as more than one match. |
| `Prune images and build cache older than a week` | `docker image prune -af` and `docker builder prune -f`, both with `until=168h`. Never volumes. | |
| `Deployed <commit>` | The end: the build is SUCCESS. | |

The whole build has a 90-minute timeout.

## Build with Parameters

The job page in Jenkins has "Build with Parameters" for the cases the automatic trigger does not cover:

| Parameter | Effect |
| --- | --- |
| `COMMIT` | Deploys this commit instead of the head of `main`. Empty means the head of `main`. |
| `FORCE` | Skips the skip check and the game night check. With nothing changed since the last deploy it is a full one, the database rebuilt. |
| `REBUILD_DB` | A full deploy, whatever changed: the database starts again from the seed SQL and the `.dem` files. The game night check still applies (add `FORCE` to skip it). |
| `BUILD_ONLY` | Builds and pushes `:<commit>` only: `:latest` and the running stack stay as they are. |

- **Roll back:** `COMMIT` set to the last good commit. Its images are rebuilt (mostly from the cache) and `:latest` moves back. It is quick or full by the same rules, from the files that differ from the deployed commit; a full one rebuilds the database with that commit's seed SQL. The script that runs is still the one on `main`, so it works for any commit that already has `docker/compose.build.yml`. The next merge into `main` deploys `main` again.
- **A fresh database:** `REBUILD_DB`. `FORCE` with nothing changed since the last deploy does the same, without the game night check.
- **Check that a commit builds** without deploying it: `BUILD_ONLY`.
- **Deploy during a game:** `FORCE`. A full deploy then restarts the Discord bot and empties the stats in the middle of the game; a quick one only restarts what changed.

To stop automatic deploys for a while, disable the job (job page, "Disable Project") and enable it again later.

## Running it by hand on the mini PC

```bash
ssh marco@192.168.1.24
bash ~/ixigo/ci-deploy.sh                          # deploy origin/main
bash ~/ixigo/ci-deploy.sh 7952745c                 # deploy, or roll back to, a commit
bash ~/ixigo/ci-deploy.sh --build-only 7952745c    # build and push only
bash ~/ixigo/ci-deploy.sh --force                  # skip the skip check and the game night check
bash ~/ixigo/ci-deploy.sh --rebuild-db             # a full deploy, whatever changed
bash ~/ixigo/ci-deploy.sh --plan 7952745c          # only say what a deploy of it would do

# A full deploy takes about 30 minutes: keep it running if the SSH session drops
nohup bash ~/ixigo/ci-deploy.sh > ~/ixigo/ci-deploy.log 2>&1 &
```

The lock `~/ixigo/.deploy.lock` keeps a manual run and a Jenkins build from overlapping: the second one fails at once with "another deploy is running on this host". Every Jenkins build replaces `~/ixigo/ci-deploy.sh` with the version on `main`, so copy a changed script there before trying it by hand.

## The Jenkins container

Jenkins 2.387.3 LTS (JDK 17) with Maven 3.9.9, image `jenkins-homelab:2.387.3`, defined in Marco's `docker` repository (folder `jenkins/`) and run with `docker compose up -d` from `~/jenkins` on the mini PC. It listens on port 8080 with the path `/jenkins`, published by Nginx Proxy Manager at `https://marco.selfip.net/jenkins`. Besides `IxiGoDeploy` it runs `IxiDeployVm` (started remotely by the Azure pipeline that creates the game server VM), `Java Utils` and `TapoCSharp`. It moved there from the BuildServer VM on 2026-11-17.
