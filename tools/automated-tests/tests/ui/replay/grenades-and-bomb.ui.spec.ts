import { readFileSync } from 'node:fs'
import path from 'node:path'
import { test, expect } from '../../../fixtures/test'
import { DEMOS, type IDemo } from '../../../lib/demos'
import { radarToCanvas, readFrame, type IFrameContent } from '../../../lib/probe/frame'
import { frameOf, tickOf, type IReplay, type IReplayBombEvent } from '../../../lib/replay'
import { settings } from '../../../lib/settings'
import { waitForReplay } from '../../../services/dem-manager/replays'
import type { ReplayPage } from '../../../pages/ReplayPage'

// The grenades and the bomb at moments the demo names (its own events, never ticks written here): a
// grenade in flight on its path, an HE burst where it burst, a player blinded by a flash, smokes and fires
// drawn while they last; the carrier's C4, a plant under way, a defuse under way and done, a plant or
// defuse stopped short (grey and dashed for a second), the planted bomb's 41 second countdown (once 40),
// the explosion. The page's numbers it is checked against: a plant takes 3.125 s, a defuse 10 s (5 with a
// kit), the bomb 41 s (contents/replay/playback/bombState.ts); a blinded player's halo reaches 2.4 times
// the dot's radius (canvas/drawGrenades.ts). Smokes and fires spread over the map's navigation mesh: their
// pictures differ from the discs the page draws without it.
type Radars = Record<string, { pos_x: number; pos_y: number; scale: number }>
const BOMB_RED = '#ff5252'
const CT_BLUE = '#90caf9'
const STOPPED_GREY = '#9e9e9e'
const PLANT_SECONDS = 3.125
const BLIND_HALO = 2.4
const BOMB_SECONDS = 41
const GRENADE_COLOURS = new Map([
  ['he', '#ef5350'],
  ['flash', '#ffffff'],
  ['smoke', '#b0bec5'],
  ['molotov', '#ff9800'],
  ['incendiary', '#ffb74d'],
  ['decoy', '#81c784'],
])
const WEAPONS = JSON.parse(
  readFileSync(path.resolve(import.meta.dirname, '../../../../../services/IxigoUi/src/reactapp/public/weapons/weapons.json'), 'utf8'),
) as { items: Record<string, string>; icons: Record<string, { paths: { d: string }[] }> }
const C4_ICON = new Map(Object.entries(WEAPONS.icons)).get(new Map(Object.entries(WEAPONS.items)).get('49') ?? '')?.paths[0].d

interface IOpened {
  replay: IReplay
  page: ReplayPage
  toCanvas: (x: number, y: number) => [number, number]
  at: (tick: number) => Promise<IFrameContent>
}

/**
 * Opens a replay. `toCanvas` projects through where the radar picture lay for the frame `at` returned
 * last (a resize moves it), so call it after `at`.
 */
async function open(demo: IDemo, replayPage: ReplayPage, request: Parameters<typeof waitForReplay>[0]): Promise<IOpened> {
  const replay = (await waitForReplay(request, demo.file)).json as IReplay
  const radars = (await (await request.get(`${settings().ui}/radars/radars.json`)).json()) as Radars
  await replayPage.recordDrawing()
  await replayPage.goto(demo.file)
  await replayPage.ready()
  const numbers = new Map(Object.entries(radars)).get(demo.map)!
  let draw = await replayPage.mapDraw()
  const at = async (tick: number) => {
    const content = readFrame(await replayPage.frameAt(Math.round(tick)))
    draw = content.map ?? draw
    return content
  }
  return { replay, page: replayPage, toCanvas: (x, y) => radarToCanvas(numbers, draw)(x, y), at }
}

const near = (a: { x: number; y: number }, [x, y]: [number, number], px: number) => Math.hypot(a.x - x, a.y - y) < px
/**
 * A plant or defuse that stopped short and stays on screen its second: no other start of the same kind
 * within 1.5 s of the stop (a player who starts again at once shows the new one), the player alive.
 */
const startsStopped = (replay: IReplay, kind: IReplayBombEvent['kind']) =>
  replay.bombEvents.find((e) => {
    if (e.kind !== kind || e.stopTick === undefined || e.player === null) return false
    const until = e.stopTick + 1.5 * replay.demo.tickRate
    const restarted = replay.bombEvents.some((o) => o !== e && o.kind === kind && o.tick > e.tick && o.tick <= until)
    const alive = replay.players.at(e.player)?.alive.at(frameOf(replay, until)) === 1
    return !restarted && alive
  })

