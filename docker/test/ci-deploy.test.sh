#!/usr/bin/env bash
# Tests docker/ci-deploy.sh without a host: the real script on a small made-up repository, with stand-ins for docker, curl,
# python3, date and sleep that note what they are asked and answer as the case says. Nothing is built, pushed or replaced.
# From the repository's root, in any Linux with bash, git and flock, for example the Maven image the Dockerfile uses:
#
#   docker run --rm --network none -v "$PWD:/repo:ro" --entrypoint bash maven:3.9-eclipse-temurin-11 /repo/docker/test/ci-deploy.test.sh
#
# (in Git Bash on Windows put MSYS_NO_PATHCONV=1 before it and write the folder as C:/Workspaces/github-marco/csgo_util)
set -uo pipefail

SCRIPT=$(cd "$(dirname "$0")/.." && pwd)/ci-deploy.sh
WORK=$(mktemp -d); trap 'rm -rf "$WORK"' EXIT
export HOME=$WORK GIT_CONFIG_GLOBAL=$WORK/gitconfig LOG=$WORK/log
git config --global user.name test; git config --global user.email test@test; git config --global init.defaultBranch main
SERVICES="config-server dem-manager discord-bot discovery event-dispatcher nas-gate notification players-manager postgres proxy rcon-api ui"
export SERVICES

# ---- the stand-ins
mkdir -p "$WORK/bin"; PATH=$WORK/bin:$PATH
stand_in() { printf '#!/bin/bash\n%s\n' "$2" > "$WORK/bin/$1"; chmod +x "$WORK/bin/$1"; }
stand_in sleep 'exit 0'
stand_in curl 'cat > /dev/null; printf "{}\n200"'
stand_in python3 'case "$2" in *ixigo-service*) echo "1.aa" ;; *rcon_command*) echo "{}" ;; *) cat > /dev/null; echo "${HUMANS:-0}" ;; esac'
stand_in date 'if [ "${1:-}" = "+%u" ]; then echo "${DAY:-2}"; else exec /bin/date "$@"; fi'
# shellcheck disable=SC2016 -- written as it is into the stand-in
stand_in docker '
echo "docker $* (TAG=${TAG:-none} in ${PWD##*/})" >> "$LOG"
case "$*" in
    *"config --images"*) for s in $SERVICES server-helper; do echo "registry/ixigo/$s:$TAG"; done ;;
    *"config --services"*) printf "%s\n" $SERVICES ;;
    *"imagetools inspect"*) echo "{\"architecture\":\"amd64\"}" ;;
    *" ps --format"*) for s in $SERVICES; do [ "$s" = "${GONE:-}" ] || echo "$s healthy"; done ;;
    *"NOT_PROCESSED"*) if grep -q "compose rm" "$LOG"; then echo "${LEFT_AFTER:-0}"; elif grep -q "bake" "$LOG"; then echo "${LEFT_LATER:-0}"; else echo "${LEFT:-0}"; fi ;;
    *"having count"*) if grep -qE "compose (up|rm)" "$LOG"; then echo "${TWICE_AFTER:-0}"; else echo "${TWICE:-0}"; fi ;;
    *"from match_stats"*) [ "${MATCHES:-700}" = down ] && exit 1; if grep -q "compose up" "$LOG"; then echo "${MATCHES_AFTER:-${MATCHES:-700}}"; else echo "${MATCHES:-700}"; fi ;;
    *"PROCESSED"*) echo 700 ;;
esac
exit 0'

# ---- a repository with one file of each kind
ORIGIN=$WORK/origin; git init -q "$ORIGIN"; cd "$ORIGIN" || exit 1
write() { mkdir -p "$(dirname "$1")"; case "$1$2" in *.env.exampletwo) printf '%s\n' "${EXAMPLE:-NEW_SETTING=}" >> "$1" ;; *) echo "$2" > "$1" ;; esac; }
for f in services/IxigoUi/a.tsx services/IxigoRconApi/a.java services/IxigoServerHelper/a.java services/IxigoDemManager/a.java \
    services/IxigoPlayersManager/a.java services/IxigoDiscordBot/a.java services/IxigoEventDispatcher/a.java services/IxigoNotification/a.java \
    services/IxigoProxy/a.java services/IxigoDiscovery/a.java services/IxigoConfigServer/a.java services/IxigoNew/a.java libs/IxigoLibrary/a.java parsers/DemoParserCS2/cs2DemoParser.ts parsers/DemoParserCS2/package-lock.json \
    parsers/DemoParserCS2/cs2ReplayBuilder.ts parsers/DemoParserCS2/mapOf.ts parsers/MapBuilderCS2/src/light.ts parsers/DemoParserCS2/replay/rounds.ts docker/postgres/init/016.sql docker/Dockerfile \
    docker/local/a.ps1 docs/a.md tools/a.ts README.md; do write "$f" one; done
