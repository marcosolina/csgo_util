import type { APIRequestContext, APIResponse } from '@playwright/test'
import { query } from '../../lib/database'
import { signed } from '../../lib/security'
import { LOCAL_HOSTS, settings } from '../../lib/settings'

/** A row of `event_listeners`: where event-dispatcher sends an event type. */
export interface IListenerRow {
  url_listener: string
  event_type: string
  active: string
}

/** The body of a listener's registration and removal; the event type by its name (`ROUND_END`). */
export interface IListener {
  url: string
  eventType?: string
}

/** `POST /eventsdispatcher/listener` */
export function registerListener(request: APIRequestContext, listener: IListener): Promise<APIResponse> {
  return request.post(`${settings().eventDispatcher}/listener`, { headers: signed(), data: listener, failOnStatusCode: false })
}

/** `DELETE /eventsdispatcher/listener`, with the listener in the body. */
export function deleteListener(request: APIRequestContext, listener: IListener): Promise<APIResponse> {
  return request.delete(`${settings().eventDispatcher}/listener`, { headers: signed(), data: listener, failOnStatusCode: false })
}

/** Every listener in the database (event-dispatcher has no endpoint that lists them). */
export function listenerRows(): Promise<IListenerRow[]> {
  return query<IListenerRow>('event_dispatcher', 'SELECT url_listener, event_type, active FROM event_listeners ORDER BY 1, 2')
}

/** The hosts a listener on this PC has: the PC's own names, and the one the containers use for it. */
const PC_HOSTS: ReadonlySet<string> = new Set([...LOCAL_HOSTS, 'host.docker.internal'])

/**
 * The guard before any event reaches event-dispatcher: throws, naming them, while a listener points
 * anywhere but this PC. The database is seeded with the production gateway's addresses unless the local
 * stack rewrites them (IXIGO_LISTENERS_BASE_URL in docker/local/.env); without it a dispatched
 * `cs_win_panel_match`, or the DEM_FILES_PROCESSED that dem-manager sends after every parse, would reach
 * the live Discord bot and move people between channels. Every row counts, whatever its `active`:
 * event-dispatcher sends to every row not marked 'N' (the column's default is empty). The setup runs it
 * before any test (a parse comes from the upload's journey and the slow sweep), and each dispatch again.
 */
export async function assertListenersOnThisPc(): Promise<void> {
  const outside = (await listenerRows()).filter((row) => {
    try {
      return !PC_HOSTS.has(new URL(row.url_listener).hostname)
    } catch {
      return true
    }
  })
  if (outside.length > 0) {
    const list = outside.map((row) => `${row.event_type} -> ${row.url_listener} (active '${row.active}')`).join('; ')
    throw new Error(`refusing to go on: event listeners point outside this PC (${list}); check IXIGO_LISTENERS_BASE_URL in docker/local/.env and restart the stack's Postgres`)
  }
}
