import { test, expect } from '../../../fixtures/test'
import { DEMOS, type IDemo } from '../../../lib/demos'
import { radarToCanvas, readFrame, type IFrameContent, type IIcon, type IPixelGrid } from '../../../lib/probe/frame'
import { type IReplay, type IReplayGrenade } from '../../../lib/replay'
import { settings } from '../../../lib/settings'
import { waitForReplay } from '../../../services/dem-manager/replays'
import type { ReplayPage } from '../../../pages/ReplayPage'

// How the smokes, fires and flashbangs look (IX-044), at moments the demo names (its own grenades, never
// ticks written here), read from each smoke's or fire's own picture as the page draws it (the probe's
// pixel grid: each cell's mean opacity and brightness, before it lands on the canvas, so the players
// around it do not count) and from the flash's drawing. The page's numbers it is checked against
// (contents/replay/canvas/effects/effectLook.ts and floor/floorConstants.ts): a smoke rolls out over
// 1.5 s, is full until 18.5 s and thins away to its end; an HE going off in it opens a hole for a second
// that closes over two; a fire's sparks are light yellow; its scorch mark stays 4 s after it; a
// flashbang's glare reaches 200 units with eight rays, gone after its burst's 24 ticks when paused.
type Radars = Record<string, { pos_x: number; pos_y: number; scale: number }>
const SMOKE_GROW = 1.5
const SMOKE_FULL = 18.5
const SCORCH_SECONDS = 4
const FLASH_GLARE_UNITS = 200
const BURST_TICKS = 24
const HOLE_OPEN = 1
const HOLE_CLOSE = 2

interface IOpened {
  replay: IReplay
  rate: number
  at: (tick: number) => Promise<IFrameContent>
  toCanvas: (x: number, y: number) => [number, number]
  /** Canvas pixels per game unit, from the frame `at` returned last */
  perUnit: () => number
}

async function open(replayPage: ReplayPage, request: Parameters<typeof waitForReplay>[0], demo: IDemo = DEMOS.longInferno): Promise<IOpened> {
  const replay = (await waitForReplay(request, demo.file)).json as IReplay
  const radars = (await (await request.get(`${settings().ui}/radars/radars.json`)).json()) as Radars
  await replayPage.recordDrawing()
  await replayPage.page.addInitScript(() => {
    // The probe (installed just before) reads each smoke's and fire's pixels
    ;(window as unknown as { __probe: { pixels: boolean } }).__probe.pixels = true
  })
  await replayPage.goto(demo.file)
  await replayPage.ready()
  const numbers = new Map(Object.entries(radars)).get(demo.map)!
  let draw = await replayPage.mapDraw()
  const toCanvas = (x: number, y: number) => radarToCanvas(numbers, draw)(x, y)
  return {
    replay,
    rate: replay.demo.tickRate,
    at: async (tick: number) => {
      const content = readFrame(await replayPage.frameAt(Math.round(tick)))
      draw = content.map ?? draw
      return content
    },
    toCanvas,
    perUnit: () => Math.abs(toCanvas(1000, 0)[0] - toCanvas(0, 0)[0]) / 1000,
  }
}

const LASTING = ['smoke', 'molotov', 'incendiary']
const endOf = (g: IReplayGrenade, rate: number) => g.endTick ?? g.detonateTick! + 22 * rate

/**
 * A grenade of the type whose smoke or fire has no other within 700 units, nor an HE going off within 300
 * units (it would open a hole), from its burst to `until` seconds after its end
 */
