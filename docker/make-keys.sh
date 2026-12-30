#!/bin/sh
# Writes the settings of docs/security.md that a host's .env lacks: the keys our programs sign their calls with, and the
# registry's name and password. Run it once in the folder of compose.yml (~/ixigo on the mini PC):
#
#   sh make-keys.sh            the keys, with the checks only watching; the registry's password is made but not asked yet
#   sh make-keys.sh --show     names what is set, never the values
#
# It never changes a value that is there, prints none, and keeps the file it changes as .env.before-keys.
set -eu
umask 077
env_file=${ENV_FILE:-.env}
[ -f "$env_file" ] || { echo "No $env_file here: run it beside compose.yml" >&2; exit 1; }

value_of() { sed -n "s/^$1=//p" "$env_file" | tail -n 1 | tr -d '\r'; }
random() { openssl rand -hex 32; }

if [ "${1:-}" = "--show" ]; then
    for name in IXIGO_SECURITY_KEYS IXIGO_SECURITY_MODE IXIGO_EUREKA_USER IXIGO_EUREKA_PASSW IXIGO_EUREKA_NEXT_PASSW IXIGO_SITE_ADDRESSES IXIGO_SITE_ALWAYS_IN_GROUP; do
        if [ -n "$(value_of $name)" ]; then echo "$name is set"; else echo "$name is empty or missing"; fi
    done
    exit 0
fi

cp -p "$env_file" "$env_file.before-keys"
# Sets NAME to VALUE when it is missing or empty. The value goes through the environment, not a command line
put() {
    if [ -n "$(value_of "$1")" ]; then echo "$1 is there already: kept"; return; fi
    NAME=$1 VALUE=$2 awk 'BEGIN { name = ENVIRON["NAME"]; value = ENVIRON["VALUE"] }
        index($0, name "=") == 1 { if (!done) print name "=" value; done = 1; next } { print }
        END { if (!done) print name "=" value }' "$env_file" > "$env_file.new"
    cat "$env_file.new" > "$env_file"; rm "$env_file.new"
    echo "$1 written"
}
# This home's key, and the one of the game server in the cloud
put IXIGO_SECURITY_KEYS "$(random),$(random)"
put IXIGO_SECURITY_MODE watch
put IXIGO_EUREKA_USER services
# Not asked until it is moved to IXIGO_EUREKA_PASSW, once every service has it in its IXIGO_EUREKA_SERVER
[ -n "$(value_of IXIGO_EUREKA_PASSW)" ] || put IXIGO_EUREKA_NEXT_PASSW "$(random)"
grep -q '^IXIGO_EUREKA_PASSW=' "$env_file" || echo "IXIGO_EUREKA_PASSW=" >> "$env_file"
put IXIGO_SITE_ADDRESSES https://marco.selfip.net/ixigoui
grep -q '^IXIGO_SITE_ALWAYS_IN_GROUP=' "$env_file" || echo "IXIGO_SITE_ALWAYS_IN_GROUP=" >> "$env_file"
echo "Done. The file as it was: $env_file.before-keys"
