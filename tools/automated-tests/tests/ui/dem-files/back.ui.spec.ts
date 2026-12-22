import type { Page } from '@playwright/test'
import { test, expect } from '../../../fixtures/test'
import { DEMOS } from '../../../lib/demos'
import type { DemFilesPage } from '../../../pages/DemFilesPage'
import type { ReplayPage } from '../../../pages/ReplayPage'
import { settings } from '../../../lib/settings'

// Back from a replay to the Dem files page as it was left (IX-047): the night open (it is in the
// address, one at a time), the demo's row where it was on the screen, marked; by the replay's button
// and by the browser's back, on the PC and the phone.
const demo = DEMOS.mirageExplosion
/** A night above the demo's, to see that one night opens at a time. */
const other = DEMOS.quickInferno

/** Pixels the row may move between leaving and coming back. */
const SAME_PLACE = 4

test.beforeEach(async ({ page }) => {
  // Short enough that the list scrolls on both screens: the local stack has a dozen nights
  const size = page.viewportSize()
  await page.setViewportSize({ width: size?.width ?? 1920, height: 420 })
})

/**
 * Opens the demo's night and scrolls its row to the middle of the window, whole on screen so the click on
 * Watch does not scroll the page; returns the row's top.
 */
const leaveFromRow = async (demFilesPage: DemFilesPage): Promise<number> => {
  await demFilesPage.goto()
  await demFilesPage.openNight(demo.night)
  await expect(demFilesPage.page).toHaveURL(new URL(`${settings().ui}/demfiles?night=${demo.night}`).href)
  const row = demFilesPage.row(demo.file)
  await row.evaluate((element) => element.scrollIntoView({ block: 'center' }))
  expect(await demFilesPage.scrollY(), 'the list scrolled down, else there is no place to keep').toBeGreaterThan(0)
  const box = await row.boundingBox()
  const height = demFilesPage.page.viewportSize()?.height ?? 0
  if (!box || box.y < 0 || box.y + box.height > height) throw new Error(`the row is not whole on screen: ${JSON.stringify(box)}`)
  return box.y
}

for (const way of ['the replay\'s button', 'the browser\'s back'] as const) {
  test(`back by ${way}: the night open, the row where it was, marked`, async ({ page, demFilesPage, replayPage }) => {
    const top = await leaveFromRow(demFilesPage)
    await demFilesPage.row(demo.file).getByTestId('watch-replay').click()
    const state = await replayPage.ready()
    expect(state.file).toBe(demo.file)
    await expect(page.getByTestId('replay-back')).toHaveAccessibleName('Dem files')

    if (way === 'the replay\'s button') await page.getByTestId('replay-back').click()
    else await page.goBack()

    await expect(page).toHaveURL(new URL(`${settings().ui}/demfiles?night=${demo.night}`).href)
    await expect(demFilesPage.night(demo.night)).toHaveAttribute('aria-expanded', 'true')
    const row = demFilesPage.row(demo.file)
    await expect(row).toBeVisible()
    const box = await row.boundingBox()
    expect(Math.abs((box?.y ?? -1000) - top), `the row at ${box?.y}, was at ${top}`).toBeLessThanOrEqual(SAME_PLACE)
    await expect(demFilesPage.markedRows()).toHaveCount(1)
    await expect(row.locator('[aria-current="true"]')).toHaveCount(1)
    // Marked for the eye too: a row's background is transparent unless it is the one watched
    expect(await demFilesPage.rowBackground(demo.file), 'the watched row highlighted').not.toBe('rgba(0, 0, 0, 0)')
    await expect(demFilesPage.selectedRows(), 'rows drawn as selected').toHaveCount(1)
    await expect(row.locator('.Mui-selected')).toHaveCount(1)
  })
}

