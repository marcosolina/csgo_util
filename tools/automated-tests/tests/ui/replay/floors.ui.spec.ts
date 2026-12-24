import type { Page } from '@playwright/test'
import { PNG } from 'pngjs'
import { test, expect } from '../../../fixtures/test'
import { DEMOS } from '../../../lib/demos'
import { floorTruth, type IFloorTruth, type Mark } from '../../../lib/mapFloors'
import { distanceToTrunk, radarToCanvas, readFrame, type IDot } from '../../../lib/probe/frame'
import { deathsSoFar, framesInPlay, livingAt, tickOf, type IReplay } from '../../../lib/replay'
import type { ReplayPage } from '../../../pages/ReplayPage'
import { waitForReplay } from '../../../services/dem-manager/replays'
import { radarIndex, radarPicture, type IRadarEntry } from '../../../services/ui/maps'

// A map with several floors (IX-015): the switch in the map's corner, the floor chosen in colour with the
// others darker, a player on another floor hollow with an arrow up or down, a death on another floor
// dark. What is expected comes from the demo's heights, radars.json and the game's pictures
// (lib/mapFloors.ts), never from the page.
const TOLERANCE_PX = 0.5
/** Frames in half a second (8 a second): a mark lasts at least this long, so a place is checked where nothing changes around it. */
const HOLD = 4

const games = { vertigo: DEMOS.vertigo, palais: DEMOS.palais, nuke: DEMOS.nuke, train: DEMOS.train, bank: DEMOS.bank, lake: DEMOS.lakeNew, 'the older lake': DEMOS.lakeOld }

async function load(request: Parameters<typeof radarIndex>[0], demo: (typeof games)[keyof typeof games]) {
  const replay = (await waitForReplay(request, demo.file)).json as IReplay
  const key: string = ('radar' in demo ? demo.radar : undefined) ?? demo.map
  const entry = new Map(Object.entries(await radarIndex(request))).get(key)!
  return { replay, entry, truth: await floorTruth(request, entry, key) }
}

/** A player's mark at a frame, when it has been the same for half a second and stays so for as long; else null */
function settledMark(replay: IReplay, truth: IFloorTruth, player: number, frame: number, shown: number): Mark | null {
  const p = replay.players.at(player)!
  let mark: Mark | null = null
  for (let f = frame - HOLD; f <= frame + HOLD; f++) {
    const [x, y, z] = [p.x.at(f), p.y.at(f), p.z.at(f)]
    if (f < 0 || p.alive.at(f) !== 1 || x == null || y == null || z == null) return null
    const here = truth.mark(x, y, z, shown)
    if (here === null || (mark !== null && here !== mark)) return null
    mark = here
  }
  return mark
}

/** Opens a replay with the drawing recorded, paused */
async function open(replayPage: ReplayPage, file: string, query = '') {
  await replayPage.recordDrawing()
  await replayPage.goto(file, query)
  await replayPage.ready()
}

