import { test, expect } from '../../../fixtures/test'
import { DEMOS } from '../../../lib/demos'

test('a replay opens from its address and plays', async ({ replayPage }) => {
  const demo = DEMOS.quickInferno
  await replayPage.goto(demo.file)

  await expect(replayPage.title).toContainText(demo.file)
  await expect(replayPage.canvas).toBeVisible()
  await expect(replayPage.players).toBeVisible()
  // It starts playing as it opens: the tick shown moves on.
  const first = Number(await replayPage.timeline.getAttribute('aria-valuenow'))
  await expect.poll(async () => Number(await replayPage.timeline.getAttribute('aria-valuenow'))).toBeGreaterThan(first)
})