test('a row cut by the lower edge of the window comes back cut as it was; whole at the edge of a shorter window', async ({ page, demFilesPage, replayPage }) => {
  await leaveFromRow(demFilesPage)
  const row = demFilesPage.row(demo.file)
  const button = row.getByTestId('watch-replay')
  const windowHeight = page.viewportSize()?.height ?? 0
  // Less than half of the row inside the window, with the first pixels of its button to click
  const top = await row.evaluate((element) => {
    const { top: rowTop, height } = element.getBoundingClientRect()
    window.scrollBy(0, rowTop - (window.innerHeight - height * 0.4))
    return element.getBoundingClientRect().top
  })
  const seen = windowHeight - ((await button.boundingBox())?.y ?? windowHeight)
  expect(seen, 'pixels of the button inside the window').toBeGreaterThan(5)
  await button.click({ position: { x: 20, y: 4 } })
  await replayPage.ready()

  await page.getByTestId('replay-back').click()

  await expect(demFilesPage.markedRows()).toHaveCount(1)
  const box = await row.boundingBox()
  expect(Math.abs((box?.y ?? -1000) - top), `the row at ${box?.y}, was at ${top}`).toBeLessThanOrEqual(SAME_PLACE)

  // A phone turned while the replay was open
  await page.goForward()
  await replayPage.ready()
  await page.setViewportSize({ width: page.viewportSize()?.width ?? 1920, height: windowHeight - 100 })
  await page.getByTestId('replay-back').click()
  await expect(demFilesPage.markedRows()).toHaveCount(1)
  await expect(row).toBeInViewport({ ratio: 0.99 })
})

/** A game the list's fresh answer adds at the top of the demo's night, above its row: parsed while the replay played. */
const ADDED = 'added-while-watching.dem'

/**
 * Holds the list's answers after the first one until the returned function is called, then gives them with
 * {@link ADDED} in the demo's night.
 */
const holdFreshList = async (page: Page): Promise<() => void> => {
  let answers = 0
  let release = (): void => undefined
  const released = new Promise<void>((resolve) => { release = resolve })
  await page.route((url) => url.pathname.endsWith('/demmanager/files'), async (route) => {
    if (route.request().method() !== 'GET' || ++answers === 1) return route.continue()
    await released
    const response = await route.fetch()
    const body = (await response.json()) as { files: Record<string, { name: string; map_name: string; size: string; url: string }[]> }
    body.files[demo.night]?.unshift({ name: ADDED, map_name: 'de_added', size: '1.00 MB', url: '' })
    await route.fulfill({ response, json: body })
  })
  return release
}

/**
 * The page keeps the list for 30 seconds before asking again: a replay watched longer than that comes back to
 * the list it left, then the list's fresh answer. The page's clock moved on, instead of a 30 second wait.
 */
const listGoneStale = async (page: Page): Promise<void> => {
  await page.evaluate(() => {
    const now = Date.now.bind(Date)
    Date.now = () => now() + 31_000
  })
}

/** Leaves for the replay from the demo's row, lets the list go stale, and comes back by the replay's button. */
const watchAndComeBack = async (page: Page, demFilesPage: DemFilesPage, replayPage: ReplayPage): Promise<number> => {
  const top = await leaveFromRow(demFilesPage)
  await demFilesPage.row(demo.file).getByTestId('watch-replay').click()
  await replayPage.ready()
  await listGoneStale(page)
  await page.getByTestId('replay-back').click()
  await expect(demFilesPage.row(demo.file)).toBeVisible()
  await expect(demFilesPage.row(ADDED), 'the fresh answer, held').toHaveCount(0)
  return top
}

test('the list answering again after coming back, a game added above the row, leaves the row where it was', async ({ page, demFilesPage, replayPage }) => {
  const release = await holdFreshList(page)
  const top = await watchAndComeBack(page, demFilesPage, replayPage)

  release()

  await expect(demFilesPage.row(ADDED)).toBeAttached()
  const added = await demFilesPage.row(ADDED).boundingBox()
  const box = await demFilesPage.row(demo.file).boundingBox()
  expect(added && box && added.y < box.y, 'the game added above the row').toBe(true)
  expect(Math.abs((box?.y ?? -1000) - top), `the row at ${box?.y}, was at ${top}`).toBeLessThanOrEqual(SAME_PLACE)
  await expect(demFilesPage.markedRows()).toHaveCount(1)
})

