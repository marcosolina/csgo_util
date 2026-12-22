import type { Locator, Page } from '@playwright/test'
import { test, expect } from '../../../fixtures/test'
import { alterReplay } from '../../../lib/alteredReplay'
import { DEMOS } from '../../../lib/demos'
import { fittedArea, type Radars } from '../../../lib/fit'
import type { IReplay } from '../../../lib/replay'
import { settings } from '../../../lib/settings'
import type { ReplayPage } from '../../../pages/ReplayPage'

// The replay page on a phone held sideways (IX-062, iteration 10): a window wider than tall and at
// most 500 px high. There the map is limited by the height, so the header goes and the controls sit in
// a column beside the map: the map's box is the page's height less its padding, and the map fills it
// as far as the room the names need allows; every control is in the column in its order, on screen,
// and works, the timeline by a tap as well as by its keys; below them a switch shows the players' cards
// or the round buttons (iteration 13), and the score with the clock lies over the map's corner; a long
// game's rounds scroll inside the column, by a finger and by the wheel, and the column keeps the round
// shown in view; a game without a radar keeps its note inside the column; Share's dialog fits the window; the map is at least 1.7 and
// 2.0 times as large as today's page draws it (criterion 1); nothing scrolls but the rounds and the cards; turning
// the phone switches the layout at once (within a second) and keeps the replay (its tick, speed and
// playing state, Share's dialog), the map fitted again to its new box and the players drawn on it. The phone sizes are the iPhones' held sideways, and 750 by 340, what Safari
// leaves of an 844 by 390 screen with its bar and the notch.
const demo = DEMOS.nuke
const SIDEWAYS = [
  { width: 844, height: 390 },
  { width: 750, height: 340 },
  { width: 932, height: 430 },
  { width: 667, height: 375 },
  { width: 568, height: 320 },
]
const UPRIGHT = { width: 390, height: 844 }
/**
 * The page's padding around the map and the column (ReplayContent's `p: 1` sideways) and the gap between
 * them (the viewer's Stack, `spacing={1}`): one step of the theme's spacing, 8 CSS pixels.
 */
const PADDING = 8
const GAP = 8
/** The column's width (PlaybackControls' COLUMN_WIDTH). */
const COLUMN = 210
/** Ticks a second of the CS2 demos (the replay's `demo.tickRate`). */
const TICK_RATE = 64
/** The most a turn may take to switch the layout: the media query answers on the resize's next frame. */
const SWITCH_MS = 1_000
/**
 * Criterion 1 against the page before: the width of the part of the map the page fits (its `data-view`)
 * as iteration 9's build (`main.87ad33b3.js`) drew it, measured by iteration 10's evaluators (Nuke's in
 * tracking/evaluations/IX-062-03-r1.md and -r3.md, Inferno's at 844 by 390 in -r1.md; all four in
 * tracking/iterations/iteration-10-phone-sideways.md, task 03), and the least the sideways page must gain
 * on it. The width follows the map's radar and mesh: when either is extracted again for de_nuke or
 * de_inferno (the after-cs2-update skill), measure the old build's width again (served in place of the
 * new bundle) before trusting a failure here.
 */
const TODAY = [
  { demo: DEMOS.nuke, size: { width: 844, height: 390 }, width: 349.9, gain: 1.7 },
  { demo: DEMOS.nuke, size: { width: 750, height: 340 }, width: 249.3, gain: 2.0 },
  { demo: DEMOS.quickInferno, size: { width: 844, height: 390 }, width: 209.0, gain: 1.7 },
  { demo: DEMOS.quickInferno, size: { width: 750, height: 340 }, width: 157.8, gain: 2.0 },
]

type Box = { x: number; y: number; width: number; height: number }