for (const [name, demo] of Object.entries(games)) {
  test(`${name}: on every floor, each player is a dot, or hollow with an arrow to the floor they are on`, async ({ request, replayPage }) => {
    test.setTimeout(120_000)
    const { replay, entry, truth } = await load(request, demo)
    await open(replayPage, demo.file)
    await expect(replayPage.floors.getByRole('button')).toHaveText([...truth.numbers].reverse().map((n) => (n < 0 ? `\u2212${-n}` : String(n))))

    const seen = new Set<Mark>()
    for (const shown of truth.numbers) {
      await replayPage.floor(shown).click()
      await expect(replayPage.map).toHaveAttribute('data-floor', String(shown))
      // Moments all over the game with somebody on another floor, and some with nobody
      const frames = Array.from({ length: Math.floor(replay.frameCount / 5) }, (_, i) => i * 5)
      const elsewhere = frames.filter((f) => livingAt(replay, f).some((p) => (settledMark(replay, truth, p.index, f, shown) ?? 0) !== 0))
      const moments = [...elsewhere.filter((_, i) => i % Math.ceil(elsewhere.length / 6) === 0), ...framesInPlay(replay, 3)]
      let checked = 0
      let met = 0
      for (const f of moments) {
        const drawn = readFrame(await replayPage.frameAt(tickOf(replay, f)))
        const toCanvas = radarToCanvas(entry, drawn.map!)
        const living = livingAt(replay, f)
        expect(drawn.dots, `floor ${shown}, frame ${f}: everybody is drawn, on whatever floor`).toHaveLength(living.length)
        for (const p of living) {
          const [x, y] = toCanvas(p.x, p.y)
          const dot = drawn.dots.find((d) => d.team === p.team && Math.hypot(d.x - x, d.y - y) < TOLERANCE_PX)
          expect(dot, `floor ${shown}, frame ${f}, ${p.player.name}: where the demo puts them`).toBeDefined()
          met++
          const mark = settledMark(replay, truth, p.index, f, shown)
          if (mark === null) continue
          expect(dot!.mark, `floor ${shown}, frame ${f}, ${p.player.name} at height ${p.z}`).toBe(mark)
          seen.add(mark)
          checked++
        }
      }
      expect(checked / met, `floor ${shown}: the share of the ${met} players met whose floor is beyond doubt`).toBeGreaterThan(1 / 3)
    }
    expect([...seen].sort(), 'players on the floor shown, above it and below it').toEqual([-1, 0, 1])
  })
}

test("Bank's roof is floor 1, the street and the inside of the bank floor 0, each with its own picture", async ({ request, replayPage }) => {
  // Measured on nine games (IX-116), not read from radars.json: the bank's roof is 123 and more high, its inside about 0
  const isAtTheBank = ({ x, y }: { x: number; y: number }) => x > -690 && x < 210 && y > -1015 && y < -160
  const ROOF = 120
  const INSIDE = 40
  const replay = (await waitForReplay(request, DEMOS.bank.file)).json as IReplay
  const entry = new Map(Object.entries(await radarIndex(request))).get('de_bank')!
  await open(replayPage, DEMOS.bank.file)
  await expect(replayPage.floors.getByRole('button')).toHaveText(['1', '0'])

  const both = framesInPlay(replay, 400).filter((f) => {
    const atTheBank = livingAt(replay, f).filter(isAtTheBank)
    // For a second already, so that no mark is about to change
    const stays = (index: number, is: (z: number) => boolean) => [-8, -4, 0, 4, 8].every((d) => is(replay.players.at(index)!.z.at(f + d) ?? NaN))
    return atTheBank.some((p) => stays(p.index, (z) => z > ROOF)) && atTheBank.some((p) => stays(p.index, (z) => z < INSIDE))
  })
  expect(both.length, 'moments with somebody on the roof and somebody inside').toBeGreaterThan(5)
  const moments = both.filter((_, i) => i % Math.ceil(both.length / 6) === 0)
  for (const shown of [0, 1]) {
    await replayPage.floor(shown).click()
    let [above, below] = [0, 0]
    for (const f of moments) {
      const drawn = readFrame(await replayPage.frameAt(tickOf(replay, f)))
      const toCanvas = radarToCanvas(entry, drawn.map!)
      for (const p of livingAt(replay, f).filter(isAtTheBank)) {
        const track = replay.players.at(p.index)!.z
        const on = [-8, -4, 0, 4, 8].every((d) => (track.at(f + d) ?? NaN) > ROOF) ? 1 : [-8, -4, 0, 4, 8].every((d) => (track.at(f + d) ?? NaN) < INSIDE) ? 0 : null
        if (on === null) continue
        const [x, y] = toCanvas(p.x, p.y)
        const dot = drawn.dots.find((d) => d.team === p.team && Math.hypot(d.x - x, d.y - y) < TOLERANCE_PX)
        expect(dot?.mark, `floor ${shown} shown, ${p.player.name} at height ${p.z}, frame ${f}`).toBe(on - shown)
        if (on === 1) above++
        else below++
      }
    }
    expect(Math.min(above, below), 'players looked at on each').toBeGreaterThan(3)
  }

  // The inside as the radar draws it; the roof drawn from its ground, which the radar leaves out: plain, near its middle
  const [main, roof] = [entry.floors!.find(({ name }) => name === 'default')!, entry.floors!.find(({ name }) => name !== 'default')!]
  expect(main.image).toBe(entry.image)
  const { width, data } = await radarPicture(request, roof.image)
  const at = (x: number, y: number) => {
    const i = (Math.floor((entry.pos_y - y) / entry.scale) * width + Math.floor((x - entry.pos_x) / entry.scale)) * 4
    return [data.at(i)!, data.at(i + 1)!, data.at(i + 2)!, data.at(i + 3)!]
  }
  const onTheRoof = replay.players.flatMap((p) => p.x.flatMap((x, f) => (p.alive.at(f) === 1 && x !== null && isAtTheBank({ x, y: p.y.at(f)! }) && p.z.at(f)! > ROOF && f % 9 === 0 ? [at(x, p.y.at(f)!)] : [])))
  const plain = onTheRoof.filter(([red, green, blue, alpha]) => alpha === 255 && red > 100 && red === green && blue >= red)
  expect(plain.length / onTheRoof.length, `of ${onTheRoof.length} places players stood on the roof, those drawn as its ground`).toBeGreaterThan(0.9)
})

