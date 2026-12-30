# Who may do what

Who may call the IxiGo services, how they tell, and how to run it. Since iteration 21 (IX-133). New to it? Start from [How the security works](how-security-works.md), with drawings and examples; this page has the settings and the commands. Why it is made so: [ADR-011](../tracking/decisions/ADR-011-who-may-call-us.md).

## In short

| Who | May | How they are known |
|---|---|---|
| Anybody | Look at the statistics, watch the replays, download demos, work teams out | Not at all |
| Our group | Use the Discord bot's page, set the teams on the CS2 server (with the RCON password besides) | Signed in with Steam, and linked to their Discord name on the bot's page |
| Who knows the RCON password | Send commands to the CS2 server | The password, typed on the page and asked by rcon-api |
| Our own programs | Everything else: events, uploads, parsing, messages, the game's files | A signature on each call |

## Our programs among themselves

Each call to one of our services carries the time and a signature of it, made with a key that only our programs have:

```
X-Ixigo-Signature: <seconds since 1970>.<HMAC-SHA256 of "ixigo-service:<those seconds>", in hex>[.<the same with another key>]
```

The key itself never travels, and a signature holds for five minutes. The shared library does it all (`libs/IxigoLibrary`, package `security`): `IxigoWebClientUtils` signs the calls to the gateway and no others, and `ServiceSignatureFilter` refuses, with 401 and `IXIGO0401`, a call that is not signed, unless its route is marked `@OpenToAll`. **A new route is closed until it is opened on purpose**, and then `tools/automated-tests/tests/unit/routes.unit.spec.ts` wants it in its list too. `/actuator/health` is open, since Docker asks it. The same signature is made in `parsers/MapBuilderCS2/src/serviceSignature.ts`, in `docker/ci-deploy.sh`, `docker/compose.yml` (the reparse) and `docker/test/DownloadDemFiles.ps1`, and in the scripts of `ixi_go`: change them together.

By hand, for example to have the queued demos parsed (on the mini PC, in `~/ixigo`):

```bash
now=$(date +%s); key=$(sed -n 's/^IXIGO_SECURITY_KEYS=//p' .env | cut -d, -f1)
sig=$(printf 'ixigo-service:%s' "$now" | openssl dgst -sha256 -hmac "$key" | awk '{print $NF}')
curl -X POST -H "X-Ixigo-Signature: $now.$sig" http://localhost:8090/demmanager/parse/queued
```

Eureka, whose list the gateway goes by, asks for a name and a password, which each service has in its `IXIGO_EUREKA_SERVER` (`http://name:password@host:port/...`). The Config Server has its own, as before.

## The site

Everything a browser asks goes through the site's host, which signs what it passes on. So what it passes on is a list, `SiteCalls.java` in `services/IxigoUi`: what is not on it does not exist (404), what is for the group is refused to others (401 not signed in, 403 not in the group, 503 when the Discord bot cannot say who is). A new call of the page needs its line there.

**Signing in** goes through Steam's own page ("Sign in through Steam", OpenID 2.0). Steam tells us the Steam ID and nothing else, and we ask Steam to confirm it. A cookie that we sign keeps somebody signed in for 30 days on that browser; the page's scripts cannot read it.

**The group** is who is on our Discord server and linked to a Steam account on the bot's page. Linking somebody lets them in, taking the link away shuts them out, both within five minutes. A full deploy fills the links again from `docker/postgres/init/020-initDiscordDb.sql`, so a change that is to last goes there too.

## Settings

All in each host's `.env`, never in `csgo_props`, which is public. `docker/make-keys.sh` writes them, and `--show` names what is set without its value.

| Setting | What |
|---|---|
| `IXIGO_SECURITY_KEYS` | The keys, 32 characters or more, separated by commas: this home's first, then the cloud game server's. A program signs with each of its keys and takes any of them, so the cloud server has only its own |
| `IXIGO_SECURITY_MODE` | `refuse`, or `watch`: everything goes through and the log says `Would refuse ...`. Without it a service refuses, and without a key it does not start. `off` is for a service started alone on a PC |
| `IXIGO_EUREKA_USER`, `IXIGO_EUREKA_PASSW` | What Eureka asks for; without a password it asks for none |
| `IXIGO_SITE_ADDRESSES` | Where people open the site; Steam sends them back to these alone |
| `IXIGO_SITE_ALWAYS_IN_GROUP` | Steam IDs that are in the group whatever the bot's page says, so that nobody can shut everybody out |

The CS2 server's container has the first two, and the address with the password, in its own `.env` (`ixi_go`, `docker/`).

**Another key:** put the new one beside the old one on every host and restart, then take the old one out and restart again. The first key also signs the sessions, so everybody signs in again once.

**Something is refused that should not be:** the service's log has the line (`Refused POST /demmanager/files from ...: no signature`). `IXIGO_SECURITY_MODE=watch` in `.env` and `docker compose up -d` lets everything through again.

## The local stack

`local-stack.ps1 up` makes a key for the PC and refuses as the live one does. There is no Discord bot there: the group is `IXIGO_SITE_ALWAYS_IN_GROUP` of `docker/local/.env`, where you can put your own Steam ID to sign in.