const header = (page: Page) => page.locator('header')
const column = (page: Page) => page.getByTestId('replay-controls-column')
const boxOf = async (locator: Locator): Promise<Box> => {
  const box = await locator.boundingBox()
  if (!box) throw new Error(`no box for ${String(locator)}`)
  return box
}
const touch = () => test.info().project.use.hasTouch === true
/** Presses a control as the project's person would: a tap on the phone, a click on the PC. */
const press = (locator: Locator) => (touch() ? locator.tap() : locator.click())
/** The round buttons take the players' place in the column. */
async function showRounds(replayPage: ReplayPage) {
  await press(replayPage.showRounds)
  await expect(replayPage.rounds, 'the round buttons').toBeVisible()
}

/** Each round of a replay split in three: a long game, whose rounds do not fit the column. */
function splitRounds(replay: IReplay): IReplay {
  const rounds: IReplay['rounds'] = []
  for (const round of replay.rounds) {
    const end = round.officialEndTick ?? round.endTick
    const third = Math.floor((end - round.startTick) / 3)
    for (let k = 0; k < 3; k++) {
      const start = round.startTick + k * third
      rounds.push({ ...round, number: rounds.length + 1, startTick: start, freezeEndTick: start + 1, endTick: start + third, officialEndTick: start + third })
    }
  }
  return { ...replay, rounds }
}

/** Turns the phone (the window's size) and waits for the layout it should switch to, within SWITCH_MS. */
async function turn(page: Page, size: { width: number; height: number }) {
  await page.setViewportSize(size)
  const sideways = size.width > size.height && size.height <= 500
  const where = `turned to ${size.width} by ${size.height}`
  if (sideways) {
    await expect(column(page), `${where}: the column at once`).toBeVisible({ timeout: SWITCH_MS })
    await expect(header(page), `${where}: no header`).toHaveCount(0, { timeout: SWITCH_MS })
  } else {
    await expect(header(page), `${where}: the header at once`).toBeVisible({ timeout: SWITCH_MS })
    await expect(column(page), `${where}: no column`).toHaveCount(0, { timeout: SWITCH_MS })
  }
}

/** Every element scrolled away from its start, but the rounds' box, and the window itself. */
function scrolledButTheRounds(page: Page) {
  return page.evaluate(() => [
    ...(window.scrollX || window.scrollY ? [`the window ${window.scrollX},${window.scrollY}`] : []),
    ...[...document.querySelectorAll('body *')]
      .filter((el) => (el.scrollTop > 0 || el.scrollLeft > 0) && !el.closest('[data-testid="replay-rounds"]'))
      .map((el) => `${el.tagName.toLowerCase()} ${el.scrollLeft},${el.scrollTop}`),
  ])
}

/**
 * The page and the controls within the window: no scrolling but the rounds' and the cards' own, every
 * control on screen inside the column; the first round's button too when the rounds are shown, and the
 * last one's unless the rounds scroll inside the column. The score and the clock over the map's corner.
 */