echo 'services: {}' > docker/compose.yml; echo 'POSTGRES_USER=' > docker/.env.example
echo 'echo "deploy.sh $* TAG=$TAG" >> "$LOG"' > docker/deploy.sh
git add -A; git commit -qm base; BASE=$(git rev-parse HEAD)
git clone -q "$ORIGIN" "$WORK/src"

# ---- a case: its name, the files changed since the deployed commit (-a removed, a>b moved as it is, =a as it was at first),
# the script's options; with KEEP=1 the deploy comes after the case before, on the same host and over its commit
failures=0; cases=0
run() {
    name=$1; files=$2; shift 2
    cd "$ORIGIN" || exit 1; [ -n "${KEEP:-}" ] || git reset -q --hard "$BASE"
    for f in $files; do case "$f" in =*) git checkout -q "$BASE" -- "${f#=}" ;; -*) git rm -q "${f#-}" ;; *">"*) mkdir -p "$(dirname "${f#*>}")"; git mv "${f%>*}" "${f#*>}" ;; *) write "$f" two ;; esac; done
    git add -A; git commit -q --allow-empty -m "$name"
    dir=$WORK/deploy; : > "$LOG"
    if [ -z "${KEEP:-}" ]; then
        rm -rf "$dir"; mkdir -p "$dir"
        printf 'POSTGRES_USER=u\nIXIGO_RCON_PASSW=p\n%s\n' "${DOTENV:-}" > "$dir/.env"
        [ -n "${NO_COMMIT:-}" ] || echo "$BASE" > "$dir/.deployed-commit"
        [ -z "${INTERRUPTED:-}" ] || echo before > "$dir/.database-incomplete"
    fi
    out=$(IXIGO_SRC=$WORK/src IXIGO_DIR=$dir bash "$SCRIPT" "$@" 2>&1); code=$?
    cases=$((cases + 1)); wrong=""
}
expect() { eval "$2" || wrong="$wrong; $1"; }
now() { [ "$(cat "$dir/.deployed-commit" 2>/dev/null)" = "$(git -C "$ORIGIN" rev-parse HEAD)" ]; }
wiped() { grep -q "compose rm" "$LOG"; }
noted() { expect "the deployed commit not noted" now; expect "still noted as tried" '[ ! -e "$dir/.tried-commits" ]'; }
replaced() { sed -n "s/^docker compose up //p" "$LOG"; }
at_tag() { echo "(TAG=$(git -C "$ORIGIN" rev-parse --short=8 HEAD) in deploy)"; }
quick() {
    expect "it ended with $code" '[ $code = 0 ]'
    expect "the database was dropped" '! wiped'
    if [ -n "$1" ]; then replaces="-d --no-deps $1 $(at_tag)"; else replaces=""; fi
    expect "replaced $(replaced), not $replaces" '[ "$(replaced)" = "$replaces" ]'
    expect ":latest not moved" 'grep -q "imagetools create -t registry/ixigo/ui:latest" "$LOG"'
    noted; finish
}
full() {
    expect "it ended with $code" '[ $code = 0 ]'
    expect "the database was kept" wiped
    expect "no reparse" 'grep -q "deploy.sh --reparse TAG=$(git -C "$ORIGIN" rev-parse --short=8 HEAD)" "$LOG"'
    expect "the reason, $1" 'printf "%s" "$out" | grep -q "FULL deploy.*'"$1"'"'
    expect "compose.yml not copied" 'cmp -s "$ORIGIN/docker/compose.yml" "$dir/compose.yml"'
    expect "still marked as incomplete" '[ ! -e "$dir/.database-incomplete" ]'
    noted; finish
}
# failed "<what it says>" [dropped]: it ends with an error, the deployed commit as before; without "dropped" the database kept
failed() {
    expect "it ended with $code" '[ $code = 1 ]'
    expect "says $1" 'printf "%s" "$out" | grep -q "'"$1"'"'
    expect "the deployed commit moved" '! now'
    if [ "${2:-}" = dropped ]; then expect "the database was kept" wiped; else expect "the database was dropped" '! wiped'; fi
    finish
}
refused() {
    expect "it ended with $code" '[ $code = '"$1"' ]'
    expect "says $2" 'printf "%s" "$out" | grep -q "'"$2"'"'
    expect "something was built or replaced" '! grep -qE "bake|compose (up|rm|pull)" "$LOG"'
    expect "the deployed commit moved" '! now'
    finish
}
finish() {
    if [ -z "$wrong" ]; then echo "ok    $name"; else failures=$((failures + 1)); echo "WRONG $name${wrong}"; printf '%s\n' "$out" | sed 's/^/        /'; fi
}

