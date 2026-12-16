import type { APIRequestContext, APIResponse } from '@playwright/test'
import { settings } from '../../lib/settings'

/** A team of `GET /playersmanager/teams`. */
export interface ITeam {
  team_score: number
  team_members: { steam_id: string; user_name: string; split_score: number; original_split_score: number }[]
}

/** `GET /playersmanager/teams`: the players split into two balanced teams (what `!balance` asks). */
export function generateTeams(
  request: APIRequestContext,
  steamIds: string[],
  { numberOfMatches = 50, partitionScore = 'hltv_rating' }: { numberOfMatches?: number; partitionScore?: string } = {},
): Promise<APIResponse> {
  const query = new URLSearchParams({ numberOfMatches: String(numberOfMatches), partitionScore })
  for (const id of steamIds) query.append('steamIDs', id)
  return request.get(`${settings().playersManager}/teams?${query.toString()}`, { failOnStatusCode: false })
}