async function expectAllOnScreen(page: Page, replayPage: ReplayPage, where: string, rounds: 'none' | 'first' | 'all') {
  const size = page.viewportSize()!
  const scroll = await page.evaluate(() => ({ width: document.documentElement.scrollWidth, height: document.documentElement.scrollHeight }))
  expect(scroll.width, `${where}: the page's width`).toBeLessThanOrEqual(size.width)
  expect(scroll.height, `${where}: the page's height`).toBeLessThanOrEqual(size.height)
  // The page's own boxes too: its root is exactly the window's height and would scroll, not the document
  const scrolling = await page.evaluate(() =>
    [...document.querySelectorAll('body *')]
      .filter((el) => {
        const style = getComputedStyle(el)
        // The rounds and the cards scroll down inside the column when they do not fit, never sideways
        if (el.closest('[data-testid="replay-rounds"], [data-testid="replay-cards"]')) return /auto|scroll/.test(style.overflowX) && el.scrollWidth > el.clientWidth + 1
        const down = /auto|scroll/.test(style.overflowY) && el.scrollHeight > el.clientHeight + 1
        const across = /auto|scroll/.test(style.overflowX) && el.scrollWidth > el.clientWidth + 1
        return down || across
      })
      .map((el) => `${el.tagName.toLowerCase()} ${el.scrollWidth}x${el.scrollHeight} in ${el.clientWidth}x${el.clientHeight}`),
  )
  expect(scrolling, `${where}: nothing scrolls but the rounds and the cards, down`).toEqual([])
  const controls = {
    back: page.getByTestId('replay-back'),
    title: replayPage.title,
    share: replayPage.share,
    play: replayPage.play,
    round: replayPage.roundLabel,
    timeline: page.getByTestId('replay-timeline'),
    'speed 0.5x': replayPage.speed(0.5),
    'speed 8x': replayPage.speed(8),
    'Players of the switch': replayPage.showPlayers,
    'Rounds of the switch': replayPage.showRounds,
    ...(rounds === 'none' ? {} : { 'first round': replayPage.rounds.getByRole('button').first() }),
    ...(rounds === 'all' ? { 'last round': replayPage.rounds.getByRole('button').last() } : {}),
  }
  const columnBox = await boxOf(column(page))
  for (const [name, control] of Object.entries(controls)) {
    const box = await control.boundingBox()
    expect(box, `${where}: ${name} shown`).not.toBeNull()
    expect(box!.x, `${where}: ${name} in the column`).toBeGreaterThanOrEqual(columnBox.x - 0.5)
    expect(box!.x + box!.width, `${where}: ${name} in the column`).toBeLessThanOrEqual(columnBox.x + columnBox.width + 0.5)
    expect(box!.x, `${where}: ${name} inside the window's left edge`).toBeGreaterThanOrEqual(-0.5)
    expect(box!.x + box!.width, `${where}: ${name} inside the window's right edge`).toBeLessThanOrEqual(size.width + 0.5)
    expect(box!.y, `${where}: ${name} below the window's top`).toBeGreaterThanOrEqual(-0.5)
    expect(box!.y + box!.height, `${where}: ${name} above the window's bottom`).toBeLessThanOrEqual(size.height + 0.5)
  }
  // Over the map's top left corner, clear of the column
  const map = await boxOf(replayPage.canvas)
  const score = await boxOf(replayPage.scoreboard)
  await expect(replayPage.clock, `${where}: the clock`).toBeVisible()
  expect([score.x, score.y], `${where}: the score and the clock at the map's corner`).toEqual([map.x, map.y])
  expect(score.x + score.width, `${where}: the score and the clock over the map alone`).toBeLessThanOrEqual(map.x + map.width)
}

/**
 * The map's canvases fill their box, at the screen's pixel density: fitted again after a resize or a
 * turn. The page gives a canvas whole pixels, so it may be up to a pixel smaller than a box with a fraction.
 */
async function expectMapFitsBox(page: Page, where: string) {
  const sizes = await page.evaluate(() => {
    const box = document.querySelector('[data-testid="replay-canvas"]')!.getBoundingClientRect()
    return ['replay-map', 'replay-players'].map((id) => {
      const canvas = document.querySelector(`[data-testid="${id}"]`) as HTMLCanvasElement
      const css = canvas.getBoundingClientRect()
      return { id, box: [box.width, box.height], css: [css.width, css.height], backing: [canvas.width, canvas.height], ratio: window.devicePixelRatio }
    })
  })
  for (const c of sizes) {
    expect(Math.abs(c.css[0] - c.box[0]), `${where}: ${c.id} as wide as its box (${c.css} in ${c.box})`).toBeLessThan(1)
    expect(Math.abs(c.css[1] - c.box[1]), `${where}: ${c.id} as high as its box (${c.css} in ${c.box})`).toBeLessThan(1)
    expect(c.backing, `${where}: ${c.id}'s pixels at the screen's density`).toEqual([Math.round(c.css[0] * c.ratio), Math.round(c.css[1] * c.ratio)])
  }
}

/**
 * The most room the page keeps free at the canvas's edges for a player's dot, name and icon
 * (canvas/drawPlayers.ts, `labelInsets`, with the icon's outline of canvas/weaponIcons.ts): above, the
 * dot, the name and the icon; at the sides and the bottom, the dot. The page keeps it only where players
 * stood near an edge (IX-054), so the map may come closer, never further: an upper bound. A page that
 * kept it at every edge stays inside it; the gain over the page before (TODAY) is what catches that.
 */