test('a grenade in flight is drawn on its path, in its colour', async ({ request, replayPage }) => {
  const { replay, toCanvas, at } = await open(DEMOS.longInferno, replayPage, request)
  const thrown = replay.grenades.filter((g) => g.path.length >= 3 * 9).slice(0, 4)
  expect(thrown.length).toBeGreaterThan(0)
  for (const g of thrown) {
    const k = Math.floor(g.path.length / 3 / 2)
    const drawn = await at(g.throwTick + 4 * k)
    const point = toCanvas(g.path[3 * k], g.path[3 * k + 1])
    expect(drawn.discs.some((d) => d.style === GRENADE_COLOURS.get(g.type) && near(d, point, 0.5)), `a ${g.type} thrown at ${g.throwTick}`).toBe(true)
  }
})

test('an HE burst shows where it burst; smokes and fires are drawn while they last', async ({ request, replayPage }) => {
  const { replay, toCanvas, at } = await open(DEMOS.longInferno, replayPage, request)
  const he = replay.grenades.find((g) => g.type === 'he' && g.detonateTick !== null && g.x !== null)
  expect(he).toBeDefined()
  const burst = await at(he!.detonateTick! + 2)
  expect(burst.rings.some((g) => g.style === GRENADE_COLOURS.get('he') && near(g, toCanvas(he!.x!, he!.y!), 0.5)), `the HE burst at ${he!.detonateTick}`).toBe(true)

  for (const type of ['smoke', 'molotov'] as const) {
    const g = replay.grenades.find((x) => x.type === type && x.detonateTick !== null && x.endTick !== null && x.x !== null && x.endTick - x.detonateTick > 3 * replay.demo.tickRate)
    expect(g, `a ${type} that lasts in ${DEMOS.longInferno.file}`).toBeDefined()
    const during = await at(g!.detonateTick! + 2 * replay.demo.tickRate)
    // Its picture covers where it burst (spread over the floor from there).
    const [x, y] = toCanvas(g!.x!, g!.y!)
    expect(
      during.layers.some((l) => x >= l.dx && x <= l.dx + l.dw && y >= l.dy && y <= l.dy + l.dh),
      `the ${type} at ${g!.detonateTick}: a layer drawn over where it burst`,
    ).toBe(true)
  }
  // Before anything burst in the first round, no layer.
  const first = replay.rounds[0]
  const quiet = await at(tickOf(replay, frameOf(replay, first.freezeEndTick ?? first.startTick)))
  expect(quiet.layers, 'nothing burning or smoking at the first round start').toHaveLength(0)
})

test('a player blinded by a flash wears a white halo while blinded', async ({ request, replayPage }) => {
  const { replay, toCanvas, at } = await open(DEMOS.longInferno, replayPage, request)
  const rate = replay.demo.tickRate
  // Half a second in, on a frame's tick (the player's position is the demo's own), still alive then.
  const blinds = replay.blinds.filter((b) => b.duration >= 2).map((b) => ({ blind: b, f: frameOf(replay, b.tick + 0.5 * rate) + 1 }))
  const shown = blinds.find(({ blind, f }) => replay.players.at(blind.player)?.alive.at(f) === 1)
  expect(shown, `a blind of 2 s or more in ${DEMOS.longInferno.file}`).toBeDefined()
  const { blind, f } = shown!
  const player = replay.players.at(blind.player)!
  const drawn = await at(tickOf(replay, f))
  const dot = drawn.dots.find((d) => near(d, toCanvas(player.x.at(f)!, player.y.at(f)!), 0.5))
  expect(dot, `${player.name}, blinded at ${blind.tick}`).toBeDefined()
  expect(
    drawn.glows.some((g) => near(g, [dot!.x, dot!.y], 0.5) && Math.abs(g.r - BLIND_HALO * dot!.r) < 0.5),
    `a white halo around ${player.name}, blinded at ${blind.tick}`,
  ).toBe(true)
  // Gone once the blindness is over.
  const later = frameOf(replay, blind.tick + (blind.duration + 1) * rate) + 1
  if (replay.players.at(blind.player)?.alive.at(later) === 1 && !replay.blinds.some((b) => b !== blind && b.player === blind.player && b.tick <= tickOf(replay, later) && b.tick + b.duration * rate >= tickOf(replay, later))) {
    const after = await at(tickOf(replay, later))
    const dotAfter = after.dots.find((d) => near(d, toCanvas(player.x.at(later)!, player.y.at(later)!), 0.5))
    expect(after.glows.some((g) => dotAfter !== undefined && near(g, [dotAfter.x, dotAfter.y], 0.5)), `no halo after ${player.name}'s blindness`).toBe(false)
  }
})

