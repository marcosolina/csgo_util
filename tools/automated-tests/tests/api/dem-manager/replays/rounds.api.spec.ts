import { test, expect } from '../../../../fixtures/test'
import { ALL_DEMOS } from '../../../../lib/demos'
import { viewData, type IMatchStats } from '../../../../services/dem-manager/data'
import { waitForReplay } from '../../../../services/dem-manager/replays'

// Round N of the statistics is round N of the replay (IX-067): a match's rounds page opens the replay
// with `?round=N` (IX-039). For every named CS2 demo, the statistics' rounds against the replay's: as
// many, numbered alike, the same winner, and each kill of the statistics in the same round as the
// replay's kill (a replay's round runs from its start to the next round's).

interface IScorecardRow {
  round: number
  /** 2 T, 3 CT */
  winner_team: number
}

interface IKillEventRow {
  round: number
}

interface IReplayRounds {
  rounds: { number: number; startTick: number; winner: string }[]
  kills: { tick: number }[]
}

const WINNER: Record<number, string> = { 2: 'T', 3: 'CT' }

for (const demo of ALL_DEMOS.filter((d) => d.game === 'cs2')) {
  test(`${demo.file}: the statistics' rounds are the replay's, kill for kill`, async ({ request }) => {
    const match = (await viewData<IMatchStats>(request, 'MATCH_STATS')).find((m) => m.match_filename.endsWith(`/${demo.file}`))
    expect(match, 'its match in the local statistics').toBeDefined()
    const id = String(match!.match_id)
    const [scorecard, killEvents, served] = await Promise.all([
      viewData<IScorecardRow>(request, 'ROUND_SCORECARD', { match_id: id }),
      viewData<IKillEventRow>(request, 'ROUND_KILL_EVENTS', { match_id: id }),
      waitForReplay(request, demo.file),
    ])
    const replay = served.json as unknown as IReplayRounds

    const winners = new Map(scorecard.map((row) => [row.round, WINNER[row.winner_team]]))
    expect([...winners.keys()].sort((a, b) => a - b), 'the statistics number the rounds 1, 2, 3').toEqual(replay.rounds.map((_, i) => i + 1))
    expect(replay.rounds.map((r) => r.number), "the replay's numbers").toEqual(replay.rounds.map((_, i) => i + 1))
    for (const round of replay.rounds) expect(winners.get(round.number), `round ${round.number}'s winner`).toBe(round.winner)

    const roundOfTick = (tick: number) => replay.rounds.filter((r) => r.startTick <= tick).length
    const count = (rounds: number[]) => rounds.reduce((counts, n) => counts.set(n, (counts.get(n) ?? 0) + 1), new Map<number, number>())
    const statistics = count(killEvents.map((k) => k.round))
    const replayed = count(replay.kills.map((k) => roundOfTick(k.tick)))
    for (const n of new Set([...statistics.keys(), ...replayed.keys()])) {
      expect(replayed.get(n) ?? 0, `the kills of round ${n} (statistics ${statistics.get(n) ?? 0})`).toBe(statistics.get(n) ?? 0)
    }
  })
}
