# Research

One file per research topic, named after the spike that produced it: `IX-NNN-short-topic.md`.

## Index

| Spike | Topic | File | Status |
|---|---|---|---|
| IX-002 | Existing 2D demo viewers for CS2, and why none fits | [IX-002-existing-viewers.md](IX-002-existing-viewers.md) | Done |
| IX-003 | What the CS2 parser gives for a replay: data, speed, size | [IX-003-parser-feasibility.md](IX-003-parser-feasibility.md) | Done |
| IX-004 | Map pictures: official radars, Workshop maps, maps without a picture | [IX-004-map-pictures.md](IX-004-map-pictures.md) | Done |
| IX-007 | Where the viewer plugs into the code: forwarder, timeouts, running Node, cache, React app | [IX-007-code-integration.md](IX-007-code-integration.md) | Done |
| IX-034 | What the parser gives for map events: weapon in hand, shots, hits, kills, grenades, bomb; size and build time | [IX-034-map-events.md](IX-034-map-events.md) | Done |
| IX-035 | Weapon icons: from the game files, name mapping, drawing on the canvas | [IX-035-weapon-icons.md](IX-035-weapon-icons.md) | Done |
| IX-036 | The fires' burning cells through the Go parser demoinfocs-golang: exact up to November 2025, unreadable since the December 2026 patch | [IX-036-fire-cells.md](IX-036-fire-cells.md) | Done |
| IX-037 | The maps' navigation meshes as the walkable floor, and smokes and fires that spread over it | [IX-037-nav-mesh-smokes.md](IX-037-nav-mesh-smokes.md) | Done |
| IX-042 | Every map's radar: 39 from the files on the PC, 15 MB, lined up with our demos except de_chalice; two Workshop items named de_lake; 82% of our CS2 games covered | [IX-042-every-radar.md](IX-042-every-radar.md) | Done |

## Format of a research file

1. **Question:** what the spike had to find out.
2. **Short answer:** the conclusion in a few lines, readable without the rest.
3. **Findings:** the details, explained for someone new to the topic.
4. **Options:** when there is a choice, a comparison table with pros and cons.
5. **Recommendation:** what to do and why. Significant choices become an ADR in [decisions/](../decisions/).
6. **Open points:** what is still unknown and how it will be resolved.
7. **Sources:** links, with the date they were checked.
