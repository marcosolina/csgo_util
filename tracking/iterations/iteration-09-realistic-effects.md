# Iteration 9: realistic smokes, fires and flashbang bursts

**Status:** Closed · **Live since:** 2026-12-18 (PR #211) · **Closed:** 2026-12-24 · **Started:** 2026-12-18 (plan approved under Marco's instruction of that night)

## Goal

The replay's smokes, fires and flashbang bursts look like the game's seen from above: a smoke rolls out along the floor, billows, looks like a volume and thins away at its end; a fire spreads, its flames move and spark, it leaves a scorch mark and a thin smoke; a flashbang goes off as a bright glare. Marco's wish of 2026-12-16 (IX-044, all the options he was offered), made the next iteration at his request of 2026-12-18.

## Scope

| ID | Type | Title |
|---|---|---|
| IX-074 | Spike | How to draw moving, shaded effects on the replay's 2D canvas within a phone's budget, and what the suite reads ([research](../research/IX-074-realistic-effects.md)) |
| IX-044 | Story | Smokes, fires and flashbang bursts that look like the game's |

The HE grenade's burst, the decoy and the bomb's explosion stay as they are.

## Decisions already taken by Marco

- **What the effects do** (2026-12-16, IX-044, every option he was offered): smokes that roll out from where they land along the floor over about 1.5 s, billow (slowly moving puffs, soft wavering edges), thin from the edges inward with wisps at the end, and are shaded as a volume (lighter centre, darker rims, a faint shadow); fires that spread from where the bottle broke over about a second, with moving flickering flame tongues and a few sparks, a dark scorch mark that stays a few seconds after, and a thin smoke rising from them; a flashbang burst that looks like the game's.
- **The order** (2026-12-18): this iteration right after iteration 8; the phone held sideways (IX-062) and the Stats tables kept as left (IX-073) after it.
- **How the night goes** (2026-12-18, before going to sleep): "If possible work on iteration 9 as well this night. Apply your suggestion when needed, push the changes and raise and merge the PR. Before turning off the screen just give live links to replay, rounds an time where i can see the result, then turn off the pc". So the plan below is approved under that instruction, the choices are Claude's recommendations, and the merge comes before Marco's checklist, which he runs on the live site from the links.

## Decisions

Claude's recommendations, applied under Marco's instruction above.

1. **How they are drawn** ([IX-074, option A](../research/IX-074-realistic-effects.md#options)): ready-made seamless noise textures (a few 128 by 128 tiles of fractal value noise, made once per page) moved with the replay's time and composed with each effect's floor picture in two scratch canvases (`destination-in` for puffs, flame tongues and wisps, a shifted dark or light texture with `source-atop` for the folds, a shifted copy filled dark for the shadow), then drawn onto the players canvas as one picture per effect, as today. No per-pixel JavaScript per frame, no `ctx.filter` (Safari lacks it), no WebGL.
2. **The replay's time moves them**, never the wall clock: the same tick draws the same pixels, a paused replay is still, and at a slower speed they move slower.
3. **One picture per smoke or fire**, padded evenly on every side so that it stays centred where it burst: its shadow, its sparks, its scorch mark and its thin smoke are inside it. What the suite reads of them today keeps holding.
4. **The floor picture at 4 units per pixel** (8 today), so puffs and flame tongues have detail on a PC screen; the shapes themselves (ADR-005's spread) do not change.
5. **Smokes:** grow over 1.5 s (1 s today) by walking distance, with a front made uneven by up to 15% of their reach; full until 18.5 s as today; then thin from the edges inward until their end (22 s, or `smokegrenade_expired`, or the round's end): a cell goes when its depth from the shape's edge, plus a slowly varying noise that leaves wisps, falls below a rising threshold, the heart last, while the whole thins to 55% and fades out over the last second. Shaded: lighter where deeper inside the shape, darker towards its rim, darker folds on one side of the puffs; a shadow of about 40% black offset by 14 units towards the bottom right of the screen. An HE still opens its hole (ADR-005).
6. **Fires:** grow over 1 s as today, with an uneven front; flame tongues from a high-contrast texture moving quickly (about 100 units a second) and a second one across it; a flicker of brightness; 5 sparks at a time per fire, each living 0.35 to 0.7 s, starting on a burning cell and flying outwards up to 36 units, light yellow; a thin grey smoke (30% opaque) drifting over the flames; a scorch mark of the fire's whole shape, dark brown and grainy, coming in under the flames over the first second and fading over 4 s after the fire ends, cut at the round's end. The scorch is part of the moment: `grenadeMoment.ts` gains the fires ended within 4 s of the tick, in the same round.
7. **The flashbang's burst:** a white to pale blue glare (a radial gradient of 200 units that blooms quickly), a small hot core, and eight rays (four long to 260 units, four short) at an angle of the grenade's own, all fading out over the burst's time as today (at least 24 ticks, or 400 ms of real time at the speed played); no ring (the game has none). The blinded players' halos stay.
8. **One place to tune by eye:** `canvas/effects/effectLook.ts` holds the look (textures, speeds, colours, the shadow, the sparks, the scorch, the flash); `floor/floorConstants.ts` keeps the timings it has (the smoke's growth changes to 1.5 s).
9. **The cost, measured first** (task 01; its result sharpened criterion 8): the share of animation frames over 20 ms while playing, on the PC with the CPU slowed 4 and 6 times (Chrome's DevTools throttling as a stand-in for a phone), at the busiest moment of the named games (the Mirage game's round 4, 3 smokes and a fire) and with 10 effects at once (its smokes copied in the replay's answer); today's page against the new one. Budget: at 4 times slower, no more than 5 points above today's share at the same moment. If it does not fit, the textures' passes are cut before anything else.
10. **The suite** reads the players canvas's pixels (`getImageData`; nothing on it comes from another origin) at moments the replay names: the smoke's area while it grows and once full, its inside at two moments, its heart against its rim, the shadow's side, its area as it thins; the fire's pixels a tenth of a second apart, its sparks, the scorch after its end; the flash's glare and rays and their end. The disc test (`broken-inputs.ui.spec.ts`) counts fires that ended within the scorch's 4 s.
11. **Smokes as puffs** (Marco, 2026-12-18, after task 06's round 1 found the smokes dark and see-through, with no wisps; his reference: cs2.cam's 2D smokes, and he liked the result in his Chrome): a smoke is a cluster of round puffs laid over its floor shape (about one every 32 units, larger deep inside, each small enough to end at the shape's drawn edge, so walls still stop it), lit from the top left, solid and light, with a shadow seen only around it; they swell and sway with the replay's time; the growth reaches them along the uneven front; the thinning shrinks them away at an even pace by their depth plus a ridged noise, so separate puffs and strands are left; an HE going off inside blows them away and they grow back as its hole closes. Decisions 1 and 5's textures, folds and darker rim are replaced for smokes (`canvas/effects/smokePuffs.ts`); fires keep the textures. ADR-008 amended.

## Acceptance criteria

**Smokes:**

1. A smoke rolls out from where it burst along the floor over about 1.5 s, its front uneven: 0.3 s after its burst it covers less than half of its full area, by 1.6 s all of it; it covers no floor beyond its shape (ADR-005's rules unchanged).
2. While it is up its inside moves: two moments half a second apart differ inside it; the same moment drawn twice is identical; a paused replay is still.
3. It looks like a volume: lighter at its heart than at its rim, with darker folds; a faint shadow beside it towards the bottom right of the screen.
4. At its end it thins from the edges inward, its heart last, leaving uneven wisps; nothing is left once it has ended. An HE going off in it still opens a hole.

**Fires:**

5. A molotov's or an incendiary's fire spreads from where the bottle broke over about a second; its flames move and flicker (two moments a tenth of a second apart differ), with a few bright sparks in and around it and a thin grey smoke over it.
6. A dark scorch mark lies under the flames and stays about 4 s after the fire ends, fading; never past the round's end.

**Flashbangs:**

7. A flashbang goes off as a bright white glare with a hot core and short rays, gone within the burst's time as today; a blinded player's halo is unchanged.

**All:**

8. Without a navigation mesh the same looks over the disc. Only the replay's time moves them. At the busiest moment of the named games, with the CPU slowed 4 times, the share of frames over 20 ms is no more than 5 points above today's, and a frame's own work (its animation frame callbacks) takes no more than 16.7 ms at the median (changed by task 01: the share alone saturates under the slowdown for today's page too). Changed by Marco on 2026-12-18, after round 1 measured the share on the built page at 11 to 30 points above today's: the share is measured and reported, not bounded; his iPhone check decides.
9. Every check above that a test can read is in the suite and was seen failing once; the whole default suite passes; the layout tests still pass at 1920 by 1080 and 390 by 844.

## Tasks

In pick-up order. Each has a `Done when` list the evaluator grades; the last column says whether the evaluator runs on it.

| # | Task | Evaluator |
|---|---|---|
| 01 | The noise textures and the cost, measured first | No: the measurement is the check |
| 02 | Smokes | Checked with 06 |
| 03 | Fires and their scorch marks | Checked with 06 |
| 04 | The flashbang's burst | Checked with 06 |
| 05 | The suite's checks | Checked with 06 |
| 06 | End to end: the three effects on the local stack, PC and phone | Yes: a fresh evaluator in Playwright, breaking the page where its checks allow |
| 07 | Docs | No |
| 08 | Code review; the merge; Marco's checklist on the live site | No |

### 01 · The noise textures and the cost, measured first

`canvas/effects/noise.ts`: seamless fractal value noise tiles, made once (Jest: the tile wraps at its edges, the same seed gives the same tile, values from 0 to 1). A first version of the smoke's composition (task 02's) wired in, then the measurement of decision 9 by a throwaway Playwright script against the React dev server (port 3000, through the local stack's UI host), the old page against the new.

**Done when:**
- The tiles' Jest tests pass.
- The shares of frames over 20 ms at 4 and 6 times slower, at the Mirage game's round 4 and with 10 effects, today's page and the new one, are written here; the new one is within decision 9's budget, or the plan is changed here before task 02 goes on.

**Done (2026-12-18).** `canvas/effects/noise.ts` (seamless fractal value noise tiles and a plane noise; 4 Jest tests: values from 0 to 1, the same for the same seed, no seam at the tile's edges, smooth). Measured with a throwaway Playwright script on the React dev server (both pages in development mode, the same server, today's drawing files put back from git for the old page): the Mirage game (2024-08-05) played at 1x for 8 s from round 4 at 28 s (3 smokes and a fire up, 5 effects within the next 10 s), then with those effects copied twice more 300 units apart in the replay's answer (15). Each animation frame's callbacks timed in the page; "over 20" is the share of gaps between frames over 20 ms.

| CPU | Effects | Today: work median / p95 (ms), frames, over 20 | New: work median / p95 (ms), frames, over 20 |
|---|---|---|---|
| 1x | 5 | 0.4 / 1.3, 474, 1.5% | 1.1 / 2.8, 472, 1.9% |
| 4x slower | 5 | 4.4 / 17.6, 45, 95.5% | 15.0 / 35.5, 48, 95.7% |
| 6x slower | 5 | 7.3 / 36.2, 25, 100% | 29.0 / 66.7, 22, 100% |
| 1x | 15 | 0.4 / 1.9, 480, 0.2% | 1.3 / 5.0, 480, 0.2% |
| 4x slower | 15 | 5.1 / 36.9, 40, 94.9% | 37.8 / 74.2, 35, 97.1% |

Within decision 9's budget (the share 0.2, 0 and 2.2 points above today's), but under the slowdown the headless browser draws about 6 frames a second for today's page as well, so the share says little; the frame's own work does, and criterion 8 now bounds it too (16.7 ms at the median, slowed 4 times, at the busiest moment of the named games: 15.0 ms). The first version composed every effect on every frame (3.5 ms at 1x with 5 effects, 8.4 ms with 15, 23.2 ms slowed 4 times); the one measured above bakes the smoke's shadow, the fire's scorch and its grey into the picture when it is painted, draws the puffs' lit and shaded sides from one texture, and composes a smoke again 10 times and a fire 20 times a second of the replay's time, drawing the last composition on the frames between (decision 1 holds: still one picture per effect). Slowed down, few frames are drawn, so each composes again: the cost there is the composition's. The phone's real cost is Marco's iPhone check (open point of IX-074).

### 02 · Smokes

`canvas/effects/` (the smoke's composition, the shape's depth from its edge and the uneven front, worked out once per shape), `canvas/drawEffects.ts` (pictures at 4 units per pixel, padded, composed per frame), `floor/floorConstants.ts` (1.5 s growth). Jest: the depth from the edge on a few shapes, the front's order, the thinning threshold over time, the growth's share at 0.3 s and 1.6 s.

**Done when:**
- UI Jest, `tsc` and ESLint pass.
- On the local stack, a smoke of the long Inferno shows criteria 1 to 4 on the PC and the phone, over the mesh and as a disc; an HE's hole still opens.
- The suite's existing grenade, broken-inputs and layout tests pass.

**Done (2026-12-18).** `canvas/effects/` (`effectLook.ts`, the look in one place; `effectTiming.ts`, a smoke's growth, thinning and opacity over its life; `shapeFeatures.ts`, each cell's depth from the shape's edge, the uneven front and the wisps, worked out once per shape; `textures.ts`, the noise tiles as textures moved with the replay's time), `canvas/drawEffects.ts` (one picture per smoke or fire at 4 units a pixel, padded, its shadow baked in when painted, composed again 10 times a second of replay time, an HE's hole cut in it), `floor/floorConstants.ts` (1.5 s growth, the last second's fade), `floor/spread.ts` (its comment; `cellsWithin` gone). Jest: the UI's 194 tests pass (the effects' timing, the shapes' features, the noise), `tsc` and ESLint clean. On the local stack (`main.98842754.js`), the long Inferno's smokes cropped on the PC and the phone at 0.3, 0.8, 1.6, 6 s and in their last 3 s, over the mesh and with the mesh refused (discs): they roll out, billow, are lit from the top left with their shadow to the bottom right, and thin from the edges to nothing; the Mirage game's HE opens its hole. The suite's grenade, broken-inputs and layout tests pass in the whole default run (task 05).

**Redrawn for round 2 (2026-12-18, decision 11).** `canvas/effects/smokePuffs.ts` (the puffs laid once per shape, one per block of 4 by 4 cells about its deepest cell, larger inside, never past the drawn edge; each at a moment from the replay's time alone: grown along the front, swelling and swaying, shrunk by the thinning at an even pace by its depth plus a ridged noise, blown away by an HE; 6 Jest tests), `canvas/drawEffects.ts` (a smoke composed from its puffs' sprites, lit from the top left, over their shadow as one layer; the smoke's textures, its painted floor, its shadow picture and the hole cutting gone), `effectLook.ts` (the puffs' numbers), `shapeFeatures.ts` (the wisps a ridged noise), `textures.ts` (only the fire's textures left). Looked at on the PC and the phone on the long Inferno and the Mirage game (rolling out, full, thinning at 25 to 90%, an HE blowing it away and the puffs growing back), then by Marco in his Chrome on the local build: "I like it". UI Jest 180 (replay), `tsc` and ESLint clean. For round 3: the thinning by the depth's share (`thinDepth`) and stronger wisps (`wispCells` 10), the puffs reaching the edge at rest, no speck (`puffLeast`); a Chalice disc's thinning looked at (arms and separate puffs from half way). For round 4: the puffs shrinking as it thins (`thinShrink` 0.5), looked at on Chalice and the long Inferno (separate puffs from half way, smaller and fading).

### 03 · Fires and their scorch marks

`canvas/effects/` (the fire's composition, the sparks, the scorch), `playback/grenadeMoment.ts` (the fires ended within 4 s, in the same round, Jest), `canvas/drawEffects.ts`.

**Done when:**
- UI Jest, `tsc` and ESLint pass.
- On the local stack, a molotov and an incendiary of the long Inferno show criteria 5 and 6 on the PC and the phone; the scorch is gone 4 s after the fire's end and at the round's end.

**Done (2026-12-18).** `canvas/drawEffects.ts` (the flames cut by two textures moving across each other, hot spots and a flicker, the grey haze drifting up, five sparks at a time added in `lighter`, the scorch under the flames coming in over the first second and fading over 4 s after the end, covering only what burned), `playback/grenadeMoment.ts` (`scorches`: the fires ended within `FIRE_TIMING.scorchSeconds`, never past their round's end; Jest). On the local stack the long Inferno's molotov and incendiary cropped at 0.5, 2, 3, 3.1 s and 1 and 3 s after their end, on the PC and the phone, over the mesh and as discs: flames that move, sparks, the haze, the scorch dark after the end; the suite's test sees it gone 4.2 s after.

### 04 · The flashbang's burst

`canvas/drawGrenades.ts` (the glare, the core, the rays; the ring gone), the look in `effectLook.ts`.

**Done when:**
- UI Jest, `tsc` and ESLint pass.
- On the local stack, a flash of the long Inferno shows criterion 7 on the PC and the phone; the blinded halo test passes.

**Done (2026-12-18).** `canvas/drawGrenades.ts` (`drawFlash`: a radial glare of 200 units blooming over the first third of the burst, eight rays as gradient triangles, four long and four short, at an angle of the grenade's own, a hot core; the white ring gone), the look in `FLASH_LOOK`. On the local stack the long Inferno's flash cropped 2, 8 and 16 ticks after it went off, on the PC and the phone; the blinded halo test passes in the whole default run.

### 05 · The suite's checks

`tools/automated-tests`: `tests/ui/replay/effects.ui.spec.ts` (decision 10, at moments the replay names, on the PC and the phone), a pixel reader for the players canvas in `lib/probe/`, the disc test's scorch; README's table of checks.

**Done when:**
- The new tests pass on the PC and the phone, three times in a row.
- Each was seen failing with the page broken (its bundle rewritten), not its expectation: a smoke that does not grow, a still inside, no shading, no shadow, no thinning, flames that do not move, no sparks, no scorch or one that stays, a flash without rays or one that stays.
- The whole default suite passes; the suite's typecheck and lint pass.

**Done (2026-12-18).** `tests/ui/replay/effects.ui.spec.ts` (six tests, on the PC and the phone: a smoke rolls out, its puffs move, the same moment is drawn the same; its heart lighter than its top left rim, its shadow to the bottom right; it thins from its edges, its heart last, and is gone at its end; an HE opens a hole in it that closes again; a fire's flames move, its sparks, its scorch dark after it and gone 4 s later; a flashbang's glare, its eight rays, four long, no ring, gone after its burst), `lib/probe/` (with `window.__probe.pixels`, a smoke's or fire's own picture as a 24 by 24 grid: each cell's opacity, brightness and near white pixels; the flash's rays), `broken-inputs.ui.spec.ts` (the disc test counts the fires ended within the scorch's 4 s), the README's table. Three of its numbers were measured on the built page before being set, since the first run there failed on them: the puffs' and the flames' movement as the change of opacity and brightness where they lie (0.024 in half a second for a smoke, exactly 0 with still puffs; 0.035 in a tenth of a second for a fire, 0.004 with still flames), and the sparks as near white pixels (a young spark added onto the flames, at a brightness of 245 or more, which no flame reaches: 6 of 8 moments, none without sparks); and a smoke's inside counted from an opacity of 0.25, not 0.5 (the puffs thin it under half in places, so without the shadow under it the heart vanished). The spec passed three times in a row on both projects (36 of 36). Each check seen failing with the page broken through a rewritten bundle (`main.98842754.js`, find strings found once each), on both projects, by the check it should: a smoke full at once (rolls out), still puffs (puffs moved), its heart the rim's colour (heart lighter), no shadow (its shadow), no thinning (thins), flames without tongues, lick or flicker (flames moved), no sparks (sparks), a transparent scorch (its scorch mark), one that stays a minute (no scorch 4 s after), a flash without rays (eight rays), rays of one length (four long), a flash that stays ten times longer (gone after its burst), a glare a fifth as large (40% of its 200 units), an HE without a hole (a hole), the puffs moved by the wall clock (puffs moved). The whole default suite: 354 passed in 5.3 minutes; typecheck and lint clean.

**For round 2 (2026-12-18).** Round 1's gaps closed and the smoke's checks made for the puffs (decision 11), each number measured on the built page (`main.68deb07e.js`) against the breakage it stands for: a smoke covers most of its floor by 0.8 s (0.99 of it; 0.59 rolled out over 3 s) and all of it by 1.6 s (0.96 of it at least); a new test, a smoke is solid and light with folds (its heart's opacity, times the opacity it is drawn at, 0.97 against 0.85 at least; its brightness 223 against 200; the spread of its brightness 10 against 3); 85% into its thinning what is left is ragged (2.7 with the wisps, 1.9 without them; at least 2.3); a fire covers less than half its floor 0.1 s after it broke (0.09) and nine tenths by 1.1 s (all of it); a thin grey smoke over it at every moment (370 to 541 grey pixels; none with its opacity 0); a flashbang's hot core, opaque and at least 20 units across (29). The probe counts grey pixels in a picture and records a disc's opacity. The 25 breakages (round 1's 15 made again for the puffs, and 10 for the new checks: a smoke rolling out over 3 s, a fire at full size at once, no grey smoke, no hot core, no wisps, a smoke drawn at half opacity, a dark smoke, flat puffs, a hole that never closes) each fail the check that names it, on both projects. The spec three times in a row: 42 of 42; the whole default suite: 356 passed in 5.4 minutes; typecheck and lint clean.

**For round 3 (2026-12-18).** Round 2's three gaps and its disc finding, each check's number measured on the built page (`main.181ccb78.js`, then the breakage it stands for through the proxy): the thinning test runs on the long Inferno and on a Chalice disc; three quarters through, the rim is gone (none of it left, 0.27 with a thinning by its noise alone; at most 0.1) and most of the heart is left (0.74 to 0.87; at least 0.5); near its end what is left breaks into separate pieces at 70, 80 or 90% (2; one blob without the wisps); the folds as the brightness's step from a cell to the next in the heart (7.4; 4.1 with unlit puffs; at least 5.5); a new test, a smoke stays on its floor: no cell of it at an opacity over 0.3 over a part of the map that is dark (the radar shows nothing there, beyond the walls; none; 4 to 7 with the puffs at their size whatever their room). The 27 breakages (round 2's 25 and these: unlit puffs, puffs past the walls, the thinning by its noise alone) each fail the check that names them, on both projects (one run also met a Windows socket error through the proxy, `ERR_NO_BUFFER_SPACE`, not the page). The spec three times in a row: 54 of 54; the whole default suite: 360 passed in 5.4 minutes; typecheck and lint clean.

**For round 4 (2026-12-18).** On the built page `main.87ad33b3.js`, each number measured against its breakage: a smoke's shadow is faint (the mean opacity of the dark cells beside it 0.19; 0.51 drawn at 0.9; at most 0.35); a scorch fades (its opacity 0.28 a second after the fire, 0.09 three seconds after; 0.37 and 0.37 when it does not fade; at most 0.6 times); the wisps counted as separate pieces at 70, 75, 80, 85, 90 and 95% of the thinning (13 and 11 in all on Chalice and the Inferno; 7 and 9 with the puffs not shrinking, 6 and 7 without the wisps; at least 10); three quarters through, much of the heart is left (0.48 to 0.61, the puffs shrinking; at least 0.3) and the rim is gone (none; 0.11 and 0.23 with a thinning by its noise alone; under 0.05); 60% through, the smoke covers 0.38 to 0.51 of what it did (under 0.7). The 30 breakages (round 3's 27, a heavy shadow, a scorch that does not fade, the puffs not shrinking) each fail the check that names them on both projects. The spec three times in a row: 54 of 54; the whole default suite: 360 passed in 5.3 minutes; typecheck and lint clean.

### 06 · End to end

A fresh evaluator with this file's acceptance criteria and tasks 01 to 05's lists, on the local stack, in Playwright on the PC and as a phone.

**Done when:**
- Every acceptance criterion is checked by the evaluator's own scripts and holds.
- Breakages of its choosing in the page are each caught by the suite's test that should catch them.
- The whole default suite passes twice in a row.

**Round 1 (2026-12-18, [report](../evaluations/IX-044-06-r1.md)): fail.** The page held criteria 1, 2, 3, 5, 6 and 7 by the evaluator's own measures (on the mesh and as discs, PC and phone), and the suite passed twice (354 tests each, after a restart of the PC in the night stopped the round). Three criteria failed: 8, the share of frames over 20 ms with the CPU slowed 4 times was 40% to 59% on the built page against 29% for today's (the work per frame, 5.8 to 7.7 ms at the median, held; task 01 had measured on the development server, where both pages saturated); 9, six of 14 breakages changed the drawing and passed the suite (a smoke rolling out over 3 s, a fire at full size at once, no grey smoke over a fire, no hot core in a flash, no folds, an even front); 4, what was left of a thinning smoke was one shrinking blob, no wisps. Outside the contract: the smokes much darker and more see-through than today's (mean opacity 0.57 against 0.87), the shadow showing through the puffs, so a heart could be darker than its rim at a moment.

**Fixed for round 2,** with Marco's choices of the morning: the cost's bound relaxed (criterion 8); the smokes redrawn as puffs after his reference (decision 11), checked by him in his Chrome on the local build ("I like it"); the suite's gaps closed (see task 05's round 2 paragraph).

**Round 2 (2026-12-18, [report](../evaluations/IX-044-06-r2.md)): fail.** The smokes are now solid and light (heart opacity 0.97, brightness 217 to 230), criteria 1, 2, 3, 5, 6 and 7 hold on the PC and the phone, over the mesh and as discs; 16 of 20 breakages caught by the check that names them, among them four of round 1's six; the cost reported (9 to 27 points above today's share, a frame's work 5.9 to 8.2 ms at the median, within its bound); the suite passed twice, 356 tests each. Still failing: criterion 4 on the discs (the four Chalice smokes thinned into one round piece, the Inferno smoke the suite reads happening to split), so criterion 8's first sentence too; and three breakages through (puffs unlit but their rim shades kept, puffs at their size past the walls, the thinning by its noise alone). Outside the contract: the smokes a fifth smaller than their floor (15 to 20 units short of the walls), a few specks around a disc, the suite's wisp check close to its threshold, ADR-008's amendment claiming the puffs cost less (they cost about the same), one defuse test failing once.

**Fixed for round 3,** with Claude's recommendations: the thinning orders the puffs by their depth as a share of the shape's deepest (0 to 10) plus the wisps' ridged noise (up to 10), so a wide disc and a narrow corridor thin alike; a puff is sized to reach the drawn edge at rest (it fell short by the sway and the swell), and one left less than 40% of its size is left out (a disc has no margin, so its rim's puffs were specks); the suite's checks for these (task 05's round 3 paragraph); ADR-008's amendment corrected.

**Round 3 (2026-12-18, [report](../evaluations/IX-044-06-r3.md)): fail,** on small points: criteria 1, 2, 3, 5, 6, 7 and 8 hold on the PC and the phone, over the mesh and as discs (3 of 4 discs and 20 of 21 mesh smokes leave wisps); 24 of 27 breakages caught by the check that names them, round 2's three among them; the suite passed twice, 360 tests each. Still failing: 2 of 25 quiet smokes end as one round piece (Chalice 18491, Inferno 571249), and two breakages not caught by their own check (a scorch at full opacity until it goes at 4 s; a shadow at 0.9, caught only by the floor test). Outside the contract: the thinning checks at their thresholds (2 pieces where 2 are asked; 0.673 against 0.7), a frame's work slowed 6 times at 23 to 25 ms (round 2: 14.3), the smokes now covering 85 to 90% of today's area.

**Fixed for round 4,** at Marco's choice ("Fix + round 4"): every puff grows smaller as the smoke thins, by half at its end (`thinShrink`), so what is left comes apart (measured with round 3's own script on the 44 quiet smokes of four games: no smoke left as one piece, against 12 by the same measure before, and 4 to 11 with a random term per puff instead, which was tried and dropped); a check that the scorch fades and one that the shadow is faint; the thinning checks with margin (task 05's round 4 paragraph).

**Round 4 (2026-12-18, [report](../evaluations/IX-044-06-r4.md)): pass.** Every criterion holds by the evaluator's own scripts on the PC and the phone, over the mesh and as discs: no quiet smoke of the four games ends as one round piece (44 on the PC, 19 on the phone; round 3's two blobs now split into 2 or 3 pieces); the shadow's dark pixels at 0.26 to 0.28 mean opacity; the scorch fading from 0.35 to 0.11 over 3 s and gone at 4 s; the HE's hole open from 0.1 to 1.5 s and closed by 3.2 s. 36 of 38 breakages fail the check that names them on both projects, round 3's two escapes among them (a heavy shadow, a scorch that does not fade); the whole default suite passed twice, 360 tests each; UI Jest 188 (replay and dem-manager). The cost reported: with the CPU slowed 4 times, 8.5 to 19.6 points more frames over 20 ms than today's page, a frame's work 4.9 to 6.3 ms at the median; slowed 6 times, 14.4 to 18.4 ms (round 3: 23 to 25). Outside the contract, put to the backlog as IX-076: the faint shadow check catches a shadow from about 0.6 only (0.5 passes it, caught by the floor test alone); the suite's wisp check on the Inferno smoke it reads sits at its threshold (10 against at least 10; the page draws the same pixels for the same tick, so it does not flicker); specks put back around the Chalice discs pass the spec. The Dogtown smoke cut at the canvas's bottom edge comes from the map's fit, as today's page.

### 07 · Docs

ADR-008 (the drawing of decision 1), `CLAUDE.md` (the replay viewer's paragraph), `tools/automated-tests/README.md`, `docs/roadmap.md`, the backlog and the board.

**Done when:** the files say what the page now does; no spaced dash and no en or em dash in them.

### 08 · Code review; the merge; Marco's checklist on the live site

A fresh agent reviews the change, reading only; its findings fixed or put to the backlog; then the pull request into `main` and its merge (Marco's instruction of 2026-12-18), Jenkins's deploy, a look on the live site, and links for Marco's checklist.

**Review findings (2026-12-18, an agent that only read the code and ran the UI's `tsc`, ESLint and Jest and the suite's gates on a scratch copy, all clean; started early, while iteration 8's evaluator ran) and what becomes of them:**

| # | Finding | What becomes of it |
|---|---|---|
| 1 | The suite had no check of the sparks, nor of an HE's hole in a smoke, though criterion 9 asks for every check a test can read | Fixed: a sparks check (bright faint cells beside the flames over a second and a half) and an HE hole check (the Mirage game's HE inside a smoke: open half a second after, closed again) |
| 2 | The heart against rim check passed with the shading removed: the shadow darkens the bottom right rim whatever the cloud's colours | Fixed: the rim compared is the top left one, where the shadow never reaches |
| 3 | The noise tiles were made, and a shape's features and colours worked out, inside the first frame that drew it, and again whenever a picture was let go and needed again | Fixed: each shape's look is kept for the whole replay and worked out ahead with the shapes, while the page is idle, the tiles on the first of them |
| 4 | A fire put out early left a scorch the size of a fully spread fire | Fixed: the scorch covers what burned |
| 5 | The puffs' lit side lightened the shadow in patches | Fixed: the shadow joins under the cloud after the lighting |
| 6 | The thinning removed the last cells at 91% of its time, so the heart vanished at 59% opacity instead of fading over the last second | Fixed: the thinning runs to the end and the opacity fades over the last second (`SMOKE_TIMING.lastSeconds`) |
| 7 | The new spec: exact equality of floats, a picture matched by its middle within 120 units, "flames moved" measured over the whole picture, smokes with an HE in them not excluded | Fixed: a tolerance of 0.002, the picture over the burst point, the change measured where it burns, smokes with an HE within 300 units left out |
| 8 | Canvases let go were not given back at once (Safari frees them late) | Fixed: their size set to 0 when let go |
| 9 | A spark could fly out of its picture (9 pixels of border without a mesh, 14 of flight) | Fixed: 12 pixels of padding, a flight of 36 units (9 pixels) |
| 10 | The probe's pixel grid added 12 lint warnings | Fixed: a reasoned disable comment, as the probe does elsewhere |
| 11 | Dead code and stale text: `cellsWithin` used only by tests, `maxDepth` unused, the paint's rule repeated instead of `isShown`, the white rings' comment, `layers` for the pictures, the scorch's seconds among the looks, a fire passing the smoke's wisps, three numbers of the plan unlike the code | Fixed: `cellsWithin` and `maxDepth` gone, `isShown` used, the comments and names, `FIRE_TIMING.scorchSeconds`, no wisps for a fire, the plan's numbers corrected |
| 12 | The suite's README and `CLAUDE.md` not yet updated | Done in task 07 |

**Released (2026-12-18).** Pull request #211 (commit 98c18872) merged at 13:12 with the bypass, after round 4 passed and under Marco's choice of round 3; Jenkins #20 deployed `a19a3d4f` (SUCCESS in 27 minutes). Checked on the live site: the page serves `main.87ad33b3.js`, the build the evaluator passed, and the Mirage 2024 replay's round 9 shows the puff smoke and the HE going off inside it. Links for Marco's checklist: Mirage 2024 (`auto-20240805-1910-de_mirage-Counter-Strike_2.dem`) round 1 at 29 s (a smoke), 49 s (it thins), 32 s (a fire), round 2 at 51 s (a flashbang), round 9 at 30 s (an HE in a smoke); Inferno 2025-11-03 round 2 at 23 s and 44 s, round 3 at 70 s, round 1 at 22 s; Dogtown 2025-05-12 round 10 at 25 s and 45 s, round 11 at 24 s, round 4 at 20 s.

## Test checklist (Marco)

On the live site, from the links Claude leaves, in Chrome on the PC and on the iPhone:

1. A smoke: it rolls out, billows, looks round and solid with a shadow, and thins away with wisps at its end.
2. A fire: flames that move with sparks, a thin smoke, a scorch mark that stays a few seconds after.
3. A flashbang: a bright glare with rays, gone at once.
4. On the iPhone, the replay plays as smoothly as before during those moments.

## Retrospective

Written on 2026-12-18, at the release.

- **What went well.** Measuring the cost first (task 01) and keeping the drawing deterministic per tick made every look checkable: the suite reads a smoke's or a fire's own picture, and 30 breakages each failed the check that names them. Marco's reference (cs2.cam's 2D smokes) settled the smokes' look in one step once it came, and he liked the result in his Chrome before the evaluator saw it.
- **What did not.** Four rounds of task 06 where three are the rule: round 1 found the smokes dark and see-through and the cost measured on the development server instead of the built page, rounds 2 and 3 found wisps that a disc did not leave and checks at their thresholds. A look's measure should be taken on the built page and across every kind of shape (mesh and disc) before the first evaluation, with its threshold set by the breakage that should fail it, not by the page that passes.
- **Carried forward.** Marco's checklist and the iPhone's smoothness, after the release; the three notes of round 4 outside its contract (IX-076); the cost with the CPU slowed 6 times (14 to 18 ms a frame at the median), which the iPhone check decides.

## Research

- [IX-074](../research/IX-074-realistic-effects.md): today's drawing; at most 4 smokes and fires at once in the named games; noise textures composed per effect into one picture, moved by the replay's time; what the suite reads.

## Phase log

- 2026-12-18, Research. Started at Marco's request before he went to sleep ("If possible work on iteration 9 as well this night. Apply your suggestion when needed"), while iteration 8's evaluator ran its round 7. IX-074 written from the code, the suite's checks and the named games' replays.
- 2026-12-18, Plan. Written with Claude's recommendations, approved under Marco's instruction (above).
- 2026-12-18, Code. Task 01 done (see it): the new drawing composes each effect a few times a second of the replay's time; at the busiest moment of the named games a frame's own work goes from 0.4 to 1.1 ms at full speed and from 4.4 to 15.0 ms slowed 4 times; criterion 8 bounds the latter.
- 2026-12-18, Code. Task 08's code review run early, reading only, while iteration 8's evaluator had the local stack: 12 findings, all fixed (see task 08).
- 2026-12-18, Code. Iteration 8 merged (PR #210); the local stack's UI rebuilt with this iteration's code. Tasks 02 to 05 done (see each): the spec's movement and spark measures set from the built page after its first run there failed on them, each check seen failing with the page broken; the whole default suite: 354 passed in 5.3 minutes. Task 07's docs written (`CLAUDE.md`, the suite's README). Evaluate: task 06 round 1 started.
- 2026-12-18, Evaluate. The PC restarted in the night and stopped round 1 before its report; restarted at 09:01 with the local stack, it resumed. Iteration 8's deploy checked meanwhile (Jenkins #19, SUCCESS).
- 2026-12-18, Evaluate. Task 06 round 1: fail (the cost slowed down on the built page, six breakages through the suite, no wisps; the smokes dark and see-through). Marco chose to relax the cost's bound and solid, light smokes with wisps, then showed a reference (cs2.cam's 2D smokes): the smokes redrawn as puffs (decision 11), which he liked in his Chrome. The suite's gaps closed (task 05); the whole default suite: 356 passed. Round 2 started.
- 2026-12-18, Evaluate. Task 06 round 2: fail (no wisps on the discs; three breakages through: unlit puffs, puffs past the walls, the thinning by its noise alone; the smokes short of their walls, specks). Fixed for round 3 with Claude's recommendations (see task 06): the thinning by the depth's share, stronger wisps, the puffs reaching the edge, no speck; the suite's checks for each; the whole default suite: 360 passed. Round 3 started.
- 2026-12-18, Evaluate. Task 06 round 3: fail on small points (2 of 25 smokes left as one piece; no check for the scorch fading or the shadow's strength; thinning checks at their thresholds). Marco chose to fix and run a fourth round: the puffs shrink as the smoke thins, the checks added and given margin (see task 05); the whole default suite: 360 passed. Round 4 started.
- 2026-12-18, Evaluate. Task 06 round 4: pass (every criterion held; 36 of 38 breakages caught by their own check; the suite passed twice, 360 tests each; three notes outside the contract put to the backlog as IX-076). Release: the commit, the pull request and its merge, under Marco's choice of round 3 ("Fix + round 4", the release after it).
- 2026-12-18, Release. Pull request #211 merged (commit 98c18872, merge a19a3d4f); Jenkins #20 deployed it in 27 minutes; checked on the live site. Review: the retrospective written; Marco's checklist left for after the release.
- 2026-12-24, Test and Review. Marco: "close 8 to 13". IX-044 accepted, with IX-074. Iteration 9 closed.
