import { randomBytes } from 'node:crypto'
import { gunzipSync, gzipSync } from 'node:zlib'
import { test, expect } from '../../../fixtures/test'
import { DEMOS } from '../../../lib/demos'
import { readDemo, SCRATCH_NIGHTS } from '../../../lib/scratchDemos'

// What the replay page shows while it asks, and for each answer of dem-manager: the replay being built, a demo that does
// not exist, a CSGO demo, a build that failed, a request that failed or answered 500 (with Try again), a
// replay in a format this page does not know. The page's own requests that answer 4xx are expected here.
test.use({ allowedProblems: /\/replays\/|Failed to load resource|Replay request failed|Failed to fetch/ })

test('while the replay is asked for, the page says it is loading, then shows it', async ({ page, replayPage }) => {
  let release: () => void = () => undefined
  const held = new Promise<void>((resolve) => (release = resolve))
  await page.route('**/replays/**', async (route) => {
    await held
    await route.fallback()
  })
  await replayPage.goto(DEMOS.quickInferno.file)
  await expect(replayPage.loading, 'the loading state while the answer is held').toBeVisible()
  release()
  const state = await replayPage.ready()
  expect(state.file).toBe(DEMOS.quickInferno.file)
  await expect(replayPage.loading).toHaveCount(0)
})

test('a replay never built shows "preparing", then the replay', async ({ replayPage, scratchDemo }) => {
  test.setTimeout(120_000)
  const name = await scratchDemo(SCRATCH_NIGHTS.copies, DEMOS.quickInferno.map, await readDemo(DEMOS.quickInferno))
  await replayPage.goto(name)
  await expect(replayPage.building).toBeVisible()
  const state = await replayPage.ready()
  expect(state.file).toBe(name)
})

test('a demo that does not exist says so', async ({ replayPage }) => {
  await replayPage.goto('auto-20991231-0000-de_none-Counter-Strike_2.dem')
  await expect(replayPage.error('notFound')).toBeVisible()
})

test('a CSGO demo says the viewer plays CS2 demos only', async ({ replayPage }) => {
  await replayPage.goto(DEMOS.csgoMirage.file)
  await expect(replayPage.error('notCs2')).toBeVisible()
})

test('a demo whose build fails says so, with Try again', async ({ replayPage, scratchDemo }) => {
  test.setTimeout(180_000)
  const name = await scratchDemo(SCRATCH_NIGHTS.bad, 'de_bad', Buffer.concat([Buffer.from('PBDEMS2\0', 'latin1'), randomBytes(64 * 1024)]))
  await replayPage.goto(name)
  await expect(replayPage.error('buildFailed')).toBeVisible({ timeout: 150_000 })
  await expect(replayPage.error('buildFailed').getByRole('button')).toBeVisible()
})

test('a request that fails offers Try again, which brings the replay', async ({ page, replayPage }) => {
  // The page asks again 15 times, 2 s apart, before it shows the error.
  test.setTimeout(90_000)
  let fail = true
  await page.route('**/replays/**', (route) => (fail ? route.abort('failed') : route.fallback()))
  await replayPage.goto(DEMOS.quickInferno.file)
  await expect(replayPage.error('failed')).toBeVisible({ timeout: 45_000 })

  fail = false
  await replayPage.error('failed').getByRole('button').click()
  const state = await replayPage.ready()
  expect(state.file).toBe(DEMOS.quickInferno.file)
})

test('a replay request answered 500 offers Try again, which brings the replay', async ({ page, replayPage }) => {
  // The page asks again 15 times, 2 s apart, before it shows the error.
  test.setTimeout(90_000)
  let fail = true
  await page.route('**/replays/**', (route) => (fail ? route.fulfill({ status: 500, contentType: 'application/json', body: '{"errors":["boom"]}' }) : route.fallback()))
  await replayPage.goto(DEMOS.quickInferno.file)
  await expect(replayPage.error('failed')).toBeVisible({ timeout: 45_000 })

  fail = false
  await replayPage.error('failed').getByRole('button').click()
  const state = await replayPage.ready()
  expect(state.file).toBe(DEMOS.quickInferno.file)
})

test('a replay in a newer format asks for a reload', async ({ page, replayPage }) => {
  await page.route('**/replays/**', async (route) => {
    const response = await route.fetch()
    const replay = JSON.parse(gunzipSync(await response.body()).toString('utf8')) as { format: number }
    replay.format += 1
    await route.fulfill({ response, body: gzipSync(Buffer.from(JSON.stringify(replay))) })
  })
  await replayPage.goto(DEMOS.quickInferno.file)
  await expect(replayPage.error('outdated')).toBeVisible()
  await expect(replayPage.error('outdated').getByRole('button')).toBeVisible()
})