function nameRoom(width: number, height: number) {
  const r = Math.max(4, Math.min(width, height) / 110)
  const font = Math.max(10, Math.round(r * 1.6))
  const icon = Math.min(36, Math.max(20, r * 4)) * 0.45
  return { top: Math.ceil(r + 3 + font + 2 + icon + 1 + 0.5), side: Math.ceil(r + 0.75) }
}

/**
 * The map as large as its box allows: the part of the map the page fitted lies inside the canvas and
 * reaches two opposite edges, leaving at most the names' room there.
 */
async function expectMapFills(replayPage: ReplayPage, radars: Radars, map: string, where: string) {
  const { box, left, top, right, bottom } = await fittedArea(replayPage, radars, map)
  const gaps = { left, right: box.width - right, top, bottom: box.height - bottom }
  for (const [edge, gap] of Object.entries(gaps)) expect(gap, `${where}: the map past the box's ${edge} edge (gaps ${JSON.stringify(gaps)})`).toBeGreaterThanOrEqual(-0.5)
  const room = nameRoom(box.width, box.height)
  const across = gaps.left <= room.side + 1 && gaps.right <= room.side + 1
  const down = gaps.top <= room.top + 1 && gaps.bottom <= room.side + 1
  expect(across || down, `${where}: the map as large as its box allows, from edge to edge but for the names' room (gaps ${JSON.stringify(gaps)}, room ${JSON.stringify(room)})`).toBe(true)
}

/**
 * The column's order: back, the title and Share on its top line; play with the round beside it; then the
 * timeline, the speeds, the switch and what it shows, the cards or the rounds.
 */
async function expectColumnOrder(page: Page, replayPage: ReplayPage, below: Locator, where: string) {
  const back = await boxOf(page.getByTestId('replay-back'))
  const title = await boxOf(replayPage.title)
  const share = await boxOf(replayPage.share)
  const play = await boxOf(replayPage.play)
  const round = await boxOf(replayPage.roundLabel)
  const timeline = await boxOf(page.getByTestId('replay-timeline'))
  const speeds = await boxOf(replayPage.speed(1))
  const choice = await boxOf(replayPage.showPlayers)
  const shown = await boxOf(below)
  const middle = (b: Box) => b.y + b.height / 2
  const end = (b: Box) => b.y + b.height
  // On one line: their middles within 8 px, a quarter of the line's 34 px
  expect(Math.abs(middle(title) - middle(back)), `${where}: the title on the way back's line`).toBeLessThanOrEqual(8)
  expect(Math.abs(middle(share) - middle(back)), `${where}: Share on the way back's line`).toBeLessThanOrEqual(8)
  expect(back.x < title.x && title.x < share.x, `${where}: back, the title, then Share, from the left`).toBe(true)
  expect(play.y, `${where}: play below the top line`).toBeGreaterThanOrEqual(end(back) - 0.5)
  expect(round.x, `${where}: the round beside play, at its right`).toBeGreaterThanOrEqual(play.x + play.width - 0.5)
  expect(round.y, `${where}: the round beside play, not above it`).toBeGreaterThanOrEqual(play.y - 2)
  expect(end(round), `${where}: the round beside play, not below it`).toBeLessThanOrEqual(end(play) + 2)
  expect(timeline.y, `${where}: the timeline below play and the round`).toBeGreaterThanOrEqual(end(play) - 0.5)
  expect(speeds.y, `${where}: the speeds below the timeline`).toBeGreaterThanOrEqual(end(timeline) - 0.5)
  expect(choice.y, `${where}: the switch below the speeds`).toBeGreaterThanOrEqual(end(speeds) - 0.5)
  expect(shown.y, `${where}: what it shows below the switch`).toBeGreaterThanOrEqual(end(choice) - 0.5)
}

/** A finger's swipe up on an element (raw touch events), the way a phone scrolls a box. */
async function swipeUp(page: Page, box: Box, distance: number) {
  const cdp = await page.context().newCDPSession(page)
  const x = box.x + box.width / 2
  const from = box.y + box.height * 0.8
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: from }] })
  for (let step = 1; step <= 10; step++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: from - (distance * step) / 10 }] })
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await cdp.detach()
}

