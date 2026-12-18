# IX-074 · Realistic smokes, fires and flashbang bursts on the replay's canvas

**Spike for:** IX-044 (iteration 9) · **Done:** 2026-12-18 · **How:** read the replay page's drawing code and the suite's checks of it, counted the smokes and fires at work at once in the suite's named games (their replays from the local stack), and weighed ways to draw moving, shaded effects on a 2D canvas that a phone can afford; the cost of the chosen way is measured in the iteration's first task.

## Question

How can the replay draw smokes that roll out, billow, thin away and look shaded, fires with moving flames, sparks, a scorch mark and a thin smoke, and a flashbang burst like the game's, on the page's 2D canvas, without slowing a phone, without breaking what the suite checks, and so that a test can still tell what is drawn?

## Short answer

- **Today** each smoke and fire is one small picture of its floor shape (one pixel per 8 unit cell, ADR-005), painted again only while it grows or fades and drawn scaled onto the players canvas: flat light grey for a smoke, a yellow to red gradient for a fire with a slow flicker of its opacity. A flash is a white gradient disc with a white ring for a third of a second. Nothing moves inside them.
- **Few at once.** In the suite's seven CS2 games with grenades, at most 4 smokes and fires are up at the same time (the Mirage game, 3 smokes and a fire; 1 to 3 elsewhere). Drawing each with several passes per frame is affordable; the plan still budgets for 10.
- **The way:** keep one picture per effect, painted from its floor shape, and compose it each frame in two small scratch canvases with ready-made, seamless noise textures that drift with the replay's time (billowing puffs, flame tongues, wisps, a thin smoke), plus a shifted dark copy for the shadow and a few sparks, then draw the result onto the players canvas as one picture, as today. No per-pixel work in JavaScript per frame: only `drawImage`, patterns and composite operations, which the browser does natively.
- **The replay's time drives every movement**, never the wall clock: a paused replay shows a still picture, the same tick always draws the same pixels, and the suite can check a moment.
- **The suite keeps working:** it records only the players canvas, and reads a smoke or fire as one picture over where it burst (a square one, centred there, without the mesh). Composing everything of an effect into its one picture, the shadow and the sparks included, keeps that true; the scorch mark after a fire is a picture over a fire that has ended, which one check must learn. The new checks read the players canvas's pixels (`getImageData`; nothing drawn on it comes from another origin).

## Findings

### 1. What is drawn today

`canvas/drawEffects.ts` keeps an `EffectLayers` cache: per smoke or fire, a canvas holding one pixel per floor cell (8 units) plus the 16 unit wall margin, painted in at most 48 steps while it grows (easeOutCubic of walking distance over 1 s) or fades (from 18.5 s, its reach shrinking by 12%), and drawn with `drawImage` scaled to the map. A smoke's cells are light grey, lighter towards its burst point, with a fixed grain; a fire's go from yellow at its heart to deep orange at its edge. An HE that goes off in a smoke opens a soft hole, cut in a scratch copy (`cutHoles`). `canvas/drawGrenades.ts` draws a flash's burst as a white radial gradient and a white ring growing to 140 units over the burst's time (at least 24 ticks, or 400 ms of real time at the speed played, `grenadeMoment.ts`), and a blinded player's white halo. The players canvas is drawn again only when the tick, the speed or the play state changes (`ReplayCanvas.tsx`), so nothing animates while paused.

### 2. How many at once

Counted from the replays of the suite's named games on the local stack (2 s after each smoke's or fire's burst, every other one still up):

| Game | Smokes | Fires | Flashes | Most at once |
|---|---|---|---|---|
| Long Inferno 2025-11-03 | 23 | 16 | 27 | 3 (1 smoke, 2 fires), round 4 |
| Mirage 2024-08-05 | 31 | 24 | 31 | 4 (3 smokes, 1 fire), round 4 |
| Dogtown 2025-05-12 | 6 | 9 | 23 | 3 (2 smokes, 1 fire), round 12 |
| Nuke 2026-12-14 | 13 | 10 | 11 | 2 |
| Dust II 2026-12-14 | 14 | 11 | 32 | 2 |
| Mirage 2025-12-15 | 8 | 6 | 11 | 2 |
| Quick Inferno 2026-12-07 | 1 | 1 | 4 | 2 |

A shape holds at most a few thousand cells (a smoke keeps the floor area of a 144 unit circle, at most 250 units of walking), so its picture is at most about 140 by 140 pixels at 4 units per pixel.

