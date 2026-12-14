# ADR-004 Replay format version 2: the new layers in version 1's shape, built in two reads

## Status

Accepted (2026-12-14), with the plan of iteration 3. Proposed first with the compact option B; Marco answered that space is not a problem, so the simpler option A was chosen before acceptance.

## Context

Iteration 2's replay (format version 1, `parsers/DemoParserCS2/replay/FORMAT.md`) stores, for every player and every frame (every 8 ticks), the position, the angles, health, alive and team as plain numbers. It is gzip JSON: 204 KB for our largest demo (24 minutes, 6 players). Building it reads the whole demo three or four times (events, frame ticks, the ticks the demo lacks, scores), about 2.1 s in process and 3.4 to 3.9 s from the command line as dem-manager runs it. The code review of iteration 2 asked for fewer reads and a smaller format before new layers add data (IX-025).

Iteration 3 adds the weapon each player holds (one more value per player and frame) and the shots, hits and kills (lists of events). Iteration 4 is to add grenades, smokes, fires, flashes and the bomb. [IX-034](../research/IX-034-map-events.md) measured what each layer adds, in three shapes:

- the shape of version 1, the layers added as arrays of objects;
- a compact JSON;
- a binary file.

## Options

| Option | Largest replay with every layer | For | Against |
|---|---|---|---|
| A. Keep version 1's shape: the weapon as one more per-frame array, the events as arrays of objects | 246 KB; parse 14 ms on the PC | Least code; the viewer reads it as it reads version 1; a replay can be opened and read as it is | 20% bigger than today |
| B. Compact JSON: positions and angles as differences, slow values as runs, events as columns, players and weapons as indexes | 134 KB; gunzip, parse and expand about 20 ms on the PC | A third smaller than today's file even with every layer | An encoding step in the builder and a decoding step in the viewer, both to test; positions no longer readable by eye |
| C. Binary: typed arrays of 16-bit differences in a container of our own | About the same as B after gzip | Loads straight into typed arrays | A writer, a reader and a binary layout to version, for no gain in size |

Separately from the shape, the builder can read the demo in two passes instead of three or four, whichever option is chosen.

## Decision

Option A, as `format: 2`. Marco: space is not a problem. B's only gain is size: it is not faster to load (about 20 ms against 14 ms on the PC). The replay stays one gzip JSON file built on demand and cached as [ADR-001](ADR-001-replay-data.md) decided.

**Content:**

- **The weapon:** each player gets one more per-frame array, `weapon`, holding the game's item definition index of the held weapon.
- **The events:** arrays of objects: `shots`, `hits` and `kills`. Players are referred to by their index in the replay's `players` list.

**Build:** the builder reads the demo in two passes instead of three or four:

1. one `parseEvents` call with every event the replay needs and the players' properties at each event;
2. one `parseTicks` call that returns columns (`structOfArrays`) at the frame ticks, the last tick and the round end ticks, so the scores come from the same rows.

**Ticks the demo lacks:** the read of those ticks stays only for demos missing more than 1% of their frame ticks (the October 2023 patch misses 18.7%). On newer demos, where 0.1% are missing and never two in a row, the previous frame is held.

**Later layers:** grenades, the bomb and the panels' values are added as new fields of version 2, and a page treats a missing layer as empty. The version changes only when a field the page already reads changes shape.

## Consequences

- **Easier:** the viewer's code for the frames does not change, and a replay stays readable as it is.
- **Easier:** the two reads build it faster than today, about 1.3 s in process instead of 2.1 s on the largest demo.
- **Harder:** the replay grows by about 20% with every layer of iterations 3 and 4: about 250 KB on our largest demo and 300 to 350 KB for a full 10-player game of 30 minutes, which Marco finds acceptable. Option B stays possible later as a version 3 if a phone ever loads too slowly.
- **Unchanged:** `FORMAT.md` and the viewer's `replayInterfaces.ts` still change together. A page that receives a format it does not know shows "reload the page" (iteration 2's check).
- **Iteration 4:** the grenade flights and the dropped bomb spots need one or two more passes over the demo (`parseGrenades`, `parseWeapons`), which can run in a worker thread beside the two reads above.

## References

[IX-034](../research/IX-034-map-events.md) (measurements, the options), IX-025 (fewer reads, smaller format), [ADR-001](ADR-001-replay-data.md), iteration 3.
