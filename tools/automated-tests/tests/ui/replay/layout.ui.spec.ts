import { test, expect } from '../../../fixtures/test'
import { DEMOS } from '../../../lib/demos'
import { fittedArea, type Radars } from '../../../lib/fit'
import { settings } from '../../../lib/settings'

// The replay page on the screen it is given, the PC's and the phone's (the two ui projects), and at the
// sizes around them: it fits without scrolling, every control, the score and every player's card are on
// screen and none over another, the map keeps its size beside them (iteration 13), the canvases are as
// sharp as the screen, and no translation key ever shows instead of its text. A phone held sideways has
// its own specs (sideways.ui.spec.ts).
const demo = DEMOS.longInferno
const isPhone = () => test.info().project.use.hasTouch === true

/**
 * The windows the page is laid out for: a PC's with the panels beside the map down to 1200 px of width,
 * the cards under the map below it; an iPhone's whole screen, what Safari's bars leave of it (664 px), a
 * small phone's and a tablet's.
 */
const WINDOWS = {
  pc: [[1920, 1080], [1440, 800], [1366, 650], [1200, 800], [1199, 800], [1000, 700]],
  phone: [[390, 844], [390, 664], [360, 640], [430, 740], [820, 1180]],
}
/**
 * The width, in CSS pixels, of the part of the map the page fits (its `data-view`) as the page drew it
 * before the panels came (iteration 12's build, `main.a48bf4cb.js`, measured on 2026-12-22 by this file's
 * own `fittedArea`): the panels may take at most a tenth of it. When a radar or a mesh of the two maps is
 * extracted again, measure that build again before trusting a failure here.
 */
const BEFORE_THE_PANELS = {
  pc: [
    { demo: DEMOS.dust2, size: [1920, 1080], width: 874.2 },
    { demo: DEMOS.nuke, size: [1920, 1080], width: 1552.6 },
    { demo: DEMOS.dust2, size: [1440, 800], width: 597.8 },
    { demo: DEMOS.nuke, size: [1440, 800], width: 1068 },
  ],
  phone: [
    { demo: DEMOS.dust2, size: [390, 844], width: 374 },
    { demo: DEMOS.nuke, size: [390, 844], width: 374 },
    { demo: DEMOS.dust2, size: [390, 664], width: 332.7 },
    { demo: DEMOS.nuke, size: [390, 664], width: 374 },
    { demo: DEMOS.dust2, size: [844, 390], width: 352.1 },
    { demo: DEMOS.nuke, size: [844, 390], width: 610 },
  ],
}

type Box = { x: number; y: number; width: number; height: number }
const apart = (a: Box, b: Box) => a.x + a.width <= b.x + 0.5 || b.x + b.width <= a.x + 0.5 || a.y + a.height <= b.y + 0.5 || b.y + b.height <= a.y + 0.5

test('the page fits the screen at every size: no scrolling, every control, the score and every card on screen, none over another', async ({ page, replayPage }) => {
  test.setTimeout(90_000)
  await replayPage.goto(demo.file)
  const { rounds } = await replayPage.ready()
  // Everybody alive: the third round's freeze time
  await replayPage.pauseAt(rounds[2].startTick + 5 * 64)
  for (const [width, height] of isPhone() ? WINDOWS.phone : WINDOWS.pc) {
    const where = `${width} by ${height}`
    await page.setViewportSize({ width, height })
    await expect(page.getByTestId('replay-viewer'), `${where}: the panels beside the map or under it`).toHaveAttribute('data-layout', width >= 1200 ? 'wide' : 'upright')
    // Against the screen's own size: on a phone the layout viewport (innerWidth) grows with a page wider
    // than the screen, so it cannot tell.
    const scroll = await page.evaluate(() => ({ width: document.documentElement.scrollWidth, height: document.documentElement.scrollHeight }))
    expect(scroll.width, `${where}: the page's width`).toBeLessThanOrEqual(width)
    expect(scroll.height, `${where}: the page's height`).toBeLessThanOrEqual(height)

    const boxes: Record<string, Box> = {}
    const parts = {
      back: page.getByTestId('replay-back'),
      title: replayPage.title,
      score: replayPage.scoreboard,
      map: replayPage.canvas,
      terrorists: replayPage.terrorists,
      counterTerrorists: replayPage.counterTerrorists,
      play: replayPage.play,
      round: replayPage.roundLabel,
      timeline: page.getByTestId('replay-timeline'),
      'speed 0.5x': replayPage.speed(0.5),
      'speed 8x': replayPage.speed(8),
      share: replayPage.share,
      rounds: replayPage.rounds,
    }
    for (const [name, part] of Object.entries(parts)) {
      const box = await part.boundingBox()
      expect(box, `${where}: ${name}`).not.toBeNull()
      expect(box!.x, `${where}: ${name} past the left edge`).toBeGreaterThanOrEqual(-0.5)
      expect(box!.y, `${where}: ${name} past the top`).toBeGreaterThanOrEqual(-0.5)
      expect(box!.x + box!.width, `${where}: ${name} past the right edge`).toBeLessThanOrEqual(width + 0.5)
      expect(box!.y + box!.height, `${where}: ${name} past the bottom`).toBeLessThanOrEqual(height + 0.5)
      for (const [other, its] of Object.entries(boxes)) expect(apart(box!, its), `${where}: ${name} over ${other}`).toBe(true)
      Object.assign(boxes, { [name]: box })
    }
    for (const card of await replayPage.cards.all()) await expect(card, `${where}: a card in full`).toBeInViewport({ ratio: 0.99 })
    await expect(replayPage.cards, `${where}: a card for every player`).toHaveCount(6)
  }
})

