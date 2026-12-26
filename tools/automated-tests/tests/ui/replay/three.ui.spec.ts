import type { Page } from '@playwright/test'
import { PNG } from 'pngjs'
import { test, expect } from '../../../fixtures/test'
import { alterReplay } from '../../../lib/alteredReplay'
import { DEMOS, REPLAY_DEMOS, type IDemo } from '../../../lib/demos'
import { floorTruth, meshPlaces, type IFloorTruth } from '../../../lib/mapFloors'
import { playerFloors } from '../../../lib/playerFloors'
import { GRENADE_COLOURS, readFrame, type IFrameContent, type IRecordedFrame } from '../../../lib/probe/frame'
import { deathsSoFar, frameOf, framesInPlay, livingAt, PATH_EVERY, pathOf, positionAt, tickOf, type IReplay, type IReplayGrenade } from '../../../lib/replay'
import { liftOf, OVER_GROUND, projectionOf, PULL, scaleOf, screenOf, type IThreeDrawn } from '../../../lib/three'
import { outOfPlace } from '../../../lib/threePlaces'
import { ReplayPage } from '../../../pages/ReplayPage'
import { waitForReplay } from '../../../services/dem-manager/replays'
import { C4_ITEM, iconOfItem } from '../../../lib/weapons'
import { radarIndex, type IRadarEntry } from '../../../services/ui/maps'

// The 3D view (IX-102): one button in the map's corner that never moves; the floors apart and in colour; a little man
// where the demo puts each player, at their height and on their floor; everything the flat map shows, at its place; no
// name over another; the hand and the keyboard; Share; and the flat map when there can be no 3D view, or no more.
// Drawn by the graphics card, as on a person's screen: by the processor a frame takes a quarter of a second
test.use({ launchOptions: { args: ['--enable-gpu', ...(process.env.IXIGO_TESTS_HEADED === '1' ? ['--start-maximized'] : [])] } })

const games = { inferno: DEMOS.quickInferno, vertigo: DEMOS.vertigo, palais: DEMOS.palais, nuke: DEMOS.nuke, bank: DEMOS.bank, lake: DEMOS.lakeNew, museum: REPLAY_DEMOS.museum, westwood: REPLAY_DEMOS.westwood }
const SCREENS = [
  { name: 'a PC', size: { width: 1440, height: 800 } },
  { name: 'an upright phone', size: { width: 390, height: 664 } },
  { name: 'a phone held sideways', size: { width: 844, height: 390 } },
]

async function load(request: Parameters<typeof radarIndex>[0], demo: { file: string; map: string }): Promise<{ replay: IReplay; entry: IRadarEntry; truth: IFloorTruth | null }> {
  const replay = (await waitForReplay(request, demo.file)).json as IReplay
  const entry = new Map(Object.entries(await radarIndex(request))).get(demo.map)!
  return { replay, entry, truth: (entry.floors ?? []).length > 1 ? await floorTruth(request, entry, demo.map) : null }
}

/** Opens a replay in the 3D view with the drawing recorded */
async function openThree(replayPage: ReplayPage, file: string, query = ''): Promise<IThreeDrawn> {
  await replayPage.recordDrawing()
  await replayPage.goto(file, `?view=3d${query}`)
  await replayPage.ready()
  return replayPage.threeShown()
}

/** Frames (8 a second) a player's floor must have been the same around a moment: it changes after half a second, and glides for as long */
const SETTLED = 7

/** The floor a player is on from a frame to another, when it is one, for sure; null where the demo does not say */
function floorsIn(replay: IReplay, truth: IFloorTruth | null): (player: number, from: number, to: number) => number | null {
  const of = new Map<number, (frame: number) => number | null>()
  return (player, from, to) => {
    if (!truth) return 0
    if (!of.has(player)) of.set(player, playerFloors(replay, truth, player))
    const floors = new Set<number | null>()
    for (let f = from; f <= to; f++) floors.add(of.get(player)!(f))
    return floors.size === 1 ? [...floors][0] : null
  }
}

/** Whether things drawn are at a height of the demo, moved with one of the floors: the middle one of them within a storey of it */
const areOnAFloor = (heights: number[], own: number, floors: number[]) => {
  const middle = [...heights].sort((a, b) => a - b).at(Math.floor(heights.length / 2)) ?? Infinity
  return floors.some((floor) => Math.abs(middle - own - floor * PULL) < 140)
}

/** Each name's box with the weapon above it, whose icons are drawn in the names' order */
const boxesOf = ({ texts, icons }: Pick<IFrameContent, 'texts' | 'icons'>) =>
  texts.map(({ text, box }) => {
    const own = icons.find((icon) => Math.abs(icon.dx + icon.dw / 2 - (box.left + box.right) / 2) < 2 && icon.dy + icon.dh > box.top - 8 && icon.dy < box.top)
    return { text, left: box.left, right: box.right, top: own ? own.dy + 2 : box.top, bottom: box.bottom }
  })
/** The pairs of names lying over each other */
const overlapsOf = (boxes: ReturnType<typeof boxesOf>) =>
  boxes.flatMap((a, i) => boxes.slice(i + 1).flatMap((b) => (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.5 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0.5 ? [`${a.text} over ${b.text}`] : [])))

const degreesApart = (a: number, b: number) => Math.abs((((a - b) % 360) + 540) % 360 - 180)

test.describe('the button', () => {
  for (const { name, size } of SCREENS) {
    test(`on ${name}: in the map's bottom right corner in both views, naming the other one`, async ({ page, replayPage }) => {
      await page.setViewportSize(size)
      await replayPage.goto(DEMOS.vertigo.file)
      await replayPage.ready()
      await expect(replayPage.viewSwitch).toHaveText('3D')
      const flat = (await replayPage.viewSwitch.boundingBox())!
      const map = (await replayPage.canvas.boundingBox())!
      expect(Math.abs(flat.x + flat.width - map.x - map.width), 'at the right').toBeLessThan(2)
      expect(Math.abs(flat.y + flat.height - map.y - map.height), 'at the bottom').toBeLessThan(2)
      expect(Math.min(flat.width, flat.height), 'large enough for a finger').toBeGreaterThanOrEqual(40)
      // The floors' numbers beside it never lie under it
      const floors = (await replayPage.floors.boundingBox())!
      expect(floors.y + floors.height <= flat.y || floors.x + floors.width <= flat.x, 'apart from the floors').toBe(true)
      await replayPage.floor(-1).click()

      await replayPage.viewSwitch.click()
      await expect(replayPage.viewSwitch).toHaveText('2D')
      await replayPage.threeShown()
      expect(await replayPage.viewSwitch.boundingBox(), 'at the same place in the 3D view').toEqual(flat)
      await expect(replayPage.floors, 'every floor is shown: none to choose').toHaveCount(0)

      await replayPage.viewSwitch.click()
      await expect(replayPage.viewSwitch).toHaveText('3D')
      await replayPage.flatShown()
      expect(await replayPage.viewSwitch.boundingBox()).toEqual(flat)
      await expect(replayPage.map, 'the floor chosen before').toHaveAttribute('data-floor', '-1')
      await expect(replayPage.floor(-1)).toHaveAttribute('aria-pressed', 'true')
    })
  }

  test('after a click on it the space bar still pauses the replay', async ({ page, replayPage }) => {
    await replayPage.goto(DEMOS.quickInferno.file)
    await replayPage.ready()
    await replayPage.viewSwitch.click()
    await replayPage.threeShown()
    await page.keyboard.press('Space')
    await expect.poll(async () => (await replayPage.hook())!.playing).toBe(false)
    await expect(replayPage.viewSwitch).toHaveText('2D')
  })

  for (const [what, demo] of Object.entries({ 'whose heights we do not have': DEMOS.chalice, 'drawn from where the players walked': DEMOS.cobblestoneCsgo })) {
    test(`is not there on a map ${what}, and an address that asks for 3D gets the flat map and a word about it`, async ({ replayPage }) => {
      await replayPage.goto(demo.file, '?view=3d')
      await replayPage.ready()
      await expect(replayPage.page.locator('.SnackbarItem-variantWarning')).toContainText('There is no 3D view of this map here')
      await expect(replayPage.viewSwitch).toHaveCount(0)
      await expect(replayPage.three).toHaveCount(0)
      await expect(replayPage.map).toBeVisible()
    })
  }

  test('nor on Pool Day, whose pool house is there twice, one far over the other', async ({ page, request, replayPage }) => {
    // No game of ours was played there: the quick one, with everybody standing on a place of that map's mesh
    const [x, y, z] = (await meshPlaces(request, 'ar_pool_day'))[0]
    await alterReplay(page, (replay) => {
      const stay = (track: (number | null)[], at: number) => track.map((value) => (value === null ? null : at))
      return { ...replay, demo: { ...replay.demo, map: 'ar_pool_day' }, players: replay.players.map((p) => ({ ...p, x: stay(p.x, x), y: stay(p.y, y), z: stay(p.z, z) })) }
    })
    await replayPage.goto(DEMOS.quickInferno.file, '?view=3d')
    await replayPage.ready()
    await expect.poll(async () => (await replayPage.hook())!.radar, 'drawn on its radar').toBe('ar_pool_day')
    await expect(replayPage.page.locator('.SnackbarItem-variantWarning')).toContainText('There is no 3D view of this map here')
    await expect(replayPage.viewSwitch).toHaveCount(0)
  })
})

for (const [name, demo] of Object.entries(games)) {
  test(`${name}: a little man where the demo puts each player, on their floor, and an outline where each one died`, async ({ page, request, replayPage }) => {
    test.setTimeout(150_000)
    const { replay, truth } = await load(request, demo)
    const floorIn = floorsIn(replay, truth)
    await openThree(replayPage, demo.file)
    let met = 0
    let settled = 0
    let coloured = 0
    let lying = 0
    const floorsSeen = new Set<number>()
    for (const f of framesInPlay(replay, 12)) {
      const tick = tickOf(replay, f)
      const { drawn, frame } = await replayPage.threeAt(tick, replay.demo.tickRate)
      // On a phone the map gives room to the players' cards, which are not as many in every round
      const toCanvas = projectionOf(drawn, await replayPage.canvasSize())
      const origin = (await replayPage.canvas.boundingBox())!
      const screen = await screenOf(page)
      const names = readFrame(frame).texts
      const living = livingAt(replay, f)
      expect(drawn.living.map((man) => man.player).sort(), `tick ${tick}: everybody living`).toEqual(living.map((p) => p.index).sort())
      for (const p of living) {
        const where = `tick ${tick}, ${p.player.name}`
        const man = drawn.living.find((m) => m.player === p.index)!
        met++
        expect(Math.hypot(man.at[0] - p.x, man.at[1] - p.y), `${where}: from the demo's position`).toBeLessThan(0.1)
        expect(degreesApart((man.yaw * 180) / Math.PI, p.yaw), `${where}: from where they look`).toBeLessThan(0.1)
        const floor = floorIn(p.index, f - SETTLED, f + SETTLED)
        if (floor !== null) {
          settled++
          floorsSeen.add(floor)
          expect(man.at[2] - OVER_GROUND - p.z, `${where}: moved with floor ${floor}`).toBeCloseTo(floor * PULL, 1)
        }
        // On the screen, his side's colour in the middle of his body: also behind a wall, faintly
        const [x, y] = toCanvas([man.at[0], man.at[1], man.at[2] + man.size * 0.45])
        const [red, , blue] = screen(origin.x + x, origin.y + y)
        if (p.team === 'T' ? red > blue + 12 : blue > red + 12) coloured++
        // His name over his head, or moved up from there
        const [headX, headY] = toCanvas([man.at[0], man.at[1], man.at[2] + man.size * 1.04])
        const label = names.find((t) => p.player.name.startsWith(t.text.replace(/\u2026$/, '')) && Math.abs(t.x - headX) < 70)
        expect(label, `${where}: a name`).toBeDefined()
        expect(label!.y, `${where}: the name is over the head`).toBeLessThan(headY + 40)
      }
      const deaths = deathsSoFar(replay, tick)
      expect(drawn.outlines, `tick ${tick}: an outline for each death of the round`).toHaveLength(deaths.length)
      for (const death of deaths) {
        const outline = drawn.outlines.find((o) => Math.hypot(o.at[0] - death.x!, o.at[1] - death.y!) < 0.1)
        expect(outline, `tick ${tick}, player ${death.victim}, dead`).toBeDefined()
        expect(outline!.ink, 'the chalk comes after the fall').toBeCloseTo(Math.min(1, Math.max(0, (tick - death.tick) / replay.demo.tickRate / 0.45 - 1)), 3)
        const died = frameOf(replay, death.tick - 1)
        const floor = floorIn(death.victim, died - 2, died)
        if (floor === null || death.z === null) continue
        lying++
        // On the ground under them, also when they were killed in a jump
        const under = outline!.at[2] - death.z - floor * PULL
        expect(under > -130 && under < 30, `tick ${tick}, player ${death.victim}, dead: ${Math.round(under)} units from their height on floor ${floor}`).toBe(true)
        expect(drawn.fallen.some((man) => Math.hypot(...man.at.map((value, axis) => value - outline!.at.at(axis)!)) < 10), `tick ${tick}, player ${death.victim}: the man lies on their outline`).toBe(true)
      }
    }
    expect(settled / met, `the share of the ${met} men met whose floor is beyond doubt`).toBeGreaterThan(0.5)
    // What lies over a man (the bomb, a ring, another man) can be of any colour
    expect(coloured / met, `the share of the ${met} men met seen in their side's colour`).toBeGreaterThan(0.85)
    if (truth) expect(floorsSeen.size, 'players on more than one floor').toBeGreaterThan(1)
    expect(lying, 'outlines whose floor is beyond doubt').toBeGreaterThan(2)
  })
}

