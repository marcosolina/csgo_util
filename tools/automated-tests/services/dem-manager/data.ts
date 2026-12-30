import type { APIRequestContext, APIResponse } from '@playwright/test'
import { signed } from '../../lib/security'
import { settings } from '../../lib/settings'

/** `GET /demmanager/charts/view/<view>`: a database view's rows (most player statistics are views). */
export async function viewData<T>(request: APIRequestContext, view: string, params: Record<string, string> = {}): Promise<T[]> {
  const query = new URLSearchParams(params).toString()
  const response = await request.get(`${settings().demManager}/charts/view/${view}${query ? `?${query}` : ''}`)
  if (!response.ok()) throw new Error(`GET /charts/view/${view} answered ${response.status()}`)
  const body = (await response.json()) as { view_name: string; view_data: T[] }
  return body.view_data
}

/** A row of the parse queue. */
export interface IQueueRow {
  file_name: string
  process_status: 'NOT_PROCESSED' | 'PROCESSED' | 'PROCESS_FAILED' | 'DELETED'
  queued_on: string | null
  processed_on: string | null
}

/** A parsed match. */
export interface IMatchStats {
  match_filename: string
  match_id: number
  mapname: string
  match_date: string
}

/** `POST /demmanager/parse/queued`: parses the queued demos, in the background. */
export function parseQueued(request: APIRequestContext): Promise<APIResponse> {
  return request.post(`${settings().demManager}/parse/queued`, { headers: signed(), failOnStatusCode: false })
}

/** A known user: the seed SQL's `users` rows, and every player a parse found. */
export interface IUser {
  user_name: string
  steam_id: string
}

/** `GET /demmanager/demdata/users`. */
export async function users(request: APIRequestContext): Promise<IUser[]> {
  const response = await request.get(`${settings().demManager}/demdata/users`)
  if (!response.ok()) throw new Error(`GET /demdata/users answered ${response.status()}`)
  return ((await response.json()) as { users: IUser[] }).users
}

/** One match's scores of a player (a few of the fields). */
export interface IPlayerMatchScore {
  match_id: number
  steamid: string
  hltv_rating: number
}

/** `GET /demmanager/demdata/usersscores`: each player's scores in their last matches (what `!balance` reads). */
export async function usersScores(
  request: APIRequestContext,
  steamIds: string[],
  numberOfMatches = 50,
): Promise<Record<string, IPlayerMatchScore[]>> {
  const query = new URLSearchParams({ numberOfMatches: String(numberOfMatches) })
  for (const id of steamIds) query.append('usersIDs', id)
  const response = await request.get(`${settings().demManager}/demdata/usersscores?${query.toString()}`, { headers: signed() })
  if (!response.ok()) throw new Error(`GET /demdata/usersscores answered ${response.status()}`)
  return ((await response.json()) as { userScores: Record<string, IPlayerMatchScore[]> }).userScores
}
