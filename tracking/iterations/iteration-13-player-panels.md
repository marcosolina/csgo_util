# Iteration 13: the players' panels, the clock, the kill feed and the timeline's marks

**Status:** Closed · **Live since:** 2026-12-22 (PR #217) · **Closed:** 2026-12-24 · **Started:** 2026-12-22

## Goal

Watching a replay you see, at every moment, how each player stands (health, armor, weapon, grenades, money, kills), the score and the round's clock as in the game, who killed whom, and where in the round it happened.

## Scope

| ID | Type | Title |
|---|---|---|
| IX-099 | Spike | What the panels need, what it costs, where it fits ([research](../research/IX-099-player-panels.md), done) |
| IX-013 | Story | Each team's players: health, armor and helmet, defuse kit, money, weapon and grenades, kills, deaths and assists so far |
| IX-014 | Story | The round's clock (and the bomb's once planted), the score, a kill feed, marks for the kills and the bomb on the timeline |
| IX-100 | Task | A deploy keeps the database when nothing that makes the statistics changed (added by Marco on 2026-12-22, "place it in the current iteration") |

Not in scope: selecting a player and the field of view (IX-021), two-floor maps (iteration 14), zoom and pan by hand (IX-055), sounds.

## Decisions already taken by Marco

On 2026-12-22, from drawings with real data:

1. **An upright phone:** the players always visible, in two columns of small cards under the map.
2. **The clock counts down** as in the game.
3. **The timeline marks the whole round** from its start.
4. **A PC:** one team's panel on each side of the map, the score and the clock at the top, the kill feed at the top right.
5. **The kills, the deaths and the assists** each have a character or an icon beside the number, with a tooltip.
6. **The bullets left** for every player (asked with the plan's approval): those in the weapon in hand. The reserve is left out, because the demos do not say it reliably ([research](../research/IX-099-player-panels.md#findings)).

## Decisions

Proposed by Claude, approved by Marco on 2026-12-22 ("plan accepted"):

1. **The sides:** Terrorists on the left, Counter-Terrorists on the right, in the colours of the map, the score beside each. The teams change place at the half, as the score does today. Within a side the players keep the same order all game; the dead stay in their place, dimmed.
2. **A player's card on a PC:** name; kills (a crosshair), deaths (a skull), assists (a plus), each with its tooltip; a health bar with the number, the armor's shield (another one with the helmet) and its number; the weapon in hand with the bullets left in it, the grenades, the bomb or the defuse kit, the money. **On a phone** the same in two lines, with the letters K and D and without the assists and the armor's number, for the room; held sideways in three lines, without the kills and deaths either.
3. **Where:** panels at the sides from 1200 px of width; the small cards under the map below that (upright phones, tablets); on a phone held sideways the column's lower half switches between the rounds and the players. **Corrected while building it (2026-12-22):** the plan had measured an upright phone at its full 844 px, while Safari's bars leave a page about 664 px on such an iPhone, where Dust2 came out 43% smaller. So the score and the clock went into the page's header, and an upright phone's controls became three low lines: play, the round, the speeds and Share; the timeline; the round buttons on one line that scrolls sideways, the round shown kept in view. The panels on a PC are 212 px wide instead of 250, for the wide maps.
4. **The clock:** the freeze time, then the round's time, counting down to 0:00; from the plant the bomb's 40 seconds, in red; after the round's end it stays still. The limit is read from the demo along the round (hostage maps add a minute). **Completed while testing it (2026-12-22):** a bomb still ticking when the round is decided (the last Counter-Terrorist killed after the plant, in 9 of the 14 local games) counts on until it goes off, as the countdown around it on the map does.
5. **The kill feed:** killer, assister, weapon, headshot, through a wall, through a smoke, victim, in the sides' colours; each line for 8 seconds of the game (at least 1.5 seconds at the high speeds), at most 5 lines, 3 on a phone. The deaths the server causes at a match's end are left out, there and on the timeline.
6. **The timeline's marks:** a cross for each kill in the victim's colour, the bomb's plant, defuse and explosion, the end of the freeze time. With a mouse a mark says who killed whom and a click goes to 3 seconds before it.
7. **The data:** new tracks in the replay, format version 2 unchanged ([ADR-004](../decisions/ADR-004-replay-format-2.md)): a replay without them shows the cards without those parts. Kills, deaths and assists are the game's own totals. No database change, no setting; replays are built again after a deploy, as always.
8. **A lighter evaluation than iteration 12's,** whose three rounds took most of a night, mostly on breakages the suite missed. The evaluator still tries to break the page; a breakage the suite misses gets its check, seen failing, and is not by itself a reason for another round. Another round is for a page that does something wrong.

## Acceptance criteria

On a PC, an upright phone and a phone held sideways, on the named demos:

1. At any moment each player's card shows the health, armor, helmet, kit, money, weapon, bullets left, grenades, kills, deaths and assists the demo holds for that moment, within one frame (an eighth of a second); what a phone leaves out is as decision 2 says.
2. A dead player's card is dimmed, without weapon, bullets and grenades, and comes back at the next round; a player who joins or leaves appears and disappears.
3. The score is the one before the round until its end, then the one after it, also across the half.
4. The clock counts down to the round's limit as the demo gives it, on a hostage map too, and shows the bomb's countdown from the plant, equal to the one drawn at the bomb within a second.
5. Each kill enters the feed at its moment with the right killer, assister, victim, weapon and flags, and leaves it; going back in time shows the feed of that moment.
6. The timeline shows every kill and bomb event of the round at its place; a click on a mark goes to 3 seconds before it.
7. Every control stays on the screen and works, nothing scrolls sideways, and turning the phone keeps the replay playing. With 3 players a side the map keeps at least 90% of today's size on Dust2 and Nuke on a PC and on both phone positions.
8. The page plays as smoothly as today: the browser's work while playing at 8x grows by at most 20% on the PC and on a processor slowed four times.
9. The suite checks criteria 1 to 7, each check seen failing once; the whole default suite passes.

## Tasks

| # | Task | Evaluator |
|---|---|---|
| 01 | The builder: the new tracks and the round's limit | In 05 |
| 02 | The page: the clock, the score, the kill feed, the timeline's marks | In 05 |
| 03 | The page: the players' panels, PC and phone | In 05 |
| 04 | The suite's checks | In 05 |
| 05 | End to end on the local stack, PC and phone | Yes |
| 06 | Docs | No |
| 07 | Code review (before 05); the merge with Marco's go-ahead; his checklist | No |
| 08 | The deploy that keeps the database (IX-100) | No: its own tests, a review, and the release as its proof |

### 01 · The builder

`parsers/DemoParserCS2/replay/` (`players.ts`, `rounds.ts`, `buildReplay.ts`, `format.ts`, `FORMAT.md`) and its mirror `replayInterfaces.ts`: the armor, helmet, kit, money, bullets, grenades, kills, deaths and assists of each frame, and each round's time limit with its changes.

**Done when:**
- The builder's tests and `npm run check-replays` pass on every local CS2 demo.
- On three demos the new values equal the demo's own at 200 random frames each.
- A gzipped full game grows by at most 10%, and its build takes at most 10% longer.

**Done (2026-12-22).** 48 tests of the builder pass, five of them new. On three demos 31,860 values at about 200 random frames each, and 2,478 time limits, equal the demo's own, read again by themselves: none differs. A full game grows by 6 to 10%; one demo took 9% longer to build (5.4 to 5.9 s, one run), the others the same or less.

### 02 · The clock, the score, the kill feed, the timeline's marks

`playback/clockLabel.ts`, `PlaybackControls.tsx`, new components beside them. Jest: the countdown at the freeze time, the round, the plant, the end and a changed limit; the score across the half; which kills the feed holds at a moment and a speed.

**Done when:** the UI's gates pass, and criteria 3 to 6 hold on the local stack at moments the demos name.

**Written (2026-12-22):** `playback/clockLabel.ts`, `score.ts`, `roundKills.ts`, `roundMarks.ts` and `useMoment.ts` with their Jest tests, `panels/Scoreboard.tsx`, `KillFeed.tsx`, `TimelineMarks.tsx`. The criteria are checked with task 04.

### 03 · The players' panels

New components for a side's panel and a player's card, `ReplayViewer.tsx` for the three layouts.

**Done when:** the UI's gates pass, and criteria 1, 2, 7 and 8 hold on the local stack.

**Written (2026-12-22):** `playback/playerPanels.ts`, `panels/TeamPanels.tsx`, `PlayerCard.tsx`, the page's three layouts in `ReplayViewer.tsx`. Measured against the released page: the map keeps its size on every phone position and tablet tried (99% on an iPhone's 390 by 664), and Dust2 on a PC; Nuke is 93% at 1920 by 1080 and 91% at 1440 by 800. At 8x the browser works 2 to 17% more on the PC (three measurements, 2% on the last build; still 60 frames a second), and a phone slowed four times draws 48 frames a second where it drew 50. The panels draw again only when something of them changes. Five players a side fit on a PC and an upright phone, and scroll in the column of one held sideways.