function alone(replay: IReplay, types: string[], last: (g: IReplayGrenade) => boolean, until = 0): IReplayGrenade | undefined {
  const rate = replay.demo.tickRate
  const effects = replay.grenades.filter((g) => LASTING.includes(g.type) && g.detonateTick !== null && g.x !== null && g.y !== null)
  const hes = replay.grenades.filter((g) => g.type === 'he' && g.detonateTick !== null && g.x !== null && g.y !== null)
  return effects.find((g) => {
    if (!types.includes(g.type) || !last(g)) return false
    const from = g.detonateTick!
    const to = endOf(g, rate) + until * rate
    const near = (o: IReplayGrenade, units: number) => Math.hypot(o.x! - g.x!, o.y! - g.y!) < units
    return (
      !effects.some((o) => o !== g && near(o, 700) && o.detonateTick! <= to && endOf(o, rate) + SCORCH_SECONDS * rate >= from) &&
      !hes.some((he) => near(he, 300) && he.detonateTick! >= from && he.detonateTick! <= to)
    )
  })
}

/** The smoke's or fire's picture of the frame: of those over its burst point, the one whose middle lies nearest it */
function pictureOf(frame: IFrameContent, g: IReplayGrenade, opened: IOpened): IIcon | undefined {
  const [x, y] = opened.toCanvas(g.x!, g.y!)
  return frame.layers
    .filter((layer) => x >= layer.dx && x <= layer.dx + layer.dw && y >= layer.dy && y <= layer.dy + layer.dh)
    .map((layer) => ({ layer, apart: Math.hypot(layer.dx + layer.dw / 2 - x, layer.dy + layer.dh / 2 - y) }))
    .sort((a, b) => a.apart - b.apart)
    .at(0)?.layer
}

async function pictureAt(opened: IOpened, g: IReplayGrenade, tick: number): Promise<IIcon> {
  const frame = await opened.at(tick)
  const picture = pictureOf(frame, g, opened)
  expect(picture, `the ${g.type} thrown at ${g.throwTick}: its picture at ${Math.round(tick)}`).toBeDefined()
  expect(picture!.grid, `the ${g.type} thrown at ${g.throwTick}: its pixels at ${Math.round(tick)}`).toBeDefined()
  return picture!
}
const gridAt = async (opened: IOpened, g: IReplayGrenade, tick: number): Promise<IPixelGrid> => (await pictureAt(opened, g, tick)).grid!

const covered = (grid: IPixelGrid, at = 0.2) => grid.alpha.filter((a) => a > at).length
/**
 * How much two pictures differ in the given cells: the mean change of a cell's opacity plus that of its
 * brightness (as a share of 255). Measured on the built page: a smoke's covered cells change about 0.024 in
 * half a second (exactly 0 with its puffs still), a fire's burning cells about 0.035 in a tenth of a second
 * (about 0.004 with its flames still: its haze and sparks alone)
 */
const changed = (a: IPixelGrid, b: IPixelGrid, cells: number[]) =>
  mean(cells.map((c) => Math.abs(a.alpha.at(c)! - b.alpha.at(c)!) + Math.abs(a.light.at(c)! - b.light.at(c)!) / 255))
/** The largest difference between two pictures' cells, opacity and brightness (as a share of 255) alike */
const largest = (a: IPixelGrid, b: IPixelGrid) =>
  Math.max(...a.alpha.map((v, i) => Math.abs(v - b.alpha.at(i)!)), ...a.light.map((v, i) => Math.abs(v - b.light.at(i)!) / 255))
/** The grid's cells nearest a canvas point inside the picture: its cell and the four around it */
function cellsAround(picture: IIcon, [x, y]: [number, number]): number[] {
  const { n } = picture.grid!
  const col = Math.floor(((x - picture.dx) / picture.dw) * n)
  const row = Math.floor(((y - picture.dy) / picture.dh) * n)
  return [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => (row + dy) * n + col + dx).filter((c) => c >= 0 && c < n * n)
}
/**
 * The covered cells next to an uncovered one (the rim) and those two cells or more inside (the heart). A cell
 * is covered from an opacity of 0.25: the puffs thin a smoke's inside to well under half in places
 */
