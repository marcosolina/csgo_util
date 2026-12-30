import { inTransaction, query } from './database'

/**
 * The rows the suite's own demos leave in the local stack's statistics: the matches the game-night journey
 * parses (a 2099 copy of the quick Inferno each run) would otherwise become their players' latest match
 * and skew the local teams, and a run that crashed can leave its queue rows. Found by the demo's name,
 * with its 2098 or 2099 date, which no real night has (lib/scratchDemos.ts). The statistics' tables have
 * no cascading deletes, so a match's rows go table by table, then the match, in one transaction.
 */
const SCRATCH_NAME = '/[^/]*-209[89][0-9]{4}-[^/]*$'
const SCRATCH_MATCHES = 'SELECT match_id FROM match_stats WHERE match_filename ~ $1'

export async function removeScratchRows(): Promise<{ matches: number; queued: number }> {
  const params = [SCRATCH_NAME]
  const counts = await inTransaction('demfiles', [
    [`DELETE FROM player_round_stats WHERE match_id IN (${SCRATCH_MATCHES})`, params],
    [`DELETE FROM round_events WHERE match_id IN (${SCRATCH_MATCHES})`, params],
    [`DELETE FROM round_kill_events WHERE match_id IN (${SCRATCH_MATCHES})`, params],
    [`DELETE FROM round_shot_events WHERE match_id IN (${SCRATCH_MATCHES})`, params],
    [`DELETE FROM round_hit_events WHERE match_id IN (${SCRATCH_MATCHES})`, params],
    [`DELETE FROM player_stats WHERE match_id IN (${SCRATCH_MATCHES})`, params],
    [`DELETE FROM round_stats WHERE match_id IN (${SCRATCH_MATCHES})`, params],
    ['DELETE FROM match_stats WHERE match_filename ~ $1', params],
    ['DELETE FROM dem_process_queue WHERE file_name ~ $1', params],
  ])
  return { matches: counts.at(-2) ?? 0, queued: counts.at(-1) ?? 0 }
}

/** How many of the suite's matches and queue rows are in the statistics. */
export async function scratchRowsLeft(): Promise<{ matches: number; queued: number }> {
  const [matches] = await query<{ n: number }>('demfiles', 'SELECT count(*)::int AS n FROM match_stats WHERE match_filename ~ $1', [SCRATCH_NAME])
  const [queued] = await query<{ n: number }>('demfiles', 'SELECT count(*)::int AS n FROM dem_process_queue WHERE file_name ~ $1', [SCRATCH_NAME])
  return { matches: matches.n, queued: queued.n }
}