### 04 · The suite's checks

`tools/automated-tests/tests/ui/replay/`: the cards, the clock, the score, the feed and the marks against the demo's own values, on the PC, as an upright phone and held sideways.

**Done when:** each check was seen failing with the page broken; the whole default suite passes.

**Written (2026-12-22):** `players.ui.spec.ts`, `score-and-clock.ui.spec.ts`, `kill-feed.ui.spec.ts`, `timeline-marks.ui.spec.ts`, and `tests/api/dem-manager/replays/players.api.spec.ts`, which holds the replay's new values against the rest of the same replay (the bullets against the shots, the counts against the kills); `layout.ui.spec.ts` at eleven window sizes with the map's size against the released page; `sideways.ui.spec.ts` for the column's switch and the score over the map. 64 faults put one at a time in a copy of the page: every one seen by its check (two checks made stronger for it). The checks found two faults of the page by themselves: the stale cards at a round's start, and the clock that stopped while the bomb still ticked.

### 05 · End to end

A fresh evaluator with the acceptance criteria and tasks 01 to 04's lists.

**Done when:** every criterion holds by the evaluator's own scripts; the whole default suite passes.

**Round 1 (2026-12-22): FAIL**, for two small things ([report](../evaluations/IX-013-05-r1.md)). The values are right: 6.37 million of the replay's new values equal the demos' own on all 14 demos, about 441,000 comparisons of the page with the demos show none wrong, and so do the clock, the score, the feed and the marks. What failed:

