# ADR-011 Who may call us: a signature between our programs, Steam for people, a list for the site

## Status

Accepted (2026-12-26): Marco chose Steam for people and a secret key for our programs, from the research of IX-134.

## Context

Our services were written to be called by each other and by our page, and did not ask who was calling. What people come for, the statistics and the replays, is to stay open to everybody; what changes something is for our group or for our own programs. The browser reaches the services through the site's host, a program of ours that anybody speaks through, so knowing which program calls is not enough there. One of our programs, the game server, can also be in the cloud, where its calls cross the internet, some of them without encryption.

## Options

For people:

| Option | For | Against |
|---|---|---|
| One password for all | Smallest | Passed around; to shut one person out, all must change it |
| **Steam** | Everybody who plays has it; no password of ours; the Steam IDs are linked on the bot's page already | Steam must be up to sign in; OpenID 2.0 is old, and written by hand here |
| Discord | Rights given where the group is managed | An app's secret to keep |
| A sign-in service in front of everything | One for the whole home | A service more to run, accounts to make for each friend |

For our programs:

| Option | For | Against |
|---|---|---|
| Trust the home network | No code | Any device at home can call everything; the cloud server stays out |
| **A shared key** | One filter in the shared library, for all; works for the cloud server and the scripts | Whoever has a host has its key |
| Signed tokens for each service, certificates | Say who calls | More to build and to run, for one machine |

## Decision

- **Our programs sign the time with a shared key** (HMAC-SHA256) and send the signature, not the key: it costs a few lines more than a password in a header, and nothing that is read on the way is worth more than five minutes. Not the address and the body too: the gateway rewrites addresses, and who can read our traffic at home has the home already. The cloud server has a key of its own.
- **Routes are closed unless marked open** (`@OpenToAll`), in a filter of the shared library, so that forgetting is safe.
- **People sign in with Steam**, and are in the group when the Discord bot's page links them. The session is a signed cookie: nothing to store, and a restart signs nobody out.
- **The site passes on a list of calls** (`SiteCalls`), and signs them. Everything else is not there.
- **Each check can only watch first** (`IXIGO_SECURITY_MODE`), so that a game night shows what it would have broken.

## Consequences

- A new route, and a new call of the page, need a line more, and tests that say so.
- Scripts that call us have to sign: the same few lines in Bash, PowerShell, TypeScript and Java, checked against one example.
- A signature that is read within its five minutes can be used for another call in that time. Encryption inside the home would end that; it is not worth it here.
- Taking a link away on the bot's page ends what somebody may do, not their being signed in.
- nginx in place of Zuul (roadmap, B1) can come later without changing any of this: it has to pass the header on.

How it works and how to run it: [docs/security.md](../../docs/security.md).