test("held sideways, the map takes the page's height and the controls a column beside it, at every phone size", async ({ page, request, replayPage }) => {
  test.setTimeout(90_000)
  const radars = (await (await request.get(`${settings().ui}/radars/radars.json`)).json()) as Radars
  await page.setViewportSize(SIDEWAYS[0])
  await replayPage.recordDrawing()
  await replayPage.goto(demo.file)
  const { rounds } = await replayPage.ready()
  await replayPage.pauseAt(rounds[1].startTick)
  for (const size of SIDEWAYS) {
    const where = `${size.width} by ${size.height}`
    await turn(page, size)
    // The map's box: the page's height less its padding, the width the column leaves
    await expect.poll(async () => Math.round((await replayPage.canvasSize()).height), `${where}: the map's box takes the page's height`).toBe(size.height - 2 * PADDING)
    const canvas = await boxOf(replayPage.canvas)
    const controls = await boxOf(column(page))
    expect(Math.round(controls.width), `${where}: the column's width`).toBe(COLUMN)
    expect(controls.x, `${where}: the column beside the map, at its right`).toBeGreaterThanOrEqual(canvas.x + canvas.width - 0.5)
    expect(Math.round(canvas.width), `${where}: the map's box takes the width the column leaves`).toBe(size.width - 2 * PADDING - GAP - COLUMN)
    expect(Math.round(controls.y + controls.height), `${where}: the column down to the page's padding`).toBeLessThanOrEqual(size.height - PADDING)
    expect(Math.round(controls.x + controls.width), `${where}: the column inside the window, to its padding`).toBeLessThanOrEqual(size.width - PADDING)
    expect(Math.round(controls.y), `${where}: the column from the page's padding`).toBe(PADDING)
    expect([Math.round(canvas.x), Math.round(canvas.y)], `${where}: the map's box at the page's padding`).toEqual([PADDING, PADDING])
    // The players first, then the rounds in their place
    await press(replayPage.showPlayers)
    await expect(replayPage.cards.first(), `${where}: the players' cards`).toBeInViewport({ ratio: 0.99 })
    await expectAllOnScreen(page, replayPage, `${where}, the players`, 'none')
    await expectColumnOrder(page, replayPage, page.getByTestId('replay-cards'), `${where}, the players`)
    await showRounds(replayPage)
    // The 15 rounds take 3 lines: at the two lowest sizes they may scroll
    await expectAllOnScreen(page, replayPage, `${where}, the rounds`, size.height > 340 ? 'all' : 'first')
    await expectColumnOrder(page, replayPage, replayPage.rounds, `${where}, the rounds`)
    await expect(() => expectMapFitsBox(page, where), `${where}: the canvases fitted to the box`).toPass({ timeout: SWITCH_MS })
    await expectMapFills(replayPage, radars, demo.map, where)
  }
})

for (const { demo: game, size, width, gain } of TODAY) {
  test(`held sideways, ${game.map} drawn at least ${gain} times as large as today's page at ${size.width} by ${size.height}`, async ({ page, request, replayPage }) => {
    const radars = (await (await request.get(`${settings().ui}/radars/radars.json`)).json()) as Radars
    await page.setViewportSize(size)
    await replayPage.recordDrawing()
    await replayPage.goto(game.file)
    await replayPage.ready()
    await expect(column(page)).toBeVisible()
    const area = await fittedArea(replayPage, radars, game.map)
    const drawn = area.right - area.left
    expect(drawn / width, `${game.map} at ${size.width} by ${size.height}: ${drawn.toFixed(1)} px wide against today's ${width}`).toBeGreaterThanOrEqual(gain)
  })
}