### 3. What the suite checks of the effects

The probe (`tools/automated-tests/lib/probe`) records the players canvas only; a `drawImage` of a canvas is a "layer". `grenades-and-bomb.ui.spec.ts`: a layer covers a smoke's and a molotov's burst point 2 s in; none at the first round's start; over the mesh, the layer's box differs from the disc's. `broken-inputs.ui.spec.ts`: without a mesh every layer 2 s into a smoke is square (to a cell) and centred where a smoke or fire that is up burst. A blinded player's halo is a gradient disc 2.4 times the dot's radius. No test reads a flash's burst. So: one picture per effect, padded evenly on every side, keeps every check; a scorch picture after a fire's end needs the disc test to count recently ended fires.

### 4. Drawing moving effects on a 2D canvas

- **Per-pixel noise each frame** (computing every pixel's value in JavaScript and `putImageData`): the most freedom, but tens of thousands of pixels per effect per frame on a phone, and it repaints the whole picture every frame.
- **Ready-made seamless textures moved each frame:** a few 128 by 128 tiles of fractal value noise made once when the page loads (a few milliseconds), used as `CanvasPattern`s translated by the replay's time; `destination-in` with a tile thins a picture's opacity into puffs or flame tongues, `source-atop` with a dark or light tile shifted by a pixel shades the puffs, a shifted copy filled dark (`source-in`) makes the shadow. Each is one native drawing call on a small canvas. Safari has had patterns and these composite operations for years; `ctx.filter` (blur) is not used, as Safari does not support it on a canvas.
- **WebGL shaders:** the best look and the fastest for many effects, but a second canvas and context, a fallback, and nothing the probe can read; too much for at most four effects at once.

### 5. The game's look (what the drawing aims at)

From the game and IX-037: a smoke pours out along the floor in about a second and a half and fills its volume, its surface boiling slowly, lighter on top and darker in its folds; it holds for about 18 s and then thins out over 2 to 3 s, its edges going first and leaving drifting wisps. A molotov or incendiary spreads its flames over about a second, the flames licking and flickering quickly with sparks, a dark burned patch on the floor under them and a thin smoke over them, for 7 s (5.5 s an incendiary, IX-036). A flashbang goes off as a very bright white flash, a glare with short rays, gone in a fraction of a second. The replay's view is from above, so the drawing shows each as the floor shape seen from above.

## Options

| Option | Pros | Cons |
|---|---|---|
| A. Ready-made noise textures composed per effect in scratch canvases, drawn as one picture (recommended) | Native drawing calls only; affordable on a phone; one picture per effect as the suite expects; deterministic by tick | The look is bounded by what layered textures can do; tuning by eye |
| B. Per-pixel noise in JavaScript each frame | Any look | Costly on a phone; the whole picture repainted every frame |
| C. WebGL | Best look and speed | A second context, a fallback, nothing the probe can read; far more code |

## Recommendation

Option A. The effects move with the replay's time only. Each smoke or fire is composed into one picture per frame and drawn once; the flash's burst stays drawn directly (a glare, a core and rays). Settle its cost first (the plan's first task): the frame's drawing time at the busiest moment of the named games and with ten effects at once, on the PC with the CPU slowed six times as a stand-in for a phone. The textures, the timings and the colours go in one place to tune by eye, as `floorConstants.ts` does for the spread.

## Open points

- The cost on a real phone: the slowed CPU is a stand-in; Marco's iPhone check after the release is the real one.
- How the look reads at the phone's small map: tuned by eye in Chrome at 390 by 844.

## Sources

- `services/IxigoUi/src/reactapp/src/contents/replay/canvas/` (`drawEffects.ts`, `drawGrenades.ts`, `ReplayCanvas.tsx`, `floorShapes.ts`) and `floor/floorConstants.ts`, read on 2026-12-18.
- `tools/automated-tests/lib/probe/`, `tests/ui/replay/grenades-and-bomb.ui.spec.ts`, `broken-inputs.ui.spec.ts`, read on 2026-12-18.
- [IX-036](IX-036-fire-cells.md) and [IX-037](IX-037-nav-mesh-smokes.md) for the fires' reach and the smokes' timings.
- MDN: `CanvasRenderingContext2D.globalCompositeOperation`, `createPattern`, `filter` (Safari: not supported), checked on 2026-12-18.