/** A round's players are back this many ticks after its start; the page shows them where they are then from the start on */
const BACK = 16

test('as a round starts everybody stands on the floor they start on, wherever the last round left them', async ({ request, replayPage }) => {
  test.setTimeout(120_000)
  let came = 0
  for (const demo of [DEMOS.palais, DEMOS.vertigo]) {
    const { replay, truth } = await load(request, demo)
    await openThree(replayPage, demo.file)
    const floorIn = floorsIn(replay, truth)
    for (const round of replay.rounds.slice(1, 14)) {
      const back = Math.ceil((round.startTick + BACK - replay.firstTick) / replay.sampleEvery)
      const last = frameOf(replay, round.startTick - 1)
      // The start of the round, and the last moment before it: nobody is on their way from one place to the other
      for (const [tick, frame, from, to] of [[round.startTick, back, back, back + SETTLED], [round.startTick - 1, last, last - SETTLED, last]] as const) {
        const { drawn } = await replayPage.threeAt(tick, replay.demo.tickRate)
        for (const p of livingAt(replay, frame)) {
          const floor = floorIn(p.index, from, to)
          const man = drawn.living.find((m) => m.player === p.index)
          if (floor === null || !man) continue
          const other = floorIn(p.index, ...(tick === round.startTick ? ([last - SETTLED, last] as const) : ([back, back + SETTLED] as const)))
          if (other !== null && other !== floor) came++
          // Between two frames before the round, at both of them on the same floor
          expect(Math.abs(man.at[2] - OVER_GROUND - p.z - floor * PULL), `${demo.map}, tick ${tick}, ${p.player.name}: on floor ${floor}`).toBeLessThan(40)
        }
      }
    }
  }
  expect(came, 'players who end a round on one floor and start the next on another').toBeGreaterThan(20)
})

test("the bomb stays on its carrier's body while they go from one floor to another", async ({ request, replayPage }) => {
  test.setTimeout(120_000)
  const c4 = iconOfItem(C4_ITEM)
  let between = 0
  for (const demo of [DEMOS.palais, DEMOS.vertigo, DEMOS.nuke]) {
    const { replay, truth } = await load(request, demo)
    await openThree(replayPage, demo.file)
    await replayPage.page.waitForLoadState('networkidle')
    const floorIn = floorsIn(replay, truth)
    const floorOf = (f: number): number | null => (replay.bombCarrier.at(f) == null ? null : floorIn(replay.bombCarrier.at(f)!, f, f))
    const changes = replay.bombCarrier.flatMap((carrier, f) => {
      const same = (from: number, to: number) => { const floors = new Set(Array.from({ length: to - from + 1 }, (_, i) => (replay.bombCarrier.at(from + i) === carrier ? floorOf(from + i) : null))); return floors.size === 1 ? [...floors][0] : null }
      if (carrier === null || f < 8 || f > replay.frameCount - 8) return []
      const [a, b] = [same(f - 5, f - 1), same(f, f + 4)]
      return a !== null && b !== null && a !== b ? [f] : []
    })
    for (const f of changes.slice(0, 4)) {
      for (const at of [f - 1, f, f + 1]) {
        const { drawn, frame } = await replayPage.threeAt(tickOf(replay, at), replay.demo.tickRate)
        const man = drawn.living.find((m) => m.player === replay.bombCarrier.at(at))
        if (!man) continue
        const lift = man.at[2] - OVER_GROUND - replay.players.at(man.player)!.z.at(at)!
        if (Math.abs(lift % PULL) > 50 && Math.abs(lift % PULL) < PULL - 50) between++
        const [x, y] = projectionOf(drawn, await replayPage.canvasSize())([man.at[0], man.at[1], man.at[2] + man.size / 2])
        const beside = readFrame(frame).icons.some((i) => i.d === c4 && Math.hypot(i.dx + i.dw / 2 - x, i.dy + i.dh / 2 - y) < 30)
        expect(beside, `${demo.map}, frame ${at}: the C4 beside its carrier, moved by ${Math.round(lift)}`).toBe(true)
      }
    }
  }
  expect(between, 'moments with the carrier between two floors').toBeGreaterThan(4)
})

test('who is on a box or a rail over the other floor stays on their own, with the bomb they plant there and their outline', async ({ request, replayPage }) => {
  test.setTimeout(150_000)
  const { replay, truth } = await load(request, REPLAY_DEMOS.nukeBox)
  const second = replay.demo.tickRate
  const floorIn = floorsIn(replay, truth)
  await openThree(replayPage, REPLAY_DEMOS.nukeBox.file)
  /** Where the mesh has no ground under a player but another floor's, far below them */
  const isOff = (player: number, f: number) => {
    const p = replay.players.at(player)!
    const floor = floorIn(player, f - SETTLED, f + SETTLED)
    return floor !== null && truth!.floorUnder(p.x.at(f)!, p.y.at(f)!, p.z.at(f)!) !== floor
  }
  const off = replay.players.flatMap((_, player) => Array.from({ length: Math.floor(replay.frameCount / 8) }, (_, i) => i * 8).filter((f) => isOff(player, f)).map((f) => ({ player, f })))
  expect(off.length, 'moments of players over the other floor alone').toBeGreaterThan(20)
  for (const { player, f } of off.filter((_, i) => i % Math.ceil(off.length / 12) === 0)) {
    const { drawn } = await replayPage.threeAt(tickOf(replay, f), second)
    const man = drawn.living.find((m) => m.player === player)!
    const floor = floorIn(player, f, f)!
    expect(man.at[2] - OVER_GROUND - replay.players.at(player)!.z.at(f)!, `frame ${f}, player ${player}: on floor ${floor}`).toBeCloseTo(floor * PULL, 1)
  }

  let onBoxes = 0
  for (const plant of replay.bombEvents.filter((e) => e.kind === 'plant' && e.player !== null)) {
    const f = frameOf(replay, plant.tick)
    const floor = floorIn(plant.player!, f - 2, f)
    if (floor === null) continue
    if (truth!.floorUnder(plant.x!, plant.y!, plant.z!) !== floor) onBoxes++
    const { drawn, frame } = await replayPage.threeAt(plant.tick + second, second)
    const [x, y] = projectionOf(drawn, await replayPage.canvasSize())([plant.x!, plant.y!, plant.z! + floor * PULL])
    expect(readFrame(frame).progressArcs.some((arc) => arc.style === BOMB_RED && Math.hypot(arc.x - x, arc.y - y) < 1), `the bomb planted at ${plant.tick}, on floor ${floor}`).toBe(true)
  }
  expect(onBoxes, 'bombs planted where the mesh has the other floor alone').toBeGreaterThan(0)

  let outlines = 0
  for (const kill of replay.kills.filter((k) => k.x !== null && k.z !== null)) {
    const f = frameOf(replay, kill.tick - 1)
    const floor = floorIn(kill.victim, f - 2, f)
    if (floor === null || truth!.floorUnder(kill.x!, kill.y!, kill.z!) === floor) continue
    const { drawn } = await replayPage.threeAt(kill.tick + second, second)
    const outline = drawn.outlines.find((o) => Math.hypot(o.at[0] - kill.x!, o.at[1] - kill.y!) < 0.1)
    expect(outline, `the outline of the kill at ${kill.tick}`).toBeDefined()
    // On the ground of their floor, or at their own height where it has none
    expect(Math.abs(outline!.at[2] - kill.z! - floor * PULL), `the outline of the kill at ${kill.tick}: on floor ${floor}`).toBeLessThan(80)
    outlines++
  }
  expect(outlines, 'players killed there').toBeGreaterThan(0)
})

test("who leaves the bank's roof along the wall north of it comes down to the street's floor, their feet on the wall", async ({ page, request, replayPage }) => {
  // As a player walked in our game of 2025-03-17: across the roof, onto the wall, which is 103 high with the street 130
  // below it, and along it for 290 units. Every fourth frame of theirs; they stand at its end afterwards
  const walk = [[-661, -236, 143], [-653, -213, 149], [-603, -215, 200], [-556, -207, 169], [-540, -165, 149], [-567, -118, 169], [-574, -64, 103], [-575, -13, 103], [-575, 41, 103], [-573, 96, 103], [-563, 140, 103]]
  const WALKER = 0
  const { replay } = await load(request, DEMOS.bank)
  const round = replay.rounds.find((r) => livingAt(replay, frameOf(replay, r.freezeEndTick ?? r.startTick) + 80).some((p) => p.index === WALKER))!
  const from = frameOf(replay, round.startTick) + 4
  const to = from + 120
  await alterReplay(page, (real) => {
    const at = (f: number, axis: number) => walk.at(Math.min(walk.length - 1, Math.max(0, Math.floor((f - from - 40) / 4))))!.at(axis)!
    const moved = (track: (number | null)[], axis: number) => track.map((value, f) => (f >= from && f <= to && value !== null ? at(f, axis) : value))
    return { ...real, players: real.players.map((p, i) => (i === WALKER ? { ...p, x: moved(p.x, 0), y: moved(p.y, 1), z: moved(p.z, 2) } : p)) }
  })
  await openThree(replayPage, DEMOS.bank.file)
  // On the roof for five seconds; past the wall's first 48 units, and half a second to glide down; at its end
  for (const [f, floor] of [[from + 20, 1], [from + 40, 1], [from + 40 + 9 * 4, 0], [from + 100, 0]] as const) {
    const { drawn } = await replayPage.threeAt(tickOf(replay, f), replay.demo.tickRate)
    const man = drawn.living.find((m) => m.player === WALKER)!
    const z = walk.at(Math.min(walk.length - 1, Math.max(0, Math.floor((f - from - 40) / 4))))!.at(2)!
    expect(man.at[2] - OVER_GROUND - z, `frame ${f - from}: on floor ${floor}`).toBeCloseTo(floor * PULL, 1)
  }
})

