import type { APIRequestContext } from '@playwright/test'
import { EventSink } from '../lib/eventSink'
import { deleteListener, registerListener, type IListener } from '../services/event-dispatcher/listeners'

/** Registers a listener for an event type, kept until the test ends; returns it. */
export type ListenerRegistrar = (eventType: string, url: string) => Promise<IListener>

export interface IEventFixtures {
  /** A listener server on this PC for the test, stopped after it. */
  eventSink: EventSink
  /**
   * Registers listeners through event-dispatcher's API and deletes every one after the test, so no
   * listener of the suite stays in the database.
   */
  listener: ListenerRegistrar
}

export const eventFixtures = {
  // eslint-disable-next-line no-empty-pattern -- Playwright reads a fixture's dependencies from this pattern; it has none
  eventSink: async ({}, use: (sink: EventSink) => Promise<void>) => {
    const sink = await EventSink.start()
    await use(sink)
    await sink.stop()
  },
  listener: async ({ request }: { request: APIRequestContext }, use: (register: ListenerRegistrar) => Promise<void>) => {
    const registered: IListener[] = []
    await use(async (eventType, url) => {
      const listener = { url, eventType }
      const response = await registerListener(request, listener)
      if (response.status() !== 201) throw new Error(`registering ${eventType} -> ${url} answered ${response.status()}`)
      registered.push(listener)
      return listener
    })
    for (const listener of registered) await deleteListener(request, listener)
  },
}
