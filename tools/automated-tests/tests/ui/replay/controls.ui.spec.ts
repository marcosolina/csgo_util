import { test, expect } from '../../../fixtures/test'
import { DEMOS } from '../../../lib/demos'
import type { IReplay } from '../../../lib/replay'
import { waitForReplay } from '../../../services/dem-manager/replays'

// The playback controls: the replay plays as it opens, Play pauses and plays, the speeds, the rounds,
// the timeline (by keys, a click and a drag), the space bar (also with the timeline focused) and the end. The page's own state is
// read through its test hook.
const demo = DEMOS.quickInferno

test('the replay plays as it opens, at 1x, from its first tick', async ({ request, replayPage }) => {
  const replay = (await waitForReplay(request, demo.file)).json as IReplay
  await replayPage.goto(demo.file)
  const state = await replayPage.ready()
  expect(state.playing).toBe(true)
  expect(state.speed).toBe(1)
  expect(state.tick - state.firstTick, 'ticks played since the first one').toBeLessThan(5 * replay.demo.tickRate)
})

test('Play pauses and plays again', async ({ replayPage }) => {
  await replayPage.goto(demo.file)
  await replayPage.ready()
  await replayPage.play.click()
  await expect.poll(async () => (await replayPage.hook())?.playing).toBe(false)
  await replayPage.play.click()
  await expect.poll(async () => (await replayPage.hook())?.playing).toBe(true)
})

test('the speed buttons set the speed', async ({ replayPage }) => {
  await replayPage.goto(demo.file)
  await replayPage.ready()
  for (const speed of [0.5, 2, 4, 8, 1]) {
    await replayPage.speed(speed).click()
    await expect.poll(async () => (await replayPage.hook())?.speed, `${speed}x`).toBe(speed)
  }
})

test("a round's button shows the round from its start, even with Play's tooltip open", async ({ request, replayPage }) => {
  const replay = (await waitForReplay(request, demo.file)).json as IReplay
  expect(replay.rounds.length).toBeGreaterThan(1)
  await replayPage.goto(demo.file)
  await replayPage.ready()
  await replayPage.pauseAt(replay.rounds[0].startTick)

  // Play's tooltip once took the clicks meant for the first round buttons.
  await replayPage.play.hover()
  await replayPage.rounds.getByRole('button').nth(1).click()
  await expect.poll(async () => (await replayPage.hook())?.tick).toBe(replay.rounds[1].startTick)
})

test("the timeline spans the round: Home to its start, End to its end", async ({ request, replayPage }) => {
  const replay = (await waitForReplay(request, demo.file)).json as IReplay
  const [round, next] = replay.rounds
  const end = round.officialEndTick ?? next?.startTick
  await replayPage.goto(demo.file)
  await replayPage.ready()
  await replayPage.pauseAt(round.startTick + replay.demo.tickRate)
  await replayPage.timeline.focus()
  await replayPage.page.keyboard.press('Home')
  await expect.poll(async () => (await replayPage.hook())?.tick).toBe(round.startTick)
  // The round's end is the next round's first tick: from there the timeline spans the next round.
  await replayPage.page.keyboard.press('End')
  await expect.poll(async () => (await replayPage.hook())?.tick).toBe(end)
})

test('a click on the timeline and a drag along it move the replay there', async ({ request, replayPage }) => {
  const replay = (await waitForReplay(request, demo.file)).json as IReplay
  const round = replay.rounds[1] ?? replay.rounds[0]
  await replayPage.goto(demo.file)
  await replayPage.ready()
  await replayPage.pauseAt(round.startTick + replay.demo.tickRate)
  // The span the timeline shows (the round's), from the slider itself.
  const min = Number(await replayPage.timeline.getAttribute('aria-valuemin'))
  const max = Number(await replayPage.timeline.getAttribute('aria-valuemax'))
  expect(max, 'the timeline spans the round').toBeGreaterThan(min)
  const rail = await replayPage.page.getByTestId('replay-timeline').boundingBox()
  expect(rail, 'the timeline on screen').not.toBeNull()
  const y = rail!.y + rail!.height / 2
  const at = (share: number) => rail!.x + share * rail!.width
  const shareOf = async () => (((await replayPage.hook())?.tick ?? NaN) - min) / (max - min)

  // A click at a quarter, the mouse as the hand: the replay shows a quarter of the round.
  const mouse = replayPage.page.mouse
  await mouse.click(at(0.25), y)
  await expect.poll(shareOf, 'after a click at a quarter of the timeline').toBeCloseTo(0.25, 1)
  // A drag from there to three quarters.
  await mouse.move(at(0.25), y)
  await mouse.down()
  await mouse.move(at(0.75), y, { steps: 10 })
  await mouse.up()
  await expect.poll(shareOf, 'after a drag to three quarters of the timeline').toBeCloseTo(0.75, 1)
  expect((await replayPage.hook())?.playing, 'still paused').toBe(false)
})

test('the space bar plays and pauses, also with the timeline focused', async ({ replayPage }) => {
  await replayPage.goto(demo.file)
  await replayPage.ready()
  await replayPage.page.keyboard.press('Space')
  await expect.poll(async () => (await replayPage.hook())?.playing, 'paused by the space bar').toBe(false)
  await replayPage.timeline.focus()
  await replayPage.page.keyboard.press('Space')
  await expect.poll(async () => (await replayPage.hook())?.playing, 'played by the space bar with the timeline focused').toBe(true)
})

test('at the end the replay stops on its last tick', async ({ request, replayPage }) => {
  const replay = (await waitForReplay(request, demo.file)).json as IReplay
  await replayPage.goto(demo.file)
  const { lastTick } = await replayPage.ready()
  await replayPage.pauseAt(lastTick - 2 * replay.demo.tickRate)
  await replayPage.speed(8).click()
  await replayPage.play.click()
  await expect.poll(async () => (await replayPage.hook())?.playing, { timeout: 10_000 }).toBe(false)
  expect((await replayPage.hook())?.tick).toBe(lastTick)
})