/**
 * A place a frame, falling as the game has them fall: off the west side of the bank's roof, as in our game of 2025-07-07,
 * whose jumper was shot 17 over the street, and in a jump out from it; onto the platform of Nuke's site A, a hole in the mesh over site B, as a player went
 * in our game of 2026-12-14.
 */
const OFF_THE_ROOF = [[-660, -704, 239], [-690, -690, 239], [-720, -670, 239], [-740, -655, 233], [-760, -640, 214], [-780, -625, 183], [-800, -610, 139], [-815, -595, 83], [-825, -580, 14], [-830, -575, -32], [-835, -570, -32]]
const OUT_FROM_IT = [[-660, -690, 239], [-690, -690, 239], [-721, -690, 270], [-752, -690, 289], [-783, -690, 296]]
const ONTO_THE_PLATFORM = [[980, -654, -128], [962, -664, -128], [937, -671, -112], [912, -679, -86], [887, -687, -74], [861, -691, -74], [834, -693, -86], [808, -695, -111], [781, -698, -148], [755, -700, -198], [736, -706, -207], [733, -708, -207]]
const LEAPS = [
  // Killed in the air, as they touch the street, an eighth of a second later, and as high as a jump goes
  { name: "off the bank's roof lies in the street", demo: DEMOS.bank, ways: [OFF_THE_ROOF.slice(0, 7), OFF_THE_ROOF.slice(0, 10), OFF_THE_ROOF, OUT_FROM_IT], floor: 1, ground: -32 },
  // An eighth of a second before they land, as they land, and an eighth of a second later
  { name: "onto the platform of Nuke's site A lies on it, not in site B far under it", demo: DEMOS.nuke, ways: [ONTO_THE_PLATFORM.slice(0, 10), ONTO_THE_PLATFORM.slice(0, 11), ONTO_THE_PLATFORM], floor: 0, ground: -207 },
]
for (const { name, demo, ways, floor, ground } of LEAPS) {
  test(`who is killed as they leap ${name}`, async ({ page, request, replayPage }) => {
    const { replay } = await load(request, demo)
    const round = replay.rounds.at(1)!
    const from = frameOf(replay, round.freezeEndTick ?? round.startTick) + 20
    const deaths = ways.map((way, victim) => {
      const [x, y, z] = way.at(-1)!
      return { ...replay.kills.at(0)!, tick: tickOf(replay, from + way.length - 1) + 4, victim, attacker: ways.length, x: x!, y: y!, z: z! }
    })
    await alterReplay(page, (real) => ({
      ...real,
      kills: [...real.kills.filter((k) => k.tick < round.startTick || k.tick > round.endTick), ...deaths].sort((a, b) => a.tick - b.tick),
      players: real.players.map((p, i) => {
        const way = ways.at(i)
        if (!way) return p
        const last = way.length - 1
        const isIn = (f: number) => f >= from - 40 && tickOf(replay, f) <= round.endTick
        const moved = (track: (number | null)[], axis: number) => track.map((value, f) => (isIn(f) ? way.at(Math.min(last, Math.max(0, f - from)))!.at(axis)! : value))
        return { ...p, x: moved(p.x, 0), y: moved(p.y, 1), z: moved(p.z, 2), alive: p.alive.map((value, f) => (isIn(f) ? (f <= from + last ? 1 : 0) : value)) }
      }),
    }))
    await openThree(replayPage, demo.file)
    const { drawn: before } = await replayPage.threeAt(tickOf(replay, from - 8), replay.demo.tickRate)
    for (const [player, way] of ways.entries()) expect(before.living.find((m) => m.player === player)!.at[2] - OVER_GROUND, `player ${player}, before the leap`).toBeCloseTo(way.at(0)!.at(2)! + floor * PULL, 1)
    const { drawn } = await replayPage.threeAt(deaths.at(-1)!.tick + 192, replay.demo.tickRate)
    for (const death of deaths) {
      const outline = drawn.outlines.find((o) => Math.hypot(o.at[0] - death.x, o.at[1] - death.y) < 0.1)
      expect(outline, `the outline of the player killed ${death.z} high`).toBeDefined()
      expect(Math.abs(outline!.at[2] - ground), `the player killed ${death.z} high lies ${outline!.at[2]} high`).toBeLessThan(20)
    }
  })
}

test('every floor is there, in its own colours', async ({ page, request, replayPage }) => {
  test.setTimeout(90_000)
  for (const demo of [DEMOS.vertigo, DEMOS.palais, DEMOS.nuke, DEMOS.bank]) {
    const { replay, entry, truth } = await load(request, demo)
    await openThree(replayPage, demo.file)
    const canvas = await replayPage.canvasSize()
    const origin = (await replayPage.canvas.boundingBox())!
    const { drawn } = await replayPage.threeAt(replay.rounds[0].startTick + 64, replay.demo.tickRate)
    const toCanvas = projectionOf(drawn, canvas)
    const screen = await screenOf(page)
    for (const [i, floor] of truth!.numbers.entries()) {
      const places = truth!.groundOf(floor)
      const own = places.map(([x, y, z]) => {
        const colour = truth!.pictures.at(i)!.colour(Math.floor((x - entry.pos_x) / entry.scale), Math.floor((entry.pos_y - y) / entry.scale))
        const [px, py] = toCanvas([x, y, z + floor * PULL])
        const seen = screen(origin.x + px, origin.y + py)
        // The ground is drawn a little lighter than its picture
        return Math.max(...seen.map((value, c) => Math.abs(value - (colour.at(c)! * 1.12 + 5)))) < 22
      })
      expect(places.length, `${demo.map}, floor ${floor}: places`).toBeGreaterThan(5)
      // A wall can stand before a place, and the main floor before most of the one under it (Nuke's)
      const seen = own.filter(Boolean).length
      expect(seen, `${demo.map}, floor ${floor}: of its ${own.length} places, those seen in its picture's colours`).toBeGreaterThan(own.length * (floor === 0 ? 0.4 : 0.05))
    }
  }
})

test('what is high stands on the ground beside it: there is no gap under Nuke\'s silo', async ({ page, request, replayPage }) => {
  const { replay } = await load(request, DEMOS.nuke)
  await openThree(replayPage, DEMOS.nuke.file)
  const { drawn } = await replayPage.threeAt(replay.rounds[0].startTick + 64, replay.demo.tickRate)
  const toCanvas = projectionOf(drawn, await replayPage.canvasSize())
  const origin = (await replayPage.canvas.boundingBox())!
  const screen = await screenOf(page)
  // The foot of it: less than its 217 units from its middle on the radar, and little over the yard (-412). It is grey, and
  // through a gap there the blue floor far below would be seen
  const foot = Array.from({ length: 24 }, (_, i) => (i * Math.PI) / 12).flatMap((angle) => [-395, -370, -345, -320].map((z): [number, number, number] => [75 + 180 * Math.cos(angle), -1663 + 180 * Math.sin(angle), z]))
  const isBlue = ([red, green, blue]: [number, number, number]) => blue > red + 25 && green > red + 15
  const seenThrough = foot.filter((place) => {
    const [x, y] = toCanvas(place)
    const colour = screen(origin.x + x, origin.y + y)
    return isBlue(colour) || Math.max(...colour) < 30
  })
  // A blue box stands before a little of it
  expect(seenThrough.length / foot.length, "the share of the silo's foot that is not there").toBeLessThan(0.12)
})

// How high the sides of each are at their highest, in game units, as they are seen: 60 where no lower ground is near, as
// under the lowest floor of a map with several (Assault, Nuke)
for (const { map, high } of [{ map: 'de_mission', high: 130 }, { map: 'cs_assault', high: 40 }, { map: 'de_mirage', high: 70 }, { map: 'de_nuke', high: 40 }]) {
  test(`${map} stands on plain sides, down to its lowest ground, from whatever side it is seen`, async ({ page, request, replayPage }) => {
    test.setTimeout(90_000)
    // A game on another map: everybody stands still at one place of its ground, and nothing happens
    const [x, y, z] = (await meshPlaces(request, map))[0]
    await alterReplay(page, (replay) => {
      const stay = (track: (number | null)[], at: number) => track.map((value) => (value === null ? null : at))
      return { ...replay, demo: { ...replay.demo, map }, kills: [], shots: [], hits: [], grenades: [], bombEvents: [], players: replay.players.map((p) => ({ ...p, x: stay(p.x, x), y: stay(p.y, y), z: stay(p.z, z) })) }
    })
    await openThree(replayPage, DEMOS.quickInferno.file)
    const canvas = await replayPage.canvasSize()
    const origin = (await replayPage.canvas.boundingBox())!
    const { firstTick } = (await replayPage.hook())!
    const isPlain = ([red, green, blue]: number[]) => Math.abs(red - green) < 5 && blue >= red && blue - red < 10 && red > 34 && red < 66
    const usual: number[] = []
    for (let side = 0; side < 4; side++) {
      const { drawn } = await replayPage.threeAt(firstTick + 200, 64)
      const screen = await screenOf(page)
      const scale = scaleOf(drawn, canvas)([x, y, z])
      const heights: number[] = []
      let columns = 0
      // Up every fourth column of the screen: what is met first is the side of the map, or it hangs in the air there
      for (let px = 4; px < canvas.width - 70; px += 4) {
        const at = (py: number) => screen(origin.x + px, origin.y + py)
        let py = canvas.height - 3
        while (py > 0 && at(py).every((value) => Math.abs(value - 18) < 4)) py--
        if (py < 70) continue
        columns++
        // Past the pixel that is half the background's
        let pixels = 0
        while (isPlain(at(py - 1 - pixels))) pixels++
        if (pixels > 0) heights.push(pixels / scale)
      }
      expect(columns, 'columns with some of the map').toBeGreaterThan(50)
      expect(heights.length / columns, `turned ${side} times: of ${columns} columns, those with the plain side at their foot`).toBeGreaterThan(0.85)
      usual.push(heights.sort((a, b) => a - b).at(Math.floor(heights.length / 2))!)
      await page.mouse.move(origin.x + 10, origin.y + canvas.height / 2)
      await page.mouse.down()
      await page.mouse.move(origin.x + 10 + 262, origin.y + canvas.height / 2, { steps: 5 })
      await page.mouse.up()
      await expect.poll(async () => (await replayPage.threeDrawn())!.turn - drawn.turn, 'turned by a quarter').toBeCloseTo(Math.PI / 2, 1)
    }
    expect(Math.max(...usual), `how high the sides are: ${usual.map(Math.round).join(', ')}`).toBeGreaterThan(high)
  })
}

