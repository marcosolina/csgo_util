import { test, expect } from '../../../fixtures/test'
import { DEMOS } from '../../../lib/demos'
import { settings } from '../../../lib/settings'
import { viewData, type IMatchStats } from '../../../services/dem-manager/data'
import { waitForReplay } from '../../../services/dem-manager/replays'

// Every page of the app is no wider than the screen it is given, the PC's and the phone's (390 px), a
// player's and a match's statistics included (the player's page was once 559 px wide on a phone). The
// replay page has its own layout spec (tests/ui/replay/layout.ui.spec.ts).
const demo = DEMOS.quickInferno
const PAGES = ['demfiles', 'teams', 'stats', 'stats/player', 'stats/player/{player}', 'stats/match', 'stats/match/{match}', 'rcon', 'discordbot', 'joinus', 'cs2server']

for (const path of PAGES) {
  test(`the ${path} page is no wider than the screen`, async ({ page: browser, request }) => {
    // A player of the quick Inferno, and its match in the local statistics (the setup parses it).
    const { json } = await waitForReplay(request, demo.file)
    const player = (json.players as { steamId: string; isBot: boolean }[]).find((p) => !p.isBot)
    const match = (await viewData<IMatchStats>(request, 'match_stats')).find((m) => m.match_filename.endsWith(demo.file))
    expect(player, 'a player of the game').toBeDefined()
    expect(match, `the match of ${demo.file} in the local statistics`).toBeDefined()
    const address = path.replace('{player}', player!.steamId).replace('{match}', String(match!.match_id))
    await browser.goto(`${settings().ui}/${address}`)
    await browser.waitForLoadState('networkidle')
    // Against the screen's own width: on a phone the layout viewport (innerWidth) grows with a page wider
    // than the screen, so it cannot tell.
    const screen = browser.viewportSize()!.width
    const width = await browser.evaluate(() => ({ scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth }))
    expect(width.scroll, `${address}: the page's width against the screen's ${screen} px`).toBeLessThanOrEqual(screen)
    expect(width.client, `${address}: the layout's width against the screen's ${screen} px`).toBeLessThanOrEqual(screen)
  })
}