test('the floor chosen is in its colours and what is on another floor is darker', async ({ request, replayPage }) => {
  test.setTimeout(90_000)
  for (const demo of [DEMOS.vertigo, DEMOS.palais, DEMOS.nuke]) {
    const { entry, truth } = await load(request, demo)
    await open(replayPage, demo.file)
    let darkened = 0
    for (const [shownAt, shown] of truth.numbers.entries()) {
      await replayPage.floor(shown).click()
      await expect(replayPage.map).toHaveAttribute('data-floor', String(shown))
      const toCanvas = radarToCanvas(entry, await replayPage.mapDraw())
      const size = await replayPage.canvasSize()
      for (const floor of truth.numbers.keys()) {
        // The floor chosen wherever its picture is lit; another one where nothing else is, which Nuke's lower floor never is
        const points = litOn(truth, floor, floor !== shownAt)
        const visible = points
          .map(([px, py]) => ({ colour: truth.pictures.at(floor)!.colour(px, py), at: toCanvas(entry.pos_x + (px + 0.5) * entry.scale, entry.pos_y - (py + 0.5) * entry.scale) }))
          .filter(({ at: [x, y] }) => x > 2 && y > 2 && x < size.width - 2 && y < size.height - 2)
        if (floor === shownAt) expect(visible.length, `${demo.map}: lit places of floor ${shown}`).toBeGreaterThan(2)
        else darkened += visible.length
        if (visible.length === 0) continue
        const colours = await replayPage.mapColours(visible.map(({ at }) => at))
        colours.forEach((colour, i) => {
          const own = visible.at(i)!.colour
          const brightness = Math.max(...colour) / Math.max(...own)
          const where = `${demo.map}, floor ${shown} shown, a place of floor ${truth.numbers.at(floor)} (${own.map(Math.round).join(' ')}, drawn ${colour.join(' ')})`
          if (floor === shownAt) expect(Math.max(...colour.map((value, c) => Math.abs(value - own.at(c)!))), where).toBeLessThan(8)
          else {
            // Darker, and still there to see against the background (18)
            expect(brightness, where).toBeLessThan(0.65)
            expect(Math.max(...colour), where).toBeGreaterThan(28)
          }
        })
      }
    }
    expect(darkened, `${demo.map}: places of a floor alone, seen from another`).toBeGreaterThan(5)
  }
})

interface IBox {
  x: number
  y: number
  width: number
  height: number
}
const isInside = (box: IBox, x: number, y: number) => x > box.x && x < box.x + box.width && y > box.y && y < box.y + box.height