function rimAndHeart(grid: IPixelGrid): { rim: number[]; heart: number[] } {
  const { n } = grid
  const on = (x: number, y: number) => x >= 0 && y >= 0 && x < n && y < n && grid.alpha.at(y * n + x)! > 0.25
  const rim: number[] = []
  const heart: number[] = []
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (!on(x, y)) continue
      let inside = 3
      for (let d = 1; d <= 2 && inside === 3; d++) {
        if (![[d, 0], [-d, 0], [0, d], [0, -d], [d, d], [-d, -d], [d, -d], [-d, d]].every(([dx, dy]) => on(x + dx, y + dy))) inside = d
      }
      if (inside === 1) rim.push(y * n + x)
      else if (inside === 3) heart.push(y * n + x)
    }
  }
  return { rim, heart }
}
const mean = (values: number[]) => values.reduce((s, v) => s + v, 0) / Math.max(1, values.length)
/** How many separate pieces the covered cells (opacity over 0.2) make, side by side counting as joined */
function pieces(grid: IPixelGrid): number {
  const { n } = grid
  const on = (c: number) => grid.alpha.at(c)! > 0.2
  const seen = new Set<number>()
  let count = 0
  for (let start = 0; start < n * n; start++) {
    if (seen.has(start) || !on(start)) continue
    count++
    const todo = [start]
    seen.add(start)
    while (todo.length > 0) {
      const c = todo.pop()!
      const x = c % n
      for (const next of [x > 0 ? c - 1 : -1, x < n - 1 ? c + 1 : -1, c - n, c + n]) {
        if (next < 0 || next >= n * n || seen.has(next) || !on(next)) continue
        seen.add(next)
        todo.push(next)
      }
    }
  }
  return count
}