test.describe('over the mesh', () => {
  // The second look is without the mesh, so its 404 is expected.
  test.use({ allowedProblems: /navmeshes|Failed to load resource/ })

  test('a smoke and a fire follow the floor: their pictures are not the discs drawn without the mesh', async ({ page, request, replayPage }) => {
    test.setTimeout(120_000)
    const { replay, toCanvas, at } = await open(DEMOS.longInferno, replayPage, request)
    const rate = replay.demo.tickRate
    const moments = (['smoke', 'molotov'] as const).map((type) => {
      const g = replay.grenades.find((x) => x.type === type && x.detonateTick !== null && x.endTick !== null && x.x !== null && x.endTick - x.detonateTick > 3 * rate)
      expect(g, `a ${type} that lasts in ${DEMOS.longInferno.file}`).toBeDefined()
      return { type, g: g!, tick: g!.detonateTick! + 2 * rate }
    })
    const pictures = async () => {
      const boxes = []
      for (const { type, g, tick } of moments) {
        const drawn = await at(tick)
        const [x, y] = toCanvas(g.x!, g.y!)
        const layer = drawn.layers.find((l) => x >= l.dx && x <= l.dx + l.dw && y >= l.dy && y <= l.dy + l.dh)
        expect(layer, `the ${type} at ${g.detonateTick}: a picture over where it burst`).toBeDefined()
        boxes.push(layer!)
      }
      return boxes
    }
    const overMesh = await pictures()
    await page.route('**/navmeshes/*.json.gz', (route) => route.fulfill({ status: 404, body: '' }))
    await page.reload()
    await replayPage.ready()
    const asDiscs = await pictures()
    moments.forEach(({ type, g }, i) => {
      const a = overMesh.at(i)!
      const b = asDiscs.at(i)!
      const apart = Math.max(Math.abs(a.dx - b.dx), Math.abs(a.dy - b.dy), Math.abs(a.dw - b.dw), Math.abs(a.dh - b.dh))
      expect(apart, `the ${type} at ${g.detonateTick}: pixels between its picture over the mesh (${a.dw.toFixed(1)} by ${a.dh.toFixed(1)}) and as a disc (${b.dw.toFixed(1)} by ${b.dh.toFixed(1)})`).toBeGreaterThan(2)
    })
  })
})

test("the carrier's C4 is drawn beside them", async ({ request, replayPage }) => {
  const { replay, toCanvas, at } = await open(DEMOS.mirageExplosion, replayPage, request)
  expect(C4_ICON).toBeDefined()
  const f = replay.bombCarrier.findIndex((c, i) => c !== null && replay.players.at(c)?.alive.at(i) === 1 && i > 0)
  expect(f).toBeGreaterThan(0)
  const carrier = replay.players.at(replay.bombCarrier.at(f)!)!
  const drawn = await at(tickOf(replay, f))
  const dot = drawn.dots.find((d) => near(d, toCanvas(carrier.x.at(f)!, carrier.y.at(f)!), 0.5))
  expect(dot, 'the carrier').toBeDefined()
  expect(
    drawn.icons.some((i) => i.d === C4_ICON && Math.hypot(i.dx + i.dw / 2 - dot!.x, i.dy + i.dh / 2 - dot!.y) < 4 * dot!.r),
    'a C4 icon beside the carrier',
  ).toBe(true)
})

test('a plant under way fills its ring; the planted bomb counts down 41 seconds; it explodes', async ({ request, replayPage }) => {
  const { replay, toCanvas, at } = await open(DEMOS.mirageExplosion, replayPage, request)
  const rate = replay.demo.tickRate
  const explode = replay.bombEvents.find((e) => e.kind === 'explode')
  expect(explode, 'an explosion in the game').toBeDefined()
  const plant = [...replay.bombEvents].reverse().find((e) => e.kind === 'plant' && e.tick < explode!.tick)!
  const start = [...replay.bombEvents].reverse().find((e) => e.kind === 'plant_start' && e.tick < plant.tick && e.stopTick === undefined)!

  const planting = await at(start.tick + 1.5 * rate)
  const ring = planting.progressArcs.find((a) => a.style === BOMB_RED && near(a, toCanvas(start.x!, start.y!), 3))
  expect(ring, 'the plant ring around the planter').toBeDefined()
  expect(ring!.fraction, `the plant ring after 1.5 of ${PLANT_SECONDS} s`).toBeCloseTo(1.5 / PLANT_SECONDS, 1)
  expect(ring!.dashed).toBe(false)

  // Read 30 s in, before the last 10 s blink: a 40 s countdown would be 0.018 off there.
  const counting = await at(plant.tick + 30 * rate)
  const left = counting.progressArcs.find((a) => a.style === BOMB_RED && near(a, toCanvas(plant.x!, plant.y!), 0.5))
  expect(left, 'the countdown ring around the bomb').toBeDefined()
  expect(Math.abs(left!.fraction - (BOMB_SECONDS - 30) / BOMB_SECONDS), 'the countdown after 30 s, of 41').toBeLessThan(0.005)

  const boom = await at(explode!.tick + 0.3 * rate)
  expect(boom.glows.some((g) => near(g, toCanvas(explode!.x!, explode!.y!), 0.5)), 'the explosion where the bomb was').toBe(true)
})