/** A dot's middle as the screen shows it, whatever lies over the canvas: in the colour of the player's side, or the hollow one's dark inside */
async function expectSeen(page: Page, x: number, y: number, dot: IDot, what: string) {
  const shot = PNG.sync.read(await page.screenshot({ clip: { x: Math.round(x) - 1, y: Math.round(y) - 1, width: 2, height: 2 } }))
  const expected = dot.mark !== 0 ? [18, 18, 18] : dot.team === 'T' ? [255, 165, 0] : [144, 202, 249]
  const colour = [...shot.data.subarray(0, 3)]
  expect(Math.max(...colour.map((value, c) => Math.abs(value - expected.at(c)!))), `${what}: a player of side ${dot.team} at ${x.toFixed(0)}, ${y.toFixed(0)} is hidden, the screen shows ${colour.join(' ')}`).toBeLessThan(40)
}

/** Places a floor's picture draws lit and in one colour; `alone`, only those where no other floor's picture is lit */
function litOn(truth: IFloorTruth, floor: number, alone: boolean): [number, number][] {
  const { width, height } = truth.pictures.at(floor)!
  const found: [number, number][] = []
  for (let py = 24; py < height - 24; py += 12) {
    for (let px = 24; px < width - 24; px += 12) {
      const colour = truth.pictures.at(floor)!.colour(px, py)
      // Vertigo's lower floor is a dark purple, at about 60
      if (Math.max(...colour) < 58) continue
      const plain = [-5, 0, 5].every((dx) => [-5, 0, 5].every((dy) => truth.pictures.at(floor)!.colour(px + dx, py + dy).every((v, c) => Math.abs(v - colour.at(c)!) < 6)))
      const free = !alone || truth.pictures.every((picture, k) => k === floor || [-5, 0, 5].every((dx) => [-5, 0, 5].every((dy) => Math.max(...picture.colour(px + dx, py + dy)) < 42)))
      if (plain && free) found.push([px, py])
    }
  }
  return found.filter((_, i) => i % Math.ceil(found.length / 60) === 0)
}

test('stairs and jumps do not make a mark flicker', async ({ request, replayPage }) => {
  test.setTimeout(90_000)
  const { replay, truth } = await load(request, DEMOS.palais)
  const shown = 1
  // Where a player's height is on another floor for less than half a second, between two halves of a second on one
  const spots: { player: number; from: number; to: number }[] = []
  for (const [player, p] of replay.players.entries()) {
    const floorAt = (f: number) => (p.alive.at(f) === 1 && p.x.at(f) != null && p.z.at(f) != null ? truth.floorAt(p.z.at(f)!) : null)
    for (let f = HOLD; f < replay.frameCount - 2 * HOLD; f++) {
      const before = floorAt(f - 1)
      if (before === null || floorAt(f) === null || floorAt(f) === before) continue
      let to = f
      while (to < f + HOLD && floorAt(to) !== before) to++
      const stays = (a: number, b: number) => Array.from({ length: b - a }, (_, i) => floorAt(a + i)).every((floor) => floor === before)
      if (to < f + HOLD && stays(f - HOLD, f) && stays(to, to + HOLD)) spots.push({ player, from: f, to })
    }
  }
  expect(spots.length, 'short changes of height in the game').toBeGreaterThan(0)

  await open(replayPage, DEMOS.palais.file, `?floor=${shown}`)
  const entry = new Map(Object.entries(await radarIndex(request))).get(DEMOS.palais.map)!
  for (const { player, from, to } of spots.slice(0, 8)) {
    const marks: (Mark | null | undefined)[] = []
    for (let f = from - 2; f < to + 2; f++) {
      const drawn = readFrame(await replayPage.frameAt(tickOf(replay, f)))
      const [x, y] = radarToCanvas(entry, drawn.map!)(replay.players.at(player)!.x.at(f)!, replay.players.at(player)!.y.at(f)!)
      marks.push(drawn.dots.find((d) => Math.hypot(d.x - x, d.y - y) < TOLERANCE_PX)?.mark)
    }
    // Every dot found, with an arrow when hollow, and all the same
    expect([-1, 0, 1], `player ${player}, frame ${from - 2}`).toContain(marks[0])
    expect(marks, `player ${player}, frames ${from} to ${to}`).toEqual(marks.map(() => marks[0]))
  }
})