test('every round can be reached by its button, on a phone by a swipe along their line', async ({ page, replayPage }) => {
  if (isPhone()) await page.setViewportSize({ width: 390, height: 664 })
  await replayPage.goto(demo.file)
  const { rounds } = await replayPage.ready()
  const buttons = replayPage.rounds.getByRole('button')
  const last = buttons.last()
  await replayPage.pauseAt(rounds[0].startTick)
  await expect(buttons.first(), 'the round shown in view').toBeInViewport({ ratio: 0.99 })
  if (isPhone()) {
    await expect(last, 'more rounds than fit on the line').not.toBeInViewport({ ratio: 0.5 })
    // A finger's swipes to the left along the line, by raw touch events, still for a moment before it lifts: the
    // hidden browser takes a tap after a fast swipe for the one that stops the line, however long after it comes
    const line = (await replayPage.rounds.boundingBox())!
    const cdp = await page.context().newCDPSession(page)
    const y = line.y + line.height / 2
    for (let swipe = 0; swipe < 3; swipe++) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: line.x + line.width - 20, y }] })
      for (let step = 1; step <= 10; step++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: line.x + line.width - 20 - 30 * step, y }] })
      await page.waitForTimeout(150)
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: line.x + line.width - 320, y }] })
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    }
    await cdp.detach()
  }
  await expect(last, 'the last round\'s button').toBeInViewport({ ratio: 0.99 })
  if (isPhone()) await last.tap()
  else await last.click()
  await expect.poll(async () => (await replayPage.hook())?.tick, 'the last round from its start').toBe(rounds.at(-1)!.startTick)
  expect(await page.evaluate(() => [window.scrollX, window.scrollY]), 'the page itself did not scroll').toEqual([0, 0])
  // The line follows the replay: back at the first round its button is in view again
  await replayPage.pauseAt(rounds[0].startTick)
  await expect(buttons.first(), 'the round shown in view again').toBeInViewport({ ratio: 0.99 })
})

test('the map keeps at least nine tenths of the size it had before the panels', async ({ page, request, replayPage }) => {
  test.setTimeout(120_000)
  const radars = (await (await request.get(`${settings().ui}/radars/radars.json`)).json()) as Radars
  await replayPage.recordDrawing()
  for (const { demo: game, size: [width, height], width: before } of isPhone() ? BEFORE_THE_PANELS.phone : BEFORE_THE_PANELS.pc) {
    await page.setViewportSize({ width, height })
    await replayPage.goto(game.file)
    await replayPage.ready()
    const area = await fittedArea(replayPage, radars, game.map)
    const drawn = area.right - area.left
    expect(drawn / before, `${game.map} at ${width} by ${height}: ${drawn.toFixed(1)} px wide, ${before} before`).toBeGreaterThanOrEqual(0.9)
  }
})

test('the canvases hold as many pixels as the screen shows', async ({ page, replayPage }) => {
  await replayPage.goto(demo.file)
  await replayPage.ready()
  const canvases = await page.evaluate(() =>
    ['replay-map', 'replay-players'].map((id) => {
      const canvas = document.querySelector(`[data-testid="${id}"]`) as HTMLCanvasElement
      const box = canvas.getBoundingClientRect()
      return { id, width: canvas.width, height: canvas.height, cssWidth: box.width, cssHeight: box.height, ratio: window.devicePixelRatio }
    }),
  )
  for (const c of canvases) {
    expect(c.width, `${c.id}: backing width`).toBe(Math.round(c.cssWidth * c.ratio))
    expect(c.height, `${c.id}: backing height`).toBe(Math.round(c.cssHeight * c.ratio))
  }
})

test('no translation key shows while the page loads', async ({ page, replayPage }) => {
  // Every text the page shows, read on each animation frame from the first one on.
  await page.addInitScript(() => {
    const seen = new Set<string>()
    ;(window as unknown as { __keysSeen: Set<string> }).__keysSeen = seen
    const look = () => {
      for (const key of document.body?.innerText.match(/\bpage\.[a-zA-Z]+\.[a-zA-Z.]+/g) ?? []) seen.add(key)
      requestAnimationFrame(look)
    }
    requestAnimationFrame(look)
  })
  await replayPage.goto(demo.file)
  await replayPage.ready()
  await page.waitForTimeout(500)
  const keys = await page.evaluate(() => [...(window as unknown as { __keysSeen: Set<string> }).__keysSeen])
  expect(keys).toEqual([])
})
