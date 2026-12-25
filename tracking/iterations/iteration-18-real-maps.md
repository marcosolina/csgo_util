# Iteration 18: the replay on the game's real maps, and through a player's eyes

**Status:** Approved by Marco on 2026-12-25, in progress · **Started:** 2026-12-24

## Goal

The 3D view shows the map as the game does, its own walls, objects and textures, opened at the floor one wants to see; and a small picture shows what a selected player sees.

## Scope

Two releases, the second after the first is live.

| ID | Type | Title | Release |
|---|---|---|---|
| IX-018 | Spike | The research ([file](../research/IX-018-map-geometry.md)), with three mock-ups | Before the plan |
| IX-127 | Task | The map builder: a script that makes a map's files from the game's own | 1 |
| IX-128 | Task | Server-helper gives the game's files that a map needs | 1 |
| IX-129 | Story | dem-manager makes a map when it is first needed, keeps it and serves it | 1 |
| IX-130 | Story | The 3D view on the real map, its floors opened one at a time | 1 |
| IX-131 | Task | The replay's aim at 32 a second, crouching and the scope's zoom | 2 |
| IX-020 | Story | What the selected player sees, in a picture in the corner | 2 |
| IX-132 | Story | A "Watch in CS2" button: the moment shown, in the game itself | 2 |

Not in scope: phones, which keep the viewer they have (Marco, 2026-12-25: "let's assume that no phone will use the UI to render the replays"); a password on the new routes, which comes with the securing of all the services (IX-133); the 2020 to 2023 demos (iteration 17).

## Decisions

Taken by Marco on 2026-12-24 and 2026-12-25, on the mock-ups:

1. **Both uses:** the real map in the 3D view, and the player's eyes.
2. **The new quality:** the game's own walls and textures instead of simpler shapes in blurred colours, improved as far as it goes. The size does not matter.
3. **All the maps** we have played on.
4. **The floors:** one open at a time is the default, everything above it taken away, chosen by the flat view's numbers; Follow, on by default, opens the floor of the selected player; the floors pulled apart stay as the other way.
5. **Who makes the files:** dem-manager, when a map is first needed, once ([ADR-010](../decisions/ADR-010-real-maps-on-demand.md)). It gets the game's files from server-helper by its API and deletes them afterwards, so that the two containers can one day be on two machines.
6. **"Watch in CS2"** is added if it works when tried in the game.
7. **No password for now:** "keep the password for a later iteration [...] let's make it work first".

Proposed by Claude, in the approved plan:

8. A map is made as soon as a demo played on it arrives, not only when a replay is opened, and never while somebody plays.
9. The files are kept on the mini PC's own disk, outside the containers. They can always be made again.
10. Nothing of the game's goes into Git or into an image.
11. The maps that the mini PC's CS2 server does not have (33 of the 60) are made once on the development PC and copied over.

## Acceptance criteria

First release:

1. On a map whose files are there, the 3D view shows the game's walls, objects and textures, and every living player stands on its floor where the demo puts them.
2. A replay on a map without files plays as today, and its 3D view takes the real map by itself when it is ready. A map that cannot be made leaves today's 3D view, and the page says nothing wrong.
3. A demo that arrives on a new map has its map made without anybody asking; a map is made once, and again only when the game's file of it has changed; none is made while a person is on the CS2 server.
4. One floor is open at a time, from the buttons or following the selected player, whoever is on another floor drawn faintly (proposed by Claude on 2026-12-25, for Marco to confirm: except for who stands in plain sight under it, as in the street beside Bank's roof); the floors pulled apart are one press away. Tried on Lake, Bank, Nuke and Vertigo.
5. Every map of our CS2 games is made and looked at, or listed with the reason why not.
6. The look is compared with the game's own pictures on five maps: light, colours, water, glass, the marks painted on walls and floors. Marco judges.
7. On the development PC the 3D view keeps 60 frames a second at 1920 by 1080, and a map already made shows within 5 seconds on the home network.
8. A phone gets what it has today and downloads nothing of the real maps.
9. The suite checks 1 to 4, 7 and 8 against the local stack with a map made by the builder; the whole default suite passes.

Second release (written on 2026-12-25, while Marco slept, for him to correct):

10. Clicking a player's card opens a picture of what that player sees: from where their eyes are and along their aim as the demo has them, 32 times a second, crouching and the scope's zoom included. At the moment of a kill the victim is near the middle of the killer's picture.
11. The picture has the others in their sides' colours, the smokes and the fires in the way, and the white of a flashbang while the player is blind. It can be made larger, closed, and moved to another player by their card, and it is there beside the flat map as well.
12. With the picture open the page keeps 60 frames a second at 1920 by 1080 on the development PC. The aim makes a replay's file at most twice as large.
13. "Watch in CS2" opens the moment shown in the game (to be tried in the game with Marco first).

## Tasks

First release:

| # | Task | Done when | Evaluator |
|---|---|---|---|
| 01 | The map builder (`parsers/MapBuilderCS2`): from a folder with the game's files to a map's files, with the game's own light, water, glass and painted marks; dense maps made lighter | Criteria 5 and 6 on this PC; its unit tests pass; the same input gives the same files | In 06 |
| 02 | Server-helper's routes: a map's package whole, and pieces of the shared one by name, read only, from the game's map folders alone | JUnit tests on a small package; a map built from what they give is the same as from the install | In 06 |
| 03 | dem-manager: the queue, the waiting while somebody plays, the store, the routes for the page; Source 2 Viewer in its image | Criteria 2 and 3 on the local stack | In 06 |
| 04 | The 3D view on the real map: loading, drawing, the floors, what is drawn over it (names, shots, smokes, fires, the bomb) in place | Criteria 1, 4, 7, 8 | In 06 |
| 05 | The suite's checks, a code review | Criterion 9 | In 06 |
| 06 | End to end on the local stack, with a CS2 server's files in Docker | Criteria 1 to 9 | Yes |
| 07 | Docs; the 33 maps copied; the release | The live site shows a map made there | No |

Second release: 08 the replay's aim, crouch and zoom; 09 the player's eyes, with smokes and flashes; 10 "Watch in CS2"; 11 checks, evaluation, release.

## Marco's checklist

- [ ] The look of the maps you know best, on the local stack, before the release.
- [ ] Bank with its roof (1) open: who is in the street stays bright, who is inside the bank under the roof is faint. Is that what you want, or should everybody below be faint?
- [ ] On the live site: Lake, its floors and Follow.
- [ ] After the next game night on a new Workshop map: its real map is there without anybody asking.

## Log

- 2026-12-24, Research. Started at Marco's word ("close 8 to 13 and start 18"). [IX-018](../research/IX-018-map-geometry.md): the game's collision shapes with baked colours first, then, at Marco's question about the quality, the game's own walls and textures. Three mock-ups, five maps, shown in Marco's Chrome.
- 2026-12-25, Plan. Approved by Marco ("plan approved, but keep the password for a later iteration").
- 2026-12-25, Marco, before going to sleep: work on all the points of both releases, push nothing ("I want to see how it works locally first. I will check as many maps as I can"), "remember to create maps with as much as possible good quality". So both releases' code is written together and evaluated together; nothing is committed.
- 2026-12-25, Code, tasks 01 to 05 and 08, 09 written. The builder reads the materials as the game's own shaders do (layers mixed by their heights, corrections of colour, relief, metal, light of the game's own pictures with its direction, painted vertices, marks laid over), keeps every texture as sharp as a player can see it up to 1.5 GB on the graphics card, and thins only what is denser than anybody can see. Task 10, "Watch in CS2", waits for a try in the game with Marco.
- 2026-12-25, Code review by three agents who had not written it, one for each part; 26 findings, all but two fixed, each with a test where one could tell. The worst: (1) "it is not known whether somebody plays" counted as nobody, so a map could be made during a game night: now two answers of nobody in a row, ten minutes of silence before a server counts as off, and a map being made stops when somebody joins. (2) A Workshop item is made by strangers, and a file in it with `..` in its name would have been written outside its folder: such an item is refused (none of the 95 packages on the development PC is). (3) Server-helper away for a minute marked every waiting map as failed for an hour: they wait for it. (4) A failed or interrupted load left up to 1.5 GB on the graphics card. (5) Materials of the engine's own package (`core`) were missing on Baggage, Ancient, Italy, Cache, Train and Nuke, some drawn white: server-helper gives them too, and every map was made again. (6) The same map gave files in another order each time. Not taken: an item that the game server lacks does not fall back on the game's own map of that name, which can be another map; and the live server's own robot (SourceTV) was checked instead: an empty live server answers 0 people.
- 2026-12-25, Code, second part. A map's large files come in parts of 4 MiB, which a browser keeps where it does not keep an answer of a hundred megabytes; the walls are shown as soon as the shape and its light are there, the pictures follow. A map without a radar (the Cobblestone of CS:GO) has a 3D view with its real walls. The edge of the part of the map shown is a clean line. Community maps that the game ships now (Debris, Eldorado, Poseidon) keep their textures in packages of their own: given and read too.
- 2026-12-25, All the maps. Every map that has a navigation mesh in the repository is made, 75 of them, on the development PC (`C:\Users\marco\ixigo-local\real-maps`, 8.6 GB), looked at one by one in pictures, and 58 of them in the page with one of our games. The 60 maps of our 542 CS2 games are all among them but de_chalice (15 games), which has no navigation mesh, so no 3D view at all, as before. ar_pool_day is made but has no 3D view either: two pool houses 8,192 units over each other, as before.
- 2026-12-25, The whole default suite: 822 passed, 16 skipped, none failed.
- 2026-12-25, Evaluation, round 1 ([report](../evaluations/IX-130-06-r1.md)): failed on criteria 3, 4, 7, 9 and 12; 1, 2, 5, 8, 10 and 11 passed (64 games on 59 maps, everybody within 0.2 units of where the demo puts them, the eyes' aim within 0.04 degrees, the victim within 4 degrees of the middle at 95 kills in 100). What was wrong, and what was done:
  - (3) The map of a demo that arrives was forgotten when the game's own map of that name was there already, when server-helper was away at that moment, and when dem-manager was restarted while it waited. It now waits for all of them, in a queue that outlives a restart (a small file beside the maps' folders). The suite's new check found one more: a map made twice in a row.
  - (4) Who is under the open floor was drawn as bright as who is on it, where the criterion says "whoever is on another floor drawn faintly". Now they are faint while the open floor's ground is over them. Who stands in plain sight beside it stays bright: the street beside Bank's roof, the garden round Lake's house. A floor's number pressed while following now holds that floor, also when it is the one that is open.
  - (7) The five largest maps took 5.0 to 6.0 seconds to show at the home network's speed. The shape's columns are now packed one by one and unpacked side by side (format 2), the light's pictures and the shaders begin at once, and nothing waits for the rest: 2.9 to 3.9 seconds on a first visit, 2.2 to 3.0 on the next. The maps already made were packed again, not made again; one made anew on the same system is the same to the byte (Windows and Linux pack a picture or two differently, with the same content).
  - (12) With the player's picture open, Fachwerk and Shelter fell to 44 to 58 frames a second. The map seen from above, 5 million triangles, is now drawn once and kept while the view of it stands still: 60 frames a second on both, also while the map is turned by hand, and a third of the graphics card's work.
  - (9) The suite did not notice a page without any walls, nor one that takes 17 seconds. It now does (both tried): the ground at everybody's feet and the picture's colours, five seconds for a map seen before, sixty frames a second, and a demo that arrives and has its map made without anybody asking.