test('a death on another floor has a dark outline, one on the floor shown a white one', async ({ request, replayPage }) => {
  test.setTimeout(90_000)
  const { replay, entry, truth } = await load(request, DEMOS.vertigo)
  await open(replayPage, DEMOS.vertigo.file)
  const seen = new Set<boolean>()
  for (const shown of truth.numbers) {
    await replayPage.floor(shown).click()
    for (const round of replay.rounds.slice(0, 6)) {
      const tick = tickOf(replay, Math.floor((round.endTick - replay.firstTick) / replay.sampleEvery))
      const drawn = readFrame(await replayPage.frameAt(tick))
      const toCanvas = radarToCanvas(entry, drawn.map!)
      const deaths = deathsSoFar(replay, tick)
      expect(drawn.bodies, `round ${round.number}`).toHaveLength(deaths.length)
      for (const death of deaths) {
        if (death.x === null || death.y === null || death.z === null) continue
        const mark = truth.mark(death.x, death.y, death.z, shown)
        if (mark === null) continue
        const [x, y] = toCanvas(death.x, death.y)
        const over = drawn.bodies.filter((b) => distanceToTrunk(b, x, y) < TOLERANCE_PX)
        expect(over.some((b) => b.dark === (mark !== 0)), `floor ${shown}, round ${round.number}, player ${death.victim}, dead at height ${death.z}`).toBe(true)
        seen.add(mark !== 0)
      }
    }
  }
  expect(seen.size, 'deaths on the floor shown and on another').toBe(2)
})

