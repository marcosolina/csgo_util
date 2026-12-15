# ADR-002 Map pictures: radars from the game files, the walked area when there is none

## Status

Accepted (2026-12-13), with Marco's approval of the plan and of downloading Source 2 Viewer's command-line tool.

## Context

A 2D replay needs, for each map, a top-down picture and the numbers that align it with game coordinates ([IX-004](../research/IX-004-map-pictures.md)). Valve provides both for official maps; Workshop maps sometimes include them (15 of the 22 on this PC) and sometimes not (Foroglio, Bank, Rush and Brewery, among our most played, have none). The pictures are stored in Valve's compiled format inside the game's packages. The map name in a demo's file name can be wrong (the sample named `gd_rialto` is on `de_inferno`).

## Options

| Option | For | Against |
|---|---|---|
| A. Radars from the game files, extracted once on the development PC with Source 2 Viewer's command-line tool, kept in the UI as PNG plus alignment numbers | Official quality; one script redoes it when a map changes | Needs the tool on the PC; only maps downloaded on this PC; nothing for maps without a radar |
| B. Draw the walked area: every position players stood on, drawn as the floor | Works for every map with no files, future maps included | Rougher than a radar; walls and boxes only by absence |
| C. Pictures downloaded from community sites | No tool needed | Licensing unclear, alignment numbers not always there, nothing for our Workshop maps |

## Decision

A and B together. The viewer looks up the demo's map name, read from the demo's header, in `public/radars/radars.json` (alignment numbers and picture names, two floors where the map has them); when the map is there it draws the radar, otherwise it draws the walked area from the demo's own positions, so every demo shows something useful from the first iteration. A script in the repository extracts the radars from the game and Workshop packages with Source 2 Viewer's command-line tool (ValveResourceFormat, MIT license), downloaded from its GitHub releases with Marco's agreement. Adding a radar later is a recurring change written in the root `CLAUDE.md`.

## Consequences

- Iteration 2 brings one radar (de_inferno, the most played) and the walked area for every other map; iteration 5 extracts all the others.
- A map not downloaded on the development PC needs a Workshop download first.
- A map updated by its author may need its radar extracted again.

## References

[IX-004](../research/IX-004-map-pictures.md), iterations 2 and 5.

## Addendum 2026-12-13

Task 02 measured the alignment ([IX-004](../research/IX-004-map-pictures.md), addendum): de_inferno's radar fits the demos exactly, and every Workshop map on this PC has a radar (the first scan missed the split packages). The decision stands; iteration 5 becomes mostly running `tools/radars/extract-radars.js` for the maps we play, choosing the right Workshop item where two share a name, and the two-floor maps.

## Addendum 2026-12-14: weapon icons

The replay viewer's weapon above each player's name (IX-033) uses the game's own HUD icons, taken the same way as the radars ([IX-035](../research/IX-035-weapon-icons.md)): `tools/weapons/extract-weapons.js` extracts `panorama/images/icons/equipment/` and `scripts/items/items_game.txt` from the CS2 install with Source 2 Viewer's command-line tool, and its output, `public/weapons/weapons.json` (the 66 weapons' icons as path data, plus the table from item definition index to icon), is committed beside `public/radars/`. They are Valve's artwork from the game's own files, as the radars are, so the decision and its reasoning hold; icons from community sites would bring back option C's licensing question for no gain. A game update that adds a weapon or redraws an icon means running the script again.
