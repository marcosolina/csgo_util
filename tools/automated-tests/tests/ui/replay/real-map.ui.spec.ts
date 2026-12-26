import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PNG } from 'pngjs'
import { test, expect } from '../../../fixtures/test'
import { alterReplay } from '../../../lib/alteredReplay'
import { DEMOS, REPLAY_DEMOS } from '../../../lib/demos'
import { floorTruth } from '../../../lib/mapFloors'
import { playerFloors } from '../../../lib/playerFloors'
import { framesInPlay, livingAt, tickOf, type IReplay } from '../../../lib/replay'
import { OVER_GROUND, projectionOf, PULL } from '../../../lib/three'
import { ReplayPage } from '../../../pages/ReplayPage'
import { REAL_MAPS, realMapSurfaces } from '../../../services/dem-manager/realMaps'
import { waitForReplay } from '../../../services/dem-manager/replays'
import { radarIndex } from '../../../services/ui/maps'

// The map's real walls in the 3D view (IX-130), and what a player sees between them (IX-020): one floor open, the chosen
// player's or the one of a button, or all of them apart; everybody where the demo puts them; the 3D view of before while
// a map is being made, or cannot be; the picture in the corner from the player's own eyes; and nothing of it on a phone.
test.use({ launchOptions: { args: ['--enable-gpu', ...(process.env.IXIGO_TESTS_HEADED === '1' ? ['--start-maximized'] : [])] } })

const lake = DEMOS.lakeNew
const mirage = DEMOS.mirageFit
const vertigo = DEMOS.vertigo
const bank = DEMOS.bank
/** Frames (8 a second) a player's floor must have been the same around a moment. */
const SETTLED = 7

/** The part of the pixels of two pictures of the same size that are clearly another colour, everywhere or in a box: left, top, right, bottom. */
function differing(one: PNG, two: PNG, [left, top, right, bottom] = [0, 0, one.width, one.height]): number {
  let [seen, other] = [0, 0]
  for (let y = Math.max(0, Math.round(top)); y < Math.min(one.height, bottom); y++) {
    for (let x = Math.max(0, Math.round(left)); x < Math.min(one.width, right); x++) {
      const i = (y * one.width + x) * 4
      seen++
      if ([0, 1, 2].some((k) => Math.abs(one.data.readUInt8(i + k) - two.data.readUInt8(i + k)) > 40)) other++
    }
  }
  return other / seen
}

type Colour = [number, number, number]
const colourAt = (picture: PNG, x: number, y: number): Colour => {
  const at = (Math.round(y) * picture.width + Math.round(x)) * 4
  return [picture.data.readUInt8(at), picture.data.readUInt8(at + 1), picture.data.readUInt8(at + 2)]
}
/** The page's own background, where nothing is drawn. */
const isBackground = (colour: Colour) => Math.max(...colour.map((value) => Math.abs(value - 18))) < 7
/** Clearly of a colour, not a grey; and as good as white, as a surface is that has no picture. */
const isTinted = (colour: Colour) => Math.max(...colour) - Math.min(...colour) > 0.2 * Math.max(...colour)
const isPale = (colour: Colour) => Math.min(...colour) > 170 && Math.max(...colour) - Math.min(...colour) < 30
/** A man's own colour in full, whatever light is on him: seen through a wall, or drawn faintly, it is mixed with what is there. */
const isInFull = (team: 'CT' | 'T', [red, , blue]: Colour) => (team === 'T' ? red > 90 && red > 3.6 * blue : blue > 90 && blue > 2.2 * red)
const shareOf = <T>(all: T[], is: (one: T) => boolean) => all.filter(is).length / Math.max(1, all.length)
const median = (numbers: number[]) => numbers.toSorted((a, b) => a - b).at(Math.floor(numbers.length / 2))!

const isPhone = () => test.info().project.name === 'ui-phone'

test('a phone gets what it had, and asks for nothing of the real map', async ({ page, replayPage }) => {
  test.skip(!isPhone(), 'on a phone')
  const asked: string[] = []
  page.on('request', (request) => {
    if (request.url().includes('/real-maps/')) asked.push(request.url())
  })
  replayPage.useRealMaps()
  await replayPage.goto(lake.file, '?view=3d')
  await replayPage.ready()
  const drawn = await replayPage.threeShown()
  await page.waitForTimeout(3000)
  expect(asked).toEqual([])
  expect(drawn.real).toBeUndefined()
  await expect(replayPage.follow).toHaveCount(0)
  await expect(replayPage.eyes).toHaveCount(0)
  await expect(replayPage.cards.first().getByRole('button')).toHaveCount(0)
})