- 2026-12-25, the whole default suite again on the fixed code: 825 passed, 18 skipped, none failed. Round 2 of the evaluation started.
- 2026-12-25, Marco, awake, looking at it on the local stack: tablets and phones stay told by the window's width alone ("it is ok like this"); "deploy what we currently have live, later we will do another deployment after the evaluator tells you the result"; "by default in 3D do not preselect any player": the 3D view opens on the main floor with nobody chosen, and the picture of what a player sees comes with the first click on a card.
- 2026-12-25, Release, at Marco's word and before round 2 of the evaluation had ended: PR #224, deployed by Jenkins #34 (full, 28 minutes, SUCCESS). The 75 maps copied into the mini PC's `real-maps` volume (every file of the same size as here). At Marco's yes the CS2 server's container was built again for server-helper's new routes, with nobody on it, back in 40 seconds. Checked on the live site in Chrome: Nuke with its real walls, nobody chosen at first, the picture of a player after a click on their card. The mini PC then made Nuke by itself from its own CS2 server's files, in 135 seconds, with the same numbers of vertices, materials and pictures as the one made here: its files have other dates there, so each copied map is made again when it is first asked for. First visits from the development PC: Lake 1.8 seconds, Mirage 2.2, Ancient Night 3.8, Nuke 5.5 (the first page of a browser just started).
- 2026-12-25, Evaluation, round 2 ([report](../evaluations/IX-130-06-r2.md)): failed on criteria 1, 4, 9, 10 and 11; 2, 3, 5, 7, 8 and 12 passed (28 maps shown in 1.9 to 3.8 seconds on a first visit, 60 frames a second everywhere, an arriving demo's map never forgotten in 80 stops of dem-manager). Three of the five came from round 1's own fixes. What was wrong, and what was done, all of it on the page:
  - (11, 10) What a player sees could stay another player's, or another moment's, while the replay was paused, and was drawn only 20 times a second while the map was turned, on every map: the long frames of loading marked the graphics card as slow for good. Now it is drawn whenever anything of it changes, and left out only while a game goes on, the map is turned and the card has been seen not to do both: 60 pictures a second on the usual maps, about 30 on Shelter, as often as the replay has the aim.
  - (1) With the window moved to a screen of another scale, the kept map lay in a corner at the wrong size until it was turned. It is now kept by the canvas's own pixels.
  - (4) Who is hidden under the open floor was bright where nobody can walk over them: Vertigo's Terrorist spawn, much of the old Lake. The page now looks at the open map from straight above, once for each floor (`real/Overhead.ts`): of the players with a ceiling over them none is bright any more (182 were on Vertigo).
  - (9) The suite did not notice walls cut for another floor than the one open, nor a picture of the map kept for good. It now looks at what is drawn: each floor's walls, the map turned and turned back, a screen of another scale, who is hidden on Vertigo, whose eyes and which moment while paused, and pictures a second while turning. Each was seen failing on the page as it was, or on one broken on purpose.
  - Found on the way: who changes sides in the freeze time is killed by the game and back at once, and their view stayed for the whole round where that happened.
- Known and left: an arriving demo's map is forgotten if dem-manager is stopped within the second in which it reads the demo's header (the next demo of the map, or its replay, has it made); on the old Lake one player at the head of the stairs has the view open at the wrong floor for half a second.
- 2026-12-25, the whole default suite on the page with round 2's fixes: 829 passed, 22 skipped, none failed.
- 2026-12-25, second release, round 2's fixes: PR #225, deployed by Jenkins #35 (quick, the UI alone, 3 minutes, away for some 10 seconds) and checked on the live site: nobody chosen at first, the hidden players on Vertigo faint, every card its own player's view, no errors. During the first release Marco had met errors 503 for a map at 11:00: the page was new, the maps not copied yet and the CS2 server's server-helper still the old one; since then all 75 answer. Round 3 of the evaluation started on the local stack.
- 2026-12-25, Evaluation, round 3 ([report](../evaluations/IX-130-06-r3.md)): failed on criteria 4, 9, 10, 11 and 12, on smaller things; 1, 2, 3, 5, 7 and 8 passed, and all of round 2's faults were gone but for a rest of criterion 4. Shown to Marco, as after every third round: "Fix and do another round, if that passes then we go live, otherwise we see what still needs to be foxed". What was wrong, and what was done, again on the page alone:
  - (10, 11) Who joins during a round has a card and is not in the game until the next one; their card showed what the player before them saw. The picture is now empty and says that they are not in the game at this moment.
  - (12) With the picture open, turning the map slowly fell to 45 to 57 frames a second on Shelter, Edin and Fachwerk: a slow hand does not move the map at every frame, and the page never got to judge the graphics card. It is judged for as long as the map is being turned, and the map is kept from its first frame on: 58.7 to 60 on Shelter, 60 on the usual maps with 60 pictures a second. On Shelter turned quickly the picture is drawn at every third frame after two seconds.
  - (4) Who is hidden under the open floor turned bright in a jump or on a box. The ceiling is now looked for over the ground they are on, not over their feet, and as with the floors what lasts less than half a second changes nothing.
  - (9) The suite passed a page with its walls 100 units too high, with every wall cut at the ankles, and with the floors pulled apart and the walls left where they were. It now asks the graphics card how high the map is drawn (`topAt` of the page's hook) and compares that with where the players stand, together and apart.
- 2026-12-25, the whole default suite on the page with round 3's fixes: 832 passed, 25 skipped, none failed. Round 4 of the evaluation started on the local stack.
- 2026-12-25, Evaluation, round 4 ([report](../evaluations/IX-130-06-r4.md)): failed on criterion 9 alone, the suite; 1 to 5, 7, 8 and 10 to 12 passed, and all that round 3 found wrong on the page is solved. Nothing deployed, as Marco said; waiting for his decision. What is open:
  - (9) The suite passes a page whose surfaces have no pictures (all white), one that draws every player as the faint shape seen through walls, one that draws who is on another floor as strongly as the others, and one without fences, leaves, painted marks, water and glass.
  - Outside the criteria, but a fault of the page: one or two long frames while the map is turned (200 ms, then 120 ms) make it take the graphics card for a slow one until it is loaded again, and the player's picture is then drawn 20 to 30 times a second while the map is turned, on any map.
  - For Marco to judge: on Shelter, Edin and Fachwerk the first two seconds of turning the map run at 55 to 56 frames a second, 58.8 to 59.7 after them, and the player's picture is drawn 20 to 31 times a second while the map is turned.
- 2026-12-25, Marco, after round 4: "release now then fix". The page goes live as it was evaluated; the gaps of the suite and the stutter come after it.
- 2026-12-25, third release, round 3's fixes: PR #226, deployed by Jenkins (quick, the UI alone, two minutes from the merge) and checked on the live site: who is not in the round yet has an empty picture that says so, the player who was bright on Bank's counters stays faint, Shelter turned slowly with the picture open keeps 60 frames a second, every card its own player's view, no errors.
- 2026-12-25, after it, what round 4 left open:
  - (9) The suite looks at more of what is drawn: the surfaces in the colours of their pictures; the broken edges of the holes in Mirage's walls, its bomb sites' red letters and Lake's moving water, at the places the made map's own file names; who is on the open floor in their full colour and who is elsewhere faint, on Vertigo. Each was seen failing on a page broken for it: round 4's four (no pictures, everybody as a faint shape, nobody faint, only what is solid), and five more (no marks, no water, water that stands still, no holes, every surface with another one's picture), beside a page without the map's light, one without a sky and one with nobody in what a player sees. Glass is looked at by no check.
  - The page took a graphics card for a slow one after one or two long frames, whatever had held it up. A long frame now counts as one that came a frame late, so it takes three of them within half a second. Held up for 140 ms now and then while turned, Mirage and Nuke fell from 61 pictures a second to 21 on the live version, and stay at 61 with this.
- 2026-12-25, the whole default suite with both: 834 passed, 27 skipped, none failed; the page's own tests: 477 passed. Not evaluated again; released at Marco's word ("go ahead").
- 2026-12-25, fourth release: PR #227, deployed by Jenkins (quick, two minutes from the merge) and checked on the live site: held up for 140 ms six times while the map was turned, Mirage and Nuke stay at 61 pictures a second; every card its own player's view, no errors.
