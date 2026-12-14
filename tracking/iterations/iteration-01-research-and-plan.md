# Iteration 1: research and plan

**Status:** Closed · **Started:** 2026-12-13 · **Closed:** 2026-12-13

## Goal

Know what to build and how, and agree with Marco on the plan of the first coding iteration: what exists, what the demos give, where the map pictures come from, Marco's wish list as stories, and the plan of a walking skeleton.

## Scope

| ID | Type | Title |
|---|---|---|
| IX-002 | Spike | Existing 2D demo viewers ([research](../research/IX-002-existing-viewers.md)) |
| IX-003 | Spike | What the CS2 parser gives for a replay ([research](../research/IX-003-parser-feasibility.md)) |
| IX-004 | Spike | Map pictures ([research](../research/IX-004-map-pictures.md)) |
| IX-005 | Task | Set up the tracking |
| IX-006 | Task | Marco's wish list as stories |
| IX-007 | Spike | Where the viewer plugs into the code ([research](../research/IX-007-code-integration.md)) |

## Phase log

- 2026-12-13, Research. Marco asked for a player in the browser for the recorded games. Checked the demos on the NAS from the mini PC (read only): 1,448 files, 533 of them CS2. Searched for existing viewers (IX-002). Ran the parser on the sample demo (IX-003). Scanned the Workshop maps on this PC for radar pictures (IX-004). Marco chose the way of working: the tracking of the jellyfin-quest3 project plus the evaluator of the `work-user-story` skill; this folder and [process.md](../process.md) set it up. Branch `marco/2d-replay-viewer` cut from `main`. Two read-only investigations of the code started: dem-manager (how it runs the parser, stores and serves demos, the image, the proxy's timeouts) and the React app (routes, data fetching, the Dem files page, translations).
- 2026-12-13, Research. Both code investigations done ([IX-007](../research/IX-007-code-integration.md)): the UI's forwarder caps and re-parses any JSON answer, a request waiting on Node times out at 30 s, the way dem-manager runs Node is unsafe for a large output, and only the demo volume survives a deploy. Recommended: build in the background with polling, cache gzip files in the demo volume, serve them as a file the browser decompresses.
- 2026-12-13, Plan. Marco gave his wish list (IX-006); it became stories IX-009 to IX-016, IX-019 and the 3D epic IX-017 in the [backlog](../backlog.md). Full-length demos measured ([IX-003](../research/IX-003-parser-feasibility.md) addendum): demoparser2 0.41.3 fails on the December 2026 demos, 0.42.3 reads them; upgraded on the branch at Marco's request (IX-008). The plan of the walking skeleton went into [iteration 2](iteration-02-walking-skeleton.md), with ADR-001 to ADR-003. Iteration closed.
