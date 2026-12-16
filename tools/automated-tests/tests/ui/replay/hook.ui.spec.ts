import { test, expect } from '../../../fixtures/test'
import { DEMOS } from '../../../lib/demos'

// The page's test hook (window.__ixigoReplay) and the test ids the other specs rely on.
const demo = DEMOS.quickInferno

test('the page tells a test which replay, radar and moment it shows', async ({ replayPage }) => {
  await replayPage.goto(demo.file)
  const state = await replayPage.ready()

  expect(state.file).toBe(demo.file)
  expect(state.radar).toBe('de_inferno')
  expect(state.note).toBeNull()
  expect(state.lastTick).toBeGreaterThan(state.firstTick)
  await expect(replayPage.map).toBeVisible()
  await expect(replayPage.walkedAreaNote).toHaveCount(0)
})

test('a tick shown through the hook is the one the timeline shows', async ({ replayPage }) => {
  await replayPage.goto(demo.file)
  const { firstTick, lastTick } = await replayPage.ready()
  const middle = Math.round((firstTick + lastTick) / 2)

  await replayPage.pauseAt(middle)

  const state = await replayPage.hook()
  expect(state?.playing).toBe(false)
  expect(state?.tick).toBe(middle)
  await expect.poll(async () => Number(await replayPage.timeline.getAttribute('aria-valuenow'))).toBe(middle)
})

test('leaving the replay takes the hook away', async ({ page, replayPage }) => {
  await replayPage.goto(demo.file)
  await replayPage.ready()

  await page.locator('header').getByRole('button').first().click()

  await expect(page).toHaveURL(/\/demfiles$/)
  // React takes the replay page away a moment after the address changes.
  await expect.poll(() => replayPage.hook(), 'the hook once the replay page is gone').toBeNull()
})