test('held sideways, Share\'s dialog fits the window at every phone size', async ({ page, replayPage }) => {
  await page.setViewportSize(SIDEWAYS[0])
  await replayPage.goto(demo.file)
  await replayPage.ready()
  for (const size of SIDEWAYS) {
    const where = `${size.width} by ${size.height}`
    await turn(page, size)
    await press(replayPage.share)
    const dialog = page.getByRole('dialog')
    await expect(dialog, `${where}: Share's dialog`).toBeVisible()
    for (const [name, part] of [['the dialog', dialog], ['its title', page.locator('#replay-share-title')], ['its Close', page.getByTestId('replay-share-close')]] as const) {
      const b = await boxOf(part)
      expect(b.x, `${where}: ${name} inside the window`).toBeGreaterThanOrEqual(-0.5)
      expect(b.y, `${where}: ${name} inside the window`).toBeGreaterThanOrEqual(-0.5)
      expect(b.x + b.width, `${where}: ${name} inside the window`).toBeLessThanOrEqual(size.width + 0.5)
      expect(b.y + b.height, `${where}: ${name} inside the window`).toBeLessThanOrEqual(size.height + 0.5)
    }
    await press(page.getByTestId('replay-share-close'))
    await expect(dialog, `${where}: closed`).toBeHidden()
  }
})

test("held sideways, a long game's rounds scroll inside the column, by a finger and the wheel, and it keeps the round shown in view", async ({ page, replayPage }) => {
  await page.setViewportSize({ width: 568, height: 320 })
  await alterReplay(page, splitRounds)
  await replayPage.goto(demo.file)
  const { rounds } = await replayPage.ready()
  expect(rounds.length, 'the rounds split in three').toBeGreaterThanOrEqual(30)
  await showRounds(replayPage)
  const box = await replayPage.rounds.evaluate((el) => ({ scrollHeight: el.scrollHeight, clientHeight: el.clientHeight }))
  // 45 rounds take 9 lines of about 35 px: far more than the 110 px or so the column leaves them at 568 by 320
  expect(box.scrollHeight, 'the rounds do not fit: they scroll inside the column').toBeGreaterThan(box.clientHeight + 10)
  await expectAllOnScreen(page, replayPage, 'a long game', 'first')

  // The round shown kept in view as the replay goes from one to another
  const shownInView = () =>
    replayPage.rounds.evaluate((el) => {
      const hook = (window as unknown as { __ixigoReplay: { round(): number } }).__ixigoReplay
      const button = el.children[hook.round() - 1] as HTMLElement
      const shown = el.getBoundingClientRect()
      const round = button.getBoundingClientRect()
      return round.top >= shown.top - 0.5 && round.bottom <= shown.bottom + 0.5
    })
  for (const n of [rounds.length, 1, Math.round(rounds.length * 0.6)]) {
    await replayPage.pauseAt(rounds[n - 1].startTick + 1)
    await expect.poll(shownInView, `round ${n}'s button in view`).toBe(true)
  }

  // A person scrolls the rounds with the wheel to the last one and presses it; the page itself never scrolls
  const scrollTop = () => replayPage.rounds.evaluate((el) => el.scrollTop)
  await replayPage.pauseAt(rounds[0].startTick + 1)
  await expect.poll(shownInView, "round 1's button in view").toBe(true)
  const roundsBox = await boxOf(replayPage.rounds)
  await page.mouse.move(roundsBox.x + roundsBox.width / 2, roundsBox.y + roundsBox.height / 2)
  const beforeWheel = await scrollTop()
  await page.mouse.wheel(0, 120)
  // Half the wheel's 120 px at least
  await expect.poll(scrollTop, 'the rounds scrolled by the wheel').toBeGreaterThan(beforeWheel + 60)
  const last = replayPage.rounds.getByRole('button').last()
  const lastInView = () =>
    last.evaluate((button) => {
      const shown = button.parentElement!.getBoundingClientRect()
      return button.getBoundingClientRect().bottom <= shown.bottom + 0.5
    })
  for (let i = 0; i < 10 && !(await lastInView()); i++) await page.mouse.wheel(0, 200)
  expect(await lastInView(), 'the last round reached by scrolling').toBe(true)
  await press(last)
  await expect.poll(async () => (await replayPage.hook())?.tick).toBe(rounds.at(-1)!.startTick)
  expect(await scrolledButTheRounds(page), 'nothing scrolled but the rounds').toEqual([])

  // On a phone a finger scrolls them too
  if (touch()) {
    await replayPage.pauseAt(rounds[0].startTick + 1)
    await expect.poll(shownInView, "round 1's button in view again").toBe(true)
    const beforeSwipe = await scrollTop()
    await swipeUp(page, roundsBox, 100)
    // Less than the finger's 100 px: the swipe's first pixels start the scroll
    await expect.poll(scrollTop, 'the rounds scrolled by a finger').toBeGreaterThan(beforeSwipe + 40)
    expect(await scrolledButTheRounds(page), 'nothing scrolled by the finger but the rounds').toEqual([])
  }
})