1. On a phone held sideways, a long line of the kill feed was not kept inside the map: in one real game, at 568 by 320, it lay over a corner of the play button. Fixed (the feed's own box has a maximum width), with a check at five phone windows seen failing.
2. One check of the suite failed in the hidden browser, which gives no click for a tap after a fast swipe. The page was not at fault; the swipe now ends still.

Eleven breakages of the evaluator's the suite did not see have their checks now, each seen failing (ten in the page's checks; the eleventh, a replay whose armor and money come late, is seen by the builder's own tests). By decision 8 they are no reason for another round.

**Told to Marco, not changed:** in a PC window high for its width Nuke is smaller than nine tenths of the released page's (78% at 1440 by 900, 87% at 1280 by 720), while the usual maximised windows keep 91% or more; on a processor slowed four times the evaluator counted 11 to 18% fewer frames a second at 8x (41 to 48, against 46 to 55), where the main session had counted 4% fewer.

### 06 · Docs

`CLAUDE.md`, the suite's README, `docs/roadmap.md`, the backlog and the board.

### 07 · Code review; the merge; Marco's checklist

A fresh agent reads the change before the evaluator does; the pull request and its merge with Marco's go-ahead, not on a Monday; the deploy; a look on the live site.

**The review (2026-12-22):** ten findings, all proven or read in the code, all fixed before the evaluation:

1. At a round's start the cards still showed the round before for up to 13 ticks (0.2 s), and stayed so when paused there: the demo's respawn follows the start. The map had the same fault since iteration 1. Now both read the first frame with everybody back (`playersFrameAt`, a quarter of a second after the start).
2. In a low PC window the cards were squeezed and lost their weapon line, instead of scrolling. They keep their height, and the kill feed takes less room there.
3. A round whose `round_freeze_end` the demo lacks (round 6 of a Lake game) had its clock 15 seconds off. The builder asks the game rules instead.
4. The players sent off at the very tick the last round is decided were shown as four deaths.
5. The timeline's upper 8 pixels no longer took a click between two marks.
6. A name cut short had no tooltip; 7. on a phone 360 px wide the deaths could be cut by a few pixels (the weapon's picture gives way now, and a long line of the feed shortens its names); 8. a screen reader heard "Kills" without the number; 9. a side with nobody left on it at the end read 0; 10. an empty line cost the map 8 pixels.

### 08 · The deploy that keeps the database (IX-100)

`docker/ci-deploy.sh`, `docker/Jenkinsfile`, `docs/jenkins-pipeline.md`, `CLAUDE.md`. Marco's idea: the statistics' database is emptied and every game parsed again only when something that makes the statistics changed. The script chooses from the files changed since the deployed commit: quick (the changed containers alone) or full (as until now); a path it does not name, or a database not known to be complete, means full.

**Done when:**
- The script's tests pass, each safeguard seen failing with the script broken.
- The 19 deploys since the pipeline went live, planned again from the repository's history, are quick only where nothing of the statistics changed.
- This iteration's own merge is a quick deploy, the matches in the database the same before and after it, and `REBUILD_DB` is offered by the job afterwards.

**Written (2026-12-22):** 57 cases of the script pass with stand-ins for Docker, and 33 faults put in the script are each seen. A fresh agent's review found no way for a quick deploy to touch the database, and eight things to mend, all done: a deploy that failed half way was forgotten, so the next could leave its containers (`.tried-commits`); dem-manager could be replaced while it parses; `compose.yml` was copied before the `.env` was checked; the tests did not see every service, the tag and the folder; the config server is a full deploy now; the documentation; `--plan` with `--build-only`; a service of another host's profile. Of the 19 deploys, 7 would have been quick with the UI alone, 2 with the UI and the replay builder, 1 none at all (the local stack's files, on the skip list now) and 9 full. Real Compose in a project of its own: with a new tag, replacing the page alone leaves the database's container the same one.

## Test checklist (Marco)

On the live site, on the PC and the iPhone (upright and sideways):

1. Open a game you played: your health, weapon, grenades and money are right as you remember a round.
2. The clock and the score read as in the game, the bomb's countdown after a plant.
3. The kill feed is readable while the game plays, and not in the way of the map.
4. Click a cross on the timeline (PC): the replay goes to just before that kill.
5. The iPhone still plays smoothly.

## Phase log

- 2026-12-22, Research. Started at Marco's word ("if jenkins is building start the next iteration"). The data measured on the 14 local CS2 demos; drawings with real data shown to Marco, who chose the layouts, the clock and the marks, and asked for icons beside the kills, deaths and assists.
- 2026-12-22, Plan. Approved by Marco ("plan accepted"), with the bullets left added at his wish.
- 2026-12-22, Code. Tasks 01 to 04 written; the code review's ten findings fixed (task 07). IX-100 added by Marco and written (task 08).
- 2026-12-22, Evaluate. Round 1 failed on two small things, both fixed, with a check for each breakage the suite had missed.
- 2026-12-22, Release. The whole default suite passed on the local stack (618 of 618). Marco gave the go-ahead ("yes, commit, push, raise the PR and merge it").
- 2026-12-22, Live. Merged with PR #217 (`3c6472ea`), deployed by Jenkins #27, the first quick deploy: SUCCESS in about two minutes, `dem-manager` and `ui` replaced, 1,436 matches with the same ids before and after, `REBUILD_DB` offered by the job. On the live site (`main.294e7f4e.js`) a Dust2 replay shows the panels, the score, the clock and the marks.
- 2026-12-24, Test and Review. Marco: "close 8 to 13". IX-013, IX-014 and IX-100 accepted, with IX-099. Iteration 13 closed.