test.describe('smokes', () => {
  const long = (replay: IReplay) => (g: IReplayGrenade) => g.endTick !== null && g.endTick - g.detonateTick! >= (SMOKE_FULL + 1.5) * replay.demo.tickRate

  test('a smoke rolls out over about 1.5 s; its puffs move with the replay, the same moment drawn the same', async ({ request, replayPage }) => {
    const opened = await open(replayPage, request)
    const { replay, rate } = opened
    const smoke = alone(replay, ['smoke'], long(replay))
    expect(smoke, `a smoke on its own that thins away in ${DEMOS.longInferno.file}`).toBeDefined()
    const burst = smoke!.detonateTick!
    const early = await gridAt(opened, smoke!, burst + 0.3 * rate)
    const grown = await gridAt(opened, smoke!, burst + (SMOKE_GROW + 0.1) * rate)
    const full = await gridAt(opened, smoke!, burst + 4 * rate)
    expect(covered(early), `0.3 s after its burst it covers less than half of what it covers at 1.6 s (${covered(early)} of ${covered(grown)} cells)`).toBeLessThan(0.5 * covered(grown))
    expect(covered(grown), `at 1.6 s it has rolled out (${covered(grown)} cells, ${covered(full)} at 4 s)`).toBeGreaterThanOrEqual(0.96 * covered(full))
    // Its growth slows as it ends (most of it by half its time): measured on the built page, 0.99 at 0.8 s, 0.59 rolled out over 3 s
    const half = await gridAt(opened, smoke!, burst + 0.8 * rate)
    expect(covered(half), `at 0.8 s it covers most of it (${covered(half)} of ${covered(full)} cells)`).toBeGreaterThanOrEqual(0.85 * covered(full))

    const later = await gridAt(opened, smoke!, burst + 4.5 * rate)
    const inside = full.alpha.map((v, c) => (v > 0.5 || later.alpha.at(c)! > 0.5 ? c : -1)).filter((c) => c >= 0)
    const puffs = changed(full, later, inside)
    expect(puffs, `its puffs moved between 4 s and 4.5 s (mean change ${puffs.toFixed(4)} over ${inside.length} cells)`).toBeGreaterThan(0.008)
    await opened.at(burst + 9 * rate)
    const again = await gridAt(opened, smoke!, burst + 4 * rate)
    expect(largest(again, full), 'the same moment drawn again is the same picture').toBeLessThan(0.002)
  })

  test('a smoke is lighter at its heart than at its rim, with its shadow towards the bottom right', async ({ request, replayPage }) => {
    const opened = await open(replayPage, request)
    const { replay, rate } = opened
    const smoke = alone(replay, ['smoke'], long(replay))
    expect(smoke).toBeDefined()
    const grid = await gridAt(opened, smoke!, smoke!.detonateTick! + 4 * rate)
    const { rim, heart } = rimAndHeart(grid)
    expect(heart.length, 'cells deep inside it').toBeGreaterThan(4)
    const light = (cells: number[]) => mean(cells.map((c) => grid.light.at(c)!))
    // The rim on the top left, where the shadow (towards the bottom right) never reaches
    const { n } = grid
    const centre = (cells: number[]) => [mean(cells.map((c) => c % n)), mean(cells.map((c) => Math.floor(c / n)))]
    const [hx, hy] = centre(heart)
    const lit = rim.filter((c) => (c % n) - hx + Math.floor(c / n) - hy < 0)
    expect(lit.length, 'rim cells on its top left').toBeGreaterThan(2)
    expect(light(heart), `its heart (${light(heart).toFixed(0)}) lighter than its rim on the top left (${light(lit).toFixed(0)})`).toBeGreaterThan(light(lit) + 8)

    // The cells only the shadow covers: faint and dark, beside the cloud
    const shade = grid.alpha.map((a, c) => (a > 0.05 && a < 0.5 && grid.light.at(c)! < 60 ? c : -1)).filter((c) => c >= 0)
    const xs = grid.alpha.map((a, c) => (a > 0.5 ? c % n : -1)).filter((x) => x >= 0)
    const ys = grid.alpha.map((a, c) => (a > 0.5 ? Math.floor(c / n) : -1)).filter((y) => y >= 0)
    const cx = mean(xs)
    const cy = mean(ys)
    const below = shade.filter((c) => (c % n) - cx + Math.floor(c / n) - cy > 0).length
    expect(shade.length, 'faint dark cells of its shadow').toBeGreaterThan(2)
    expect(below, `its shadow towards the bottom right (${below} of ${shade.length} shadow cells)`).toBeGreaterThan(0.75 * shade.length)
    // Faint: every dark cell beside the cloud, at whatever opacity (measured on the built page: 0.19; drawn at 0.9 instead of 0.35, 0.51)
    const darkCells = grid.alpha.map((a, c) => (a > 0.05 && grid.light.at(c)! < 60 ? c : -1)).filter((c) => c >= 0)
    const shadowOpacity = mean(darkCells.map((c) => grid.alpha.at(c)!))
    expect(shadowOpacity, `its shadow is faint (mean opacity ${shadowOpacity.toFixed(2)} over ${darkCells.length} cells)`).toBeLessThan(0.35)
  })

  test('a smoke is solid and light, with folds between its puffs', async ({ request, replayPage }) => {
    const opened = await open(replayPage, request)
    const { replay, rate } = opened
    const smoke = alone(replay, ['smoke'], long(replay))
    expect(smoke).toBeDefined()
    // Its own pixels, times the opacity it is drawn at
    const picture = await pictureAt(opened, smoke!, smoke!.detonateTick! + 4 * rate)
    const grid = picture.grid!
    const { heart } = rimAndHeart(grid)
    const opacity = mean(heart.map((c) => grid.alpha.at(c)!)) * (picture.alpha ?? 1)
    const light = mean(heart.map((c) => grid.light.at(c)!))
    const spread = Math.sqrt(mean(heart.map((c) => (grid.light.at(c)! - light) ** 2)))
    // Its folds: the creases between lit puffs change the brightness sharply from a cell to the next (measured on the built page: 7.4; flat puffs 4.1)
    const inHeart = new Set(heart)
    const steps = heart.flatMap((c) => [c + 1, c + grid.n].filter((d) => inHeart.has(d) && (d !== c + 1 || d % grid.n !== 0)).map((d) => Math.abs(grid.light.at(c)! - grid.light.at(d)!)))
    expect(opacity, `its heart is solid (mean opacity ${opacity.toFixed(2)})`).toBeGreaterThan(0.85)
    expect(light, `its heart is light (mean brightness ${light.toFixed(0)})`).toBeGreaterThan(200)
    expect(spread, `its puffs' folds vary its brightness (spread ${spread.toFixed(1)})`).toBeGreaterThan(3)
    expect(mean(steps), `its folds: the brightness steps from a cell to the next by ${mean(steps).toFixed(1)} on average`).toBeGreaterThan(5.5)
  })

  test("a smoke stays on its floor: nothing of it over what the map shows beyond its walls", async ({ request, replayPage }) => {
    const opened = await open(replayPage, request)
    const { replay, rate } = opened
    const smoke = alone(replay, ['smoke'], long(replay))
    expect(smoke).toBeDefined()
    const picture = await pictureAt(opened, smoke!, smoke!.detonateTick! + 4 * rate)
    const grid = picture.grid!
    // Under each of the picture's cells, the share of the map's pixels that are dark: the radar shows nothing there, beyond every floor
    const dark = await replayPage.page.evaluate(
      ({ dx, dy, dw, dh, n }) => {
        const map = document.querySelector('[data-testid="replay-map"]') as HTMLCanvasElement
        const ctx = map.getContext('2d')
        if (!ctx) return []
        // The picture's box is in drawing units, scaled to device pixels on a phone
        const t = ctx.getTransform()
        const x0 = Math.round(dx * t.a + t.e)
        const y0 = Math.round(dy * t.d + t.f)
        const w = Math.max(1, Math.round(dw * t.a))
        const h = Math.max(1, Math.round(dh * t.d))
        const data = ctx.getImageData(x0, y0, w, h).data
        const shares = new Array<number>(n * n).fill(0)
        const count = new Array<number>(n * n).fill(0)
        /* eslint-disable security/detect-object-injection -- numeric indexes into arrays of its own, computed here */
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const i = (y * w + x) * 4
            const cell = Math.min(n - 1, Math.floor((y * n) / h)) * n + Math.min(n - 1, Math.floor((x * n) / w))
            count[cell]++
            if (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2] < 30) shares[cell]++
          }
        }
        /* eslint-enable security/detect-object-injection */
        return shares.map((v, c) => (count.at(c)! > 0 ? v / count.at(c)! : 0))
      },
      { dx: picture.dx, dy: picture.dy, dw: picture.dw, dh: picture.dh, n: grid.n },
    )
    expect(dark.filter((v) => v > 0.9).length, 'the map is dark beyond the walls around it').toBeGreaterThan(4)
    // Measured on the built page: no such cell; with the puffs at their size whatever their room, 4 to 7
    const beyond = dark.map((v, c) => (v > 0.9 && grid.alpha.at(c)! > 0.3 ? c : -1)).filter((c) => c >= 0)
    expect(beyond, `none of it over the map beyond its floor (cells ${beyond.join(', ')})`).toHaveLength(0)
  })

  for (const demo of [DEMOS.longInferno, DEMOS.chalice]) {
    test(`a smoke thins from its edges at its end, its heart last, into wisps, and is gone at its end (${demo.map}${demo === DEMOS.chalice ? ', a disc' : ''})`, async ({ request, replayPage }) => {
      const opened = await open(replayPage, request, demo)
      const { replay, rate } = opened
      const smoke = alone(replay, ['smoke'], long(replay))
      expect(smoke, `a smoke on its own that thins away in ${demo.file}`).toBeDefined()
      const burst = smoke!.detonateTick!
      const end = smoke!.endTick!
      const thinFrom = burst + SMOKE_FULL * rate
      const full = await gridAt(opened, smoke!, burst + 10 * rate)
      const { rim, heart } = rimAndHeart(full)
      const at = (share: number) => gridAt(opened, smoke!, thinFrom + share * (end - thinFrom))
      const thinning = await at(0.6)
      const left = covered(thinning)
      expect(left, `60% into its thinning it covers less than 70% of what it did (${left} of ${covered(full)} cells)`).toBeLessThan(0.7 * covered(full))
      expect(left, 'something is still there').toBeGreaterThan(0)
      // Three quarters through, its rim is gone and much of its heart is left (measured on the built page: none of the rim and 0.48 to 0.61 of the heart, its puffs shrinking; with a thinning by its noise alone, 0.11 and 0.23 of the rim)
      const late = await at(0.75)
      const leftOf = (cells: number[]) => cells.filter((c) => late.alpha.at(c)! > 0.2).length / Math.max(1, cells.length)
      expect(leftOf(rim), `75% into its thinning its rim is gone (${leftOf(rim).toFixed(2)} of its rim cells left)`).toBeLessThan(0.05)
      expect(leftOf(heart), `75% into its thinning much of its heart is left (${leftOf(heart).toFixed(2)} of its heart cells)`).toBeGreaterThan(0.3)
      // Near its end what is left breaks into wisps: its separate pieces counted at 70, 75, 80, 85, 90 and 95% of its thinning
      // (measured on the built page: 13 and 11 in all; 7 and 9 with the puffs not shrinking as it thins, 6 and 7 without the wisps)
      const counts: number[] = []
      for (const f of [0.7, 0.75, 0.8, 0.85, 0.9, 0.95]) counts.push(pieces(await at(f)))
      const total = counts.reduce((sum, v) => sum + v, 0)
      expect(total, `what is left near its end breaks into wisps (separate pieces at 70 to 95% of its thinning: ${counts.join(', ')})`).toBeGreaterThanOrEqual(10)
      const gone = await opened.at(end)
      expect(pictureOf(gone, smoke!, opened), `nothing left of it at its end (${end})`).toBeUndefined()
    })
  }

  test('an HE going off in a smoke opens a hole in it, which closes again', async ({ request, replayPage }) => {
    const opened = await open(replayPage, request, DEMOS.mirageExplosion)
    const { replay, rate } = opened
    const smokes = replay.grenades.filter((g) => g.type === 'smoke' && g.detonateTick !== null && g.endTick !== null && g.x !== null && g.y !== null)
    const hes = replay.grenades.filter((g) => g.type === 'he' && g.detonateTick !== null && g.x !== null && g.y !== null)
    // An HE well inside a smoke that stays full until the hole has closed
    const pair = smokes
      .flatMap((smoke) => hes.map((he) => ({ smoke, he })))
      .find(({ smoke, he }) => he.detonateTick! > smoke.detonateTick! + 2 * rate && he.detonateTick! < smoke.endTick! - (HOLE_OPEN + HOLE_CLOSE + 2) * rate && Math.hypot(he.x! - smoke.x!, he.y! - smoke.y!) < 70)
    expect(pair, `an HE going off inside a smoke in ${DEMOS.mirageExplosion.file}`).toBeDefined()
    const { smoke, he } = pair!
    const at = async (tick: number) => {
      const picture = await pictureAt(opened, smoke, tick)
      return mean(cellsAround(picture, opened.toCanvas(he.x!, he.y!)).map((c) => picture.grid!.alpha.at(c)!))
    }
    const before = await at(he.detonateTick! - 0.25 * rate)
    const hole = await at(he.detonateTick! + 0.5 * rate)
    const closed = await at(he.detonateTick! + (HOLE_OPEN + HOLE_CLOSE + 0.5) * rate)
    expect(before, `the smoke covers where the HE goes off (${he.detonateTick})`).toBeGreaterThan(0.5)
    expect(hole, `a hole where it went off, half a second later (opacity ${hole.toFixed(2)}, ${before.toFixed(2)} before)`).toBeLessThan(0.3 * before)
    expect(closed, `the hole closed again (opacity ${closed.toFixed(2)})`).toBeGreaterThan(0.6 * before)
  })
})