test('held sideways, every control in the column works, the timeline by a tap too', async ({ page, replayPage }) => {
  await page.setViewportSize(SIDEWAYS[0])
  await replayPage.goto(demo.file)
  const { rounds } = await replayPage.ready()
  await expect(column(page)).toBeVisible()
  await expect(replayPage.title, "the map's name").toHaveText(demo.map)

  // Each pressed as the project's person would: tapped on the phone, clicked on the PC
  await press(replayPage.play)
  await expect.poll(async () => (await replayPage.hook())?.playing, 'Play pauses').toBe(false)
  await press(replayPage.play)
  await expect.poll(async () => (await replayPage.hook())?.playing, 'and plays').toBe(true)
  await press(replayPage.speed(4))
  await expect.poll(async () => (await replayPage.hook())?.speed, '4x').toBe(4)
  await showRounds(replayPage)
  await press(replayPage.rounds.getByRole('button').nth(2))
  await expect.poll(async () => (await replayPage.hook())?.round, "round 3's button").toBe(3)
  await replayPage.pauseAt(rounds[2].startTick + 640)
  await replayPage.timeline.focus()
  await page.keyboard.press('Home')
  await expect.poll(async () => (await replayPage.hook())?.tick, "the timeline's Home: the round's start").toBe(rounds[2].startTick)

  // A tap (on the phone) or a click (on the PC) on the timeline moves the replay there
  const min = Number(await replayPage.timeline.getAttribute('aria-valuemin'))
  const max = Number(await replayPage.timeline.getAttribute('aria-valuemax'))
  const rail = await boxOf(page.getByTestId('replay-timeline'))
  const shareOf = async () => (((await replayPage.hook())?.tick ?? NaN) - min) / (max - min)
  for (const share of [0.75, 0.25]) {
    const x = rail.x + share * rail.width
    const y = rail.y + rail.height / 2
    if (touch()) await page.touchscreen.tap(x, y)
    else await page.mouse.click(x, y)
    await expect.poll(shareOf, `the timeline ${touch() ? 'tapped' : 'clicked'} at ${share * 100}%`).toBeCloseTo(share, 1)
  }

  await press(replayPage.share)
  await expect(replayPage.shareDialog, "Share's dialog").toBeVisible()
  await press(page.getByTestId('replay-share-close'))
  await expect(replayPage.shareDialog).toBeHidden()

  // Opened by its address, the way back goes to the Dem files page
  await press(page.getByTestId('replay-back'))
  await expect(page, 'back to the Dem files page').toHaveURL(/\/demfiles/)
})

test('held sideways, a game without a radar keeps its note inside the column', async ({ page, replayPage }) => {
  await page.setViewportSize(SIDEWAYS[0])
  await replayPage.goto(DEMOS.cobblestoneCsgo.file)
  await replayPage.ready()
  for (const size of [SIDEWAYS[0], SIDEWAYS[4]]) {
    const where = `${size.width} by ${size.height}, the walked area`
    await turn(page, size)
    await expect(replayPage.walkedAreaNote, `${where}: its note`).toBeVisible()
    const note = await boxOf(replayPage.walkedAreaNote)
    const controls = await boxOf(column(page))
    expect(note.x, `${where}: the note inside the column`).toBeGreaterThanOrEqual(controls.x - 0.5)
    expect(note.x + note.width, `${where}: the note inside the column`).toBeLessThanOrEqual(controls.x + controls.width + 0.5)
    expect(note.x + note.width, `${where}: the note inside the window`).toBeLessThanOrEqual(size.width + 0.5)
    await expectAllOnScreen(page, replayPage, where, 'none')
  }
})

