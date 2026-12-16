# ADR-007 The CS2 server page's map list as a data file written by a tool

## Status

Accepted (2026-12-16), with the plan of iteration 6: Marco chose option B ("Tool writes a file") the same day.

## Context

The CS2 server page (`/cs2server`) shows a tile per map; a click sends `map <name>` or `host_workshop_map <item>` to the game server. The list was a constant in the page's code (`CS2_MAPS` in `useCs2ServerContent.ts`), written by hand with a picture per map in `public/maps/cs2/`. CS2 updates add and remove official maps several times a year: by 2026-12-16, 13 of the 50 entries named maps Valve had removed, 17 official maps were missing and one entry was a CS:GO Workshop item CS2 cannot load ([IX-050](../research/IX-050-map-picker.md)). Nothing showed it, because the page never sees the server's answer. The pictures had grown to 24 MB, loaded at once by every visit. The radars and navigation meshes of the replay viewer already come from tools run after a CS2 update ([ADR-002](ADR-002-map-pictures.md), [ADR-005](ADR-005-smokes-fires-on-nav-mesh.md), [ADR-006](ADR-006-radars-by-workshop-item.md)).

## Options

| Option | For | Against |
|---|---|---|
| A. Keep the constant, fixed by hand | Smallest change | Stale again at the next CS2 update; names, pictures and item numbers checked by hand each time |
| B. A data file written by a tool from the install and a list of our Workshop items | One command after an update, every Workshop item checked in Steam on each run, small pictures alike, the same shape as the radar and mesh tools; another part (the map vote of IX-052) can read the same file | A new tool and a development package (`sharp`); the page fetches a file |
| C. A live list from the game server (server-helper reads its install) | The server's own truth | Only while the game server runs; no picture or name for a new map; a Workshop map never loaded is missing; changes in Java and `ixi_go` |

## Decision

Option B. `tools/maps/extract-maps.ts` writes `services/IxigoUi/src/reactapp/public/maps/cs2/maps.json` and the pictures (640 by 360 JPEG, named `<map>.jpeg` or `<item>.jpeg`):

- the official maps from the install's map packages that have a screenshot, less a short skip list with reasons, sent as `map <map>`;
- the Workshop maps from the hand-kept `tools/maps/workshop-maps.json` (item and map name), checked in Steam's public item details on each run (a missing, private, banned or non-CS2 item stops the run), sent as `host_workshop_map <item>`;
- names from the game's English names, else the item's title, with overrides in the tool.

The page reads `maps.json`; `--check` reports what a run would change, for the skill run after a CS2 update.

## Consequences

- After a CS2 update, one command says what changed and another writes it; a removed official map moves to its Workshop item by adding one line to `workshop-maps.json`.
- The page's pictures drop from 24 MB to about 3 MB, and new ones are the game's own screenshots or the items' previews.
- The list no longer lives in code: changing a map is a data change, reviewed in the pull request like the radars.
- A map the server cannot load still shows "sent": the page does not read the server's answer (IX-053).
- The tool needs the game installed and up to date on the development PC, as the radar and mesh tools do.

## References

- [IX-050](../research/IX-050-map-picker.md) research, IX-049 story, IX-051 skills, iteration 6 plan ([iteration file](../iterations/iteration-06-map-picker.md)).
