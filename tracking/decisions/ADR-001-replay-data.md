# ADR-001 Replay data: built on demand from the demo, kept only in a small temporary cache

## Status

Accepted (2026-12-13). Marco approved the plan and chose to build replays on demand instead of storing them on the NAS; the first proposal (a versioned file per demo kept on the NAS, prebuilt after processing and for old demos) was replaced before acceptance.

## Context

The viewer needs, for one demo, every player's position, view direction and state about eight times a second, plus the events (shots, kills, grenades, the bomb) and the rounds. Marco offered new database tables and services that store this data after a demo is processed, then asked whether building it on the fly when a replay is opened would be fast enough, so nothing is stored. Constraints ([IX-003](../research/IX-003-parser-feasibility.md), [IX-007](../research/IX-007-code-integration.md)):

- Building a replay takes about 5 seconds for a 19-minute game on the development PC (reading positions about 2.3 s, grenade paths about 2.7 s), plus starting Node; a 5v5 game may take up to twice that.
- Every deploy drops the database, recreates it and reparses all 1,448 demos (about 30 minutes); a full map is 30,000 to 90,000 player samples.
- A request that waits more than 30 s times out in dem-manager and in the UI's host (Tomcat's default for asynchronous requests); the proxy allows 120 s, Nginx Proxy Manager its own.
- The browser reaches dem-manager through the UI's forwarder, which parses any JSON answer into memory with a 16 MB cap.

## Options

| Option | For | Against |
|---|---|---|
| A. New tables (frames, events, rounds) filled after each parse | Queryable with SQL | Tens of millions of rows rebuilt on every deploy, which gets much longer; the viewer would reassemble a match from rows on every view |
| B. A file per demo kept on the NAS, prebuilt after processing and for old demos | Every replay opens at once | Space on the NAS (small: under 1 MB a demo) and a backfill to run; a format change means rebuilding |
| C. Built on demand in one long request, nothing kept | Nothing stored at all | Four hops' timeouts to raise; every view, and every reload, waits and costs a parse; two people opening the same game parse it twice |
| D. Built on demand in the background, kept in a small temporary cache inside the dem-manager container | Nothing on the NAS or in the database; no timeout to change; the same game opened again (a reload, several friends after a game night) is instant; one build per demo at a time | The first view of a game waits a few seconds; the cache is lost at each deploy or restart (it rebuilds on demand) |

## Decision

D. Opening a replay calls `GET /demmanager/replays/{demo name}`. When the replay is in the cache it answers 200 with it; otherwise it answers 202 and starts the build in the background, and the page shows "Preparing the replay" and asks again every second or two until it gets the 200, then plays.

- **The builder** is a new script beside the stats parser (`parsers/DemoParserCS2`). It writes its own gzip file to the cache (nothing large on stdout); Java runs it with a time limit, checks its exit code, logs its stderr instead of failing on it, and builds one replay at a time (a second request for the same demo joins the build in progress).
- **The cache** is a folder inside the container (for example `/tmp/ixigo-replays`), capped (for example the 30 most recently used replays) with the oldest removed. Nothing is written to the demo folder or the database, and a restart empties it. A failed build is remembered in memory, so polling does not start it again.
- **Serving**: the gzip bytes go through a pass-through branch of the UI's forwarder and the browser decompresses them (`DecompressionStream`), so no hop parses the replay.
- **3D later**: the replay keeps the height (`Z`) and the vertical aim (`pitch`), so the 3D viewer reads the same data.

## Consequences

- No schema change, no NAS space, no backfill; iteration 6 no longer needs a build after processing.
- The first view of each game after a deploy waits for its build (a few seconds; the plan's target is under 30 s for the longest demo, measured on the mini PC in iteration 2).
- The replay format can change freely: a new viewer simply builds new replays.
- If waiting on the first view turns out annoying, option B can be added later without changing the viewer: the cache folder would move to the NAS and a prebuild would fill it.

## References

[IX-003](../research/IX-003-parser-feasibility.md), [IX-007](../research/IX-007-code-integration.md), iteration 2.
