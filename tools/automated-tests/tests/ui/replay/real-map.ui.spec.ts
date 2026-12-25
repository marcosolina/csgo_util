import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PNG } from 'pngjs'
import { test, expect } from '../../../fixtures/test'
import { DEMOS } from '../../../lib/demos'
import { floorTruth } from '../../../lib/mapFloors'
import { playerFloors } from '../../../lib/playerFloors'
import { framesInPlay, livingAt, tickOf, type IReplay } from '../../../lib/replay'
import { OVER_GROUND, projectionOf, PULL } from '../../../lib/three'
import { ReplayPage } from '../../../pages/ReplayPage'
import { waitForReplay } from '../../../services/dem-manager/replays'
import { radarIndex } from '../../../services/ui/maps'

// The map's real walls in the 3D view (IX-130), and what a player sees between them (IX-020): one floor open, the chosen
// player's or the one of a button, or all of them apart; everybody where the demo puts them; the 3D view of before while
// a map is being made, or cannot be; the picture in the corner from the player's own eyes; and nothing of it on a phone.
test.use({ launchOptions: { args: ['--enable-gpu', ...(process.env.IXIGO_TESTS_HEADED === '1' ? ['--start-maximized'] : [])] } })

const lake = DEMOS.lakeNew
const mirage = DEMOS.mirageFit
/** Frames (8 a second) a player's floor must have been the same around a moment. */
const SETTLED = 7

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

  test('one floor of the real map is open, the chosen player\'s; everybody is where the demo puts them, who is over it, or hidden under it, faint', async ({ request, replayPage }) => {
    test.setTimeout(150_000)
    const replay = (await waitForReplay(request, lake.file)).json as IReplay
    const entry = (await radarIndex(request))[lake.map]
    const truth = (await floorTruth(request, entry, lake.map))!
    const floors = replay.players.map((_, i) => playerFloors(replay, truth, i))
    const settledOn = (player: number, frame: number) => {
      const around = new Set(Array.from({ length: 2 * SETTLED + 1 }, (_, i) => floors.at(player)!(frame - SETTLED + i)))
      return around.size === 1 ? [...around][0] : null
    }
    replayPage.useRealMaps()
    await replayPage.recordDrawing()
    await replayPage.goto(lake.file, '?view=3d')
    await replayPage.ready()
    await replayPage.realShown()
    // The house the floors are of, on the radar's picture
    const [left, top, right, bottom] = entry.floors_within!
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
        if (floor >= drawn.real!.open! || isBeside) expect(man.isElsewhere, where).toBe(floor > drawn.real!.open!)
        if (floor < drawn.real!.open! && isBeside) inTheOpen++
        if (man.isElsewhere) elsewhere++
      }
    }
    expect(followed, 'moments the open floor was checked at').toBeGreaterThan(7)
    expect(elsewhere, 'somebody over the open floor, or hidden under it').toBeGreaterThan(0)
    expect(inTheOpen, 'somebody beside the house, seen as they are, while its upper floor is open').toBeGreaterThan(0)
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
      // Everywhere there is a wall, the ground or the sky, in the many colours of a photograph
      expect(seen.empty, `frame ${frame}: what is left empty`).toBeLessThan(0.05)
      colourful.push(seen.colours)
    }
    // Once somebody can stand in a smoke, and see nothing else
    expect(colourful.filter((colours) => colours > 150).length, `colours seen: ${colourful.join(', ')}`).toBeGreaterThanOrEqual(frames.length - 1)
    expect(spots).toBeGreaterThan(30)
    expect(grounded / spots, 'the ground at the players\' feet').toBeGreaterThan(0.85)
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