test.describe('fires', () => {
  test("a fire's flames move, the same moment drawn the same; its scorch mark stays after it and is gone 4 s later", async ({ request, replayPage }) => {
    const opened = await open(replayPage, request)
    const { replay, rate } = opened
    const roundEnd = (tick: number) => {
      const round = replay.rounds.find((r, i) => tick >= r.startTick && (i === replay.rounds.length - 1 || tick < replay.rounds.at(i + 1)!.startTick))
      return round?.officialEndTick ?? round?.endTick ?? Infinity
    }
    const fire = alone(
      replay,
      ['molotov', 'incendiary'],
      (g) => g.endTick !== null && g.endTick - g.detonateTick! > 3.5 * rate && roundEnd(g.detonateTick!) > g.endTick + (SCORCH_SECONDS + 1) * rate,
      SCORCH_SECONDS,
    )
    expect(fire, `a fire on its own that ends well before its round in ${DEMOS.longInferno.file}`).toBeDefined()
    const burst = fire!.detonateTick!
    // It spreads over about a second
    const spreadAt = async (seconds: number) => covered(await gridAt(opened, fire!, burst + seconds * rate), 0.05)
    const [first, second, settled] = [await spreadAt(0.1), await spreadAt(1.1), await spreadAt(1.5)]
    expect(first, `0.1 s after it broke it covers less than half of what it covers at 1.5 s (${first} of ${settled} cells)`).toBeLessThan(0.5 * settled)
    expect(second, `at 1.1 s it has spread (${second} cells, ${settled} at 1.5 s)`).toBeGreaterThanOrEqual(0.9 * settled)
    const a = await gridAt(opened, fire!, burst + 3 * rate)
    const b = await gridAt(opened, fire!, burst + 3.1 * rate)
    // Inside the flames, where they burn at either moment
    const burning = a.alpha.map((v, c) => (v > 0.3 || b.alpha.at(c)! > 0.3 ? c : -1)).filter((c) => c >= 0)
    expect(burning.length, 'cells where it burns').toBeGreaterThan(4)
    const moved = changed(a, b, burning)
    expect(moved, `its flames moved between 3 s and 3.1 s (mean change ${moved.toFixed(4)})`).toBeGreaterThan(0.012)
    await opened.at(burst + 2 * rate)
    expect(largest(await gridAt(opened, fire!, burst + 3 * rate), a), 'the same moment drawn again is the same picture').toBeLessThan(0.002)

    // Its sparks, over a second and a half: near white pixels, brighter than any flame (a spark is added
    // onto the flames, which reach a brightness of about 234 at their hottest)
    const sparks: number[] = []
    const greys: number[] = []
    for (let k = 0; k < 8; k++) {
      const grid = await gridAt(opened, fire!, burst + (1.5 + 0.2 * k) * rate)
      sparks.push(grid.bright.reduce((sum, v) => sum + v, 0))
      greys.push(grid.grey.reduce((sum, v) => sum + v, 0))
    }
    expect(greys.filter((n) => n > 0).length, `a thin grey smoke over it at every moment (grey pixels: ${greys.join(', ')})`).toBe(8)
    expect(sparks.filter((n) => n > 0).length, `sparks in its flames at most moments (near white pixels: ${sparks.join(', ')})`).toBeGreaterThanOrEqual(4)

    const end = fire!.endTick!
    const after = await opened.at(end + 2 * rate)
    const scorch = pictureOf(after, fire!, opened)
    expect(scorch, `its scorch mark 2 s after it ended (${end})`).toBeDefined()
    const cells = scorch!.grid!.alpha.map((v, c) => (v > 0.2 ? c : -1)).filter((c) => c >= 0)
    expect(cells.length, 'the scorch covers its floor').toBeGreaterThan(4)
    const light = mean(cells.map((c) => scorch!.grid!.light.at(c)!))
    expect(light, `the scorch is dark (brightness ${light.toFixed(0)})`).toBeLessThan(60)
    // It fades: its opacity (its own pixels' times the opacity it is drawn at) 3 s after the fire well under 1 s after (measured on the built page: 0.28, then 0.09)
    const scorchAt = async (seconds: number) => {
      const picture = pictureOf(await opened.at(end + seconds * rate), fire!, opened)
      expect(picture, `its scorch mark ${seconds} s after the fire`).toBeDefined()
      const grid = picture!.grid!
      return mean(grid.alpha.filter((v) => v > 0.05)) * (picture!.alpha ?? 1)
    }
    const [early, late] = [await scorchAt(1), await scorchAt(3)]
    expect(late, `its scorch fades (opacity ${early.toFixed(2)} 1 s after the fire, ${late.toFixed(2)} 3 s after)`).toBeLessThan(0.6 * early)
    const gone = await opened.at(end + (SCORCH_SECONDS + 0.2) * rate)
    expect(pictureOf(gone, fire!, opened), `no scorch ${SCORCH_SECONDS} s after the fire`).toBeUndefined()
  })
})

