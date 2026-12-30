import { randomUUID } from 'node:crypto'
import { test, expect } from '../../../../fixtures/test'
import { inTransaction } from '../../../../lib/database'
import { pollUntil } from '../../../../lib/wait'
import { dispatchEvent } from '../../../../services/event-dispatcher/events'

// The game's events, as server-helper posts them, reach the listeners registered for them. Every
// dispatch goes through the guard: it reads the listeners first and refuses while any points outside
// this PC. In order, since the first test puts such a listener in the database for a moment and the
// guard of a dispatch running beside it would refuse too.
test.describe.configure({ mode: 'serial' })

test('the dispatch refuses while a listener points outside this PC, and says why', async ({ request }) => {
  // .invalid never resolves: even a guard that failed would send nothing anywhere. Put in the database by hand, since
  // event-dispatcher takes only our own addresses (listeners.api.spec.ts)
  const url = `http://ixigo-tests-${randomUUID()}.invalid/events`
  await inTransaction('event_dispatcher', [["INSERT INTO event_listeners (url_listener, event_type, active) VALUES ($1, 'ROUND_END', 'N')", [url]]])
  try {
    await expect(dispatchEvent(request, 'round_end')).rejects.toThrow(/refusing to go on: event listeners point outside this PC.*\.invalid/)
  } finally {
    await inTransaction('event_dispatcher', [['DELETE FROM event_listeners WHERE url_listener = $1', [url]]])
  }
})

test('a round_end reaches the listener registered for it: 202, then the event', async ({ request, eventSink, listener }) => {
  const path = `round-end/${randomUUID()}`
  await listener('ROUND_END', eventSink.url(path))

  const response = await dispatchEvent(request, 'round_end')
  expect(response.status()).toBe(202)

  const received = await pollUntil(
    async () => eventSink.received.filter((r) => r.path === `/${path}`),
    (events) => events.length > 0,
    { what: 'the round_end at the test listener', timeoutMs: 15_000, intervalMs: 250 },
  )
  expect(received).toHaveLength(1)
  expect(received[0].event.eventType).toBe('ROUND_END')
  // Jackson writes the UTC time as [year, month, day, hour, minute, second, nanoseconds].
  const [year, month, day, hour, minute, second] = received[0].event.eventTime
  const sent = Date.UTC(year, month - 1, day, hour, minute, second)
  expect(Math.abs(Date.now() - sent), 'milliseconds between the dispatch and the event time').toBeLessThan(60_000)
})