test('the ground has no holes where a slope meets a wall, seen from near', async ({ page, request, replayPage }) => {
  test.skip(test.info().project.use.hasTouch === true, 'a phone has no wheel, and the ground is the same')
  const { replay } = await load(request, DEMOS.mirageFit)
  await openThree(replayPage, DEMOS.mirageFit.file)
  const canvas = await replayPage.canvasSize()
  const box = (await replayPage.canvas.boundingBox())!
  const middle = [box.x + box.width / 2, box.y + box.height / 2]
  await replayPage.threeAt(replay.rounds[0].startTick + 64, replay.demo.tickRate)
  const drawn = async () => (await replayPage.threeDrawn())!
  // Two places beside Mirage's stairs, from the side they are open to: 12 units high, some 10 pixels as near as this
  const holes: { at: [number, number, number]; turn: number }[] = [
    { at: [-721, -1089, -190], turn: Math.PI },
    { at: [-341, -509, -140], turn: -Math.PI / 2 },
  ]
  for (const { at, turn } of holes) {
    await replayPage.three.focus()
    await page.keyboard.press('Home')
    await expect.poll(async () => (await drawn()).zoom).toBe(1)
    const first = await drawn()
    let left = Math.atan2(Math.sin(turn - first.turn), Math.cos(turn - first.turn)) / 0.006
    let down = (1.15 - first.tilt) / 0.005
    while (Math.abs(left) > 1 || Math.abs(down) > 1) {
      const [dx, dy] = [Math.max(-200, Math.min(200, left)), Math.max(-100, Math.min(100, down))]
      await page.mouse.move(middle[0], middle[1])
      await page.mouse.down()
      await page.mouse.move(middle[0] + dx, middle[1] + dy, { steps: 3 })
      await page.mouse.up()
      left -= dx
      down -= dy
    }
    await expect.poll(async () => Math.abs(Math.sin((await drawn()).turn - turn))).toBeLessThan(0.02)
    const [x, y] = projectionOf(await drawn(), canvas)(at)
    await page.mouse.move(box.x + x, box.y + y)
    for (let i = 0; i < 13; i++) await page.mouse.wheel(0, -100)
    await expect.poll(async () => (await drawn()).zoom).toBeGreaterThan(5)
    const [px, py] = projectionOf(await drawn(), canvas)(at)
    const screen = await screenOf(page)
    let through = 0
    for (let dx = -20; dx <= 20; dx++) {
      for (let dy = -20; dy <= 20; dy++) if (screen(box.x + px + dx, box.y + py + dy).every((value) => Math.abs(value - 18) < 2)) through++
    }
    expect(through, `pixels of the page's background seen through the ground at ${at.join(', ')}`).toBeLessThan(5)
  }
})

/** How many of each kind of thing a frame shows over the map, whatever the view: what a moment has does not depend on it */
const counted = (c: IFrameContent) => ({
  shots: c.tracers.length,
  kills: c.killLines.length,
  headshots: c.whiteRings.length,
  hits: c.hitRings.length,
  bursts: c.rings.filter((ring) => ring.style === '#ef5350').length,
  rays: c.rays.length,
  glows: c.glows.length,
  progress: c.progressArcs.length,
  icons: c.icons.length,
})

/** Whether something with many parts is where a thing is: how far a part is from a place, on the map */
const awayOnMap = ([x, y]: number[], g: IReplayGrenade) => Math.hypot(x - g.x!, y - g.y!)

for (const [name, demo, met] of [
  ['inferno', DEMOS.longInferno, ['bursts', 'fires', 'flights', 'glows', 'headshots', 'hits', 'icons', 'kills', 'progress', 'rays', 'shots', 'smokes']],
  ['mirage', DEMOS.mirageExplosion, ['bursts', 'fires', 'flights', 'glows', 'headshots', 'hits', 'icons', 'kills', 'progress', 'rays', 'shots', 'smokes']],
  ['vertigo', DEMOS.vertigo, ['bursts', 'fires', 'flights', 'glows', 'headshots', 'hits', 'icons', 'kills', 'progress', 'rays', 'shots', 'smokes']],
] as [string, IDemo, string[]][]) {
  test(`${name}: what happens is in both views, at its place: shots, hits, kills, bursts, smokes, fires and the bomb`, async ({ request, replayPage }) => {
    test.setTimeout(150_000)
    const kinds = new Set<string>()
    const { replay, truth } = await load(request, demo)
    const floors = truth?.numbers ?? [0]
    const second = replay.demo.tickRate
    const burst = (...types: string[]) => replay.grenades.filter((g) => types.includes(g.type) && g.detonateTick !== null && g.x !== null)
    const spread = <T,>(all: T[], count: number) => all.filter((_, i) => i % Math.ceil(all.length / count) === 0)
    const ticks = [
      ...spread(replay.kills.filter((k) => k.attacker !== null && k.attacker !== k.victim), 4).map((k) => k.tick + 3),
      ...spread(burst('smoke'), 2).map((g) => g.detonateTick! + 4 * second),
      // As it rolls out, and as it thins
      ...spread(burst('smoke'), 2).flatMap((g) => [g.detonateTick! + 0.5 * second, (g.endTick ?? g.detonateTick! + 20 * second) - 1.5 * second]),
      ...spread(burst('molotov', 'incendiary'), 2).map((g) => g.detonateTick! + 2 * second),
      ...spread(burst('he'), 2).map((g) => g.detonateTick! + 5),
      ...spread(burst('flash'), 2).map((g) => g.detonateTick! + 5),
      ...spread(replay.grenades, 3).map((g) => g.throwTick + Math.round((g.landTick - g.throwTick) / 2)),
      ...replay.bombEvents.filter((e) => ['plant', 'plant_start'].includes(e.kind)).slice(0, 4).map((e) => e.tick + 20),
      ...replay.bombEvents.filter((e) => e.kind === 'explode').slice(0, 2).map((e) => e.tick + 20),
      ...spread(replay.shots, 6).map((shot) => shot.tick + 2),
      ...spread(replay.hits, 4).map((hit) => hit.tick + 2),
      ...spread(replay.blinds.filter((b) => b.duration > 1), 2).map((blind) => blind.tick + 30),
    ].map(Math.round)
    await openThree(replayPage, demo.file)
    await replayPage.page.waitForLoadState('networkidle')
    const three = new Map<number, { drawn: IThreeDrawn; content: IFrameContent; canvas: { width: number; height: number } }>()
    for (const tick of ticks) {
      const { drawn, frame } = await replayPage.threeAt(tick, second)
      three.set(tick, { drawn, content: readFrame(frame), canvas: await replayPage.canvasSize() })
    }
    await replayPage.viewSwitch.click()
    await replayPage.flatShown()
    for (const tick of ticks) {
      const flat = readFrame(await replayPage.frameAt(tick))
      const { drawn, content, canvas } = three.get(tick)!
      const where = `${demo.map}, tick ${tick}`
      expect(counted(content), where).toEqual(counted(flat))
      for (const [kind, count] of Object.entries(counted(flat))) if (count > 0) kinds.add(kind)
      if (content.discs.some((disc) => [...GRENADE_COLOURS.values()].includes(disc.style))) kinds.add('flights')
      expect(outOfPlace(replay, tick, floors, drawn, content, canvas), `${where}: what is away from its place`).toEqual([])

      // No puff is turned inside out, nor beside the smokes: also of those that come and go
      const smokes = replay.grenades.filter((g) => g.type === 'smoke' && g.detonateTick !== null && tick >= g.detonateTick && tick <= (g.endTick ?? g.detonateTick + 22 * second) + second)
      for (const puff of drawn.puffs) {
        expect(puff.radius, `${where}: a puff's radius`).toBeGreaterThan(0.5)
        expect(Math.min(...smokes.map((g) => Math.hypot(puff.at[0] - g.x!, puff.at[1] - g.y!))), `${where}: from a puff to where its smoke burst`).toBeLessThan(320)
      }
      expect(drawn.puffs.length, `${where}: puffs`).toBeLessThanOrEqual(smokes.length * 400)
      // Each smoke up is a heap of puffs over the place it burst at, each fire has flames and lies on the ground
      const up = (types: string[], after: number) =>
        replay.grenades.filter((g) => types.includes(g.type) && g.detonateTick !== null && g.x !== null && g.y !== null && tick >= g.detonateTick + after * second && tick < (g.endTick ?? 0) - 4 * second)
      for (const smoke of up(['smoke'], 2)) {
        const puffs = drawn.puffs.filter((q) => Math.hypot(q.at[0] - smoke.x!, q.at[1] - smoke.y!) < 260)
        kinds.add('smokes')
        expect(puffs.length, `${where}: the puffs of a smoke`).toBeGreaterThan(20)
        const heights = puffs.map((q) => q.at[2])
        expect(Math.max(...heights) - Math.min(...heights), `${where}: they are piled up`).toBeGreaterThan(50)
        expect(areOnAFloor(heights, smoke.z!, floors), `${where}: at the height it burst at`).toBe(true)
      }
      const fires = replay.grenades.filter((g) => ['molotov', 'incendiary'].includes(g.type) && g.detonateTick !== null && tick >= g.detonateTick + second && tick < (g.endTick ?? 0) - second)
      expect(drawn.decals.length, `${where}: fires on the ground`).toBeGreaterThanOrEqual(fires.length)
      for (const fire of fires) {
        kinds.add('fires')
        const flames = drawn.flames.filter((q) => awayOnMap(q.at, fire) < 240).map((q) => q.at[2])
        expect(flames.length, `${where}: the flames of a fire`).toBeGreaterThan(10)
        expect(areOnAFloor(flames, fire.z!, floors), `${where}: at the height it burns at`).toBe(true)
        expect(drawn.decals.some((at) => awayOnMap(at, fire) < 160 && areOnAFloor([at[2]], fire.z!, floors)), `${where}: the picture of a fire, under it`).toBe(true)
      }
    }
    expect([...kinds].sort(), 'every kind of thing was met').toEqual(met)
  })
}