test('a flashbang goes off as a glare with eight rays, and is gone after its burst', async ({ request, replayPage }) => {
  const opened = await open(replayPage, request)
  const { replay } = opened
  const inRound = (tick: number) => replay.rounds.some((r) => tick >= (r.freezeEndTick ?? r.startTick) && tick < (r.officialEndTick ?? r.endTick))
  const flash = replay.grenades.find((g) => g.type === 'flash' && g.detonateTick !== null && g.x !== null && inRound(g.detonateTick) && inRound(g.detonateTick + BURST_TICKS + 2))
  expect(flash, `a flashbang going off in a round of ${DEMOS.longInferno.file}`).toBeDefined()
  const burst = await opened.at(flash!.detonateTick! + 2)
  const [x, y] = opened.toCanvas(flash!.x!, flash!.y!)
  const glare = burst.glows.find((g) => Math.hypot(g.x - x, g.y - y) < 1)
  expect(glare, `a glare where it went off (${flash!.detonateTick})`).toBeDefined()
  expect(glare!.r, 'the glare reaches at least 40% of its 200 units as it goes off').toBeGreaterThan(0.4 * FLASH_GLARE_UNITS * opened.perUnit())
  const core = burst.discs.find((d) => Math.hypot(d.x - x, d.y - y) < 1 && d.style === '#fffdf5')
  expect(core, 'a hot core where it went off').toBeDefined()
  expect(core!.alpha, 'its core is bright as it goes off').toBeGreaterThan(0.8)
  expect(core!.r, 'its core spans at least 20 units as it goes off').toBeGreaterThan(20 * opened.perUnit())
  const rays = burst.rays.filter((r) => Math.hypot(r.x - x, r.y - y) < 1)
  expect(rays, 'eight rays from where it went off').toHaveLength(8)
  const lengths = rays.map((r) => Math.hypot(r.tipX - r.x, r.tipY - r.y)).sort((p, q) => p - q)
  expect(lengths.at(4)!, 'four long rays and four short').toBeGreaterThan(1.4 * lengths.at(3)!)
  expect(burst.whiteRings.some((r) => Math.hypot(r.x - x, r.y - y) < 1), 'no ring: the game draws none').toBe(false)

  const after = await opened.at(flash!.detonateTick! + BURST_TICKS + 1)
  expect(after.glows.some((g) => Math.hypot(g.x - x, g.y - y) < 1) || after.rays.some((r) => Math.hypot(r.x - x, r.y - y) < 1), 'gone after its burst').toBe(false)
})
