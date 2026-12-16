# ADR-006 Radars and meshes picked by the demo's Workshop item when two items share a map name

## Status

Accepted (2026-12-16), with the plan of iteration 5. Marco chose the approach (option 1 of [IX-042](../research/IX-042-every-radar.md#options)) the same day.

## Context

The viewer looks up a replay's radar in `public/radars/radars.json` and its navigation mesh in `public/navmeshes/navmeshes.json` by the map name the demo's header gives ([ADR-002](ADR-002-map-pictures.md), [ADR-005](ADR-005-smokes-fires-on-nav-mesh.md)). A map name is not always enough: two Workshop items on the development PC are both named `de_lake`, with different coordinates, and our games used both (19 on item 3070563536 until 2026-04-13, 3 on item 3219506727 since 2026-04-27). The older games fall entirely outside the newer item's radar, and smokes and fires would spread over the wrong floor. The same can happen again whenever a map comes back as a new Workshop item.

A demo's header has an `addons` field naming the Workshop item the server loaded, but the replay does not carry it yet. That field is not always the map's own item: official maps were often played while another item was loaded (de_nuke with Shortdust's item 3070612859, for example), and then the official radar is right.

## Options

| Option | For | Against |
|---|---|---|
| 1. By the demo's Workshop item: the replay carries `addons`; a second item with the same map name gets its own entry, `<map>@<item>`; the viewer tries `<map>@<item>` first, then the map name | Exact for every Lake game; covers a map republished as a new item later; the official maps with another item loaded still find the plain entry | A small change in the builder, the viewer's lookup and both extraction tools |
| 2. By date: `radars.json` records when the server changed item | No builder change | A guess: wrong if an old item is played again |
| 3. By fit: the viewer tries each radar of the name and keeps the one the positions land on | Nothing to record | A heuristic, more work at load, overlapping versions could fool it |
| 4. One entry per name, and the walked area when the positions fall outside the picture | Simplest | The 19 older Lake games lose their radar |

## Decision

Option 1, with option 4's check as a guard.

- **Replay:** `demo.addons`, the header's `addons` as it is (a string, or null without one), an additive field of format version 2 ([ADR-004](ADR-004-replay-format-2.md)). Replays are rebuilt at every dem-manager start, so every cached replay gets it at the next deploy.
- **Index entries:** each map name keeps one plain entry, `<map>`, from the official files when the map is official, else from the item already there, else from the newest item. Every other item with that map name gets an entry `<map>@<item>`, with its files named the same way (`de_lake@3070563536.png`, `de_lake@3070563536.json.gz`). Both tools apply the same rule, so a map's radar and mesh always come from the same item.
- **Lookup:** for each Workshop id in `demo.addons`, the entry `<map>@<id>` if there is one; otherwise `<map>`. The same key for the radar and the mesh.
- **Guard:** when more than 5% of the replay's player positions fall outside the chosen radar's picture, the viewer draws the walked area and the discs instead of that radar and mesh, with a note, as for a map without a radar.

## Consequences

- Every Lake game shows its own radar and its smokes over its own floor; a map republished as a new item later needs only the tools run again.
- The replay format gains one optional field; a page that does not know it ignores it, and a replay without it uses the plain entry, as today.
- The indexes can hold more than one entry per map name; anyone reading them by hand must know the `@` form.
- A radar whose numbers do not match its games (de_chalice) is still left out by hand: the guard catches positions outside the picture, not positions on the wrong part of it.

## Addendum 2026-12-16

de_chalice is not left out: its picture is right and its overview's scale about twice too big, so the tools apply numbers measured on our games to that item (a short list of corrections by map and Workshop item, each with its reason; [IX-042](../research/IX-042-every-radar.md#addendum-2026-12-16-chalice)). The guard still applies.

## References

[IX-042](../research/IX-042-every-radar.md), IX-041, [ADR-002](ADR-002-map-pictures.md), [ADR-004](ADR-004-replay-format-2.md), [ADR-005](ADR-005-smokes-fires-on-nav-mesh.md), iteration 5.