/** On the floors of a map apart from each other: who threw a grenade, where it rests, and whether the demo leaves no doubt */
test.describe('on a map with floors', () => {
  const FLOORED = { vertigo: { demo: DEMOS.vertigo, isCrossed: true }, palais: { demo: DEMOS.palais, isCrossed: true }, train: { demo: DEMOS.train, isCrossed: false } }
  const discsOf = (content: IFrameContent, g: IReplayGrenade) => content.discs.filter((disc) => disc.style === GRENADE_COLOURS.get(g.type))

  for (const [name, { demo, isCrossed }] of Object.entries(FLOORED)) {
    test(`${name}: a grenade leaves its thrower's hand, and goes from floor to floor without a jump`, async ({ request, replayPage }) => {
      test.setTimeout(150_000)
      const { replay, truth } = await load(request, demo)
      const second = replay.demo.tickRate
      await openThree(replayPage, demo.file)
      const canvas = await replayPage.canvasSize()
      const thrown = replay.grenades.filter((g) => g.thrower !== null && pathOf(g).length > 8)
      /** How far a grenade is moved from its place in the demo at a point of its path */
      const liftAt = async (g: IReplayGrenade, point: number) => {
        const tick = g.throwTick + point * PATH_EVERY
        const { drawn, frame } = await replayPage.threeAt(tick, second)
        const { lift, pixels } = liftOf(projectionOf(drawn, canvas), pathOf(g).at(point)!, discsOf(readFrame(frame), g), truth!.numbers)
        expect(pixels, `the ${g.type} thrown at ${g.throwTick}, at point ${point}: pixels from its place`).toBeLessThan(1.5)
        return { lift, drawn, tick }
      }
      for (const g of thrown) {
        const { lift, drawn, tick } = await liftAt(g, 0)
        const man = drawn.living.find((m) => m.player === g.thrower)
        const at = positionAt(replay, g.thrower!, tick)
        if (!man || !at) continue
        expect(Math.abs(lift - (man.at[2] - OVER_GROUND - at[2])), `the ${g.type} thrown at ${g.throwTick}: units from its thrower's floor as it leaves the hand`).toBeLessThan(12)
      }
      // Those that land on another floor than they were thrown from, then others: every other point of the way
      const floorOf = floorsIn(replay, truth)
      const ends = thrown.map((g) => {
        const f = frameOf(replay, g.throwTick)
        const rests = g.x === null || g.z === null ? [] : truth!.floorsOn(g.x, g.y!, g.z)
        return { g, from: floorOf(g.thrower!, f, f), to: rests.length === 1 ? rests[0] : null }
      })
      const isCrossing = ({ from, to }: (typeof ends)[number]) => from !== null && to !== null && from !== to
      const followed = [...ends.filter(isCrossing), ...ends.filter((end) => !isCrossing(end))].slice(0, 7)
      expect(followed.some(isCrossing), 'grenades thrown from one floor to another').toBe(isCrossed)
      // At most from the lowest floor to the highest in half a second, and a little for who throws on their way
      const most = (PULL / 8) * (truth!.numbers.length - 1) * 1.5
      for (const { g, to } of followed) {
        const last = Math.min(pathOf(g).length - 1, Math.floor((Math.min(g.landTick, g.detonateTick ?? Infinity) - g.throwTick - 1) / PATH_EVERY))
        let before = (await liftAt(g, 0)).lift
        for (let point = 2; point <= last; point += 2) {
          const { lift } = await liftAt(g, point)
          expect(Math.abs(lift - before), `the ${g.type} thrown at ${g.throwTick}: moved from point ${point - 2} to ${point}`).toBeLessThan(2 * most)
          before = lift
        }
        if (to !== null && g.detonateTick !== null && g.detonateTick > g.landTick + second / 2) expect(before, `the ${g.type} thrown at ${g.throwTick}, landed on floor ${to}`).toBeCloseTo(to * PULL, -2)
      }
    })

    test(`${name}: smokes, fires and bursts are on the floor they went off on, and the bomb where it was dropped or planted`, async ({ request, replayPage }) => {
      test.setTimeout(150_000)
      const { replay, truth } = await load(request, demo)
      const second = replay.demo.tickRate
      await openThree(replayPage, demo.file)
      await replayPage.page.waitForLoadState('networkidle')
      const canvas = await replayPage.canvasSize()
      const roundOf = (tick: number) => replay.rounds.findLast((round) => round.startTick <= tick)
      const isIn = (event: number, tick: number) => tick <= tickOf(replay, replay.frameCount - 1) && roundOf(event) !== undefined && roundOf(event) === roundOf(tick)
      const seen = new Map<string, number>()
      const found = (what: string, floor: number, is: boolean, tick: number) => {
        expect(is, `tick ${tick}: ${what} on floor ${floor}`).toBe(true)
        seen.set(what, (seen.get(what) ?? 0) + 1)
        if (floor !== 0) seen.set('off the main floor', (seen.get('off the main floor') ?? 0) + 1)
      }
      for (const g of replay.grenades) {
        if (g.detonateTick === null || g.x === null || g.y === null || g.z === null) continue
        const [x0, y0, z0] = [g.x, g.y, g.z]
        const isBurst = g.type === 'he' || g.type === 'flash'
        // What bursts can be in the air, a little over its floor
        const on = [...new Set([0, 20, 40, 60, 80].flatMap((over) => (over === 0 || isBurst ? truth!.floorsOn(x0, y0, z0 - over) : [])))]
        const tick = g.detonateTick + (g.type === 'smoke' ? 3 * second : ['molotov', 'incendiary'].includes(g.type) ? second : 6)
        if (on.length !== 1 || !isIn(g.detonateTick, tick) || (!isBurst && (g.endTick ?? Infinity) < tick + second / 2)) continue
        const z = g.z + on[0] * PULL
        const { drawn, frame } = await replayPage.threeAt(tick, second)
        const content = readFrame(frame)
        const [x, y] = projectionOf(drawn, canvas)([g.x, g.y, z])
        const isThere = (all: { x: number; y: number }[]) => all.some((one) => Math.hypot(one.x - x, one.y - y) < 1.5)
        if (g.type === 'smoke') found('a smoke', on[0], drawn.puffs.filter((q) => awayOnMap(q.at, g) < 60 && Math.abs(q.at[2] - z) < 200).length > 5, tick)
        else if (g.type === 'he') found('a burst', on[0], isThere(content.rings.filter((ring) => ring.style === GRENADE_COLOURS.get('he'))), tick)
        else if (g.type === 'flash') found('a burst', on[0], isThere(content.glows), tick)
        else if (g.type !== 'decoy') {
          found('a fire', on[0], drawn.flames.some((q) => awayOnMap(q.at, g) < 200 && Math.abs(q.at[2] - z) < 130), tick)
          found("a fire's picture", on[0], drawn.decals.some((at) => awayOnMap(at, g) < 200 && Math.abs(at[2] - z) < 130), tick)
        }
      }
      const c4 = iconOfItem(C4_ITEM)
      for (const [i, event] of replay.bombEvents.entries()) {
        if (!['drop', 'plant'].includes(event.kind) || event.x === null || event.y === null || event.z === null) continue
        const tick = event.tick + 1.5 * second
        if (!isIn(event.tick, tick) || (replay.bombEvents.at(i + 1)?.tick ?? Infinity) <= tick) continue
        const on = truth!.floorsOn(event.x, event.y, event.z)
        if (on.length !== 1) continue
        const { drawn, frame } = await replayPage.threeAt(tick, second)
        const [x, y] = projectionOf(drawn, canvas)([event.x, event.y, event.z + on[0] * PULL])
        const content = readFrame(frame)
        const isBomb = content.icons.some((icon) => icon.d === c4 && Math.hypot(icon.dx + icon.dw / 2 - x, icon.dy + icon.dh / 2 - y) < 9)
        found('the bomb', on[0], isBomb && (event.kind === 'drop' || content.progressArcs.some((arc) => arc.style === BOMB_RED && Math.hypot(arc.x - x, arc.y - y) < 1.5)), tick)
        if (event.kind !== 'drop' || event.player === null) continue
        // As it is dropped, it is at the feet of who had it, wherever they are drawn, killed or not
        const feet = positionAt(replay, event.player, event.tick)
        const start = await replayPage.threeAt(event.tick, second)
        const living = start.drawn.living.find((m) => m.player === event.player)
        // Killed in a jump, he lies on the ground under it: his floor is what counts
        const fallen = start.drawn.fallen.find((m) => feet && Math.hypot(m.at[0] - feet[0], m.at[1] - feet[1]) < 40)
        if (!feet || (!living && !fallen)) continue
        const moved = living ? living.at[2] - OVER_GROUND - feet[2] : Math.round((fallen!.at[2] - feet[2]) / PULL) * PULL
        seen.set('the bomb as it is dropped', (seen.get('the bomb as it is dropped') ?? 0) + 1)
        const [feetX, feetY] = projectionOf(start.drawn, canvas)([feet[0], feet[1], feet[2] + moved])
        const icons = readFrame(start.frame).icons.filter((icon) => icon.d === c4)
        expect(Math.min(...icons.map((icon) => Math.hypot(icon.dx + icon.dw / 2 - feetX, icon.dy + icon.dh / 2 - feetY))), `tick ${event.tick}: pixels from the bomb dropped to the feet of who had it`).toBeLessThan(5)
      }
      expect([...seen.keys()].sort(), 'every kind of thing was met').toEqual(['a burst', 'a fire', "a fire's picture", 'a smoke', 'off the main floor', 'the bomb', 'the bomb as it is dropped'])
      expect(seen.get('off the main floor')).toBeGreaterThan(3)
    })
  }
})

const BOMB_RED = '#ff5252'
const CT_BLUE = '#90caf9'
const DECOY_GREEN = '#81c784'

test('so are a decoy, a blinded player, the bomb dropped and defused, a scorch mark, and the hole an HE blows in a smoke', async ({ request, replayPage }) => {
  test.setTimeout(150_000)
  const c4 = iconOfItem(C4_ITEM)
  const met = new Map<string, number>()
  for (const demo of [DEMOS.longInferno, DEMOS.lakeNew]) {
    const { replay, truth } = await load(request, demo)
    const second = replay.demo.tickRate
    await openThree(replayPage, demo.file)
    await replayPage.page.waitForLoadState('networkidle')
    const roundOf = (tick: number) => replay.rounds.findLast((round) => round.startTick <= tick)
    /** Not the next round yet: it starts without anything of this one */
    const isIn = (event: number, tick: number) => roundOf(event) !== undefined && roundOf(event) === roundOf(tick)
    const look = async (tick: number) => {
      const { drawn, frame } = await replayPage.threeAt(Math.round(tick), second)
      // On a phone the map gives room to the players' cards, which are not as many in every round
      const toCanvas = projectionOf(drawn, await replayPage.canvasSize())
      return {
        drawn,
        content: readFrame(frame),
        /** Where a point is on the canvas, on its floor */
        placeOf: (x: number, y: number, z: number) => toCanvas([x, y, z + (truth?.floorUnder(x, y, z) ?? 0) * PULL]),
        bodyOf: (player: number) => {
          const man = drawn.living.find((m) => m.player === player)
          return man && toCanvas([man.at[0], man.at[1], man.at[2] + man.size / 2])
        },
      }
    }
    const isNear = (at: { x: number; y: number }, place: [number, number] | undefined, pixels: number) => place !== undefined && Math.hypot(at.x - place[0], at.y - place[1]) < pixels
    const seen = (what: string, is: boolean, tick: number) => {
      expect(is, `${demo.map}, tick ${tick}: ${what}`).toBe(true)
      met.set(what, (met.get(what) ?? 0) + 1)
    }

    for (const decoy of replay.grenades.filter((g) => g.type === 'decoy' && g.detonateTick !== null && g.x !== null && isIn(g.detonateTick, g.detonateTick + second)).slice(0, 2)) {
      const { content, placeOf } = await look(decoy.detonateTick! + second + 6)
      seen('a decoy', content.rings.some((ring) => ring.style === DECOY_GREEN && isNear(ring, placeOf(decoy.x!, decoy.y!, decoy.z!), 1)), decoy.detonateTick!)
    }
    for (const blind of replay.blinds.filter((b) => b.duration >= 1.5 && isIn(b.tick, b.tick + second)).slice(0, 4)) {
      const { content, bodyOf } = await look(blind.tick + 0.5 * second)
      const body = bodyOf(blind.player)
      if (body) seen('a blinded player', content.glows.some((glow) => isNear(glow, body, 2)), blind.tick)
    }
    const isC4 = (icon: { d: string | null }) => icon.d === c4
    const middleOf = (icon: { dx: number; dy: number; dw: number; dh: number }) => ({ x: icon.dx + icon.dw / 2, y: icon.dy + icon.dh / 2 })
    const drops = replay.bombEvents.filter((e, i) => e.kind === 'drop' && e.x !== null && e.z !== null && isIn(e.tick, e.tick + 2 * second) && (replay.bombEvents.at(i + 1)?.tick ?? Infinity) > e.tick + 2 * second)
    for (const drop of drops.slice(0, 3)) {
      const { content, placeOf } = await look(drop.tick + 1.5 * second)
      seen('the bomb dropped', content.icons.some((icon) => isC4(icon) && isNear(middleOf(icon), placeOf(drop.x!, drop.y!, drop.z!), 8)), drop.tick)
    }
    const defused = replay.bombEvents.find((e) => e.kind === 'defuse')
    const start = replay.bombEvents.findLast((e) => e.kind === 'defuse_start' && defused !== undefined && e.tick < defused.tick && e.stopTick === undefined)
    const plant = replay.bombEvents.findLast((e) => e.kind === 'plant' && defused !== undefined && e.tick < defused.tick)
    if (defused && start && plant) {
      const ticking = await look(start.tick - 5)
      seen('the bomb planted', ticking.content.progressArcs.some((arc) => arc.style === BOMB_RED && isNear(arc, ticking.placeOf(plant.x!, plant.y!, plant.z!), 1)), start.tick)
      const under = await look(start.tick + second)
      seen('a defuse under way', under.content.progressArcs.some((arc) => arc.style === CT_BLUE && isNear(arc, under.bodyOf(start.player!), 2)), start.tick)
      const after = await look(defused.tick + 0.5 * second)
      seen('the bomb defused', after.content.icons.some((icon) => isC4(icon) && icon.fill === CT_BLUE && isNear(middleOf(icon), after.placeOf(plant.x!, plant.y!, plant.z!), 8)), defused.tick)
    }
    const fires = replay.grenades.filter((g) => ['molotov', 'incendiary'].includes(g.type) && g.endTick !== null && g.x !== null)
    // With no other fire near it, whose flames would be seen beside the mark
    const alone = fires.filter((g) => isIn(g.detonateTick!, g.endTick! + 2 * second) && !fires.some((o) => o !== g && Math.hypot(o.x! - g.x!, o.y! - g.y!) < 700 && Math.abs(o.detonateTick! - g.detonateTick!) < 12 * second))
    for (const fire of alone.slice(0, 2)) {
      const { drawn } = await look(fire.endTick! + second)
      seen('a scorch mark without flames', drawn.decals.some((at) => awayOnMap(at, fire) < 160) && !drawn.flames.some((flame) => Math.hypot(flame.at[0] - fire.x!, flame.at[1] - fire.y!) < 200), fire.endTick!)
    }
    const smokes = replay.grenades.filter((g) => g.type === 'smoke' && g.detonateTick !== null && g.x !== null)
    for (const he of replay.grenades.filter((g) => g.type === 'he' && g.detonateTick !== null && g.x !== null)) {
      const inside = smokes.find((s) => he.detonateTick! > s.detonateTick! + 2 * second && he.detonateTick! < (s.endTick ?? 0) - 3 * second && Math.hypot(he.x! - s.x!, he.y! - s.y!) < 120 && Math.abs(he.z! - s.z!) < 120)
      if (!inside) continue
      const puffsAt = async (tick: number) => (await look(tick)).drawn.puffs.filter((puff) => Math.hypot(puff.at[0] - he.x!, puff.at[1] - he.y!) < 70).length
      const [before, after] = [await puffsAt(he.detonateTick! - 4), await puffsAt(he.detonateTick! + 0.6 * second)]
      expect(before, 'the smoke around the HE').toBeGreaterThan(5)
      seen('a hole in a smoke', after < before * 0.3, he.detonateTick!)
    }
  }
  expect([...met.keys()].sort(), 'every kind of thing was met').toEqual(['a blinded player', 'a decoy', 'a defuse under way', 'a hole in a smoke', 'a scorch mark without flames', 'the bomb defused', 'the bomb dropped', 'the bomb planted'])
})

