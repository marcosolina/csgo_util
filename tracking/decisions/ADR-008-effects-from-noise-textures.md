# ADR-008 · Smokes, fires and flashbang bursts drawn from noise textures, moved by the replay's time

**Status:** Accepted (2026-12-18, under Marco's instruction of that night to apply Claude's recommendations); amended the same day for the smokes (below)

## Context

The replay draws each smoke and fire as its floor shape (ADR-005): until iteration 9 a flat picture, light grey or yellow to red, that grew and faded but never moved inside. Marco asked for effects that look like the game's (IX-044): smokes that roll out, billow, look like a volume and thin away with wisps, fires with moving flames, sparks, a scorch mark and a thin smoke, and a flashbang burst like the game's. The page draws on a 2D canvas, on a PC and on phones, and the automated suite reads what is drawn through a probe that records the players canvas: it expects each smoke or fire to be one picture over where it burst (a square one, centred there, without a mesh). At most 4 smokes and fires are up at once in the suite's games ([IX-074](../research/IX-074-realistic-effects.md)).

## Options

1. **Ready-made noise textures composed per effect:** a few seamless noise tiles made once per page, moved with the replay's time and combined with each effect's floor picture by the canvas's composite operations, then drawn as one picture. Native drawing calls only; the look is bounded by what layered textures can do.
2. **Per-pixel noise in JavaScript each frame:** any look, but tens of thousands of pixels per effect per frame, costly on a phone.
3. **WebGL shaders:** the best look and speed, but a second context with its fallback, far more code, and nothing the probe can read.

## Decision

Option 1. Each smoke or fire has a picture of its floor shape at 4 units per pixel, painted again only when its growth or thinning moves a step: each cell coloured by its depth from the shape's edge (a smoke lighter inside, a fire yellow at its heart to deep red at its edge), its edge softened, a smoke's shadow under it, a fire's scorch mark and the grey of its thin smoke beside it. A few times a second of the replay's time (10 for a smoke, 20 for a fire) the picture is composed with the textures (`destination-in` with the puffs or the flame tongues, `source-atop` with the puffs' lit and shaded sides or the flames' hot spots, the thin smoke and the sparks over a fire) and drawn on every frame from there, as one picture per effect. A smoke rolls out over 1.5 s with an uneven front and thins from its edges inward at its end (each cell's depth from the edge plus a noise that leaves wisps); the scorch mark stays 4 s after a fire. A flashbang's burst is drawn directly: a glare, eight rays and a hot core. Only the replay's time moves anything, never the wall clock. The look's numbers are in `canvas/effects/effectLook.ts`.

## Consequences

- A paused replay is still, a slower speed moves the effects slower, and the same tick always draws the same pixels, so the suite can check a moment; the suite reads each effect's own pixels from the probe (a grid of opacity and brightness), so what is drawn around it does not count.
- The cost: at the busiest moment of the suite's games a frame's own work goes from 0.4 to 1.1 ms at full speed on the development PC, and from 4.4 to 15.0 ms with the CPU slowed 4 times (iteration 9, task 01). Many more effects at once cost more (37.8 ms slowed 4 times with 15); the number of compositions a second is the first thing to lower if a phone struggles.
- No `ctx.filter` (Safari has none on a canvas) and no WebGL: a softer edge or a blur is made by scaling a picture down and up.
- Changing the look is a matter of numbers in one file, but each change of look on purpose may need the suite's thresholds looked at again.

## Amendment (2026-12-18): smokes as puffs

Task 06's first evaluation found the textured smokes dark and see-through (mean opacity 0.57 against 0.87 before), the shadow showing through their gaps, and no wisps at their end. Marco showed a reference (the 2D smokes of cs2.cam) and chose solid, light smokes. Smokes are now a cluster of round puffs laid once per shape over its floor cells (`canvas/effects/smokePuffs.ts`): about one every 32 units, larger deep inside, each small enough to end at the shape's drawn edge, so ADR-005's walls still hold; each a sprite lit from the top left, drawn from the top of the screen down, over its shadow as one layer seen only around them. The replay's time alone swells and sways them, the uneven front grows them, the thinning shrinks them at an even pace by their depth (as a share of the shape's deepest, so a wide disc and a narrow corridor thin alike) plus a ridged noise, each puff growing smaller as the smoke thins (strands and separate puffs are left), and an HE going off inside blows them away until its hole closes. The rest of this decision holds: one picture per effect at 4 units a pixel, recomposed at steps of the replay's time, no `ctx.filter`, no WebGL; fires keep the textures. Measured by the second evaluation, the puffs cost about what the textures did (a frame's work 5.9 to 8.2 ms at the median with the CPU slowed 4 times, against 5.8 to 7.7).

## References

- [IX-074](../research/IX-074-realistic-effects.md), IX-044, [iteration 9](../iterations/iteration-09-realistic-effects.md).
- [ADR-005](ADR-005-smokes-fires-on-nav-mesh.md): the floor shapes this draws.
