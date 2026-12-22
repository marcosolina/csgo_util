import { test, expect } from '../../../fixtures/test'
import { DEMOS } from '../../../lib/demos'
import { settings } from '../../../lib/settings'
import { viewData, type IMatchStats } from '../../../services/dem-manager/data'

// A page that has its data does nothing until the person does: an effect that sets a state from a list made anew on
// every render once rendered without end on a match's rounds (iteration 8), on a player's page, which the browser's
// back could then not leave, and on the Discord page while its bot had not answered, as here (iteration 12). The replay
// page draws all the time and is not among these.
const PAGES = {
  "the app's tabs": ['demfiles', 'teams', 'stats', 'discordbot', 'joinus', 'cs2server'],
  'the matches and a match': ['stats/match', ...['scoreboard', 'rounds', 'weapons', 'duels'].map((tab) => `stats/match/{match}/${tab}`)],
  'the players and a player': ['stats/player', ...['overall', 'graphs', 'weapons', 'maps', 'matches'].map((tab) => `stats/player/{player}/${tab}`)],
  'the maps and a map': ['stats/map', `stats/map/${DEMOS.quickInferno.map}`],
}
/** Milliseconds of each look at the page's work, and how much of them an idle page may take. */
const LOOK = 500
const IDLE = 0.2

for (const [section, pages] of Object.entries(PAGES)) {
  test(`idle once they have their data: ${section}`, async ({ page, request }) => {
    const match = (await viewData<IMatchStats>(request, 'MATCH_STATS')).find((m) => m.match_filename.endsWith(`/${DEMOS.quickInferno.file}`))
    const player = (await viewData<{ steamid: string }>(request, 'PLAYER_MATCH_STATS_EXTENDED', { match_id: String(match?.match_id) }))[0]
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Performance.enable')
    /** Seconds of work the page has done so far. */
    const work = async (): Promise<number> => (await cdp.send('Performance.getMetrics')).metrics.find((metric) => metric.name === 'TaskDuration')?.value ?? NaN

    for (const path of pages) {
      await page.goto(`${settings().ui}/${path.replace('{match}', String(match?.match_id)).replace('{player}', player.steamid)}`)
      await expect(page.getByRole('tab', { selected: true }).first()).toBeVisible()
      let quiet = 0
      // Three looks in a row: between two answers a page is idle for a moment too
      await expect.poll(async () => {
        const before = await work()
        await new Promise((resolve) => setTimeout(resolve, LOOK))
        quiet = ((await work()) - before) * 1000 < LOOK * IDLE ? quiet + 1 : 0
        return quiet
      }, { message: `${path}: looks in a row at which it was idle`, intervals: [0], timeout: 15_000 }).toBeGreaterThanOrEqual(3)
    }
  })
}