test.describe('the switch', () => {
  test.use({ allowedProblems: /radars\/|Failed to load resource/ })
  const screens = [
    { name: 'a PC', size: { width: 1440, height: 800 }, corner: 'right' },
    { name: 'an upright phone', size: { width: 390, height: 664 }, corner: 'left' },
    { name: 'a phone held sideways', size: { width: 844, height: 390 }, corner: 'left' },
  ] as const
  for (const { name, size, corner } of screens) {
    test(`on ${name}: in the bottom ${corner} corner of the map, hiding no player, and the map as large as without it`, async ({ page, request, replayPage }) => {
      test.setTimeout(120_000)
      await page.setViewportSize(size)
      for (const demo of Object.values(games)) {
        const { replay } = await load(request, demo)
        // Without the pictures of the other floors there is no switch: the map's size to keep
        await page.route('**/radars/*_{lower,higher1}.png', (route) => route.abort())
        await open(replayPage, demo.file)
        await expect(replayPage.floors).toHaveCount(0)
        const alone = await replayPage.mapDraw()
        await page.unrouteAll()
        await open(replayPage, demo.file)
        const drawn = await replayPage.mapDraw()
        expect([drawn.dx, drawn.dy, drawn.dw, drawn.dh], `${demo.map}: the map's place and size`).toEqual([alone.dx, alone.dy, alone.dw, alone.dh])
        const [box, map] = [(await replayPage.floors.boundingBox())!, (await replayPage.canvas.boundingBox())!]
        // On a PC right above the button of the 3D view, which has the corner itself (IX-102)
        const foot = corner === 'right' ? (await replayPage.viewSwitch.boundingBox())!.y - 8 : map.y + map.height
        expect(Math.abs(box.y + box.height - foot), `${demo.map}: at the bottom`).toBeLessThan(2)
        expect(Math.abs(corner === 'left' ? box.x - map.x : box.x + box.width - map.x - map.width), `${demo.map}: at the ${corner}`).toBeLessThan(2)
        const buttons = await replayPage.floors.getByRole('button').all()
        for (const button of buttons) expect((await button.boundingBox())!.height, 'high enough for a finger').toBeGreaterThanOrEqual(33)
        for (const f of framesInPlay(replay, 12)) {
          for (const dot of readFrame(await replayPage.frameAt(tickOf(replay, f))).dots) {
            if (isInside(box, map.x + dot.x, map.y + dot.y)) await expectSeen(page, map.x + dot.x, map.y + dot.y, dot, `${demo.map}, frame ${f}`)
          }
        }
      }
    })
  }

  test('a player at its place is drawn over it, and it is still pressed there', async ({ page, request, replayPage }) => {
    await page.setViewportSize({ width: 390, height: 664 })
    const { replay } = await load(request, DEMOS.lakeOld)
    // Round 7, 51 seconds in: a Terrorist stands in the map's corner, over the button of floor 1
    const tick = replay.rounds.at(6)!.startTick + 51.14 * replay.demo.tickRate
    await open(replayPage, DEMOS.lakeOld.file)
    const drawn = readFrame(await replayPage.frameAt(tick))
    const [box, map] = [(await replayPage.floors.boundingBox())!, (await replayPage.canvas.boundingBox())!]
    const over = drawn.dots.filter((dot) => isInside(box, map.x + dot.x, map.y + dot.y))
    expect(over.length, 'players at the place of the switch').toBeGreaterThan(0)
    for (const dot of over) await expectSeen(page, map.x + dot.x, map.y + dot.y, dot, 'over the switch')
    await page.mouse.click(map.x + over[0].x, map.y + over[0].y)
    await expect(replayPage.map).toHaveAttribute('data-floor', '1')
  })

  test('after a click on a floor the space bar pauses the replay, as after any other click', async ({ page, replayPage }) => {
    await replayPage.goto(DEMOS.vertigo.file)
    await replayPage.ready()
    await replayPage.floor(-1).click()
    await expect(replayPage.map).toHaveAttribute('data-floor', '-1')
    await page.keyboard.press('Space')
    await expect.poll(async () => (await replayPage.hook())!.playing).toBe(false)
    await expect(replayPage.map).toHaveAttribute('data-floor', '-1')
  })

  test('works with the keyboard, and keeps the floor while the replay plays, goes to another round and the phone turns', async ({ page, replayPage }) => {
    await page.setViewportSize({ width: 390, height: 664 })
    await replayPage.goto(DEMOS.vertigo.file)
    await replayPage.ready()
    await expect(replayPage.floor(0)).toHaveAttribute('aria-pressed', 'true')

    await replayPage.floor(-1).focus()
    await page.keyboard.press('Enter')
    await expect(replayPage.map).toHaveAttribute('data-floor', '-1')
    // The space bar presses the switch's buttons, though it plays and pauses the replay everywhere else
    await replayPage.floor(0).focus()
    await page.keyboard.press('Space')
    await expect(replayPage.map).toHaveAttribute('data-floor', '0')
    expect((await replayPage.hook())!.playing, 'the replay plays on').toBe(true)
    await replayPage.floor(-1).click()
    await expect(replayPage.floor(-1)).toHaveAttribute('aria-pressed', 'true')
    // Pressed again, it stays
    await replayPage.floor(-1).click()
    await expect(replayPage.map).toHaveAttribute('data-floor', '-1')

    await replayPage.rounds.getByRole('button').nth(1).click()
    await expect(replayPage.roundLabel).toHaveText('Round 2')
    const before = (await replayPage.hook())!.tick
    await expect.poll(async () => (await replayPage.hook())!.tick, 'plays on').toBeGreaterThan(before)
    await page.setViewportSize({ width: 844, height: 390 })
    await expect(page.getByTestId('replay-viewer')).toHaveAttribute('data-layout', 'sideways')
    await expect(replayPage.map).toHaveAttribute('data-floor', '-1')
  })

  test('is not there on a map with one floor, and a floor in its address gets a warning', async ({ replayPage }) => {
    await replayPage.goto(DEMOS.quickInferno.file, '?floor=-1')
    await replayPage.ready()
    await expect(replayPage.floors).toHaveCount(0)
    await expect(replayPage.map).toHaveAttribute('data-floor', '0')
    await expect(replayPage.page.locator('.SnackbarItem-variantWarning')).toContainText('floor "-1" cannot be shown')
  })
})