test.describe('on a PC', () => {
  test.skip(() => isPhone(), 'a phone does not get the real maps')

  for (const [name, demo] of Object.entries({ Lake: lake, Museum: REPLAY_DEMOS.museum, Safehouse: REPLAY_DEMOS.safehouse, Westwood: REPLAY_DEMOS.westwood })) test(`${name}: one floor of the real map is open, the chosen player's; everybody is where the demo puts them, who is over it, or hidden under it, faint`, async ({ request, replayPage }) => {
    test.setTimeout(150_000)
    const replay = (await waitForReplay(request, demo.file)).json as IReplay
    const entry = (await radarIndex(request))[demo.map]
    const truth = (await floorTruth(request, entry, demo.map))!
    const floors = replay.players.map((_, i) => playerFloors(replay, truth, i))
    const settledOn = (player: number, frame: number) => {
      const around = new Set(Array.from({ length: 2 * SETTLED + 1 }, (_, i) => floors.at(player)!(frame - SETTLED + i)))
      return around.size === 1 ? [...around][0] : null
    }
    replayPage.useRealMaps()
    await replayPage.recordDrawing()
    await replayPage.goto(demo.file, '?view=3d')
    await replayPage.ready()
    await replayPage.realShown()
    // The house the floors are of, on the radar's picture; Westwood's are all over the map
    const [left, top, right, bottom] = entry.floors_within ?? [-Infinity, -Infinity, Infinity, Infinity]
    const isInHouse = ({ x, y }: { x: number; y: number }) => {
      const [across, down] = [(x - entry.pos_x) / entry.scale, (entry.pos_y - y) / entry.scale]
      return across > left - 12 && across < right + 12 && down > top - 12 && down < bottom + 12
    }
    let followed = 0
    let elsewhere = 0
    let inTheOpen = 0
    for (const frame of framesInPlay(replay, 14)) {
      const tick = tickOf(replay, frame)
      const living = livingAt(replay, frame)
      const chosen = living.at(frame % living.length)!.index
      await replayPage.card(chosen).click()
      const { drawn } = await replayPage.threeAt(tick, replay.demo.tickRate)
      expect(drawn.real, `tick ${tick}`).toBeDefined()
      expect(drawn.living.map((man) => man.player).sort()).toEqual(living.map((p) => p.index).sort())
      expect(drawn.living.filter((man) => man.isChosen).map((man) => man.player)).toEqual([chosen])
      const on = settledOn(chosen, frame)
      if (on !== null) {
        followed++
        expect(drawn.real!.open, `tick ${tick}: open where ${replay.players.at(chosen)!.name} is`).toBe(on)
        await expect(replayPage.floor(on)).toHaveAttribute('aria-pressed', 'true')
      }
      for (const p of living) {
        const man = drawn.living.find((m) => m.player === p.index)!
        expect(Math.hypot(man.at[0] - p.x, man.at[1] - p.y), `tick ${tick}, ${p.player.name}`).toBeLessThan(0.1)
        expect(man.at[2] - OVER_GROUND - p.z, `tick ${tick}, ${p.player.name}: at their own height, the floors together`).toBeCloseTo(0, 1)
        const floor = settledOn(p.index, frame)
        if (floor === null) continue
        const where = `tick ${tick}, ${p.player.name} on floor ${floor}, open at ${drawn.real!.open}`
        const isBeside = floor === 0 && !isInHouse(p)
        // Under the open floor either is right, by whether its ground is over them (the stairs have none); beside the house nothing is
        if (floor >= drawn.real!.open! || isBeside) expect(man.isElsewhere, where).toBe(!isBeside && floor > drawn.real!.open!)
        if (floor < drawn.real!.open! && isBeside) inTheOpen++
        if (man.isElsewhere) elsewhere++
      }
    }
    expect(followed, 'moments the open floor was checked at').toBeGreaterThan(7)
    expect(elsewhere, 'somebody over the open floor, or hidden under it').toBeGreaterThan(0)
    if (entry.floors_within) expect(inTheOpen, 'somebody beside the house, seen as they are, while its upper floor is open').toBeGreaterThan(0)
  })

  for (const [name, demo] of Object.entries({ Museum: REPLAY_DEMOS.museum, Safehouse: REPLAY_DEMOS.safehouse, Westwood: REPLAY_DEMOS.westwood })) test(`${name}: each floor's button opens that floor of the real map, whoever is chosen: its ground drawn, and nothing of the one over it`, async ({ request, replayPage }) => {
    const replay = (await waitForReplay(request, demo.file)).json as IReplay
    const truth = (await floorTruth(request, (await radarIndex(request))[demo.map], demo.map))!
    // The upper floor's ground where the main one is right under it
    const places = truth.groundOf(1).filter(([x, y, z]) => truth.floorUnder(x, y, z - 90) === 0)
    expect(places.length, 'places with a storey over another').toBeGreaterThan(20)
    replayPage.useRealMaps()
    await replayPage.recordDrawing()
    await replayPage.goto(demo.file, '?view=3d')
    await replayPage.ready()
    await replayPage.realShown()
    for (const floor of [1, 0]) {
      await replayPage.follow.click()
      await replayPage.floor(floor).click()
      await expect(replayPage.floor(floor)).toHaveAttribute('aria-pressed', 'true')
      await expect(replayPage.follow, 'the button is held, not the player').toHaveAttribute('aria-pressed', 'false')
      for (const frame of framesInPlay(replay, 5)) {
        await replayPage.card(livingAt(replay, frame).at(0)!.index).click()
        const { drawn } = await replayPage.threeAt(tickOf(replay, frame), replay.demo.tickRate)
        expect(drawn.real!.open, `frame ${frame}: the floor of the button`).toBe(floor)
      }
      const tops = await replayPage.topsAt(places.map(([x, y]) => [x, y]))
      // Walls and what stands on a floor are higher than its ground, and stairs are between the two: by the place in the middle
      const over = median(tops.map((top, i) => top - places.at(i)![2]))
      const where = `floor ${floor} open: how high the map is drawn against the upper floor's ground, where one storey is over the other`
      if (floor === 1) expect(Math.abs(over), where).toBeLessThan(20)
      else expect(over, where).toBeLessThan(-100)
    }
  })

  test('who is beside the house is seen in full while the floor under the main one is open, and who is in it over that floor faintly', async ({ request, replayPage }) => {
    test.setTimeout(120_000)
    const replay = (await waitForReplay(request, lake.file)).json as IReplay
    const entry = (await radarIndex(request))[lake.map]
    const truth = (await floorTruth(request, entry, lake.map))!
    const [left, top, right, bottom] = entry.floors_within!
    // Clearly out of the house, or in it, for a second: in pixels of the radar, of five units each
    const placeOf = (player: number, frame: number): 'in' | 'beside' | null => {
      const { x, y, z } = replay.players.at(player)!
      const places = [-8, -4, 0, 4, 8].map((d) => {
        const [across, down] = [((x.at(frame + d) ?? NaN) - entry.pos_x) / entry.scale, (entry.pos_y - (y.at(frame + d) ?? NaN)) / entry.scale]
        if (across < left - 12 || across > right + 12 || down < top - 12 || down > bottom + 12) return 'beside'
        return across > left + 6 && across < right - 6 && down > top + 6 && down < bottom - 6 && truth.floorAt(z.at(frame + d) ?? NaN) === 1 ? 'in' : null
      })
      return places.every((place) => place === places[0]) ? places[0] : null
    }
    replayPage.useRealMaps()
    await replayPage.recordDrawing()
    await replayPage.goto(lake.file, '?view=3d')
    await replayPage.ready()
    await replayPage.realShown()
    await replayPage.floor(-1).click()
    let [upstairsMet, besideMet] = [0, 0]
    const frames = framesInPlay(replay, 200)
    // Some moments with somebody upstairs, and some of any
    const upstairs = frames.filter((frame) => livingAt(replay, frame).some((p) => placeOf(p.index, frame) === 'in'))
    for (const frame of [...upstairs.filter((_, i) => i % Math.ceil(upstairs.length / 6) === 0), ...framesInPlay(replay, 20)]) {
      const { drawn } = await replayPage.threeAt(tickOf(replay, frame), replay.demo.tickRate)
      expect(drawn.real!.open).toBe(-1)
      for (const man of drawn.living) {
        const place = placeOf(man.player, frame)
        if (place === null) continue
        expect(man.isElsewhere, `frame ${frame}, player ${man.player}, ${place} the house`).toBe(place === 'in')
        if (place === 'in') upstairsMet++
        else besideMet++
      }
    }
    expect(besideMet, 'players beside the house').toBeGreaterThan(10)
    expect(upstairsMet, 'players on its ground floor or upstairs').toBeGreaterThan(2)
  })

  test('a smoke and a fire beside the house are as thick with the floor under the main one open, and in it over that floor thinner', async ({ page, request, replayPage }) => {
    const replay = (await waitForReplay(request, lake.file)).json as IReplay
    const entry = (await radarIndex(request))[lake.map]
    const truth = (await floorTruth(request, entry, lake.map))!
    const [left, top, right, bottom] = entry.floors_within!
    const second = replay.demo.tickRate
    /** How far out of the house a place is, in pixels of the radar; less than none in it */
    const outOf = (x: number, y: number) => {
      const [across, down] = [(x - entry.pos_x) / entry.scale, (entry.pos_y - y) / entry.scale]
      return Math.max(left - across, across - right, top - down, down - bottom)
    }
    // In this game they all burst in the house: one of each, and a copy of it where somebody stood outside
    const outside = framesInPlay(replay, 200).flatMap((frame) => livingAt(replay, frame).filter(({ x, y, z }) => outOf(x, y) > 40 && truth.floorsOn(x, y, z).includes(0)))
    expect(outside.length, 'places where somebody stood beside the house').toBeGreaterThan(5)
    const pairs = (['puffs', 'flames'] as const).map((kind, i) => {
      const types = kind === 'puffs' ? ['smoke'] : ['molotov', 'incendiary']
      const inside = replay.grenades.find((g) => types.includes(g.type) && g.detonateTick !== null && (g.endTick ?? 0) > g.detonateTick + 5 * second && outOf(g.x ?? Infinity, g.y ?? Infinity) < -6)!
      const { x, y, z } = outside.at(i === 0 ? 0 : -1)!
      return { kind, inside, beside: { ...inside, thrower: null, path: [], x, y, z } }
    })
    await alterReplay(page, (all) => ({ ...all, grenades: pairs.flatMap(({ inside, beside }) => [inside, beside]).toSorted((a, b) => a.throwTick - b.throwTick) }))
    replayPage.useRealMaps()
    await replayPage.recordDrawing()
    await replayPage.goto(lake.file, '?view=3d')
    await replayPage.ready()
    await replayPage.realShown()
    /** How thick each is at its thickest: of a pair the one in the house, then the one beside it */
    const thickness = async (floor: number) => {
      await replayPage.floor(floor).click()
      const all: number[] = []
      for (const { kind, inside, beside } of pairs) {
        const { drawn } = await replayPage.threeAt(inside.detonateTick! + 3 * second, second)
        for (const { x, y } of [inside, beside]) {
          const near = drawn[kind].filter(({ at }) => Math.hypot(at[0] - x!, at[1] - y!) < 260)
          expect(near.length, `${kind} at ${x}, ${y}`).toBeGreaterThan(8)
          all.push(Math.max(...near.map(({ opacity }) => opacity)))
        }
      }
      return all
    }
    const inFull = await thickness(1)
    const shares = (await thickness(-1)).map((thick, i) => thick / inFull.at(i)!)
    for (const i of [1, 3]) expect(shares.at(i), `beside the house, of a smoke and a fire: ${shares.join(', ')}`).toBeCloseTo(1)
    for (const i of [0, 2]) expect(shares.at(i), `in the house, of a smoke and a fire: ${shares.join(', ')}`).toBeLessThan(0.5)
  })

  test('the walls, the ground and the sky are drawn: under everybody seen from above, and all over what a player sees', async ({ request, replayPage }) => {
    const replay = (await waitForReplay(request, mirage.file)).json as IReplay
    replayPage.useRealMaps()
    await replayPage.recordDrawing()
    await replayPage.goto(mirage.file, '?view=3d')
    await replayPage.ready()
    await replayPage.realShown()
    const isEmpty = ([r, g, b]: number[]) => Math.max(Math.abs(r - 18), Math.abs(g - 18), Math.abs(b - 18)) < 7
    let spots = 0
    let grounded = 0
    const colourful: number[] = []
    const tinted: number[] = []
    const frames = framesInPlay(replay, 6)
    for (const frame of frames) {
      const living = livingAt(replay, frame)
      await replayPage.card(living.at(frame % living.length)!.index).click()
      const { drawn } = await replayPage.threeAt(tickOf(replay, frame), replay.demo.tickRate)
      const picture = PNG.sync.read(await replayPage.page.getByTestId('replay-canvas').screenshot())
      const pixel = (x: number, y: number) => [...picture.data.subarray((Math.round(y) * picture.width + Math.round(x)) * 4).subarray(0, 3)]
      const toCanvas = projectionOf(drawn, picture)
      for (const { at } of drawn.living) {
        // Before their feet, where no name and no body is
        const [x, y] = toCanvas(at)
        for (const [dx, dy] of [[-14, 12], [0, 16], [14, 12]]) {
          if (x + dx < 0 || x + dx >= picture.width || y + dy < 0 || y + dy >= picture.height) continue
          spots++
          if (!isEmpty(pixel(x + dx, y + dy))) grounded++
        }
      }
      const seen = await replayPage.eyes.locator('canvas').evaluate((canvas: HTMLCanvasElement) => {
        const { data } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height)
        const colours = new Set<number>()
        let empty = 0
        for (let i = 0; i < data.length; i += 4) {
          const [r, g, b] = data.subarray(i, i + 3)
          if (Math.max(Math.abs(r - 18), Math.abs(g - 18), Math.abs(b - 18)) < 3) empty++
          colours.add((r >> 3) * 1024 + (g >> 3) * 32 + (b >> 3))
        }
        return { empty: (4 * empty) / data.length, colours: colours.size }
      })
      // The surfaces have their pictures: without them they are white, in the many colours of the light alone
      const all = Array.from({ length: 90 * 60 }, (_, i) => pixel(((i % 90) * (picture.width - 1)) / 89, (Math.floor(i / 90) * (picture.height - 1)) / 59) as Colour).filter((colour) => !isBackground(colour))
      tinted.push(shareOf(all, isTinted))
      expect(shareOf(all, isPale), `frame ${frame}: what is as good as white, seen from above`).toBeLessThan(0.06)
      // Everywhere there is a wall, the ground or the sky, in the many colours of a photograph
      expect(seen.empty, `frame ${frame}: what is left empty`).toBeLessThan(0.05)
      colourful.push(seen.colours)
    }
    // Once somebody can stand in a smoke, and see nothing else
    expect(colourful.filter((colours) => colours > 150).length, `colours seen: ${colourful.join(', ')}`).toBeGreaterThanOrEqual(frames.length - 1)
    expect(spots).toBeGreaterThan(30)
    expect(grounded / spots, 'the ground at the players\' feet').toBeGreaterThan(0.85)
    expect(Math.min(...tinted), 'what is clearly of a colour, seen from above').toBeGreaterThan(0.45)
  })

  test('what has holes, what is painted on the ground and the water are drawn too', async ({ request, replayPage }) => {
    test.setTimeout(120_000)
    replayPage.useRealMaps()
    const show = async (file: string) => {
      const replay = (await waitForReplay(request, file)).json as IReplay
      await replayPage.goto(file, '?view=3d')
      await replayPage.ready()
      await replayPage.realShown()
      const seen = async (tick: number) => {
        await replayPage.pauseAt(tick)
        const picture = await replayPage.mapPicture()
        return { picture, toCanvas: projectionOf((await replayPage.threeDrawn())!, picture) }
      }
      return { tick: tickOf(replay, framesInPlay(replay, 3)[1]), seen }
    }
    const surfaces = await realMapSurfaces(request, REAL_MAPS.mirage)
    const { tick, seen } = await show(mirage.file)
    const { picture, toCanvas } = await seen(tick)
    // The broken edges of the holes in the walls, a picture with holes itself: as high as they are, where without them the ground is
    const holes = surfaces.filter(({ kind, name }) => kind === 'cutout' && name.includes('wall_hole')).flatMap(({ boxes }) => boxes)
    expect(holes.length, 'the holes in Mirage\'s walls').toBeGreaterThan(1)
    for (const [left, bottom, low, right, top, high] of holes) {
      const places = Array.from({ length: 12 * 12 }, (_, i): [number, number] => [left + ((right - left) * ((i % 12) + 0.5)) / 12, bottom + ((top - bottom) * (Math.floor(i / 12) + 0.5)) / 12])
      const tops = await replayPage.topsAt(places)
      expect(shareOf(tops, (at) => at > low + 15 && at < high + 5), `the edges of the hole at ${left}, ${bottom}`).toBeGreaterThan(0.4)
    }
    // The bomb sites' letters, sprayed on the ground in red
    const letters = surfaces.filter(({ kind, name }) => kind === 'overlay' && /bombsite_[ab]$/.test(name)).flatMap(({ boxes }) => boxes)
    expect(letters.length, 'the letters of Mirage\'s bomb sites').toBe(2)
    for (const [left, bottom, , right, top, high] of letters) {
      const inside = Array.from({ length: 40 * 40 }, (_, i) => toCanvas([left + ((right - left) * (i % 40)) / 39, bottom + ((top - bottom) * Math.floor(i / 40)) / 39, high]))
      expect(shareOf(inside, ([x, y]) => {
        const [red, green, blue] = colourAt(picture, x, y)
        return red > 1.7 * green && red > 1.7 * blue
      }), `the red of the letter at ${left}, ${bottom}`).toBeGreaterThan(0.1)
    }

    // Lake's water is never the same twice, and the land is
    const lakeSurfaces = await realMapSurfaces(request, REAL_MAPS.lake)
    const water = lakeSurfaces.filter(({ kind }) => kind === 'water').flatMap(({ boxes }) => boxes)
    const onLake = await show(lake.file)
    const [before, after] = [await onLake.seen(onLake.tick), await onLake.seen(onLake.tick + 200)]
    const places = Array.from({ length: 70 * 70 }, (_, i): [number, number] => [-1700 + 60 * (i % 70), -12300 + 60 * Math.floor(i / 70)])
    const level = water[0][2]
    const tops = await replayPage.topsAt(places)
    const moving = { water: [] as boolean[], land: [] as boolean[] }
    places.forEach(([x, y], i) => {
      const height = tops.at(i)!
      const isWater = height <= level + 1 && water.some(([left, bottom, , right, top]) => x > left && x < right && y > bottom && y < top)
      const [px, py] = before.toCanvas([x, y, isWater ? level : height])
      if (height < -1000 || px < 1 || py < 1 || px > before.picture.width - 2 || py > before.picture.height - 2) return
      const [one, two] = [colourAt(before.picture, px, py), colourAt(after.picture, px, py)]
      moving[isWater ? 'water' : 'land'].push(one.some((value, k) => Math.abs(value - two.at(k)!) > 2))
    })
    expect(Math.min(moving.water.length, moving.land.length), 'places of the water, and of the land').toBeGreaterThan(300)
    expect(shareOf(moving.water, Boolean), 'the water that moved').toBeGreaterThan(0.15)
    expect(shareOf(moving.land, Boolean), 'the land that did').toBeLessThan(0.1)
  })

  test('who is on the open floor is seen in full, who is elsewhere faintly', async ({ request, replayPage }) => {
    test.setTimeout(120_000)
    const replay = (await waitForReplay(request, vertigo.file)).json as IReplay
    replayPage.useRealMaps()
    await replayPage.recordDrawing()
    await replayPage.goto(vertigo.file, '?view=3d')
    await replayPage.ready()
    await replayPage.realShown()
    // With the lower floor open who is on the upper one stands in the open air: only how he is drawn makes him faint
    const inFull = { here: [] as number[], elsewhere: [] as number[] }
    for (const floor of [0, -1]) {
      await replayPage.floor(floor).click()
      for (const frame of framesInPlay(replay, 12)) {
        const { drawn } = await replayPage.threeAt(tickOf(replay, frame), replay.demo.tickRate)
        const picture = await replayPage.mapPicture()
        const toCanvas = projectionOf(drawn, picture)
        for (const { player, at: [x, y, z], size, isElsewhere } of drawn.living) {
          const [[footX, footY], [, headY]] = [toCanvas([x, y, z]), toCanvas([x, y, z + size])]
          const body = Array.from({ length: 8 * 3 }, (_, i): [number, number] => [footX + 0.1 * ((i % 3) - 1) * (footY - headY), footY - (0.15 + 0.107 * Math.floor(i / 3)) * (footY - headY)])
          const team = livingAt(replay, frame).find((p) => p.index === player)!.team
          inFull[isElsewhere ? 'elsewhere' : 'here'].push(shareOf(body, ([px, py]) => isInFull(team, colourAt(picture, px, py))))
        }
      }
    }
    expect(Math.min(inFull.here.length, inFull.elsewhere.length), 'men on the open floor, and elsewhere').toBeGreaterThan(20)
    // Some of them stand behind a wall, a box or somebody else
    expect(shareOf(inFull.here, (share) => share > 0.75), 'who is on the open floor in their full colour').toBeGreaterThan(0.6)
    expect(shareOf(inFull.elsewhere, (share) => share > 0.3), 'who is elsewhere in theirs').toBeLessThan(0.1)
  })

  test('everybody stands on the ground that is drawn, between walls cut over their heads, also with the floors apart', async ({ request, replayPage }) => {
    test.setTimeout(120_000)
    // One floor, where nothing is over anybody
    const flat = (await waitForReplay(request, mirage.file)).json as IReplay
    replayPage.useRealMaps()
    await replayPage.recordDrawing()
    await replayPage.goto(mirage.file, '?view=3d')
    await replayPage.ready()
    await replayPage.realShown()
    const under: number[] = []
    const walls: number[] = []
    for (const frame of framesInPlay(flat, 8)) {
      await replayPage.threeAt(tickOf(flat, frame), flat.demo.tickRate)
      for (const p of livingAt(flat, frame)) {
        under.push(...(await replayPage.topsAt([[p.x, p.y]])).map((top) => top - p.z))
        const around = Array.from({ length: 21 * 21 }, (_, i): [number, number] => [p.x + 24 * ((i % 21) - 10), p.y + 24 * (Math.floor(i / 21) - 10)])
        walls.push(...(await replayPage.topsAt(around)).map((top) => top - p.z))
      }
    }
    expect(under.length).toBeGreaterThan(20)
    expect(Math.abs(median(under)), 'the ground under their feet, in game units').toBeLessThan(6)
    // The walls are cut 110 over the ground: around them there are some as high as that, and few higher
    const seen = walls.filter((height) => height > -1000)
    expect(seen.filter((height) => height > 70 && height < 125).length / seen.length, 'walls higher than a player').toBeGreaterThan(0.03)

    // The house on Lake, its floors apart: who is upstairs stands on the floor that was lifted with them
    const replay = (await waitForReplay(request, lake.file)).json as IReplay
    const truth = (await floorTruth(request, (await radarIndex(request))[lake.map], lake.map))!
    const floors = replay.players.map((_, i) => playerFloors(replay, truth, i))
    await replayPage.goto(lake.file, '?view=3d')
    await replayPage.ready()
    await replayPage.realShown()
    await replayPage.apart.click()
    await replayPage.page.waitForTimeout(700)
    const upstairs = framesInPlay(replay, 200).flatMap((frame) =>
      livingAt(replay, frame)
        .filter((p) => Array.from({ length: 2 * SETTLED + 1 }, (_, i) => floors.at(p.index)!(frame - SETTLED + i)).every((floor) => floor === 1))
        .map((p) => ({ frame, player: p.index })),
    )
    const lifted: number[] = []
    for (const { frame, player } of upstairs.slice(0, 12)) {
      const { drawn } = await replayPage.threeAt(tickOf(replay, frame), replay.demo.tickRate)
      const man = drawn.living.find((one) => one.player === player)!
      lifted.push((await replayPage.topsAt([[man.at[0], man.at[1]]]))[0] - (man.at[2] - OVER_GROUND))
    }
    expect(lifted.length).toBeGreaterThan(5)
    expect(Math.abs(median(lifted)), 'the upper floor under who is upstairs, pulled up with them').toBeLessThan(30)
  })

  test('the walls drawn are those of the floor that is open, and of the map as it is held, at rest too', async ({ request, replayPage }) => {
    const replay = (await waitForReplay(request, lake.file)).json as IReplay
    const entry = (await radarIndex(request))[lake.map]
    replayPage.useRealMaps()
    await replayPage.recordDrawing()
    await replayPage.goto(lake.file, '?view=3d')
    await replayPage.ready()
    await replayPage.realShown()
    const { drawn } = await replayPage.threeAt(tickOf(replay, framesInPlay(replay, 3)[1]), replay.demo.tickRate)
    const picture = async () => {
      // At rest: what is kept of the map is laid on the canvas from the second frame on
      await replayPage.page.waitForTimeout(400)
      return PNG.sync.read(await replayPage.page.getByTestId('replay-canvas').screenshot())
    }
    const open = async (floor: number) => {
      await replayPage.floor(floor).click()
      // The button's own colour is not to be compared
      await replayPage.page.mouse.move(5, 5)
      return picture()
    }
    const [main, upper, cellar] = [await open(0), await open(1), await open(-1)]
    // Where the house is on the screen
    const [left, top, right, bottom] = entry.floors_within!
    const toCanvas = projectionOf(drawn, main)
    const corners = [[left, top], [right, top], [left, bottom], [right, bottom]].map(([across, down]) => toCanvas([entry.pos_x + across * entry.scale, entry.pos_y - down * entry.scale, 0]))
    const [xs, ys] = [corners.map(([x]) => x), corners.map(([, y]) => y)]
    const house: [number, number, number, number] = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
    expect(differing(main, upper, house), 'the upper floor open instead of the main one').toBeGreaterThan(0.15)
    expect(differing(main, cellar, house), 'the cellar open instead of the main one').toBeGreaterThan(0.15)
    expect(differing(upper, cellar, house)).toBeGreaterThan(0.15)
    expect(differing(main, await open(0)), 'the main floor again').toBeLessThan(0.005)
    // Turned by the hand, and at rest again
    const box = (await replayPage.page.getByTestId('replay-3d').boundingBox())!
    const turn = async (by: number) => {
      const [x, y] = [box.x + box.width * 0.6, box.y + 60]
      await replayPage.page.mouse.move(x, y)
      await replayPage.page.mouse.down()
      await replayPage.page.mouse.move(x + by, y, { steps: 8 })
      await replayPage.page.mouse.up()
      await replayPage.page.mouse.move(5, 5)
      return picture()
    }
    expect(differing(main, await turn(200)), 'turned').toBeGreaterThan(0.2)
    expect(differing(main, await turn(-200)), 'turned back').toBeLessThan(0.02)
  })

  test('on a screen of another scale the map stays under the players', async ({ browser, request }) => {
    const replay = (await waitForReplay(request, mirage.file)).json as IReplay
    // A window of its own: Playwright's sets a scale again at every screenshot, so these are the browser's own too
    const context = await browser.newContext({ viewport: null, deviceScaleFactor: undefined })
    try {
      const page = await context.newPage()
      const session = await context.newCDPSession(page)
      const moveToScreen = (deviceScaleFactor: number) => session.send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 900, deviceScaleFactor, mobile: false })
      await moveToScreen(1)
      const replayPage = new ReplayPage(page)
      replayPage.useRealMaps()
      await replayPage.goto(mirage.file, '?view=3d')
      await replayPage.ready()
      await replayPage.realShown()
      await replayPage.pauseAt(tickOf(replay, framesInPlay(replay, 3)[1]))
      const picture = async (scale: number) => {
        await page.waitForTimeout(800)
        const { x, y, width, height } = (await page.getByTestId('replay-canvas').boundingBox())!
        const { data } = await session.send('Page.captureScreenshot', { format: 'png', clip: { x, y, width: Math.floor(width), height: Math.floor(height), scale: 1 / scale } })
        return PNG.sync.read(Buffer.from(data, 'base64'))
      }
      const before = await picture(1)
      // The page keeps its size, and only what a pixel of it is changes
      for (const scale of [1.5, 1]) {
        await moveToScreen(scale)
        const now = await picture(scale)
        expect([now.width, now.height]).toEqual([before.width, before.height])
        expect(differing(before, now), `on a screen of scale ${scale}`).toBeLessThan(0.08)
      }
    } finally {
      await context.close()
    }
  })

  test('who is hidden under the floor that is open is faint, also where nobody can walk over them', async ({ request, replayPage }) => {
    test.setTimeout(120_000)
    const replay = (await waitForReplay(request, vertigo.file)).json as IReplay
    const truth = (await floorTruth(request, (await radarIndex(request))[vertigo.map], vertigo.map))!
    const floors = replay.players.map((_, i) => playerFloors(replay, truth, i))
    replayPage.useRealMaps()
    await replayPage.recordDrawing()
    await replayPage.goto(vertigo.file, '?view=3d')
    await replayPage.ready()
    await replayPage.realShown()
    await replayPage.floor(0).click()
    const under: boolean[] = []
    // The Terrorists' spawn is under a slab of the main floor, with nothing to walk on over it
    for (const frame of framesInPlay(replay, 30)) {
      const { drawn } = await replayPage.threeAt(tickOf(replay, frame), replay.demo.tickRate)
      for (const man of drawn.living) {
        const around = new Set(Array.from({ length: 2 * SETTLED + 1 }, (_, i) => floors.at(man.player)!(frame - SETTLED + i)))
        if (around.size > 1) continue
        if (around.has(-1)) under.push(man.isElsewhere)
        else expect(man.isElsewhere, `frame ${frame}, player ${man.player} on the open floor`).toBe(false)
      }
    }
    expect(under.length, 'players on the lower floor').toBeGreaterThan(20)
    // The others are in the open there, in plain sight
    expect(under.filter(Boolean).length / under.length).toBeGreaterThan(0.7)
  })

  test('who is hidden under a floor stays faint in a jump and on a box', async ({ request, replayPage }) => {
    const replay = (await waitForReplay(request, bank.file)).json as IReplay
    replayPage.useRealMaps()
    await replayPage.recordDrawing()
    await replayPage.goto(bank.file, '?view=3d')
    await replayPage.ready()
    await replayPage.realShown()
    await replayPage.floor(1).click()
    // Under the bank's roof, on their way over its counters
    const player = 4
    for (let frame = 3470; frame <= 3494; frame += 2) {
      const { drawn } = await replayPage.threeAt(tickOf(replay, frame), replay.demo.tickRate)
      expect(drawn.living.find((man) => man.player === player)?.isElsewhere, `frame ${frame}, ${replay.players.at(player)!.z.at(frame)} high`).toBe(true)
    }
  })

  test('who has joined and is not in the round yet sees nothing, and not what the player before them saw', async ({ request, replayPage }) => {
    // Half a minute of it is the map coming; twice that while the PC is in use
    test.setTimeout(120_000)
    const bare = DEMOS.cobblestoneCsgo
    const replay = (await waitForReplay(request, bare.file)).json as IReplay
    // Somebody has a card while they are not in the game: neither alive, nor killed since the round began
    const isWaiting = (index: number, frame: number) => {
      const p = replay.players.at(index)!
      const start = replay.rounds.findLast((round) => round.startTick <= tickOf(replay, frame))!.startTick
      return p.alive.at(frame) !== 1 && !replay.kills.some((kill) => kill.victim === index && kill.tick >= start && kill.tick <= tickOf(replay, frame))
    }
    replayPage.useRealMaps()
    await replayPage.goto(bare.file, '?view=3d')
    await replayPage.ready()
    await replayPage.realShown()
    const frame = 400
    await replayPage.pauseAt(tickOf(replay, frame))
    await replayPage.page.waitForTimeout(300)
    const cards = await replayPage.cards.evaluateAll((all) => all.map((card) => Number((card as HTMLElement).dataset.player)))
    const newcomer = cards.find((index) => isWaiting(index, frame))
    expect(newcomer, 'somebody with a card who is not in the round').toBeDefined()
    await replayPage.card(livingAt(replay, frame)[0].index).click()
    await expect.poll(async () => (await replayPage.eyesDrawn())?.player).toBe(livingAt(replay, frame)[0].index)
    await expect(replayPage.page.getByTestId('replay-eyes-none')).toHaveCount(0)
    await replayPage.card(newcomer!).click()
    await expect(replayPage.page.getByTestId('replay-eyes-none')).toBeVisible()
    expect(await replayPage.eyesDrawn()).toBeNull()
    const isEmpty = await replayPage.eyes.locator('canvas').evaluate((canvas: HTMLCanvasElement) => canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data.every((value) => value === 0))
    expect(isEmpty, 'nothing of the picture before').toBe(true)
  })

  test('the page keeps sixty frames a second with the real map and what a player sees', async ({ replayPage }) => {
    test.setTimeout(120_000)
    replayPage.useRealMaps()
    await replayPage.goto(mirage.file, '?view=3d')
    await replayPage.ready()
    await replayPage.realShown()
    await replayPage.cards.first().click()
    await expect(replayPage.eyes).toBeVisible()
    expect((await replayPage.hook())!.playing).toBe(true)
    const framesASecond = () =>
      replayPage.page.evaluate(async () => {
        const times: number[] = []
        for (const until = performance.now() + 2000; performance.now() < until; ) times.push(await new Promise<number>((resolve) => requestAnimationFrame(resolve)))
        return (1000 * (times.length - 1)) / (times.at(-1)! - times[0])
      })
    // Other tests' browsers use the same graphics card meanwhile: a page that can does it in one of these stretches
    await expect.poll(framesASecond, { timeout: 60_000, intervals: [100] }).toBeGreaterThan(57)
    // Nor is what the player sees drawn less often than their aim is known (32 times a second) while the map is turned
    const picturesWhileTurned = async () => {
      const box = (await replayPage.page.getByTestId('replay-3d').boundingBox())!
      const [x, y] = [box.x + box.width * 0.6, box.y + 60]
      await replayPage.page.mouse.move(x, y)
      await replayPage.page.mouse.down()
      const counted = replayPage.page.evaluate(async () => {
        const page = window as unknown as { __ixigoReplayEyes(): object | null; __ixigoReplay3d(): { hold: { turn: number } } }
        const [from, seen, turns] = [performance.now(), new Set<object | null>(), new Set<number>()]
        while (performance.now() - from < 2000) {
          await new Promise((resolve) => requestAnimationFrame(resolve))
          seen.add(page.__ixigoReplayEyes())
          turns.add(page.__ixigoReplay3d().hold.turn)
        }
        return { pictures: seen.size / 2, turns: turns.size / 2 }
      })
      let isCounting = true
      void counted.finally(() => (isCounting = false))
      for (let i = 1; isCounting; i++) await replayPage.page.mouse.move(x + 200 * Math.sin(i / 40), y)
      await replayPage.page.mouse.up()
      const { pictures, turns } = await counted
      return turns > 25 ? pictures : 0
    }
    await expect.poll(picturesWhileTurned, { timeout: 40_000, intervals: [100] }).toBeGreaterThan(32)
  })

  test('what a player sees is of the player chosen and of the moment shown while the replay stands still, the map turned or not', async ({ page, request, replayPage }) => {
    const replay = (await waitForReplay(request, lake.file)).json as IReplay
    replayPage.useRealMaps()
    await replayPage.goto(lake.file, '?view=3d')
    await replayPage.ready()
    await replayPage.realShown()
    const box = (await page.getByTestId('replay-3d').boundingBox())!
    const pixels = () => replayPage.eyes.locator('canvas').evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL())
    const frames = framesInPlay(replay, 8)
    let last = ''
    for (const [i, frame] of frames.entries()) {
      const living = livingAt(replay, frame)
      await replayPage.pauseAt(tickOf(replay, frame))
      for (const p of [living.at(i % living.length)!, living.at((i + 1) % living.length)!]) {
        if (i % 2 === 0) {
          await page.mouse.move(box.x + box.width * 0.6, box.y + 60)
          await page.mouse.down()
          await page.mouse.move(box.x + box.width * 0.6 + 10 + 5 * i, box.y + 60, { steps: 3 + i })
          await page.mouse.up()
        }
        await replayPage.card(p.index).click()
        await page.waitForTimeout(250)
        const eyes = (await replayPage.eyesDrawn())!
        expect(eyes.player, `frame ${frame}`).toBe(p.index)
        expect(Math.hypot(eyes.x - p.x, eyes.y - p.y), `frame ${frame}, ${p.player.name}`).toBeLessThan(0.1)
        const now = await pixels()
        expect(now === last, `frame ${frame}: another picture than the one before`).toBe(false)
        last = now
      }
    }
  })

  test('a floor chosen by its number stays open, Follow goes back to the player, and Apart pulls the floors apart', async ({ request, replayPage }) => {
    const replay = (await waitForReplay(request, lake.file)).json as IReplay
    replayPage.useRealMaps()
    await replayPage.recordDrawing()
    await replayPage.goto(lake.file, '?view=3d')
    await replayPage.ready()
    await replayPage.realShown()
    await expect(replayPage.follow, 'following from the start').toHaveAttribute('aria-pressed', 'true')
    await expect(replayPage.apart).toHaveAttribute('aria-pressed', 'false')
    const frames = framesInPlay(replay, 5)
    // The one it is open at already is held by its number too
    const { drawn: atFirst } = await replayPage.threeAt(tickOf(replay, frames[0]), replay.demo.tickRate)
    expect(atFirst.real!.open, 'the main floor, with nobody chosen').toBe(0)
    await replayPage.floor(0).click()
    await expect(replayPage.follow).toHaveAttribute('aria-pressed', 'false')
    await replayPage.follow.click()
    for (const number of [1, -1]) {
      await replayPage.floor(number).click()
      await expect(replayPage.follow).toHaveAttribute('aria-pressed', 'false')
      for (const frame of frames) {
        const { drawn } = await replayPage.threeAt(tickOf(replay, frame), replay.demo.tickRate)
        expect(drawn.real!.open).toBe(number)
      }
    }
    await replayPage.apart.click()
    await replayPage.page.waitForTimeout(700)
    const { drawn } = await replayPage.threeAt(tickOf(replay, frames[2]), replay.demo.tickRate)
    expect(drawn.real!.open).toBeNull()
    for (const p of livingAt(replay, frames[2])) {
      const lift = drawn.living.find((man) => man.player === p.index)!.at[2] - OVER_GROUND - p.z
      expect(Math.min(...[-1, 0, 1].map((floor) => Math.abs(lift - floor * PULL))), `${p.player.name} moved by ${lift}`).toBeLessThan(PULL / 2 + 1)
    }
    await replayPage.follow.click()
    await expect(replayPage.follow).toHaveAttribute('aria-pressed', 'true')
    await expect(replayPage.apart).toHaveAttribute('aria-pressed', 'false')
    // The flat map shows the floor chosen by hand, not the one followed
    await replayPage.floor(1).click()
    await replayPage.viewSwitch.click()
    await replayPage.flatShown()
    await expect(replayPage.map).toHaveAttribute('data-floor', '1')
  })

  test('while the map is being made the 3D view is the one of before, says so, and takes the real walls by itself', async ({ page, replayPage }) => {
    const answers = [{ state: 'WAITING_FOR_PLAYERS' }, { state: 'MAKING', step: 'the light' }, { state: 'MAKING', step: 'the pictures' }]
    let asked = 0
    replayPage.useRealMaps()
    // The page waits a minute while people play: shortened, or the test would
    await page.clock.install()
    await page.route(/\/demmanager\/real-maps\/[^/?]+$/, (route) => {
      const answer = answers.at(asked++)
      return answer ? route.fulfill({ status: 202, json: { stamp: null, step: null, ...answer } }) : route.continue()
    })
    await replayPage.goto(lake.file, '?view=3d')
    await replayPage.ready()
    const drawn = await replayPage.threeShown()
    expect(drawn.real).toBeUndefined()
    await expect(replayPage.realNote).toHaveAttribute('data-status', 'players')
    await expect(replayPage.follow, 'no floors to choose yet').toHaveCount(0)
    await page.clock.runFor(61_000)
    await expect(replayPage.realNote).toHaveAttribute('data-status', 'making')
    await page.clock.runFor(7_000)
    await page.clock.resume()
    const real = await replayPage.realShown()
    expect(real.real).toBeDefined()
    await expect(replayPage.realNote).toHaveCount(0)
    await expect(replayPage.follow).toBeVisible()
  })

  test('a map seen before comes from the browser, not from the server again, and is there within five seconds', async ({ playwright, launchOptions, baseURL }) => {
    test.setTimeout(150_000)
    // The suite's own browser keeps nothing on the disk, and too little in its memory for a map: this one does, as a person's
    const folder = await mkdtemp(join(tmpdir(), 'ixigo-tests-browser-'))
    const browser = await playwright.chromium.launchPersistentContext(folder, { ...launchOptions, headless: process.env.IXIGO_TESTS_HEADED !== '1', baseURL, viewport: { width: 1920, height: 1080 } })
    try {
      const visit = async () => {
        const page = await browser.newPage()
        const replayPage = new ReplayPage(page)
        replayPage.useRealMaps()
        await replayPage.goto(mirage.file, '?view=3d')
        // From the moment the page was opened
        const shown = await page.waitForFunction(() => (window as unknown as { __ixigoReplay3d?: () => { real?: unknown } | null }).__ixigoReplay3d?.()?.real && performance.now(), undefined, { polling: 'raf', timeout: 60_000 })
        const seconds = Number(await shown.jsonValue()) / 1000
        await replayPage.realShown()
        const files = await page.evaluate(() =>
          (performance.getEntriesByType('resource') as PerformanceResourceTiming[]).filter((entry) => /\/real-maps\/.*[?&]v=/.test(entry.name)).map((entry) => ({ name: entry.name.replace(/^.*\/real-maps\//, ''), sent: entry.transferSize })),
        )
        await page.close()
        return { files, seconds }
      }
      const { files: first } = await visit()
      expect(first.length, 'map.json and the parts of the others').toBeGreaterThan(5)
      expect(first.every((file) => file.sent > 0)).toBe(true)
      const second = await visit()
      expect(second.files.filter((file) => file.sent > 0)).toEqual([])
      // Without the server's part, which through Docker Desktop is slower than any home network; other tests keep the PC busy meanwhile
      const seconds = [second.seconds]
      while (Math.min(...seconds) >= 5 && seconds.length < 4) seconds.push((await visit()).seconds)
      expect(Math.min(...seconds), `seconds until the walls were there: ${seconds.map((s) => s.toFixed(1)).join(', ')}`).toBeLessThan(5)
    } finally {
      await browser.close()
      await rm(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
    }
  })

  test('a map that cannot be had leaves the 3D view of before, and the page says nothing wrong', async ({ page, replayPage }) => {
    // Without a call to useRealMaps the page is told there is none
    await replayPage.goto(lake.file, '?view=3d')
    await replayPage.ready()
    expect((await replayPage.threeShown()).real).toBeUndefined()
    await expect(replayPage.realNote).toHaveCount(0)
    await expect(page.locator('.SnackbarItem-variantWarning, .SnackbarItem-variantError')).toHaveCount(0)
    await expect(replayPage.eyes).toHaveCount(0)
  })

  test('a map without a radar has its real walls in 3D, though the flat map is the walked area', async ({ request, replayPage }) => {
    const bare = DEMOS.cobblestoneCsgo
    const replay = (await waitForReplay(request, bare.file)).json as IReplay
    replayPage.useRealMaps()
    await replayPage.recordDrawing()
    await replayPage.goto(bare.file)
    expect((await replayPage.ready()).note).toBe('walkedArea')
    await replayPage.viewSwitch.click()
    await replayPage.realShown()
    const frame = framesInPlay(replay, 3)[1]
    const { drawn } = await replayPage.threeAt(tickOf(replay, frame), replay.demo.tickRate)
    expect(drawn.real).toBeDefined()
    for (const p of livingAt(replay, frame)) {
      const man = drawn.living.find((m) => m.player === p.index)!
      expect(Math.hypot(man.at[0] - p.x, man.at[1] - p.y), p.player.name).toBeLessThan(0.1)
    }
  })

  test('the picture in the corner is what the chosen player sees: from their eyes, with whom they are about to kill in its middle', async ({ request, replayPage }) => {
    test.setTimeout(150_000)
    const replay = (await waitForReplay(request, mirage.file)).json as IReplay
    replayPage.useRealMaps()
    await replayPage.goto(mirage.file, '?view=3d')
    await replayPage.ready()
    await replayPage.realShown()
    // Nobody is chosen until a card is clicked, and there is no picture
    expect((await replayPage.threeDrawn())!.living.filter((man) => man.isChosen)).toEqual([])
    await expect(replayPage.eyes).toHaveCount(0)
    const guns = replay.kills.filter((k) => k.attacker !== null && k.attacker !== k.victim && !/knife|grenade|inferno|world|c4|taser/.test(k.weapon) && !k.wallbang && !k.throughSmoke).slice(0, 14)
    let near = 0
    let coloured = 0
    for (const kill of guns) {
      const attacker = kill.attacker!
      const player = replay.players.at(attacker)!
      // At a frame's own tick, just before the kill, the replay says exactly where everybody is
      const frame = Math.floor((kill.tick - 1 - replay.firstTick) / replay.sampleEvery)
      const tick = tickOf(replay, frame)
      await replayPage.pauseAt(tick)
      await replayPage.card(attacker).click()
      await expect.poll(async () => (await replayPage.eyesDrawn())?.player).toBe(attacker)
      await replayPage.page.waitForTimeout(150)
      const eyes = (await replayPage.eyesDrawn())!
      const where = `tick ${tick}, ${player.name}`
      expect(eyes.isAlive, where).toBe(true)
      expect(Math.hypot(eyes.x - player.x.at(frame)!, eyes.y - player.y.at(frame)!), where).toBeLessThan(0.1)
      expect(eyes.z, `${where}: the eyes over the feet`).toBeCloseTo(player.z.at(frame)! + 64 - 1.8 * (player.crouch.at(frame) ?? 0), 1)
      const looks = (frame * replay.sampleEvery) / replay.aimEvery
      const sum = (list: number[]) => list.slice(0, looks + 1).reduce((total, by) => total + by, 0) / 10
      expect(eyes.yaw, `${where}: the replay's own aim`).toBeCloseTo(sum(player.aimYaw), 1)
      expect(eyes.pitch, where).toBeCloseTo(sum(player.aimPitch), 1)
      expect(eyes.fov, where).toBe(player.fov.at(frame) ?? 90)
      // Where the victim's chest is on the picture, by our own projection
      const victim = replay.players.at(kill.victim)!
      const [dx, dy, dz] = [victim.x.at(frame)! - eyes.x, victim.y.at(frame)! - eyes.y, victim.z.at(frame)! + 45 - eyes.z]
      const [yaw, pitch] = [(eyes.yaw * Math.PI) / 180, (eyes.pitch * Math.PI) / 180]
      const ahead = dx * Math.cos(yaw) * Math.cos(pitch) + dy * Math.sin(yaw) * Math.cos(pitch) - dz * Math.sin(pitch)
      const right = dx * Math.sin(yaw) - dy * Math.cos(yaw)
      const up = dx * Math.cos(yaw) * Math.sin(pitch) + dy * Math.sin(yaw) * Math.sin(pitch) + dz * Math.cos(pitch)
      const tall = 4 / 3 / Math.tan((eyes.fov * Math.PI) / 360)
      const [x, y] = [0.5 + (right / ahead) * tall * (9 / 16) * 0.5, 0.5 - (up / ahead) * tall * 0.5]
      if (ahead > 0 && Math.abs(x - 0.5) < 0.12 && Math.abs(y - 0.5) < 0.16) near++
      const shot = PNG.sync.read(await replayPage.eyes.locator('canvas').screenshot())
      const isTheirs = (px: number, py: number) => {
        const i = (Math.min(shot.height - 1, Math.max(0, Math.round(py))) * shot.width + Math.min(shot.width - 1, Math.max(0, Math.round(px)))) * 4
        const [r, , b] = shot.data.subarray(i, i + 3)
        return victim.team.at(frame) === 2 ? r > b * 1.7 && r > 110 : b > r * 1.5 && b > 90
      }
      const spots = [-3, 0, 3].flatMap((ox) => [-6, 0, 6].map((oy) => isTheirs(x * shot.width + ox, y * shot.height + oy)))
      if (spots.some(Boolean)) coloured++
    }
    expect(guns.length).toBeGreaterThan(8)
    expect(near, `the victim near the middle, of ${guns.length} kills`).toBeGreaterThan(guns.length * 0.8)
    // Some are killed a moment before they come out from behind a wall
    expect(coloured, `the victim seen there, of ${guns.length} kills`).toBeGreaterThan(guns.length * 0.6)
  })

  test('the picture grows and shrinks, closes, comes back with a card, and is there beside the flat map too', async ({ page, replayPage }) => {
    replayPage.useRealMaps()
    await replayPage.goto(mirage.file)
    await replayPage.ready()
    await page.waitForTimeout(1000)
    await expect(replayPage.eyes, 'not on the flat map by itself').toHaveCount(0)
    await replayPage.cards.first().click()
    await expect(replayPage.eyes).toBeVisible()
    await expect(replayPage.cards.first().getByRole('button')).toHaveAttribute('aria-pressed', 'true')
    await expect.poll(async () => (await replayPage.eyesDrawn())?.player, { timeout: 60_000 }).toBe(Number(await replayPage.cards.first().getAttribute('data-player')))
    expect(await replayPage.threeDrawn(), 'the flat map is still the one shown').toBeNull()
    const small = (await replayPage.eyes.boundingBox())!.width
    await page.getByTestId('replay-eyes-size').click()
    await expect.poll(async () => (await replayPage.eyes.boundingBox())!.width).toBeGreaterThan(small * 1.8)
    await replayPage.eyes.locator('canvas').click()
    await expect.poll(async () => (await replayPage.eyes.boundingBox())!.width).toBeCloseTo(small, 0)
    // By the keyboard: the name is a button, which keeps the space bar
    const playing = (await replayPage.hook())!.playing
    await replayPage.cards.nth(1).getByRole('button').focus()
    await page.keyboard.press('Space')
    await expect(replayPage.cards.nth(1).getByRole('button')).toHaveAttribute('aria-pressed', 'true')
    expect((await replayPage.hook())!.playing).toBe(playing)
    // After a click the space bar still pauses
    await replayPage.cards.first().click()
    await page.keyboard.press('Space')
    await expect.poll(async () => (await replayPage.hook())!.playing).toBe(false)
    await page.getByTestId('replay-eyes-close').click()
    await expect(replayPage.eyes).toHaveCount(0)
    expect(await replayPage.eyesDrawn()).toBeNull()
    await replayPage.cards.last().click()
    await expect(replayPage.eyes).toHaveAttribute('data-player', (await replayPage.cards.last().getAttribute('data-player'))!)
  })
})
