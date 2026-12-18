# Iteration 9: realistic smokes, fires and flashbang bursts

**Status:** Code · **Started:** 2026-12-18 (plan approved under Marco's instruction of that night)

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

8. Without a navigation mesh the same looks over the disc. Only the replay's time moves them. At the busiest moment of the named games, with the CPU slowed 4 times, the share of frames over 20 ms is no more than 5 points above today's, and a frame's own work (its animation frame callbacks) takes no more than 16.7 ms at the median (changed by task 01: the share alone saturates under the slowdown for today's page too).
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

### 03 · Fires and their scorch marks

`canvas/effects/` (the fire's composition, the sparks, the scorch), `playback/grenadeMoment.ts` (the fires ended within 4 s, in the same round, Jest), `canvas/drawEffects.ts`.

**Done when:**
- UI Jest, `tsc` and ESLint pass.
- On the local stack, a molotov and an incendiary of the long Inferno show criteria 5 and 6 on the PC and the phone; the scorch is gone 4 s after the fire's end and at the round's end.

### 04 · The flashbang's burst

`canvas/drawGrenades.ts` (the glare, the core, the rays; the ring gone), the look in `effectLook.ts`.

**Done when:**
- UI Jest, `tsc` and ESLint pass.
- On the local stack, a flash of the long Inferno shows criterion 7 on the PC and the phone; the blinded halo test passes.

### 05 · The suite's checks

`tools/automated-tests`: `tests/ui/replay/effects.ui.spec.ts` (decision 10, at moments the replay names, on the PC and the phone), a pixel reader for the players canvas in `lib/probe/`, the disc test's scorch; README's table of checks.

**Done when:**
- The new tests pass on the PC and the phone, three times in a row.
- Each was seen failing with the page broken (its bundle rewritten), not its expectation: a smoke that does not grow, a still inside, no shading, no shadow, no thinning, flames that do not move, no sparks, no scorch or one that stays, a flash without rays or one that stays.
- The whole default suite passes; the suite's typecheck and lint pass.

### 06 · End to end

A fresh evaluator with this file's acceptance criteria and tasks 01 to 05's lists, on the local stack, in Playwright on the PC and as a phone.

**Done when:**
- Every acceptance criterion is checked by the evaluator's own scripts and holds.
- Breakages of its choosing in the page are each caught by the suite's test that should catch them.
- The whole default suite passes twice in a row.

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

## Test checklist (Marco)

On the live site, from the links Claude leaves, in Chrome on the PC and on the iPhone:

1. A smoke: it rolls out, billows, looks round and solid with a shadow, and thins away with wisps at its end.
2. A fire: flames that move with sparks, a thin smoke, a scorch mark that stays a few seconds after.
3. A flashbang: a bright glare with rays, gone at once.
4. On the iPhone, the replay plays as smoothly as before during those moments.

## Research

- [IX-074](../research/IX-074-realistic-effects.md): today's drawing; at most 4 smokes and fires at once in the named games; noise textures composed per effect into one picture, moved by the replay's time; what the suite reads.

## Phase log

- 2026-12-18, Research. Started at Marco's request before he went to sleep ("If possible work on iteration 9 as well this night. Apply your suggestion when needed"), while iteration 8's evaluator ran its round 7. IX-074 written from the code, the suite's checks and the named games' replays.
- 2026-12-18, Plan. Written with Claude's recommendations, approved under Marco's instruction (above).
- 2026-12-18, Code. Task 01 done (see it): the new drawing composes each effect a few times a second of the replay's time; at the busiest moment of the named games a frame's own work goes from 0.4 to 1.1 ms at full speed and from 4.4 to 15.0 ms slowed 4 times; criterion 8 bounds the latter.
- 2026-12-18, Code. Task 08's code review run early, reading only, while iteration 8's evaluator had the local stack: 12 findings, all fixed (see task 08).