test("no name lies over another, nor leaves the map, also when everybody stands together", async ({ page, request, replayPage }) => {
  test.setTimeout(120_000)
  for (const { size } of SCREENS) {
    await page.setViewportSize(size)
    for (const demo of [DEMOS.longInferno, DEMOS.vertigo]) {
      const { replay } = await load(request, demo)
      await openThree(replayPage, demo.file)
      const together = replay.rounds.slice(0, 5).map((round) => round.startTick + 3 * replay.demo.tickRate)
      for (const tick of [...together, ...framesInPlay(replay, 8).map((f) => tickOf(replay, f))]) {
        const { drawn, frame } = await replayPage.threeAt(tick, replay.demo.tickRate)
        const canvas = await replayPage.canvasSize()
        const boxes = boxesOf(readFrame(frame))
        const where = `${demo.map} at ${size.width} by ${size.height}, tick ${tick}`
        expect(boxes, `${where}: a name for each`).toHaveLength(drawn.living.length)
        for (const a of boxes) expect(a.top >= -1 && a.bottom <= canvas.height && a.left >= 0 && a.right <= canvas.width, `${where}: ${a.text} is on the map`).toBe(true)
        expect(overlapsOf(boxes), where).toEqual([])
      }
    }
  }
})

test('nor while it plays, in any frame', async ({ page, request, replayPage }) => {
  const { replay } = await load(request, DEMOS.longInferno)
  await openThree(replayPage, DEMOS.longInferno.file)
  await replayPage.page.waitForLoadState('networkidle')
  for (const speed of ['1x', '8x']) {
    await replayPage.pauseAt(replay.rounds[3].startTick)
    await page.getByRole('button', { name: speed, exact: true }).click()
    const frames = await page.evaluate(async () => {
      type Host = { __probe: { frames: unknown[]; keep: number }; __ixigoReplay: { play(): void; pause(): void } }
      const { __probe: probe, __ixigoReplay: hook } = window as unknown as Host
      probe.frames.length = 0
      probe.keep = 1000
      hook.play()
      await new Promise((resolve) => setTimeout(resolve, 5000))
      hook.pause()
      const all = [...probe.frames]
      probe.keep = 4
      return all
    })
    expect(frames.length, `frames drawn in 5 seconds at ${speed}`).toBeGreaterThan(50)
    const overlaps = (frames as IRecordedFrame[]).flatMap((frame) => overlapsOf(boxesOf(readFrame(frame))).map((pair) => `tick ${Math.round(frame.tick ?? 0)}: ${pair}`))
    expect(overlaps, `at ${speed}, in ${frames.length} frames`).toEqual([])
  }
})

test.describe('on the screen itself', () => {
  // The page tells what it drew, but only the pixels show that the graphics card did
  test.skip(({ hasTouch }) => hasTouch === true, 'the same drawing as on a PC, on too few pixels to tell')
  type Colour = [number, number, number]
  type Point = [number, number, number]
  const isTinted = (team: 'CT' | 'T', [red, , blue]: Colour) => (team === 'T' ? red > blue + 30 : blue > red + 30)
  const isWhite = (colour: Colour, least: number) => Math.min(...colour) > least && Math.max(...colour) - Math.min(...colour) < 45
  const shareOf = <T,>(all: T[], is: (one: T) => boolean) => all.filter(is).length / Math.max(1, all.length)
  const grid = (from: number, to: number, count: number) => Array.from({ length: count }, (_, i) => from + ((to - from) * i) / (count - 1))

  /** A moment seen from near: the map as it opens, zoomed at a place; the colours of the 3D canvas alone, by places of the world and of the screen */
  async function near(page: Page, replayPage: ReplayPage, replay: IReplay, tick: number, at: Point, steps = 9) {
    await replayPage.three.focus()
    await page.keyboard.press('Home')
    const box = (await replayPage.canvas.boundingBox())!
    const canvas = await replayPage.canvasSize()
    const far = (await replayPage.threeAt(Math.round(tick), replay.demo.tickRate)).drawn
    const [x, y] = projectionOf(far, canvas)(at)
    await page.mouse.move(box.x + x, box.y + y)
    for (let i = 0; i < steps; i++) await page.mouse.wheel(0, -100)
    await expect.poll(async () => (await replayPage.threeDrawn())!.zoom).toBeGreaterThan(Math.exp(0.15 * steps) * 0.98)
    const { drawn } = await replayPage.threeAt(Math.round(tick), replay.demo.tickRate)
    const lie = (opacity: string) =>
      page.evaluate((value) => document.querySelectorAll<HTMLElement>('[data-testid="replay-players"], [data-testid="replay-view"]').forEach((element) => { element.style.opacity = value }), opacity)
    await lie('0')
    const screen = await screenOf(page)
    await lie('')
    const toCanvas = projectionOf(drawn, canvas)
    const pixel = ([px, py]: [number, number]): Colour => screen(box.x + px, box.y + py)
    return { drawn, toCanvas, pixel, colourAt: (point: Point) => pixel(toCanvas(point)) }
  }
  /** The colours over a standing man's body */
  const bodyOf = ({ toCanvas, pixel }: Pick<Awaited<ReturnType<typeof near>>, 'toCanvas' | 'pixel'>, { at: [x, y, z], size }: { at: Point; size: number }): Colour[] => {
    const [footX, footY] = toCanvas([x, y, z])
    const [, headY] = toCanvas([x, y, z + size])
    const height = footY - headY
    return grid(0.15, 0.9, 8).flatMap((up) => grid(-0.1, 0.1, 3).map((aside) => pixel([footX + aside * height, footY - up * height])))
  }
  const roundOf = (replay: IReplay, tick: number) => replay.rounds.findLast((round) => round.startTick <= tick)

  test('the smokes, the flames and the scorch marks', async ({ page, request, replayPage }) => {
    test.setTimeout(120_000)
    const { replay } = await load(request, DEMOS.longInferno)
    const second = replay.demo.tickRate
    await openThree(replayPage, DEMOS.longInferno.file)
    const burst = (...types: string[]) => replay.grenades.filter((g) => types.includes(g.type) && g.detonateTick !== null && g.x !== null && g.endTick !== null)
    for (const smoke of burst('smoke').slice(0, 3)) {
      const place: Point = [smoke.x!, smoke.y!, smoke.z!]
      const seen = await near(page, replayPage, replay, smoke.detonateTick! + 4 * second, place)
      const colours = grid(-35, 35, 4).flatMap((dx) => grid(-35, 35, 4).map((dy) => seen.colourAt([place[0] + dx, place[1] + dy, place[2] + 50])))
      expect(shareOf(colours, (colour) => isWhite(colour, 130)), `the smoke at ${smoke.detonateTick}: its share seen white`).toBeGreaterThan(0.6)
    }
    const burning: number[] = []
    for (const fire of burst('molotov', 'incendiary').slice(0, 5)) {
      const place: Point = [fire.x!, fire.y!, fire.z!]
      const { drawn, toCanvas, pixel } = await near(page, replayPage, replay, fire.detonateTick! + 3 * second, place)
      // The fire's picture lies on the ground, little farther than the farthest flame's foot: what burns well over that are flames
      const feet = drawn.flames.filter((flame) => Math.hypot(flame.at[0] - place[0], flame.at[1] - place[1]) < 200).map((flame) => toCanvas(flame.at))
      expect(feet.length).toBeGreaterThan(5)
      const [left, right, top] = [Math.min(...feet.map(([x]) => x)), Math.max(...feet.map(([x]) => x)), Math.min(...feet.map(([, y]) => y))]
      const over = grid(left, right, 40).flatMap((x) => grid(top - 45, top - 12, 12).map((y) => pixel([x, y])))
      burning.push(over.filter(([red, green, blue]) => red > 170 && red > blue + 60 && green > 40).length)
    }
    // A wall can stand before one
    expect(shareOf(burning, (count) => count > 15), `fires with flames over their ground (${burning.join(', ')} places of 480)`).toBeGreaterThanOrEqual(0.6)
    const lasting = burst('molotov', 'incendiary').filter((g) => roundOf(replay, g.detonateTick!) === roundOf(replay, g.endTick! + 9 * second) && !burst('molotov', 'incendiary', 'smoke').some((o) => o !== g && Math.hypot(o.x! - g.x!, o.y! - g.y!) < 500 && o.detonateTick! < g.endTick! + 9 * second && o.endTick! > g.detonateTick!))
    expect(lasting.length, 'fires whose scorch mark is seen going').toBeGreaterThan(0)
    for (const fire of lasting.slice(0, 2)) {
      const place: Point = [fire.x!, fire.y!, fire.z!]
      const colours = async (tick: number) => {
        const seen = await near(page, replayPage, replay, tick, place)
        return grid(-50, 50, 7).flatMap((dx) => grid(-50, 50, 7).map((dy) => seen.colourAt([place[0] + dx, place[1] + dy, place[2]])))
      }
      const [marked, clean] = [await colours(fire.endTick! + second), await colours(fire.endTick! + 8 * second)]
      const light = (colour: Colour) => colour[0] + colour[1] + colour[2]
      expect(shareOf(marked.map((colour, i) => light(clean.at(i)!) - light(colour)), (darker) => darker > 12), `the scorch mark at ${fire.endTick}: the share of its ground darker than after it`).toBeGreaterThan(0.4)
    }
  })

  test('the men, falling as they are killed, and their outlines', async ({ page, request, replayPage }) => {
    test.setTimeout(120_000)
    const { replay } = await load(request, DEMOS.longInferno)
    const second = replay.demo.tickRate
    await openThree(replayPage, DEMOS.longInferno.file)
    const arrows: boolean[] = []
    for (const f of framesInPlay(replay, 5)) {
      const living = livingAt(replay, f)
      const seen = await near(page, replayPage, replay, tickOf(replay, f), [living[0].x, living[0].y, living[0].z], 3)
      const canvas = await replayPage.canvasSize()
      for (const p of living) {
        const { size, at } = seen.drawn.living.find((m) => m.player === p.index)!
        // Beside his feet, where he looks by the demo
        const yaw = (p.yaw * Math.PI) / 180
        const tip: Point = [p.x + Math.cos(yaw) * size * 0.68, p.y + Math.sin(yaw) * size * 0.68, at[2] + size * 0.26]
        const [x, y] = seen.toCanvas(tip)
        if (x > 0 && y > 0 && x < canvas.width && y < canvas.height) arrows.push(isTinted(p.team, seen.colourAt(tip)))
      }
    }
    expect(arrows.length).toBeGreaterThan(8)
    expect(shareOf(arrows, Boolean), 'arrows seen in their side\'s colour, where the players look').toBeGreaterThan(0.7)

    const [lying, chalk]: [number[], number[]] = [[], []]
    const kills = replay.kills.filter((k) => k.x !== null && k.y !== null && k.z !== null && roundOf(replay, k.tick) === roundOf(replay, k.tick + 3 * second))
    for (const kill of kills.filter((_, i) => i % Math.ceil(kills.length / 5) === 0)) {
      const f = frameOf(replay, kill.tick)
      const p = replay.players.at(kill.victim)!
      const yaw = ((p.yaw.at(f) ?? 0) * Math.PI) / 180
      const place: Point = [kill.x!, kill.y!, kill.z!]
      const falling = await near(page, replayPage, replay, kill.tick + 0.65 * second, place)
      const { size, at } = falling.drawn.fallen.find((m) => Math.hypot(m.at[0] - kill.x!, m.at[1] - kill.y!) < 0.1)!
      // On his back, his head away from where he looked
      const along = grid(0.25, 0.6, 6).map((share) => falling.colourAt([kill.x! - Math.cos(yaw) * size * share, kill.y! - Math.sin(yaw) * size * share, at[2] + size * 0.3]))
      lying.push(shareOf(along, (colour) => isTinted(p.team.at(f) === 3 ? 'CT' : 'T', colour)))
      const after = await near(page, replayPage, replay, kill.tick + 2 * second, place)
      const outline = after.drawn.outlines.find((o) => Math.hypot(o.at[0] - kill.x!, o.at[1] - kill.y!) < 0.1)!
      const half = outline.size / 2
      const ground = grid(-half, half, 30).flatMap((dx) => grid(-half, half, 30).map((dy) => after.colourAt([kill.x! + dx, kill.y! + dy, outline.at[2]])))
      chalk.push(ground.filter((colour) => isWhite(colour, 170)).length)
    }
    // Another man, a smoke or a wall can be before one of them
    expect(shareOf(lying, (share) => share > 0.6), `killed men lying in their side's colour (${lying.map((share) => share.toFixed(1)).join(', ')})`).toBeGreaterThanOrEqual(0.6)
    expect(shareOf(chalk, (count) => count > 25), `outlines in chalk (${chalk.join(', ')} places of 900)`).toBeGreaterThanOrEqual(0.6)
  })

  test('a man in a smoke, and one behind both a wall and a smoke', async ({ page, request, replayPage }) => {
    test.setTimeout(120_000)
    const { replay } = await load(request, DEMOS.mirageExplosion)
    const second = replay.demo.tickRate
    await openThree(replayPage, DEMOS.mirageExplosion.file)
    const inside = replay.grenades
      .filter((g) => g.type === 'smoke' && g.detonateTick !== null && g.x !== null)
      .flatMap((g) => {
        const from = frameOf(replay, g.detonateTick! + 3 * second)
        const frames = Array.from({ length: 80 }, (_, i) => from + i).filter((f) => tickOf(replay, f) < (g.endTick ?? 0) - 3 * second)
        return frames.flatMap((f) => livingAt(replay, f).filter((p) => Math.hypot(p.x - g.x!, p.y - g.y!) < 70 && Math.abs(p.z - g.z!) < 40).map((p) => ({ f, p }))).slice(0, 1)
      })
    expect(inside.length, 'smokes with a player in them').toBeGreaterThan(1)
    for (const { f, p } of inside.slice(0, 4)) {
      const seen = await near(page, replayPage, replay, tickOf(replay, f), [p.x, p.y, p.z])
      const man = seen.drawn.living.find((m) => m.player === p.index)!
      expect(shareOf(bodyOf(seen, man), (colour) => isTinted(p.team, colour)), `frame ${f}: the share of the man in the smoke seen in his side's colour`).toBeGreaterThan(0.6)
    }

    // A moment found by hand (round 1 of evaluation): with the map turned so, a wall hides this player and a smoke is before it
    await page.setViewportSize({ width: 1440, height: 800 })
    await replayPage.three.focus()
    await page.keyboard.press('Home')
    const box = (await replayPage.canvas.boundingBox())!
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2]
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x - 30, y + 82)
    await page.mouse.up()
    const { drawn } = await replayPage.threeAt(67_093, second)
    const [f, hidden] = [frameOf(replay, 67_093), 4]
    const man = drawn.living.find((m) => m.player === hidden)!
    await replayPage.players.evaluate((canvas) => { canvas.style.opacity = '0' })
    const screen = await screenOf(page)
    const pixel = ([px, py]: [number, number]): Colour => screen(box.x + px, box.y + py)
    const colours = bodyOf({ toCanvas: projectionOf(drawn, await replayPage.canvasSize()), pixel }, man)
    const team = replay.players.at(hidden)!.team.at(f) === 3 ? 'CT' : 'T'
    expect(shareOf(colours, (colour) => isTinted(team, colour)), "the share of the hidden man seen in his side's colour").toBeGreaterThan(0.5)
  })
})

