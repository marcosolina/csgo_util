import { test, expect } from '../../../fixtures/test'
import { DEMOS } from '../../../lib/demos'
import type { ReplayPage } from '../../../pages/ReplayPage'
import { waitForReplay } from '../../../services/dem-manager/replays'

// The replay's address (IX-048): `?round=N&t=S` opens round N, S seconds into its timeline (from the
// round's start, freeze time included, not the round's clock); a round or a time the replay lacks shows
// a warning at the top and falls back to round 1, or to the round's start. Expected ticks come from
// the replay itself, never from the page.
const demo = DEMOS.quickInferno

/**
 * Opens the replay at an address as a tab not shown: the page plays only while shown, so the tick
 * stays where the address put it and is checked to the tick.
 */
const openUnplayed = async (replayPage: ReplayPage, query: string) => {
  await replayPage.page.addInitScript(() => {
    // Configurable: each open adds this script again, and the page runs every one of them
    Object.defineProperty(document, 'visibilityState', { get: () => 'hidden', configurable: true })
  })
  await replayPage.goto(demo.file, query)
  const state = await replayPage.ready()
  expect(state.playing, 'a tab not shown does not play').toBe(false)
  return state
}

/** The page's warning toast (notistack's warning kind), by its words. */
const toast = (replayPage: ReplayPage, words: string | RegExp) => replayPage.page.locator('.SnackbarItem-variantWarning').filter({ hasText: words })

test('a round and a time in the address open the replay there, and it plays', async ({ request, replayPage }) => {
  const replay = (await waitForReplay(request, demo.file)).json
  expect(replay.rounds.length, 'rounds in the demo').toBeGreaterThanOrEqual(3)
  const expected = replay.rounds[2].startTick + 20 * replay.demo.tickRate

  await replayPage.goto(demo.file, '?round=3&t=20')
  const state = await replayPage.ready()

  expect(state.round).toBe(3)
  expect(state.tick).toBeGreaterThanOrEqual(expected)
  expect(state.tick - expected, "ticks played since the address's moment").toBeLessThan(5 * replay.demo.tickRate)
  await expect.poll(async () => (await replayPage.hook())?.playing).toBe(true)
  await expect(replayPage.roundLabel).toHaveText('Round 3')
})

test('the time counts from the round\'s start, freeze time included, to the tick', async ({ request, replayPage }) => {
  const replay = (await waitForReplay(request, demo.file)).json
  const round = replay.rounds[2]
  expect(round.freezeEndTick, 'round 3 has a freeze time').not.toBeNull()

  const state = await openUnplayed(replayPage, '?round=3&t=20')

  expect(state.tick).toBe(round.startTick + 20 * replay.demo.tickRate)
  expect(state.round).toBe(3)
  await expect(replayPage.roundLabel).toHaveText('Round 3')
})

test('a round alone opens at the start of its timeline, in its freeze time', async ({ request, replayPage }) => {
  const replay = (await waitForReplay(request, demo.file)).json

  const state = await openUnplayed(replayPage, '?round=2')

  expect(state.tick).toBe(replay.rounds[1].startTick)
  expect(state.round).toBe(2)
  await expect(replayPage.roundLabel).toHaveText('Round 2')
  await expect(replayPage.clock).toContainText(/freeze/i)
})

test('a time alone counts in round 1', async ({ request, replayPage }) => {
  const replay = (await waitForReplay(request, demo.file)).json

  const state = await openUnplayed(replayPage, '?t=10')

  expect(state.tick).toBe(replay.rounds[0].startTick + 10 * replay.demo.tickRate)
  expect(state.round).toBe(1)
})

test("a round's last tick is in it; its end is the next round's, so it is not", async ({ request, replayPage }) => {
  const replay = (await waitForReplay(request, demo.file)).json
  const [round, next] = replay.rounds
  const end = round.officialEndTick ?? next.startTick
  const rate = replay.demo.tickRate

  // (end - start - 1) / 64 and (end - start) / 64 are exact in binary: the ticks come out whole
  let state = await openUnplayed(replayPage, `?round=1&t=${(end - round.startTick - 1) / rate}`)
  expect(state.tick).toBe(end - 1)
  expect(state.round).toBe(1)
  await expect(toast(replayPage, /is not in it/)).toHaveCount(0)

  state = await openUnplayed(replayPage, `?round=1&t=${(end - round.startTick) / rate}`)
  expect(state.tick).toBe(round.startTick)
  await expect(toast(replayPage, /is not in it/)).toBeVisible()
})

test('a round the replay does not have: a warning at the top, and round 1 from its start', async ({ request, replayPage }) => {
  const replay = (await waitForReplay(request, demo.file)).json

  for (const round of ['99', '0', '1.5']) {
    const state = await openUnplayed(replayPage, `?round=${round}&t=5`)
    expect(state.tick, `round=${round}`).toBe(replay.rounds[0].startTick)
    expect(state.round, `round=${round}`).toBe(1)
    const warning = toast(replayPage, `no round "${round}" (it has ${replay.rounds.length})`)
    await expect(warning).toBeVisible()
    const box = await warning.boundingBox()
    const screen = replayPage.page.viewportSize()
    expect(box && screen && box.y + box.height < screen.height / 2, 'the warning in the top half, off the round buttons').toBe(true)
  }
})

test('a time outside the round: a warning, and the round from its start', async ({ request, replayPage }) => {
  const replay = (await waitForReplay(request, demo.file)).json

  for (const time of ['10000', '-3', 'abc']) {
    const state = await openUnplayed(replayPage, `?round=2&t=${time}`)
    expect(state.tick, `t=${time}`).toBe(replay.rounds[1].startTick)
    expect(state.round, `t=${time}`).toBe(2)
    await expect(toast(replayPage, `Round 2 lasts `).and(toast(replayPage, `so "${time}" seconds is not in it`))).toBeVisible()
    await expect(replayPage.roundLabel, `t=${time}`).toHaveText('Round 2')
  }
})

test("a reload goes back to the address's moment", async ({ request, replayPage }) => {
  const replay = (await waitForReplay(request, demo.file)).json

  await openUnplayed(replayPage, '?round=3&t=20')
  await replayPage.pauseAt(replay.rounds[0].startTick)
  await replayPage.page.reload()
  const state = await replayPage.ready()

  expect(state.tick).toBe(replay.rounds[2].startTick + 20 * replay.demo.tickRate)
  expect(state.round).toBe(3)
})