test.describe('with a picture missing', () => {
  test.use({ allowedProblems: /radars\/de_palais_|Failed to load resource/ })

  test("the page draws the main floor alone, as the game's picture has it", async ({ page, request, replayPage }) => {
    const { entry, truth } = await load(request, DEMOS.palais)
    await page.route(`**/radars/${truth.images[2]}`, (route) => route.fulfill({ status: 404 }))
    await open(replayPage, DEMOS.palais.file, '?floor=1')

    await expect(replayPage.floors).toHaveCount(0)
    await expect(replayPage.map).toHaveAttribute('data-floor', '0')
    // A place only the first floor lights: nearly black on the main floor's own picture, and here too
    const toCanvas = radarToCanvas(entry as IRadarEntry, await replayPage.mapDraw())
    const places = litOn(truth, 1, true)
    const colours = await replayPage.mapColours(places.map(([px, py]) => toCanvas(entry.pos_x + (px + 0.5) * entry.scale, entry.pos_y - (py + 0.5) * entry.scale)))
    colours.forEach((colour, i) => colour.forEach((value, c) => expect(Math.abs(value - truth.pictures[0].colour(...places.at(i)!).at(c)!), `place ${places.at(i)!.join(' ')}: ${colour.join(' ')}`).toBeLessThan(8)))
  })
})

test.describe('in the address', () => {
  const toast = (replayPage: ReplayPage) => replayPage.page.locator('.SnackbarItem-variantWarning')

  test('a floor opens the replay on it, with a round and a time', async ({ replayPage }) => {
    await replayPage.goto(DEMOS.vertigo.file, '?round=2&t=20&floor=-1')
    expect((await replayPage.ready()).round).toBe(2)
    await expect(replayPage.map).toHaveAttribute('data-floor', '-1')
    await expect(replayPage.floor(-1)).toHaveAttribute('aria-pressed', 'true')
    await expect(toast(replayPage)).toHaveCount(0)
  })

  test('a floor the map does not have: a warning, and the main floor', async ({ replayPage }) => {
    for (const floor of ['2', 'x']) {
      await replayPage.goto(DEMOS.vertigo.file, `?floor=${floor}`)
      await replayPage.ready()
      await expect(toast(replayPage)).toContainText(`no floor "${floor}" (it has \u22121, 0)`)
      await expect(replayPage.map).toHaveAttribute('data-floor', '0')
    }
  })

  test('Share gives the moment on the floor shown, and the link opens there', async ({ page, replayPage }) => {
    await page.addInitScript(() => Object.defineProperty(document, 'visibilityState', { get: () => 'hidden', configurable: true }))
    await replayPage.goto(DEMOS.palais.file, '?round=3&t=12.25')
    await replayPage.ready()
    await replayPage.floor(2).click()
    await replayPage.share.click()
    const link = await replayPage.shareLink('moment').inputValue()
    expect(link).toMatch(/\?round=3&t=12\.25&floor=2$/)
    await expect(replayPage.shareDialog).toContainText(', floor 2')
    await expect(replayPage.shareLink('replay'), 'the whole replay, from its start on the main floor').not.toHaveValue(/floor/)

    const { tick } = (await replayPage.hook())!
    await page.goto('about:blank')
    await page.goto(link)
    expect(Math.abs((await replayPage.ready()).tick - tick)).toBeLessThan(1)
    await expect(replayPage.map).toHaveAttribute('data-floor', '2')

    // On the main floor the link says nothing of floors
    await replayPage.floor(0).click()
    await replayPage.share.click()
    await expect(replayPage.shareLink('moment')).toHaveValue(/\?round=3&t=12\.25$/)
  })
})
