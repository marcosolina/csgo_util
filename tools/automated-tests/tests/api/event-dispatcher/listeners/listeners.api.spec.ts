import { randomUUID } from 'node:crypto'
import { test, expect } from '../../../../fixtures/test'
import { errorCodeOf } from '../../../../lib/errors'
import { deleteListener, listenerRows, registerListener } from '../../../../services/event-dispatcher/listeners'

// event-dispatcher's listeners: who gets which of the game's events. Every listener the suite makes
// points at this PC (host.docker.internal), under a path of its own, and is deleted after its test.
const ownUrl = () => `http://host.docker.internal:9/ixigo-tests/${randomUUID()}`

test('a listener is registered: 201, and it is in the database, active', async ({ listener }) => {
  const url = ownUrl()
  await listener('ROUND_END', url)
  const row = (await listenerRows()).find((r) => r.url_listener === url)
  expect(row).toEqual({ url_listener: url, event_type: 'ROUND_END', active: 'Y' })
})

test('the same listener twice answers 409 DISP00001', async ({ request, listener }) => {
  const registered = await listener('ROUND_END', ownUrl())
  const again = await registerListener(request, registered)
  expect(again.status()).toBe(409)
  expect(await errorCodeOf(again)).toBe('DISP00001')
})

test('an address that is not a URL answers 400 DISP00003', async ({ request }) => {
  const response = await registerListener(request, { url: 'dummyUrl', eventType: 'ROUND_END' })
  expect(response.status()).toBe(400)
  expect(await errorCodeOf(response)).toBe('DISP00003')
})

test('an address that is not one of our own answers 400 DISP00005, and is not in the database', async ({ request }) => {
  for (const url of ['https://elsewhere.example/events', 'http://user@host.docker.internal:8763/ixigoproxy/x', 'http://host.docker.internal.elsewhere.example/x', 'ftp://elsewhere.example/x']) {
    const response = await registerListener(request, { url, eventType: 'ROUND_END' })
    expect(response.status(), url).toBe(400)
    expect(await errorCodeOf(response), url).toBe('DISP00005')
  }
  expect((await listenerRows()).filter((row) => row.url_listener.includes('elsewhere'))).toEqual([])
})

test('a listener without an event type answers 400 DISP00002', async ({ request }) => {
  const response = await registerListener(request, { url: ownUrl() })
  expect(response.status()).toBe(400)
  expect(await errorCodeOf(response)).toBe('DISP00002')
})

test('a listener is deleted: 200, and it is gone; an unknown one answers 400', async ({ request }) => {
  const listener = { url: ownUrl(), eventType: 'ROUND_END' }
  expect((await registerListener(request, listener)).status()).toBe(201)
  expect((await deleteListener(request, listener)).status()).toBe(200)
  expect((await listenerRows()).some((r) => r.url_listener === listener.url)).toBe(false)
  expect((await deleteListener(request, listener)).status()).toBe(400)
})