test('turning the phone switches the layout at once and keeps the replay going, the map fitted again', async ({ page, request, replayPage }) => {
  test.setTimeout(90_000)
  const radars = (await (await request.get(`${settings().ui}/radars/radars.json`)).json()) as Radars
  await page.setViewportSize(SIDEWAYS[0])
  await replayPage.recordDrawing()
  await replayPage.goto(demo.file)
  await replayPage.ready()
  await expect(column(page)).toBeVisible()
  await press(replayPage.speed(2))
  await expect.poll(async () => (await replayPage.hook())?.speed).toBe(2)

  // Playing at 2x, turned both ways: still playing at 2x, from where it was and no further than its pace
  for (const size of [UPRIGHT, SIDEWAYS[1]]) {
    const where = `playing, turned to ${size.width} by ${size.height}`
    const before = (await replayPage.hook())!
    expect(before.playing, `${where}: playing before the turn`).toBe(true)
    const turnedAt = Date.now()
    await turn(page, size)
    const after = (await replayPage.hook())!
    expect(after.playing, `${where}: still playing`).toBe(true)
    expect(after.speed, `${where}: at the same speed`).toBe(2)
    expect(after.tick, `${where}: from where it was, not from the start`).toBeGreaterThan(before.tick)
    // At 2x a 64 tick demo moves 128 ticks a second: no more than that since the turn, and a second's slack
    const most = ((Date.now() - turnedAt) / 1000) * 2 * TICK_RATE + TICK_RATE
    expect(after.tick - before.tick, `${where}: played on at its pace, not moved on by the turn`).toBeLessThanOrEqual(most)
    await expect(() => expectMapFitsBox(page, where), `${where}: the canvases fitted to the new box`).toPass({ timeout: SWITCH_MS })
    await expectMapFills(replayPage, radars, demo.map, where)
  }

  // Paused, a turn keeps the very tick shown, both ways, and the players drawn on it
  const still = (await replayPage.hook())!.rounds[2].startTick + 640
  await replayPage.pauseAt(still)
  const playersDrawn = () =>
    page.evaluate(() => {
      const canvas = document.querySelector('[data-testid="replay-players"]') as HTMLCanvasElement
      const pixels = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data
      let drawn = 0
      // eslint-disable-next-line security/detect-object-injection -- a typed array's own pixels, read by a numeric index
      for (let i = 3; i < pixels.length; i += 16) if (pixels[i] > 0) drawn++
      return drawn
    })
  // A sample of every 4th pixel: ten players' dots, names and icons are thousands of them
  await expect.poll(playersDrawn, 'paused: the players drawn').toBeGreaterThan(100)
  const before = await playersDrawn()
  for (const size of [UPRIGHT, SIDEWAYS[0]]) {
    const where = `paused, turned to ${size.width} by ${size.height}`
    await turn(page, size)
    expect(await replayPage.hook(), `${where}: the same tick, still paused`).toMatchObject({ tick: still, playing: false, speed: 2 })
    await expect(() => expectMapFitsBox(page, where), `${where}: the canvases fitted to the new box`).toPass({ timeout: SWITCH_MS })
    await expectMapFills(replayPage, radars, demo.map, where)
    await expect.poll(playersDrawn, `${where}: the players drawn again (${before} pixels before the turn)`).toBeGreaterThan(before / 2)
  }

  // Share's dialog stays open across a turn
  await press(replayPage.share)
  await expect(replayPage.shareDialog).toBeVisible()
  await turn(page, UPRIGHT)
  await expect(replayPage.shareDialog, "upright: Share's dialog still open").toBeVisible()
  await page.keyboard.press('Escape')
  expect(await replayPage.hook(), 'upright: the same tick (paused), the same speed').toMatchObject({ tick: still, playing: false, speed: 2 })
})
