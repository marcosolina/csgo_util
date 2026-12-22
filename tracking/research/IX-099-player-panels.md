# IX-099 The players' panels, the clock, the kill feed and the timeline's marks

## Question

What iteration 13's stories (IX-013, IX-014) need that the replay does not hold yet, what adding it costs, and where it fits on a PC and on a phone.

## Short answer

Everything the panels need is in every one of our 14 local CS2 demos, read in the same pass as the players' positions: armor, helmet, defuse kit, money, the grenades carried, and the game's own kills, deaths and assists. In the replay's present shape it adds at most 12 kB to a gzipped replay (4 to 9%, and 13% on a demo of a single round, whose replay is 1 kB) and up to about 45 ms to the reading. The demos also give the round's time limit (1:55), which grows by a minute on a hostage map when hostages are taken, so the clock can count down as in the game. The kills, the score, the bomb and the rounds are in the replay already. On a PC the panels fit in the space most maps leave at the sides; on a phone they need a choice, taken by Marco from drawings.

## Findings

**The data** (`parseTicks`, measured on 2026-12-22 on the 14 CS2 demos of the local stack, 2024 to 2026):

| What | Property | Present on a living player's frames |
|---|---|---|
| Armor, helmet, kit | `armor_value`, `has_helmet`, `has_defuser` | 100% on every demo |
| Money | `balance` | 100%; up to $16,000 |
| Grenades carried | `inventory_as_ids` (already read for the bomb's carrier), items 43 to 48 | 100%; at most 4 at once |
| Kills, deaths, assists so far | `kills_total`, `deaths_total`, `assists_total` | On every demo |
| The round's time limit | `CCSGameRulesProxy.CCSGameRules.m_iRoundTime` | On every demo |

**Size and time.** The five tracks as one more value per player and frame (ADR-004's shape) add 0.4 to 1.4 MB of plain JSON to a full game and 3 to 12 kB once gzipped. As runs (a value only where it changes) the plain JSON hardly grows, but the gzipped size is the same within a few kB, so the present shape stays. Reading them makes the frames' read, 58 to 589 ms, at most 43 ms longer (each measured once).

**The bullets left** (asked by Marco with the plan's approval, measured on the same 14 demos). Those in the magazine of the weapon in hand (`active_weapon_ammo`) are there on every frame with a gun in hand, and between two frames they fall by exactly the shots fired in 9,739 of 9,741 cases. The reserve (`total_ammo_left`) is not usable: it reads 0 until the weapon's first reload (an AK-47 at 21 bullets and 0 in reserve, then 30 and 81), and it changed meaning between December 2025 (patch 14128, bullets: 90 for an AK-47) and April 2026 (patch 14141, magazines: 3; a shotgun still counts shells). With the magazine's bullets a gzipped replay grows by at most 9 kB more (measured with the reserve too), with the kills, deaths and assists by at most 6.

**Kills, deaths and assists must be the game's own.** Counted from the replay's list of kills up to the last round's end, they differ from the game's totals by one for some player on 4 of the 14 demos: on `auto-20260413-1932-de_lake` the demo lacks one death the game counted; on that one, `auto-20261207-2012-de_lake` and `auto-20261214-2003-de_dust2` the list gives one or two players an assist the game does not count; and on `auto-20240805-1910-de_mirage`, the one demo with a death by the bomb, a player has one death more than the game says (the reason not looked into).

**The clock.** The limit is 115 s on every demo, with 15 s of freeze time (22 s in the first round). On `cs_rush_d_prefab`, a hostage map, it goes from 115 to 175 in the middle of a round and back for the next one, so the limit is read along the round, not once. No round of the 14 demos ended by time. A bomb explodes 41 s after its `bomb_planted` event, the game's 40 s starting a second after it (IX-034), and the replay already draws that countdown at the bomb.

**The kill feed.** 583 kills, at most 7 in a round: 201 headshots, 19 through a wall, 16 through a smoke, one without a scope, one in the air. Every weapon has its icon in `weapons.json` but three: `world` (26: falls, and the server killing everybody at a match's end), `inferno` and `planted_c4` (one each). Ten deaths fall between a round's end and the next round.

**The sides.** Up to 4 players against 3 in these games; the page must hold 5 against 5.

**The space.** On a PC of 1440 by 800 Dust2 is 550 px wide in a map area of 1408; two panels of 250 px leave it 900. Nuke, our widest map, is 1450 px wide on a 1920 screen, where the panels leave 1388: about 5% smaller (an estimate from the picture, to be measured). On an upright phone (390 by 844) the map area is 535 px high and Dust2 takes 370: three players a side in two columns of small cards take 105 px, five take about 175. Held sideways the page has a column of 210 px beside the map, whose lower half holds the round buttons.

## Options

| Question | Options | Chosen by Marco on 2026-12-22 |
|---|---|---|
| The players on an upright phone | A: always visible, two columns under the map; B: behind a button, the map keeping all its height | A |
| The clock | Counting down as in the game; counting up as today | Down |
| The timeline's marks | The whole round from its start; only what has happened | The whole round |
| The panels on a PC | One team on each side of the map; both on one side | One on each side |

He also asked that the kills, the deaths and the assists each have a character or an icon beside the number, with a tooltip.

## Recommendation

The new tracks in format version 2, as layers an older viewer ignores; the panels, the clock and the feed as React components fed by the playback clock ten times a second, as the controls are today, so the map's canvas is not touched.

## Open points

- The cost of drawing the panels while a replay plays at 8x: measured in the iteration, on the PC and as a slowed-down phone.
- How much smaller Nuke really gets on a PC, and every map with 5 against 5 on an upright phone.

## Sources

- The local stack's 14 CS2 demos, read with demoparser2 0.42.3 on 2026-12-22 by throwaway scripts.
- [IX-034](IX-034-map-events.md), [ADR-004](../decisions/ADR-004-replay-format-2.md), `parsers/DemoParserCS2/replay/FORMAT.md`.