run "the UI alone" "services/IxigoUi/a.tsx"; quick ui
run "the UI and the replay builder" "services/IxigoUi/a.tsx parsers/DemoParserCS2/replay/rounds.ts"; quick "dem-manager ui"
run "the replay builder's entry" "parsers/DemoParserCS2/cs2ReplayBuilder.ts"; quick dem-manager
run "the map builder" "parsers/MapBuilderCS2/src/light.ts parsers/DemoParserCS2/mapOf.ts"; quick dem-manager
for pair in RconApi:rcon-api PlayersManager:players-manager DiscordBot:discord-bot EventDispatcher:event-dispatcher Notification:notification Proxy:proxy Discovery:discovery; do
    run "Ixigo${pair%:*}" "services/Ixigo${pair%:*}/a.java"; quick "${pair#*:}"
done
run "the UI with documentation, tools and the local stack" "services/IxigoUi/a.tsx README.md tools/a.ts docker/local/a.ps1"; quick ui
run "a file removed from the UI" "-services/IxigoUi/a.tsx"; quick ui
run "server-helper, which this host does not run: only its image" "services/IxigoServerHelper/a.java"; quick ""
SERVICES=${SERVICES/ notification/} run "a service of another host's profile" "services/IxigoUi/a.tsx services/IxigoNotification/a.java"; quick ui

for f in docker/postgres/init/016.sql parsers/DemoParserCS2/cs2DemoParser.ts parsers/DemoParserCS2/package-lock.json services/IxigoDemManager/a.java services/IxigoConfigServer/a.java libs/IxigoLibrary/a.java docker/Dockerfile docker/compose.yml services/IxigoNew/a.java pom.xml; do
    run "the UI and $f" "services/IxigoUi/a.tsx $f"; full "$f changed"
done
run "a file moved from the statistics' parser into the replay builder" "parsers/DemoParserCS2/cs2DemoParser.ts>parsers/DemoParserCS2/replay/cs2DemoParser.ts"; full "cs2DemoParser.ts changed"
run "the UI, the database asked for" "services/IxigoUi/a.tsx" --rebuild-db; full "asked for"
run "nothing changed, the database asked for" "" --rebuild-db; full "asked for"
run "nothing changed, forced" "" --force; full "nothing changed"
NO_COMMIT=1 run "no commit deployed before" "services/IxigoUi/a.tsx"; full "not known"
INTERRUPTED=1 run "the UI after a rebuild that did not end" "services/IxigoUi/a.tsx"; full "did not end"
INTERRUPTED=1 run "documentation after a rebuild that did not end" "README.md"; full "did not end"
export MATCHES=0; run "the UI over an empty database" "services/IxigoUi/a.tsx"; full "holds no match"; unset MATCHES
export TWICE=1; run "the UI over a file saved twice" "services/IxigoUi/a.tsx"; full "saved more than once"; unset TWICE
export LEFT=3; run "the UI while a file never ends parsing" "services/IxigoUi/a.tsx"; full "3 files still wait"; unset LEFT
export MATCHES=down; run "the UI, the database not answering" "services/IxigoUi/a.tsx"; expect "the database was kept" wiped; expect "the reason" 'printf "%s" "$out" | grep -q "does not answer"'; finish; unset MATCHES