test.describe('the hand', () => {
  /** Everywhere the game's players stood, on their floors: all of it is on the canvas when the map is zoomed out */
  const expectWhole = (drawn: IThreeDrawn, canvas: { width: number; height: number }, replay: IReplay, truth: IFloorTruth, what: string) => {
    const toCanvas = projectionOf(drawn, canvas)
    let outside = 0
    let all = 0
    for (const p of replay.players) {
      for (let f = 0; f < replay.frameCount; f += 25) {
        const [x, y, z] = [p.x.at(f), p.y.at(f), p.z.at(f)]
        if (p.alive.at(f) !== 1 || x == null || y == null || z == null) continue
        const floor = truth.floorUnder(x, y, z)
        if (floor === null) continue
        const [px, py] = toCanvas([x, y, z + floor * PULL])
        all++
        if (px < 0 || py < 0 || px > canvas.width || py > canvas.height) outside++
      }
    }
    expect(all).toBeGreaterThan(100)
    expect(outside, `${what}: places off the canvas`).toBe(0)
  }

  const held = async (replayPage: ReplayPage) => (await replayPage.threeDrawn())!

  test('a drag turns and tilts the map, and all of it stays on the screen', async ({ page, request, replayPage }) => {
    test.setTimeout(90_000)
    const { replay, truth } = await load(request, DEMOS.vertigo)
    const first = await openThree(replayPage, DEMOS.vertigo.file)
    const canvas = await replayPage.canvasSize()
    const box = (await replayPage.canvas.boundingBox())!
    const drag = async (dx: number, dy: number, button: 'left' | 'right' = 'left') => {
      const [x, y] = [box.x + box.width / 2, box.y + box.height / 2]
      await page.mouse.move(x, y)
      await page.mouse.down({ button })
      await page.mouse.move(x + dx, y + dy, { steps: 6 })
      await page.mouse.up({ button })
    }
    await drag(120, 0)
    await expect.poll(async () => (await held(replayPage)).turn - first.turn, 'to the right').toBeCloseTo(0.72, 1)
    await drag(0, 150)
    await expect.poll(async () => (await held(replayPage)).tilt, 'down, to its lowest').toBeCloseTo(1.35, 2)
    for (const turn of [-90, 90, 90, 90]) {
      await drag(turn, 0)
      expectWhole(await held(replayPage), canvas, replay, truth!, 'nearly level')
    }
    await drag(0, -150)
    await drag(0, -150)
    await expect.poll(async () => (await held(replayPage)).tilt, 'up, to its highest').toBeCloseTo(0.1, 2)
    expectWhole(await held(replayPage), canvas, replay, truth!, 'from above')
  })

  test('the wheel zooms where it points, the right button moves the map, and zoomed out it is whole again', async ({ page, request, replayPage }) => {
    test.skip(test.info().project.use.hasTouch === true, 'a phone has no wheel')
    const { replay, truth } = await load(request, DEMOS.vertigo)
    await openThree(replayPage, DEMOS.vertigo.file)
    const canvas = await replayPage.canvasSize()
    const box = (await replayPage.canvas.boundingBox())!
    const { drawn: before } = await replayPage.threeAt(replay.rounds[1].startTick + 200, replay.demo.tickRate)
    // The highest man, then the lowest: the floors are 700 units apart
    const byHeight = before.living.map((m) => m.at).sort((a, b) => a[2] - b[2])
    expect(byHeight.at(-1)![2] - byHeight[0][2], 'men on two floors').toBeGreaterThan(PULL / 2)
    for (const man of [byHeight.at(-1)!, byHeight[0]]) {
      await replayPage.three.focus()
      await page.keyboard.press('Home')
      // Nearly level with the ground, the floors are farthest from each other on the screen
      for (let i = 0; i < 7; i++) await page.keyboard.press('ArrowDown')
      await expect.poll(async () => { const { tilt, zoom } = await held(replayPage); return [tilt, zoom] }).toEqual([1.35, 1])
      const [x, y] = projectionOf(await held(replayPage), canvas)(man)
      // The browser gives the page whole pixels of the window: how far he is from there grows with the map
      const pointer = [Math.round(box.x + x), Math.round(box.y + y)]
      await page.mouse.move(pointer[0], pointer[1])
      for (let i = 0; i < 9; i++) await page.mouse.wheel(0, -100)
      await expect.poll(async () => (await held(replayPage)).zoom).toBeCloseTo(Math.exp(1.35), 1)
      const now = await held(replayPage)
      const [atX, atY] = projectionOf(now, canvas)(man)
      const [awayX, awayY] = [box.x + x - pointer[0], box.y + y - pointer[1]]
      expect(Math.hypot(box.x + atX - pointer[0] - awayX * now.zoom, box.y + atY - pointer[1] - awayY * now.zoom), 'he stays under the pointer').toBeLessThan(0.5)
    }
    const [x, y] = projectionOf(await held(replayPage), canvas)(byHeight[0])
    const placeOf = async () => projectionOf(await held(replayPage), canvas)(byHeight[0])
    const [x1, y1] = [x, y]

    await page.mouse.down({ button: 'right' })
    await page.mouse.move(box.x + x + 60, box.y + y + 40, { steps: 6 })
    await page.mouse.up({ button: 'right' })
    await expect.poll(async () => Math.round((await placeOf())[0] - x1), 'the map goes with the right button').toBeGreaterThan(40)
    expect((await placeOf())[1] - y1).toBeGreaterThan(20)

    for (let i = 0; i < 12; i++) await page.mouse.wheel(0, 200)
    await expect.poll(async () => (await held(replayPage)).zoom).toBe(1)
    expectWhole(await held(replayPage), canvas, replay, truth!, 'zoomed out')
  })

  test('two fingers zoom and move it, one turns it', async ({ page, replayPage }) => {
    test.skip(test.info().project.use.hasTouch !== true, 'fingers are a phone\'s')
    const first = await openThree(replayPage, DEMOS.vertigo.file)
    const box = (await replayPage.canvas.boundingBox())!
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2]
    const cdp = await page.context().newCDPSession(page)
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', ...points: [number, number][]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([px, py], id) => ({ x: px, y: py, id })) })
    await touch('touchStart', [x - 40, y], [x + 40, y])
    for (let i = 1; i <= 8; i++) await touch('touchMove', [x - 40 - 5 * i, y], [x + 40 + 5 * i, y])
    await touch('touchEnd')
    await expect.poll(async () => (await held(replayPage)).zoom, 'twice as far apart').toBeCloseTo(2, 0)
    expect((await held(replayPage)).turn, 'a pinch does not turn it').toBe(first.turn)

    await touch('touchStart', [x, y])
    for (let i = 1; i <= 8; i++) await touch('touchMove', [x + 10 * i, y])
    await touch('touchEnd')
    await expect.poll(async () => (await held(replayPage)).turn - first.turn).toBeCloseTo(0.48, 1)
    expect((await held(replayPage)).zoom).toBeCloseTo(2, 0)
  })

  test("the kill feed over the map does not stop a finger", async ({ page, request, replayPage }) => {
    test.skip(test.info().project.use.hasTouch !== true, 'on a PC the feed is beside the map')
    const { replay } = await load(request, DEMOS.vertigo)
    const first = await openThree(replayPage, DEMOS.vertigo.file)
    const kill = replay.kills.find((k) => k.attacker !== null && k.attacker !== k.victim)!
    await replayPage.threeAt(kill.tick + 32, replay.demo.tickRate)
    const line = (await replayPage.killFeed.getByTestId('kill-line').first().boundingBox())!
    const [x, y] = [line.x + line.width / 2, line.y + line.height / 2]
    const cdp = await page.context().newCDPSession(page)
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', ...points: [number, number][]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([px, py], id) => ({ x: px, y: py, id })) })
    await touch('touchStart', [x, y])
    for (let i = 1; i <= 8; i++) await touch('touchMove', [x - 10 * i, y])
    await touch('touchEnd')
    await expect.poll(async () => (await held(replayPage)).turn - first.turn, 'it turns the map').toBeCloseTo(-0.48, 1)
  })

  test('the keyboard does all of it', async ({ page, replayPage }) => {
    const first = await openThree(replayPage, DEMOS.vertigo.file)
    await replayPage.three.focus()
    await page.keyboard.press('ArrowRight')
    await expect.poll(async () => (await held(replayPage)).turn).toBeGreaterThan(first.turn)
    await page.keyboard.press('ArrowDown')
    await expect.poll(async () => (await held(replayPage)).tilt).toBeGreaterThan(first.tilt)
    await page.keyboard.press('+')
    await page.keyboard.press('+')
    await expect.poll(async () => (await held(replayPage)).zoom).toBeCloseTo(1.44, 2)
    const before = (await held(replayPage)).matrix
    await page.keyboard.press('Shift+ArrowLeft')
    await expect.poll(async () => (await held(replayPage)).matrix).not.toEqual(before)
    await page.keyboard.press('Home')
    await expect.poll(async () => { const { turn, tilt, zoom } = await held(replayPage); return [turn, tilt, zoom] }).toEqual([first.turn, first.tilt, 1])
  })
})