test('a defuse under way fills its blue ring; once done, the bomb turns blue and stops counting', async ({ request, replayPage }) => {
  const { replay, toCanvas, at } = await open(DEMOS.mirageExplosion, replayPage, request)
  const rate = replay.demo.tickRate
  const done = replay.bombEvents.find((e) => e.kind === 'defuse' && e.player !== null)
  expect(done, `a defuse that completes in ${DEMOS.mirageExplosion.file}`).toBeDefined()
  const start = [...replay.bombEvents].reverse().find((e) => e.kind === 'defuse_start' && e.tick < done!.tick && e.stopTick === undefined)!
  const plant = [...replay.bombEvents].reverse().find((e) => e.kind === 'plant' && e.tick < done!.tick)!
  const seconds = start.kit ? 5 : 10

  // Half way, on a frame's tick, around the defuser where they kneel.
  const f = frameOf(replay, start.tick + (seconds / 2) * rate) + 1
  const defuser = replay.players.at(start.player!)!
  const halfway = await at(tickOf(replay, f))
  const ring = halfway.progressArcs.find((a) => a.style === CT_BLUE && near(a, toCanvas(defuser.x.at(f)!, defuser.y.at(f)!), 0.5))
  expect(ring, `the defuse ring around ${defuser.name}`).toBeDefined()
  const expected = (tickOf(replay, f) - start.tick) / rate / seconds
  expect(Math.abs(ring!.fraction - expected), `the defuse ring after ${((tickOf(replay, f) - start.tick) / rate).toFixed(2)} of ${seconds} s`).toBeLessThan(0.02)
  expect(ring!.dashed, 'a defuse under way is not dashed').toBe(false)

  // A second after: the bomb where it was planted, in the CTs' blue, with no countdown left.
  const after = await at(done!.tick + rate)
  const [bx, by] = toCanvas(plant.x!, plant.y!)
  expect(
    after.icons.some((i) => i.d === C4_ICON && i.fill === CT_BLUE && Math.abs(i.dx + i.dw / 2 - bx) < 1 && Math.abs(i.dy + i.dh / 2 - by) < i.dh),
    'the defused bomb in blue where it was planted',
  ).toBe(true)
  expect(after.progressArcs.some((a) => a.style === BOMB_RED), 'no countdown after the defuse').toBe(false)
})

for (const [kind, demo] of [
  ['plant_start', DEMOS.longInferno],
  ['defuse_start', DEMOS.mirageExplosion],
] as const) {
  test(`a ${kind.replace('_start', '')} stopped short stays grey and dashed for a second`, async ({ request, replayPage }) => {
    const { replay, toCanvas, at } = await open(demo, replayPage, request)
    const stopped = startsStopped(replay, kind)
    expect(stopped, `a ${kind} that stopped short in ${demo.file}`).toBeDefined()
    // Drawn around the player where they stand (they often stopped because they moved): a frame's tick,
    // so their position is the demo's own.
    const f = frameOf(replay, stopped!.stopTick! + 0.5 * replay.demo.tickRate) + 1
    const player = replay.players.at(stopped!.player!)!
    const drawn = await at(tickOf(replay, f))
    const ring = drawn.progressArcs.find((a) => a.style === STOPPED_GREY && near(a, toCanvas(player.x.at(f)!, player.y.at(f)!), 0.5))
    expect(ring, 'a grey ring around the player').toBeDefined()
    expect(ring!.dashed).toBe(true)
    const after = await at(stopped!.stopTick! + 1.5 * replay.demo.tickRate)
    expect(after.progressArcs.some((a) => a.style === STOPPED_GREY), 'gone after a second').toBe(false)
  })
}
