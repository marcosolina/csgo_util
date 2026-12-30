#!/usr/bin/env bash
# Builds, pushes and deploys the IxiGo stack on this host (the mini PC) from one csgo_util commit.
# The Jenkins job IxiGoDeploy (docker/Jenkinsfile) copies this file to ~/ixigo and runs it over SSH
# on every change to main; it can also be run by hand on the mini PC.
#
#   bash ci-deploy.sh [--force] [--rebuild-db] [--build-only] [--plan] [<commit>]   (default commit: origin/main)
#
#   --build-only  build and push the images tagged with the commit, nothing else
#   --force       deploy even when only documentation changed or on game night
#   --rebuild-db  start the database again from the .dem files, also when nothing that makes the statistics changed
#   --plan        only say what a deploy of the commit would do
#
# Two kinds of deploy, chosen from the files changed since the deployed commit (IX-100):
#   quick  nothing that makes the statistics changed: only the containers whose code changed are replaced, and the
#          database stays as it is
#   full   anything else, or a database that is not known to be complete: every container is replaced, and the
#          database starts empty and is filled again from the .dem files (about 25 minutes)
#
# Steps: skip documentation-only changes; choose the kind; refuse on game night (all Monday, or human players on the CS2
# server); build the amd64 images and push them as :<commit>, then move :latest to them; quick: replace the changed
# containers and wait until every container is healthy; full: copy compose.yml and deploy.sh into the deploy folder,
# remove every container with its anonymous volumes (the Postgres data; the named demfiles volume with the .dem files on
# the NAS is never touched), deploy.sh --reparse with TAG=<commit>, wait until every container is healthy and
# dem-manager has parsed every file; then prune images and build cache older than a week.
set -euo pipefail

