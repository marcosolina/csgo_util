import type { APIRequestContext, APIResponse } from '@playwright/test'
import { signed } from '../../lib/security'
import { settings } from '../../lib/settings'
import { assertListenersOnThisPc } from './listeners'

/**
 * The game's event names a test may send. Never `round_announce_warmup` then `round_start`: event-
 * dispatcher turns that pair from one address into the warmup's end, which tells the Discord bot to
 * kick the bots and balance the teams.
 */
export type SafeEventName = 'round_end' | 'dem_files_processed'

/**
 * `POST /eventsdispatcher/event`, as server-helper sends the game's events; only after the guard
 * found every listener on this PC.
 */
export async function dispatchEvent(request: APIRequestContext, eventName: SafeEventName): Promise<APIResponse> {
  await assertListenersOnThisPc()
  return request.post(`${settings().eventDispatcher}/event`, { headers: signed(), data: { event_name: eventName }, failOnStatusCode: false })
}