/** Scrolls the page down a little as the person would: a finger's drag on a touch screen, else the mouse wheel. */
const personScrolls = async (page: Page, touch: boolean): Promise<void> => {
  const viewport = page.viewportSize()
  const x = (viewport?.width ?? 400) / 2
  const y = (viewport?.height ?? 400) / 2
  if (!touch) {
    await page.mouse.move(x, y)
    await page.mouse.wheel(0, 60)
    return
  }
  // Playwright has a tap but no drag: the touch events go through Chromium's own input, as a finger's would
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
  for (let moved = 10; moved <= 60; moved += 10) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y - moved }] })
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await cdp.detach()
}

test('once the person scrolls (by touch on the phone), the list answering again does not scroll the page', async ({ page, demFilesPage, replayPage, hasTouch }) => {
  const release = await holdFreshList(page)
  await watchAndComeBack(page, demFilesPage, replayPage)
  await personScrolls(page, hasTouch)
  // The wheel's scroll, until it stops
  let scrolled = -1
  await expect.poll(async () => {
    const before = scrolled
    scrolled = await demFilesPage.scrollY()
    return scrolled === before
  }, { intervals: [100] }).toBe(true)

  release()

  await expect(demFilesPage.row(ADDED)).toBeAttached()
  await demFilesPage.page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  expect(await demFilesPage.scrollY(), 'the page scrolled by itself').toBe(scrolled)
})

test('a reload after coming back keeps the night open and the row in its place', async ({ page, demFilesPage, replayPage }) => {
  const top = await leaveFromRow(demFilesPage)
  await demFilesPage.row(demo.file).getByTestId('watch-replay').click()
  await replayPage.ready()
  await page.goBack()
  await expect(demFilesPage.row(demo.file)).toBeVisible()

  await page.reload()

  await expect(demFilesPage.night(demo.night)).toHaveAttribute('aria-expanded', 'true')
  const box = await demFilesPage.row(demo.file).boundingBox()
  expect(Math.abs((box?.y ?? -1000) - top)).toBeLessThanOrEqual(SAME_PLACE)
})

test('a link with a night opens it at the top of the page, with nothing marked', async ({ demFilesPage }) => {
  await demFilesPage.goto(`?night=${demo.night}`)
  await expect(demFilesPage.night(demo.night)).toHaveAttribute('aria-expanded', 'true')
  await expect(demFilesPage.row(demo.file)).toBeAttached()
  expect(await demFilesPage.scrollY()).toBe(0)
  await expect(demFilesPage.markedRows()).toHaveCount(0)
  expect(await demFilesPage.rowBackground(demo.file), 'no row highlighted').toBe('rgba(0, 0, 0, 0)')
  await expect(demFilesPage.page.getByRole('button', { expanded: true })).toHaveCount(1)
})

test('a link with a night the list does not have opens nothing', async ({ demFilesPage }) => {
  await demFilesPage.goto('?night=1999-01-01')
  await expect(demFilesPage.night(demo.night)).toHaveAttribute('aria-expanded', 'false')
  await expect(demFilesPage.page.getByRole('button', { expanded: true })).toHaveCount(0)
})

test('one night open at a time, in the address, and no history entry for opening or closing one', async ({ page, demFilesPage }) => {
  await demFilesPage.goto()
  await expect(demFilesPage.night(demo.night)).toBeVisible()
  const entries = await page.evaluate(() => history.length)

  await demFilesPage.openNight(other.night)
  await expect(page).toHaveURL(new URL(`${settings().ui}/demfiles?night=${other.night}`).href)
  await demFilesPage.openNight(demo.night)
  await expect(page).toHaveURL(new URL(`${settings().ui}/demfiles?night=${demo.night}`).href)
  await expect(demFilesPage.night(other.night)).toHaveAttribute('aria-expanded', 'false')
  await expect(demFilesPage.night(demo.night)).toHaveAttribute('aria-expanded', 'true')
  await demFilesPage.openNight(demo.night)
  await expect(page).toHaveURL(new URL(`${settings().ui}/demfiles`).href)
  await expect(demFilesPage.night(demo.night)).toHaveAttribute('aria-expanded', 'false')

  expect(await page.evaluate(() => history.length), 'history entries').toBe(entries)
})
