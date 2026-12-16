import { test, expect } from '../../fixtures/test'
import { removeScratchNights } from '../../lib/scratchDemos'
import { removeScratchRows, scratchRowsLeft } from '../../lib/scratchRows'

// After every project that needs the setup: the suite's scratch nights (2099 and 2098 folders in the
// local demo folder) go, with anything a crashed test left in them, and so do the rows their demos left
// in the local statistics (the journey's parsed match, a crashed run's queue rows).
test('the scratch nights are removed', async () => {
  const removed = await removeScratchNights()
  test.info().annotations.push({ type: 'removed', description: removed.join(', ') || 'nothing' })
})

test("the scratch demos' matches and queue rows are removed from the statistics", async () => {
  const removed = await removeScratchRows()
  test.info().annotations.push({ type: 'removed', description: `${removed.matches} matches, ${removed.queued} queue rows` })
  expect(await scratchRowsLeft(), "the suite's matches and queue rows left").toEqual({ matches: 0, queued: 0 })
})
