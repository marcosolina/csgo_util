# How the security works

This page explains in simple words who may do what on IxiGo, how the site knows who you are, and where the secrets live. The settings and the commands to run it are in [security.md](security.md).

The people in the examples are invented: **Anna** plays with us, **Ben** is a friend of hers who does not, and **Sam** is a stranger who found the site.

1. [The idea in one picture](#1-the-idea-in-one-picture)
2. [What is open and what is closed](#2-what-is-open-and-what-is-closed)
3. [What happens when a page asks for something](#3-what-happens-when-a-page-asks-for-something)
4. [Signing in with Steam](#4-signing-in-with-steam)
5. [Who is in the group](#5-who-is-in-the-group)
6. [How our programs recognise each other](#6-how-our-programs-recognise-each-other)
7. [The secrets](#7-the-secrets)
8. [What this does not protect](#8-what-this-does-not-protect)
9. [Try it yourself](#9-try-it-yourself)

## 1. The idea in one picture

There are four kinds of caller. Everybody reaches what is open, and each of the others has one part more.

```mermaid
flowchart LR
    anybody(["Anybody"]) --> open["<b>Open</b><br/>statistics, replays, 3D maps,<br/>demo downloads, working teams out"]
    group(["Our group,<br/>signed in with Steam"]) --> members["<b>For the group</b><br/>the Discord bot's page,<br/>setting the teams on the server"]
    knows(["Who knows the<br/>RCON password"]) --> commands["<b>Server commands</b><br/>change map, bots, restart"]
    programs(["Our own programs"]) --> inside["<b>Everything else</b><br/>uploads, parsing, events, messages"]

    classDef free fill:#2e7d32,stroke:#1b5e20,color:#ffffff
    classDef steam fill:#1565c0,stroke:#0d47a1,color:#ffffff
    classDef pass fill:#b45309,stroke:#7c2d12,color:#ffffff
    classDef key fill:#6a1b9a,stroke:#4a148c,color:#ffffff
    class anybody,open free
    class group,members steam
    class knows,commands pass
    class programs,inside key
```

The rule behind it: **everything is closed unless we opened it on purpose.** If somebody adds a new function and forgets about security, it is closed.

## 2. What is open and what is closed

| What | Sam, a stranger | Ben, signed in but not in the group | Anna, signed in and in the group |
|---|---|---|---|
| See the statistics | Yes | Yes | Yes |
| Watch a replay, 2D or 3D | Yes | Yes | Yes |
| Download a demo | Yes | Yes | Yes |
| Work teams out on the Teams page | Yes | Yes | Yes |
| Send those teams to the CS2 server | No | No | Yes, with the RCON password |
| Other commands to the CS2 server | With the RCON password | With the RCON password | With the RCON password |
| The Discord bot's page: its settings, who is who, moving people between voice channels | No | No | Yes |
| Upload or replace a demo | No | No | No, only our programs |
| Start the parsing, send an event, send a Telegram message | No | No | No, only our programs |

One exception: the bot's page has a button that sends an event, so the group can do that from there.

## 3. What happens when a page asks for something

The browser never talks to our services. It talks to **the site**, and the site passes the question on. That makes the site the one place where people are checked.

```mermaid
flowchart LR
    browser["Browser"] -->|"asks"| site["<b>The site</b><br/>checks the person"]
    site -->|"signed"| gateway["Gateway<br/>finds the service"]
    cs2["CS2 server"] -->|"signed"| gateway
    gateway --> services["<b>Our services</b><br/>check the program"]
    sam["Sam's own script"] -.->|"not signed: refused"| services

    classDef check fill:#1565c0,stroke:#0d47a1,color:#ffffff
    classDef bad fill:#b71c1c,stroke:#7f0000,color:#ffffff
    class site,services check
    class sam bad
```

There are **two checks**: the site looks at the person, and each service looks at the program that calls it. Going around the site does not help Sam, because the services only answer to our programs (or on what is open anyway).

This is what the site asks itself about each call:

```mermaid
flowchart TD
    call["A call arrives"] --> list{"Is it on the<br/>site's list?"}
    list -->|"no"| r404["Refused: there is no such call"]
    list -->|"yes"| forgroup{"Is it for<br/>the group?"}
    forgroup -->|"no, it is open"| go["Signed and passed on"]
    forgroup -->|"yes"| signed{"Is the person<br/>signed in?"}
    signed -->|"no"| r401["Refused: sign in with Steam"]
    signed -->|"yes"| member{"Are they in<br/>the group?"}
    member -->|"no"| r403["Refused: not in our group"]
    member -->|"the bot does not answer"| r503["Try again in a moment"]
    member -->|"yes"| go

    classDef good fill:#2e7d32,stroke:#1b5e20,color:#ffffff
    classDef bad fill:#b71c1c,stroke:#7f0000,color:#ffffff
    classDef wait fill:#b45309,stroke:#7c2d12,color:#ffffff
    class go good
    class r404,r401,r403 bad
    class r503 wait
```

**Examples**

- Sam opens a replay. It is on the list and open, so it plays.
- Sam tries to upload a demo through the site. Uploading is not on the site's list, so for the site it does not exist.
- Ben, signed in, opens the bot's page. It is for the group and he is not in it, so the page tells him whom to ask.

## 4. Signing in with Steam

We have no accounts and no passwords of our own. Steam checks who you are and tells us one thing: your **Steam ID**, the number of your account.

```mermaid
sequenceDiagram
    actor Anna
    participant Site as Our site
    participant Steam
    Anna->>Site: presses "Sign in with Steam"
    Site->>Anna: go to Steam, and take this one-time ticket
    Anna->>Steam: signs in on Steam's own page
    Steam->>Anna: go back with this note: "her Steam ID is 7656..."
    Anna->>Site: here are the note and the ticket
    Site->>Steam: did you really write this note?
    Steam-->>Site: yes
    Site->>Anna: here is a cookie, you are signed in for 30 days
```

- **Your Steam password** goes to Steam only. Our site never sees it.
- **The ticket** proves that whoever comes back is the same person who left.
- **The question to Steam** is there because anybody can write a note. Only Steam can say that it wrote this one, and it says yes only once for each note.
- **The cookie** is a small text that the browser keeps for us. It holds the Steam ID and the day it ends, and the site signs it. If Ben changes the number in his cookie to Anna's, the signature does not fit any more and the site ignores it. Scripts on the page cannot read it.

You stay signed in for 30 days on that browser, or until you press "Sign out". On another browser you sign in again.

## 5. Who is in the group

**Anybody with a Steam account can sign in. Being in the group is something else**, and the Discord bot's page decides it: it is where a Discord name is linked to a Steam account.

```mermaid
flowchart TD
    start["Somebody signs in with Steam"] --> known{"Is this Steam account linked<br/>to somebody on the<br/>Discord bot's page?"}
    known -->|"yes"| inside["<b>In the group</b><br/>the bot's page and the teams work"]
    known -->|"no"| always{"Is it in the list<br/>'always in the group'?"}
    always -->|"yes"| inside
    always -->|"no"| outside["<b>Not in the group</b><br/>sees what everybody sees, and the page<br/>shows their Steam ID to pass on"]

    classDef good fill:#2e7d32,stroke:#1b5e20,color:#ffffff
    classDef bad fill:#b71c1c,stroke:#7f0000,color:#ffffff
    class inside good
    class outside bad
```

| Who | Can sign in? | In the group? |
|---|---|---|
| Anna: on our Discord, linked to her Steam account | Yes | Yes |
| Ben: has Steam, not linked | Yes | No |
| Somebody on our Discord whom nobody has linked yet | Yes | No, until somebody links them |
| Somebody without a Steam account | No | No |

- **To let Ben in:** somebody of the group opens the Discord bot's page and links Ben's Discord name to his Steam account. It works within five minutes.
- **To shut somebody out:** take the link away on the same page. It also works within five minutes, even if they are still signed in.
- **To make it last:** a full deploy fills the links again from `docker/postgres/init/020-initDiscordDb.sql`, so make the change there too.
- **"Always in the group"** (`IXIGO_SITE_ALWAYS_IN_GROUP`) is a spare key: it lets the Steam accounts written there in even if the bot's list is empty or wrong.

If the bot is switched off, the site uses the last list it got, for up to a day.

## 6. How our programs recognise each other

Programs cannot sign in with Steam, so they share a **secret key**: a long random text that only our programs have. They never send the key itself. They use it to **sign** each call, a bit like a wax seal: whoever has the same stamp can check the seal, and nobody can make one without the stamp.

```mermaid
sequenceDiagram
    participant CS2 as CS2 server
    participant Dem as dem-manager
    Note over CS2: knows the key
    Note over Dem: knows the same key
    CS2->>CS2: seal = the time now, mixed with the key
    CS2->>Dem: "here is a demo" + the time + the seal
    Dem->>Dem: makes the same seal from that time and its own key
    alt the seals are the same, and the time is less than 5 minutes off
        Dem-->>CS2: accepted, the demo is saved
    else different seal, old time, or no seal
        Dem-->>CS2: refused, nothing is saved
    end
```

**An example with a made-up key.** The key is `an-example-key-that-nobody-uses-00` and the time is the first second of 2026, which computers write as `1767225600`. Mixed together they give this seal, and the call carries this line:

```
X-Ixigo-Signature: 1767225600.e97cf3390f35da312e60ad2de24b2ba20428b7a12d69ca8a939f0cfb2bdfd11a
```

- Another key, or another second, gives a completely different seal.
- Nobody can work the key out from the seal.
- Five minutes later the line is worth nothing.

**What if the key is not there?** A service without a key does not start. That way a forgotten setting shows at once, and does not leave a door open.

## 7. The secrets

### Where they are

Nearly all of them are in one file on the mini PC, `~/ixigo/.env`, which is in no repository. The CS2 server has a file of its own on the same computer, with its join password, its Steam token and a copy of the secrets that the two share.

```mermaid
flowchart TD
    marco(["You, once"]) -->|"run make-keys.sh"| env["<b>~/ixigo/.env</b><br/>on the mini PC"]
    env -->|"Docker hands each program<br/>only what it needs"| services["Our services,<br/>Postgres, the registry"]
    env -->|"read at every deploy"| deploy["The deploy script"]
    env -->|"copied by<br/>Set-ServerEnv.ps1"| cs2env["<b>~/ixi_go/docker/.env</b><br/>on the mini PC"]
    cs2env --> cs2["The CS2 server's container"]

    classDef file fill:#6a1b9a,stroke:#4a148c,color:#ffffff
    class env,cs2env file
```

- **The development PC** has a file of its own, `docker/local/.env`, with other keys that `local-stack.ps1` makes. They open nothing on the live site.
- **The spare CS2 server in the cloud** gets a key of its own, the second one in `IXIGO_SECURITY_KEYS`. Its calls cross the internet, so its key can be changed without touching ours.
- **Why not in the Config Server?** It keeps the settings that are no secret, and its files (`csgo_props`) are public. Postgres, the registry, the CS2 server and the deploy script do not ask it for anything, so most secrets would have to be written in `.env` as well.

### When they are read

```mermaid
sequenceDiagram
    participant File as .env
    participant Docker
    participant Service as A service
    Note over File,Service: once, when the service starts
    Docker->>File: reads the settings
    Docker->>Service: starts it with the ones it needs
    Service->>Service: keeps the key in memory
    Note over Service: then, for each call
    Service->>Service: signs what it sends, checks what it gets
```

So **a change in the file does nothing until the containers start again** (`docker compose up -d`).

### Which one does what

| Secret | What it protects | Who made it | Who uses it | When |
|---|---|---|---|---|
| `IXIGO_SECURITY_KEYS` | The calls between our programs, and the sign-in cookies | `make-keys.sh` | Our services, the CS2 server, the deploy script | At each call |
| `IXIGO_EUREKA_PASSW` | The registry, the list of where each service is | `make-keys.sh` | The registry asks for it; the services and the gateway give it | When they start, then about every 30 seconds |
| `IXIGO_CONFIG_SERVER_PASSW` | The services' settings | You | The Config Server asks for it; the services give it | When they start |
| `IXIGO_CONFIG_ENC_KEY` | The values that are encrypted in `csgo_props`, such as the Telegram token | You | The Config Server | When a service asks for its settings |
| `POSTGRES_PASSWORD` | The databases | You | Postgres, dem-manager, the Discord bot, the event dispatcher | When they connect |
| `DISCORD_BOT_TOKEN` | The bot's account on Discord | Discord | The Discord bot | When it signs in to Discord |
| `IXIGO_RCON_PASSW` | The commands to the CS2 server | You | The CS2 server, rcon-api, the Discord bot, and the people who type it | At each command |

When you type the RCON password on a page, that browser tab keeps it until you close the tab. We save it nowhere else.

### If a key gets out

1. Put a new key beside the old one in `.env`, on the mini PC and for the CS2 server, and start the containers again. Now both work, so nothing stops.
2. Take the old key out and start them again. Now only the new one works, and everybody signs in with Steam once more.

### Watching first, then refusing

One setting, `IXIGO_SECURITY_MODE`, says how strict the checks are. It lets us see for one game night what the checks would have stopped, before they stop anything.

| Value | What happens to a call that should not come through |
|---|---|
| `watch` | It goes through, and the log says `Would refuse ...` |
| `refuse` | It is refused, and the log says `Refused ...` |

## 8. What this does not protect

- **What is open is open.** Anybody can see the players' names and statistics and download the demos. That was a choice.
- **Everybody in the group has the same rights.** There is no administrator and no guest.
- **The mini PC is the safe.** Whoever gets into it has every secret.
- **Inside the home the calls are not encrypted.** Somebody already on the home network could read them. They would not find our key there, but they could use a seal again until its five minutes are over, and read an RCON password as it goes by.
- **The bot's commands in the Discord chat** (`!balance` and the others) work for whoever can write there. Discord decides who that is.
- **Downloads have no limit.** Somebody could download all the demos.

## 9. Try it yourself

With the local stack running, ask as a stranger would, in Git Bash:

```bash
site=http://localhost:8086/ixigoui

# Open: answers with the kinds of score
curl $site/services/ixigo-players-manager/playersmanager/teams/scorestype

# For the group: "Sign in with Steam to do this"
curl $site/services/ixigo-discord-bot/discordbot/users/mapping

# Not on the site's list: "There is no such call"
curl -X POST $site/services/ixigo-dem-manager/demmanager/parse/all

# Around the site, straight to the service: "Only IxiGo's own services may call this"
curl -X POST http://localhost:8090/demmanager/parse/all
```

Then look at what the service wrote about the last one:

```bash
docker logs --since 5m ixigo-local-dem-manager-1 | grep Refused
# Refused POST /demmanager/parse/all from 172.18.0.1: no signature
```