test("Share's moment opens in the 3D view, at the moment shown, and from the flat map as before", async ({ request, replayPage }) => {
  const { replay } = await load(request, DEMOS.vertigo)
  const tick = replay.rounds[1].startTick + 1777
  await openThree(replayPage, DEMOS.vertigo.file)
  await replayPage.pauseAt(tick)
  await replayPage.share.click()
  await expect(replayPage.shareDialog).toContainText('in 3D')
  const link = await replayPage.shareLink('moment').inputValue()
  expect(link).toContain('?round=2&t=')
  expect(link).toMatch(/&view=3d$/)
  await expect(replayPage.shareLink('replay')).not.toHaveValue(/view=/)

  // As a tab not shown: it does not play, so the tick is the address's
  await replayPage.page.addInitScript(() => Object.defineProperty(document, 'visibilityState', { get: () => 'hidden', configurable: true }))
  await replayPage.page.goto('about:blank')
  await replayPage.page.goto(link)
  const state = await replayPage.ready()
  expect(Math.abs(state.tick - tick), 'ticks away').toBeLessThan(1)
  await replayPage.threeShown()
  await expect(replayPage.viewSwitch).toHaveText('2D')

  await replayPage.viewSwitch.click()
  await replayPage.flatShown()
  await replayPage.floor(-1).click()
  await replayPage.share.click()
  await expect(replayPage.shareLink('moment')).toHaveValue(/&floor=-1$/)
})

test('paused it stays still, and the same moment looks the same however it is reached', async ({ page, request, replayPage }) => {
  const { replay } = await load(request, DEMOS.longInferno)
  const fire = replay.grenades.find((g) => (g.type === 'molotov' || g.type === 'incendiary') && g.detonateTick !== null)!
  const tick = fire.detonateTick! + 2 * replay.demo.tickRate
  await openThree(replayPage, DEMOS.longInferno.file)
  // The weapons' icons come after the map
  await replayPage.page.waitForLoadState('networkidle')
  const look = async () => {
    const { drawn } = await replayPage.threeAt(tick, replay.demo.tickRate)
    return { drawn, pixels: PNG.sync.read(await page.screenshot({ clip: (await replayPage.canvas.boundingBox())! })).data }
  }
  /** The share of the pixels' values that differ by more than two shades of 255 */
  const apart = (a: Uint8Array, b: Uint8Array) => a.reduce((count, value, i) => count + (Math.abs(value - b.at(i)!) > 2 ? 1 : 0), 0) / a.length
  const first = await look()
  expect(first.drawn.flames.length, 'a fire burns, whose flames move').toBeGreaterThan(10)
  const later = await look()
  expect(apart(later.pixels, first.pixels), 'a moment later').toBe(0)
  await replayPage.threeAt(tick + 900, replay.demo.tickRate)
  await replayPage.threeAt(tick - 300, replay.demo.tickRate)
  const again = await look()
  expect(again.drawn, 'the same things at the same places').toEqual(first.drawn)
  // The browser rounds the edges of a fire's sparks a little otherwise when it has drawn something else before
  expect(apart(again.pixels, first.pixels), 'from another moment').toBeLessThan(0.0001)
})

test.describe('without the graphics card', () => {
  test.use({ allowedProblems: /3D view|WebGL|CONTEXT_LOST/ })
  const memory = (page: Page, what: 'lose' | 'give back') =>
    page.evaluate((asked) => {
      type Host = { __lose?: { loseContext(): void; restoreContext(): void } | null }
      const host = window as unknown as Host
      // Asked for while the context is there: a lost one gives no extension
      host.__lose ??= document.querySelector<HTMLCanvasElement>('[data-testid="replay-3d"]')!.getContext('webgl2')!.getExtension('WEBGL_lose_context')
      if (asked === 'lose') host.__lose!.loseContext()
      else host.__lose!.restoreContext()
    }, what)

  test('its memory taken away, the flat map takes over, and the 3D view comes back with it', async ({ page, request, replayPage }) => {
    const { replay } = await load(request, DEMOS.vertigo)
    await openThree(replayPage, DEMOS.vertigo.file)
    const f = framesInPlay(replay, 3)[1]
    await replayPage.threeAt(tickOf(replay, f), replay.demo.tickRate)
    await memory(page, 'lose')
    await replayPage.flatShown()
    // Drawn at the next redraw: until then the last one recorded is the 3D view's
    await expect.poll(async () => readFrame(await replayPage.frameAt(tickOf(replay, f))).dots.length, 'everybody on the flat map').toBe(livingAt(replay, f).length)
    await expect(replayPage.three).toBeHidden()
    // The page is the flat map's, with its floors and the button to the 3D view
    await expect(replayPage.viewSwitch).toHaveText('3D')
    await expect(replayPage.floors).toBeVisible()

    await memory(page, 'give back')
    const { living } = await replayPage.threeShown()
    expect(living).toHaveLength(livingAt(replay, f).length)
    await expect(replayPage.viewSwitch).toHaveText('2D')
  })

  test('asked for while its memory is away, it comes as soon as it can, and does not go for good', async ({ page, replayPage }) => {
    await openThree(replayPage, DEMOS.vertigo.file)
    await memory(page, 'lose')
    await expect(replayPage.viewSwitch).toHaveText('3D')
    await replayPage.viewSwitch.click()
    await expect(replayPage.page.locator('.SnackbarItem-variantWarning')).toContainText('cannot show the 3D view right now')
    await expect(replayPage.viewSwitch, 'to try once more').toHaveText('3D')
    await replayPage.flatShown()

    await replayPage.viewSwitch.click()
    await expect(replayPage.viewSwitch).toHaveText('2D')
    await memory(page, 'give back')
    await replayPage.threeShown()
    await expect(replayPage.viewSwitch).toHaveText('2D')
  })

  test('when the graphics process itself ends, the map is drawn again, flat and in 3D', async ({ playwright, viewport }) => {
    // A browser of its own: the others' pages would lose theirs too
    const own = await playwright.chromium.launch({ args: ['--enable-gpu'] })
    try {
      const page = await own.newPage({ viewport: viewport ?? { width: 1440, height: 800 } })
      const replayPage = new ReplayPage(page)
      await replayPage.goto(DEMOS.vertigo.file)
      await replayPage.ready()
      await page.waitForLoadState('networkidle')
      const tick = (await replayPage.hook())!.firstTick + 3000
      /** The share of the map's canvas that is not the background */
      const lit = async () => {
        // No picture can be taken while the process starts again
        const shot = await page.screenshot({ clip: (await replayPage.canvas.boundingBox())! }).catch(() => null)
        if (!shot) return 0
        const picture = PNG.sync.read(shot).data
        let count = 0
        for (let i = 0; i < picture.length; i += 4) if (Math.max(picture.at(i)!, picture.at(i + 1)!, picture.at(i + 2)!) > 40) count++
        return count / (picture.length / 4)
      }
      /** Ends the process, and waits until the browser has told a canvas that it has its memory again, empty */
      const crash = async (testId: string, news: string) => {
        await page.getByTestId(testId).evaluate((canvas, event) => {
          const told = window as unknown as { __told?: boolean }
          told.__told = false
          canvas.addEventListener(event, () => { told.__told = true }, { once: true })
        }, news)
        await (await own.newBrowserCDPSession()).send('Browser.crashGpuProcess')
        await expect.poll(() => page.evaluate(() => (window as unknown as { __told?: boolean }).__told), { message: `${news} on ${testId}`, timeout: 15_000 }).toBe(true)
      }
      await replayPage.pauseAt(tick)
      await expect.poll(lit, 'the flat map').toBeGreaterThan(0.1)
      const flat = await lit()
      await crash('replay-map', 'contextrestored')
      await expect.poll(lit, { message: 'the flat map after it', timeout: 15_000 }).toBeGreaterThan(flat * 0.95)

      await replayPage.viewSwitch.click()
      await replayPage.threeShown()
      const three = await lit()
      await crash('replay-3d', 'webglcontextrestored')
      await replayPage.threeShown()
      await expect(replayPage.viewSwitch).toHaveText('2D')
      await expect.poll(lit, { message: 'the 3D view after it', timeout: 15_000 }).toBeGreaterThan(three * 0.95)
      await replayPage.viewSwitch.click()
      await replayPage.flatShown()
      await expect.poll(lit, 'the flat map again').toBeGreaterThan(flat * 0.95)
    } finally {
      await own.close()
    }
  })

  test('where the browser gives no WebGL2, the button goes and the flat map stays, with a word about it', async ({ page, replayPage }) => {
    await page.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext as (this: HTMLCanvasElement, kind: string, options?: unknown) => unknown
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, options?: unknown) {
        return kind === 'webgl2' ? null : original.call(this, kind, options)
      } as typeof HTMLCanvasElement.prototype.getContext
    })
    await replayPage.goto(DEMOS.quickInferno.file)
    await replayPage.ready()
    await replayPage.viewSwitch.click()
    await expect(replayPage.page.locator('.SnackbarItem-variantWarning')).toContainText('There is no 3D view of this map here')
    await expect(replayPage.viewSwitch).toHaveCount(0)
    await expect(replayPage.map).toBeVisible()
  })
})
