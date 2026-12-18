import { test, expect } from '../../../fixtures/test'
import { DEMOS } from '../../../lib/demos'
import { radarToCanvas, readFrame } from '../../../lib/probe/frame'
import { framesInPlay, livingAt, tickOf, type IReplay } from '../../../lib/replay'
import { waitForReplay } from '../../../services/dem-manager/replays'
import { radarIndex } from '../../../services/ui/maps'
import type { ReplayPage } from '../../../pages/ReplayPage'

// The replay keeps playing on what it has when a file it reads is broken or missing: a malformed
// weapons.json (one icon once stopped every redraw before the dots were drawn), a missing or broken
// navigation mesh (smokes and fires as discs), a radars.json that fails (the walked area).
const demo = DEMOS.longInferno
/** The grid a smoke's or a fire's cells lie on, in game units (the page's FLOOR_CELL). */
const CELL_UNITS = 8
// A fire's scorch mark stays this long after it
const SCORCH_SECONDS = 4

async function playersDrawn(replayPage: ReplayPage, replay: IReplay) {
  const f = framesInPlay(replay, 3)[1]
  const drawn = readFrame(await replayPage.frameAt(tickOf(replay, f)))
  expect(drawn.dots, 'every living player drawn').toHaveLength(livingAt(replay, f).length)
  return drawn
}

test.describe('with a broken file', () => {
  test.use({ allowedProblems: /weapons|navmeshes|radars|Failed to load resource|Unexpected token|JSON/ })

  test('a malformed weapons.json leaves out what it cannot draw, and the players are drawn', async ({ page, request, replayPage }) => {
    const replay = (await waitForReplay(request, demo.file)).json as IReplay
    await page.route('**/weapons/weapons.json', (route) =>
      route.fulfill({ json: { game_version: 'x', items: { '7': 'ak47', '9': 'awp' }, icons: { ak47: { w: 10, h: 10, paths: [{ d: 'M0,0', opacity: { toString: 0 } }] }, awp: 5 } } }),
    )
    await replayPage.recordDrawing()
    await replayPage.goto(demo.file)
    await replayPage.ready()
    const drawn = await playersDrawn(replayPage, replay)
    // Only the one icon the file holds can be drawn; no other weapon's.
    const others = drawn.icons.filter((i) => i.d !== 'M0,0').map((i) => i.d?.slice(0, 20))
    expect(others, 'icons the malformed file does not hold').toEqual([])
  })

  for (const [what, answer] of [
    ['missing', { status: 404, body: '' }],
    ['broken', { status: 200, body: 'not a mesh at all' }],
  ] as const) {
    test(`a ${what} mesh leaves the smokes and fires as discs, and the replay plays`, async ({ page, request, replayPage }) => {
      const replay = (await waitForReplay(request, demo.file)).json as IReplay
      const numbers = new Map(Object.entries(await radarIndex(request))).get(demo.map)!
      await page.route('**/navmeshes/*.json.gz', (route) => route.fulfill(answer))
      await replayPage.recordDrawing()
      await replayPage.goto(demo.file)
      const state = await replayPage.ready()
      expect(state.radar).toBe(demo.map)
      await playersDrawn(replayPage, replay)

      // Two seconds into each of the first three smokes that last: every smoke and fire on screen (and a
      // fire's scorch mark) is a disc, a square picture centred where it burst (to a cell of the grid), not
      // spread over the floor.
      const rate = replay.demo.tickRate
      const smokes = replay.grenades.filter((g) => g.type === 'smoke' && g.detonateTick !== null && g.endTick !== null && g.x !== null && g.endTick - g.detonateTick > 3 * rate).slice(0, 3)
      expect(smokes.length, `smokes that last in ${demo.file}`).toBeGreaterThan(0)
      for (const smoke of smokes) {
        const tick = smoke.detonateTick! + 2 * rate
        const drawn = readFrame(await replayPage.frameAt(tick))
        const toCanvas = radarToCanvas(numbers, drawn.map!)
        const cell = (CELL_UNITS * drawn.map!.dw) / (drawn.map!.natural[0] - 2) / numbers.scale
        // A fire's scorch mark stays 4 s after it (contents/replay/canvas/effects/effectLook.ts)
        const lasts = (g: { type: string }) => (g.type === 'smoke' ? 0 : SCORCH_SECONDS * rate)
        const up = replay.grenades.filter((g) => g.x !== null && g.y !== null && g.detonateTick !== null && g.endTick !== null && g.detonateTick <= tick && tick <= g.endTick + lasts(g) && ['smoke', 'molotov', 'incendiary'].includes(g.type))
        expect(drawn.layers.length, `smokes and fires drawn at ${tick}`).toBeGreaterThan(0)
        for (const layer of drawn.layers) {
          const where = `a smoke or fire drawn at ${tick} (${layer.dw.toFixed(1)} by ${layer.dh.toFixed(1)} px)`
          expect(Math.abs(layer.dw - layer.dh), `${where}: square, to a cell`).toBeLessThanOrEqual(cell + 1)
          const cx = layer.dx + layer.dw / 2
          const cy = layer.dy + layer.dh / 2
          const centred = up.some((g) => {
            const [x, y] = toCanvas(g.x!, g.y!)
            return Math.abs(x - cx) <= cell + 1 && Math.abs(y - cy) <= cell + 1
          })
          expect(centred, `${where}: centred where a grenade burst`).toBe(true)
        }
      }
    })
  }

  test('a radars.json that fails leaves the walked area, with its note', async ({ page, request, replayPage }) => {
    const replay = (await waitForReplay(request, demo.file)).json as IReplay
    await page.route('**/radars/radars.json', (route) => route.fulfill({ status: 500, body: '' }))
    await replayPage.recordDrawing()
    await replayPage.goto(demo.file)
    const state = await replayPage.ready()
    expect(state.radar).toBeNull()
    expect(state.note).toBe('walkedArea')
    await playersDrawn(replayPage, replay)
  })
})