SRC=${IXIGO_SRC:-$HOME/ixigo-src}            # clone used for the build
DEPLOY_DIR=${IXIGO_DIR:-$HOME/ixigo}          # compose.yml, deploy.sh and .env of this host
REPO_URL=https://github.com/marcosolina/csgo_util.git
RCON_API_URL=${RCON_API_URL:-http://localhost:8083/rcon}  # rcon-api on this host, which asks CS2 for its status
HEALTH_TIMEOUT=300                            # seconds for every container to become healthy
QUEUE_TIMEOUT=600                             # seconds for a demo just uploaded to be parsed, before a quick deploy
PARSE_TIMEOUT=3600                            # seconds for dem-manager to parse every .dem file
# Changes under these paths do not touch the images or the deploy files
SKIP_PATHS='^(docs/|legacy/|tools/|plugins/|docker/test/|docker/local/|\.claude/|\.gitignore$|docker/Jenkinsfile$|docker/ci-deploy\.sh$|docker/build-and-push\.ps1$)|\.md$'
# There from just before the database is emptied until every file is parsed: found by the next deploy, it means that one
# never ended, so the database is not to be trusted
INCOMPLETE=$DEPLOY_DIR/.database-incomplete
# The commits whose deploy began replacing containers and did not end: some containers may run them, so what changed is
# counted from them too, not only from the deployed commit
TRIED=$DEPLOY_DIR/.tried-commits

# The container a changed file needs replaced, "none" for a file of an image no container here runs, or "all" for a file
# that makes the statistics or belongs to more than one service. What is not named here is "all": a new kind of file
# costs a full deploy, never a database that does not match the code. The replay builder is not the statistics' parser:
# replays are built on demand and never stored in the database. The config server is "all": the services read their
# settings from it only as they start.
container_of() {
    case "$1" in
        services/IxigoUi/*) echo ui ;;
        services/IxigoRconApi/*) echo rcon-api ;;
        services/IxigoPlayersManager/*) echo players-manager ;;
        services/IxigoDiscordBot/*) echo discord-bot ;;
        services/IxigoEventDispatcher/*) echo event-dispatcher ;;
        services/IxigoNotification/*) echo notification ;;
        services/IxigoProxy/*) echo proxy ;;
        services/IxigoDiscovery/*) echo discovery ;;
        services/IxigoServerHelper/*) echo none ;;
        parsers/DemoParserCS2/replay/*|parsers/DemoParserCS2/cs2ReplayBuilder.ts|parsers/DemoParserCS2/mapOf.ts) echo dem-manager ;;
        parsers/MapBuilderCS2/*) echo dem-manager ;;
        *) echo all ;;
    esac
}

# Replaces the containers whose code changed; the database and every other container stay as they are
deploy_quick() {
    step "Replace the changed containers with :$short, the database kept"
    # Never while it parses: dem-manager saves a match in many steps, and one cut short would be saved a second time
    if [[ " $containers " == *" dem-manager "* ]]; then
        [ "$(wait_parsed)" = 0 ] || fail "dem-manager is still parsing: nothing was replaced, run the job again later"
    fi
    echo "$sha" >> "$TRIED"
    # Never without a name: "up" alone would replace every container, Postgres too
    if [ -n "$containers" ]; then
        # shellcheck disable=SC2086 -- one word for each container
        docker compose pull $containers
        # shellcheck disable=SC2086
        docker compose up -d --no-deps $containers
    else
        echo "None: the image is in the registry for the hosts that use it"
    fi
    wait_healthy
    local matches twice
    matches=$(q "select count(*) from match_stats")
    echo "The database holds $matches matches ($matches_before before the deploy)"
    twice=$(files_saved_twice)
    if [ "$matches" -lt "$matches_before" ] || [ "$twice" != 0 ]; then
        echo "$sha, $(date)" > "$INCOMPLETE"
        fail "$matches matches after $matches_before, $twice files saved more than once: the next deploy rebuilds the database, run the job again"
    fi
}

# Replaces every container and fills an empty database from the .dem files
deploy_full() {
    step "Update the deploy files in $DEPLOY_DIR"
    local missing
    missing=$(comm -23 <(grep -oE '^[A-Z_]+=' "$SRC/docker/.env.example" | sort -u) <(grep -oE '^[A-Z_]+=' .env | sort -u) | tr -d '=' | tr '\n' ' ')
    [ -z "$missing" ] || fail ".env lacks variables that docker/.env.example has: $missing(add them by hand, then rerun)"
    # Without a key the services do not start, which would show only once the running ones are gone
    if grep -q '^IXIGO_SECURITY_KEYS=' "$SRC/docker/.env.example"; then
        grep -qE '^IXIGO_SECURITY_KEYS=.{32}' .env || fail ".env has no key in IXIGO_SECURITY_KEYS: run make-keys.sh (docker/) beside it, then rerun"
        grep -qE '^IXIGO_SECURITY_MODE=(watch|refuse)[[:space:]]*$' .env || fail "IXIGO_SECURITY_MODE in .env is neither watch nor refuse"
    fi
    cp "$SRC/docker/compose.yml" "$SRC/docker/deploy.sh" "$DEPLOY_DIR/"

    step "Stop every container and drop the Postgres data"
    echo "$sha" >> "$TRIED"
    echo "$sha, $(date)" > "$INCOMPLETE"
    docker compose rm --stop --force --volumes

    step "Start :$short and re-parse the .dem files"
    TAG=$short sh deploy.sh --reparse

    wait_healthy

    step "Wait for dem-manager to parse every .dem file"
    local waited=0 todo done_count failed matches duplicates
    while true; do
        todo=$(files_left)
        done_count=$(q "select count(*) from dem_process_queue where process_status = 'PROCESSED'")
        failed=$(q "select count(*) from dem_process_queue where process_status = 'PROCESS_FAILED'")
        if [ "$todo" = 0 ] && [ $((done_count + failed)) -gt 0 ]; then break; fi
        [ "$waited" -ge "$PARSE_TIMEOUT" ] && fail "still $todo files to parse after ${PARSE_TIMEOUT}s"
        [ $((waited % 120)) = 0 ] && echo "$(date +%H:%M:%S) parsed $done_count, failed $failed, left $todo"
        sleep 30; waited=$((waited + 30))
    done
    matches=$(q "select count(*) from match_stats")
    duplicates=$(files_saved_twice)
    echo "Parsed $done_count files ($failed failed), $matches matches, $duplicates files saved more than once"
    [ "$duplicates" = 0 ] || fail "$duplicates .dem files were saved as more than one match"
    rm -f "$INCOMPLETE"
}

force=false
build_only=false
rebuild_db=false
plan_only=false
commit=origin/main
for arg in "$@"; do
    case "$arg" in
        --force) force=true ;;
        --build-only) build_only=true ;;
        --rebuild-db) rebuild_db=true ;;
        --plan) plan_only=true ;;
        -*) echo "Unknown option: $arg" >&2; exit 2 ;;
        *) commit=$arg ;;
    esac
done

step() { echo; echo "=== $(date +%H:%M:%S) $*"; }
fail() { echo "ERROR: $*" >&2; exit 1; }
# A query on the statistics' database, in the running Postgres container
q() {
    docker compose exec -T postgres psql -U "$(grep -E '^POSTGRES_USER=' .env | cut -d= -f2-)" -d demfiles -tAc "$1" < /dev/null
}
files_left() { q "select count(*) from dem_process_queue where process_status = 'NOT_PROCESSED'"; }
files_saved_twice() { q "select count(*) from (select match_filename from match_stats group by 1 having count(*) > 1) x"; }
# Waits until dem-manager has parsed what was just uploaded; prints the files left, 0 but when the time is up
wait_parsed() {
    local waited=0 left
    while true; do
        left=$(files_left)
        if [ "$left" = 0 ] || [ "$waited" -ge "$QUEUE_TIMEOUT" ]; then echo "$left"; return; fi
        sleep 15; waited=$((waited + 15))
    done
}
wait_healthy() {
    step "Wait until every container is healthy"
    # Against the services of this host's .env: a container that stopped is not among those "ps" lists
    local waited=0 expected healthy pending
    expected=$(docker compose config --services | sort)
    while true; do
        healthy=$(docker compose ps --format '{{.Service}} {{.Health}}' | awk '$2 == "healthy" { print $1 }' | sort)
        pending=$(comm -23 <(printf '%s\n' "$expected") <(printf '%s\n' "$healthy"))
        [ -z "$pending" ] && break
        [ "$waited" -ge "$HEALTH_TIMEOUT" ] && fail "not healthy after ${HEALTH_TIMEOUT}s: $(printf '%s\n' "$pending" | tr '\n' ' ')"
        sleep 10; waited=$((waited + 10))
    done
    echo "All $(printf '%s\n' "$expected" | wc -l) containers are healthy"
}

cd "$DEPLOY_DIR"
exec 9>"$DEPLOY_DIR/.deploy.lock"
flock -n 9 || fail "another deploy is running on this host"

step "Source: $commit"
[ -d "$SRC/.git" ] || git clone -q "$REPO_URL" "$SRC"
git -C "$SRC" fetch -q --prune origin
sha=$(git -C "$SRC" rev-parse --verify "$commit^{commit}")
short=$(git -C "$SRC" rev-parse --short=8 "$sha")
git -C "$SRC" checkout -q --detach "$sha"
git -C "$SRC" clean -q -fdx
git -C "$SRC" log -1 --format='%h %s (%an, %cd)' --date=short

deployed=$(cat "$DEPLOY_DIR/.deployed-commit" 2>/dev/null || true)
tried=$(sort -u "$TRIED" 2>/dev/null || true)
full_because=""        # why the deploy is a full one; empty for a quick one
containers=""          # the containers a quick deploy replaces
if $plan_only || ! $build_only; then
    unknown=""; changed=""
    for base in ${deployed:-none} $tried; do
        if git -C "$SRC" cat-file -e "$base^{commit}" 2>/dev/null; then
            # Without renames, a file moved out of a folder counts as a change of that folder too
            changed="$changed$(git -C "$SRC" diff --name-only --no-renames "$base" "$sha")"$'\n'
        else
            unknown=$base
        fi
    done
    [ -z "$tried" ] || echo "A deploy of these did not end, so what changed is counted from them too: $(printf '%s' "$tried" | cut -c1-8 | tr '\n' ' ')"
    if [ -z "$unknown" ]; then
        changed=$(printf '%s' "$changed" | sort -u | grep -v '^$' || true)
        relevant=$(printf '%s\n' "$changed" | grep -vE "$SKIP_PATHS" | grep -v '^$' || true)
        if [ -z "$relevant" ] && [ ! -e "$INCOMPLETE" ] && ! $force && ! $rebuild_db; then
            echo "Nothing that changes the stack since the deployed commit ${deployed:0:8}:"
            printf '%s\n' "${changed:-  (no changes)}" | sed 's/^/  /'
            echo "Not deploying (use --force to deploy anyway)."
            exit 0
        fi
        echo "Changed since the deployed commit ${deployed:0:8}:"
        printf '%s\n' "${relevant:-(nothing that changes the stack)}" | sed 's/^/  /'
        for_all=""
        while IFS= read -r file; do
            [ -n "$file" ] || continue
            container=$(container_of "$file")
            case "$container" in
                all) for_all=${for_all:-$file} ;;
                none) ;;
                *) containers="$containers$container"$'\n' ;;
            esac
        done <<< "$relevant"
        # Only what this host runs: Compose would start a named service of another host's profile as well
        containers=$(comm -12 <(printf '%s' "$containers" | sort -u) <(docker compose config --services | sort) | tr '\n' ' ')
        containers=${containers% }
        if [ -e "$INCOMPLETE" ]; then full_because="the last rebuild of the database did not end"
        elif [ -n "$for_all" ]; then full_because="$for_all changed, which can change the statistics or more than one service"
        elif [ -z "$relevant" ]; then full_because="nothing changed, so the whole stack is deployed again"
        fi
    else
        full_because="the commit deployed before is not known (${unknown:0:8})"
    fi
    if $rebuild_db; then full_because="asked for with --rebuild-db"; fi
    if [ -z "$full_because" ]; then
        # The database is kept only when it is known to be complete
        matches_before=$(q "select count(*) from match_stats" 2>/dev/null || true)
        twice=$(files_saved_twice 2>/dev/null || true)
        if ! [[ "$matches_before" =~ ^[0-9]+$ && "$twice" =~ ^[0-9]+$ ]]; then full_because="the database does not answer"
        elif [ "$matches_before" = 0 ]; then full_because="the database holds no match"
        elif [ "$twice" != 0 ]; then full_because="$twice files are saved more than once in the database"
        else
            if $plan_only; then left=0; else left=$(wait_parsed); fi
            [ "$left" = 0 ] || full_because="$left files still wait to be parsed after ${QUEUE_TIMEOUT}s"
        fi
    fi
    if [ -n "$full_because" ]; then
        echo "FULL deploy, every container replaced and the database rebuilt from the .dem files: $full_because."
    else
        echo "QUICK deploy, the database kept ($matches_before matches). Containers to replace: ${containers:-none (only an image this host does not run)}"
    fi
    if $plan_only; then echo "Only the plan was asked for: nothing done."; exit 0; fi
fi

if ! $build_only && ! $force; then
    step "Game night check"
    # Marco's rule of 2026-12-18 (iteration 11): no deploy all Monday, the game night, in this host's local time; and on
    # any other day none while the CS2 server has human players. server-helper runs all week beside the CS2 server in
    # Docker, so that it answers says nothing about a game.
    if [ "$(date +%u)" = 1 ]; then
        fail "It is Monday, game night: no deploy today. Deploy tomorrow (rerun the job) or use --force."
    fi
    # rcon-api runs only the commands of callers who give its RCON password (iteration 11): from this host's .env, passed
    # to the JSON through the environment and to curl through its input, never on a command line
    rcon_passw=$(grep -E '^IXIGO_RCON_PASSW=' "$DEPLOY_DIR/.env" 2>/dev/null | head -1 | cut -d= -f2- | tr -d '\r' \
        | sed -E "s/^\"(.*)\"\$/\\1/; s/^'(.*)'\$/\\1/" || true)
    # rcon-api answers to our own programs alone: the call is signed as theirs are (ServiceSignature.java). A host without
    # keys yet has an rcon-api that does not ask for a signature
    signature=$(IXIGO_SECURITY_KEYS=$(grep -E '^IXIGO_SECURITY_KEYS=' "$DEPLOY_DIR/.env" 2>/dev/null | head -1 | cut -d= -f2- | tr -d '\r"' | tr -d "'" || true) \
        python3 -c 'import hashlib, hmac, os, time
now = str(int(time.time()))
keys = [k.strip() for k in os.environ.get("IXIGO_SECURITY_KEYS", "").split(",") if k.strip()]
print(".".join([now] + [hmac.new(k.encode(), ("ixigo-service:" + now).encode(), hashlib.sha256).hexdigest() for k in keys]))' || true)
    reply=$(RCON_PASSW="$rcon_passw" python3 -c 'import json, os; print(json.dumps({"rcon_command": "status", "rcon_passw": os.environ.get("RCON_PASSW", "")}))' \
        | curl -s -m 20 -w '\n%{http_code}' -H 'Content-Type: application/json' -H "X-Ixigo-Signature: $signature" -d @- "$RCON_API_URL/cmd" 2>/dev/null || true)
    code=${reply##*$'\n'}
    answer=${reply%$'\n'*}
    if [ "$code" = 401 ]; then
        fail "rcon-api refused IXIGO_RCON_PASSW or IXIGO_SECURITY_KEYS of $DEPLOY_DIR/.env (401), so CS2's status cannot be read and a game may be on. Fix them or use --force."
    fi
    [ "$code" = 200 ] || answer=""
    humans=$(printf '%s' "$answer" | python3 -c 'import sys, json, re
try:
    text = json.load(sys.stdin).get("rcon_response") or ""
except Exception:
    text = ""
found = re.search(r"players\s*:\s*(\d+) humans?", text)
print(found.group(1) if found else "")' 2>/dev/null || true)
    if [ -z "$humans" ]; then
        echo "CS2's status could not be read through rcon-api (the server off, rcon-api older than iteration 11, or IXIGO_RCON_PASSW refused): no game seen"
    elif [ "$humans" -gt 0 ]; then
        fail "$humans human player(s) on the CS2 server, so a game is on. Deploy after the game (rerun the job) or use --force."
    else
        echo "No human player on the CS2 server: no game on"
    fi
fi

step "Build and push the images as :$short (amd64)"
cd "$SRC/docker"     # buildx bake resolves the compose "context: .." against the current directory
export TAG=$short
docker buildx bake --allow=fs.read=.. -f compose.build.yml --set '*.platform=linux/amd64' --push   # the context is ..
images=$(docker compose -f compose.build.yml config --images)
for ref in $images; do
    pushed=$(docker buildx imagetools inspect "$ref" --format '{{json .Image}}')
    [[ "$pushed" == *'"amd64"'* ]] || fail "$ref is not in the registry for amd64"
done
echo "Pushed: $(printf '%s\n' "$images" | sed 's|.*/||' | tr '\n' ' ')"
if $build_only; then
    echo "Build only: :latest and the running containers are unchanged."
    exit 0
fi
for ref in $images; do
    docker buildx imagetools create -t "${ref%:*}:latest" "$ref" > /dev/null
done
echo ":latest now points at :$short"

cd "$DEPLOY_DIR"
if [ -n "$full_because" ]; then deploy_full; else deploy_quick; fi
echo "$sha" > "$DEPLOY_DIR/.deployed-commit"
rm -f "$TRIED"

step "Prune images and build cache older than a week"
docker image prune -af --filter until=168h | tail -1
docker builder prune -f --filter until=168h | tail -1

step "Deployed $short"