run "documentation alone" "README.md docs/a.md tools/a.ts docker/local/a.ps1"; refused 0 "Not deploying"
run "the plan of a quick deploy" "services/IxigoUi/a.tsx" --plan; refused 0 "QUICK deploy.*replace: ui"
run "the plan of a full deploy" "docker/Dockerfile" --plan; refused 0 "FULL deploy"
run "the plan, with build only" "services/IxigoUi/a.tsx" --plan --build-only; refused 0 "QUICK deploy"
run "build only" "services/IxigoUi/a.tsx" --build-only; expect "it ended with $code" '[ $code = 0 ]'; expect "nothing built" 'grep -q bake "$LOG"'; expect "a container or :latest was changed" '! grep -qE "compose (up|rm|pull)|:latest" "$LOG"'; expect "the deployed commit moved" '! now'; finish
export DAY=1; run "a Monday" "services/IxigoUi/a.tsx"; refused 1 "It is Monday"
run "a Monday, forced" "services/IxigoUi/a.tsx" --force; quick ui; unset DAY
export HUMANS=4; run "players on the server" "services/IxigoUi/a.tsx"; refused 1 "4 human player"; unset HUMANS

export GONE=ui; run "a replaced container that does not come up" "services/IxigoUi/a.tsx"; failed "not healthy.*ui"
unset GONE; KEEP=1 run "... and the UI taken back after it: replaced again" "=services/IxigoUi/a.tsx"; quick ui
export GONE=ui; run "two services, one does not come up" "services/IxigoUi/a.tsx services/IxigoRconApi/a.java"; failed "not healthy.*ui"
unset GONE; KEEP=1 run "... and the other one taken back after it: both replaced" "=services/IxigoRconApi/a.java"; quick "rcon-api ui"
export GONE=postgres; run "a full deploy whose container does not come up" "docker/Dockerfile"; failed "not healthy.*postgres" dropped; unset GONE
export LEFT_AFTER=5; run "a parse that does not end" "docker/Dockerfile"; failed "still 5 files" dropped
unset LEFT_AFTER; KEEP=1 run "... and the change taken back after it: the database rebuilt" "=docker/Dockerfile"; full "did not end"
export TWICE_AFTER=2; run "a full deploy that saves files twice" "docker/Dockerfile"; failed "saved as more than one match" dropped
run "a quick deploy that finds files saved twice" "services/IxigoUi/a.tsx"; failed "the next deploy rebuilds"
unset TWICE_AFTER; KEEP=1 run "... and the next one: the database rebuilt" "services/IxigoRconApi/a.java"; full "did not end"
export MATCHES_AFTER=600; run "a quick deploy that loses matches" "services/IxigoUi/a.tsx"; failed "600 matches after 700"; unset MATCHES_AFTER
export LEFT_LATER=1; run "a demo uploaded during the build, dem-manager to replace" "parsers/DemoParserCS2/replay/rounds.ts"; expect "dem-manager was replaced" '! grep -q "compose up" "$LOG"'; failed "still parsing"
run "a demo uploaded during the build, the UI to replace" "services/IxigoUi/a.tsx"; quick ui; unset LEFT_LATER
run "a new setting that the host's .env lacks" "docker/.env.example docker/compose.yml"; expect "compose.yml was copied" '[ ! -e "$dir/compose.yml" ]'; failed "lacks variables.*NEW_SETTING"
# The services do not start without their key: found before anything is taken down, not after
export EXAMPLE=$'IXIGO_SECURITY_KEYS=\nIXIGO_SECURITY_MODE='; KEY=0123456789abcdef0123456789abcdef
for env in $'IXIGO_SECURITY_KEYS=\nIXIGO_SECURITY_MODE=refuse' $'IXIGO_SECURITY_KEYS=short\nIXIGO_SECURITY_MODE=refuse'; do
    export DOTENV=$env; run "a host without a key" "docker/.env.example docker/compose.yml"; expect "containers were touched" '! grep -qE "compose (rm|up)" "$LOG"'; failed "make-keys.sh"
done
export DOTENV=$'IXIGO_SECURITY_KEYS='$KEY$'\nIXIGO_SECURITY_MODE='; run "a host whose mode is not set" "docker/.env.example docker/compose.yml"; expect "containers were touched" '! grep -qE "compose (rm|up)" "$LOG"'; failed "neither watch nor refuse"
export DOTENV=$'IXIGO_SECURITY_KEYS='$KEY$'\nIXIGO_SECURITY_MODE=watch'; run "a host with both" "docker/.env.example docker/compose.yml"; full compose.yml
unset EXAMPLE DOTENV

echo "$cases cases, $failures wrong"
[ "$failures" = 0 ]
