import { test, expect } from '../../../fixtures/test'
import { ALL_DEMOS, DEMOS } from '../../../lib/demos'
import { settings } from '../../../lib/settings'
import { viewData, type IMatchStats } from '../../../services/dem-manager/data'

// A Watch button on each CS2 match of the Stats page's recent matches (IX-038), none on a CSGO match;
// it opens that match's replay, whose back button says "Stats" and goes back there. The match's demo
// is read from the local statistics (MATCH_STATS). The table gets the named games alone: the statistics can hold every
// local demo (after a parse of them all, as the slow run does), which would push them off its first page.

/** Each match's demo file name, by match id. */
const demoFiles = async (request: Parameters<typeof viewData>[0]) =>
  new Map((await viewData<IMatchStats>(request, 'MATCH_STATS')).map((m) => [m.match_id, m.match_filename.split('/').pop() ?? '']))

const matchOf = (files: Map<number, string>, file: string): number => {
  const id = [...files].find(([, f]) => f === file)?.[0]
  if (id === undefined) throw new Error(`no match of ${file} in the local statistics`)
  return id
}

test.beforeEach(async ({ page, request }) => {
  const files = await demoFiles(request)
  const named = new Set<string>(ALL_DEMOS.map((demo) => demo.file))
  await page.route((url) => isMatches(url.href), async (route) => {
    const response = await route.fetch()
    const body = (await response.json()) as { view_data: { match_id: number }[] }
    await route.fulfill({ response, json: { ...body, view_data: body.view_data.filter((match) => named.has(files.get(match.match_id) ?? '')) } })
  })
})

test('each CS2 match of the first page has Watch; a click opens its replay, and its button goes back', async ({ page, request, statsPage, replayPage }) => {
  const files = await demoFiles(request)
  const byFile = new Map(ALL_DEMOS.map((d) => [d.file, d]))
  await statsPage.gotoRecentMatches()
  await expect(page.getByTestId('watch-replay').first(), 'the matches\' demos, once they answer').toBeVisible()

  let checked = 0
  for (const row of await statsPage.rows().all()) {
    const demo = byFile.get(files.get(await statsPage.matchIdOf(row)) ?? '')
    if (!demo) continue
    await expect(row.getByTestId('watch-replay'), demo.file).toHaveCount(demo.game === 'cs2' ? 1 : 0)
    checked++
  }
  expect(checked, 'named matches on the first page').toBeGreaterThanOrEqual(5)

  const demo = DEMOS.quickInferno
  await statsPage.matchRow(matchOf(files, demo.file)).getByTestId('watch-replay').click()
  await expect(page).toHaveURL(`${settings().ui}/replay/${demo.file}`)
  expect((await replayPage.ready()).file).toBe(demo.file)
  const back = page.getByTestId('replay-back')
  await expect(back).toHaveAccessibleName('Stats')
  await back.click()
  await expect(page).toHaveURL(`${settings().ui}/stats`)
  await expect(statsPage.rows().first()).toBeVisible()
})

/** The matches' demos (MATCH_STATS) and the matches (MATCH_RESULTS), as the page asks for them (with an empty query). */
const DEMOS_VIEW = (url: URL): boolean => url.pathname.endsWith('/charts/view/MATCH_STATS')
const isMatches = (url: string): boolean => url.includes('/charts/view/MATCH_RESULTS')

test('the Watch buttons come when the matches\' demos answer after the matches', async ({ page, request, statsPage }) => {
  // On a busy night the two answers come in either order: here the demos half a second after the table has its rows
  const files = await demoFiles(request)
  const byFile = new Map(ALL_DEMOS.map((d) => [d.file, d]))
  const matchesAnswered = page.waitForResponse((response) => isMatches(response.url()))
  await page.route(DEMOS_VIEW, async (route) => {
    await matchesAnswered
    await new Promise((resolve) => setTimeout(resolve, 500))
    await route.continue()
  })
  await statsPage.gotoRecentMatches()

  await expect(page.getByTestId('watch-replay').first(), 'the matches\' demos, once they answer').toBeVisible()
  let checked = 0
  for (const row of await statsPage.rows().all()) {
    const demo = byFile.get(files.get(await statsPage.matchIdOf(row)) ?? '')
    if (!demo) continue
    await expect(row.getByTestId('watch-replay'), demo.file).toHaveCount(demo.game === 'cs2' ? 1 : 0)
    checked++
  }
  expect(checked, 'named matches on the first page').toBeGreaterThanOrEqual(5)
})

test('Refresh brings the Watch button of a match parsed since the page opened', async ({ page, request, statsPage }) => {
  // The page's first answer of the matches' demos lacks this match, as if it were parsed just after
  const id = matchOf(await demoFiles(request), DEMOS.quickInferno.file)
  let answers = 0
  await page.route(DEMOS_VIEW, async (route) => {
    if (++answers > 1) return route.continue()
    const response = await route.fetch()
    const body = (await response.json()) as { view_data: IMatchStats[] }
    body.view_data = body.view_data.filter((m) => m.match_id !== id)
    await route.fulfill({ response, json: body })
  })
  await statsPage.gotoRecentMatches()
  const row = statsPage.matchRow(id)
  await expect(row, 'the match on the first page').toHaveCount(1)
  await expect(statsPage.rows().getByTestId('watch-replay').first(), 'the other matches\' buttons').toBeVisible()
  await expect(row.getByTestId('watch-replay')).toHaveCount(0)

  await statsPage.refresh()

  await expect(row.getByTestId('watch-replay')).toHaveCount(1)
  expect(answers, 'the demos asked for again').toBe(2)
})

test('a CSGO match has no Watch', async ({ page, request, statsPage }) => {
  const id = matchOf(await demoFiles(request), DEMOS.csgoMirage.file)
  // The buttons come with the matches' demos (MATCH_STATS): checked once it has answered, not before
  const demosAnswered = page.waitForResponse((response) => response.url().includes('/charts/view/MATCH_STATS'))
  await statsPage.gotoRecentMatches()
  await demosAnswered
  // The newest matches are CS2's and have theirs, so the page has drawn the answer (the last page can hold the 2020 game alone)
  await expect(statsPage.rows().getByTestId('watch-replay').first()).toBeVisible()
  const row = statsPage.matchRow(id)
  // Newest first, 10 a page: the 2020 game is on a later page
  for (let pages = 0; pages < 5 && (await row.count()) === 0; pages++) {
    await expect(statsPage.rows().first()).toBeVisible()
    if ((await row.count()) === 0) await statsPage.nextPage()
  }
  await expect(row).toHaveCount(1)
  await expect(row.getByTestId('watch-replay')).toHaveCount(0)
})

test('the Watch button is on screen beside the date, with no sideways scroll', async ({ page, statsPage }) => {
  await statsPage.gotoRecentMatches()
  const row = statsPage.rows().filter({ has: page.getByTestId('watch-replay') }).first()
  await expect(row).toBeVisible()
  const watch = await row.getByTestId('watch-replay').boundingBox()
  const date = await row.locator('a[href*="/stats/match/"]').first().boundingBox()
  const width = page.viewportSize()!.width
  expect(watch && date, 'the button and the date').toBeTruthy()
  expect(watch!.x + watch!.width, `the button's right edge on a ${width} px screen`).toBeLessThanOrEqual(width)
  expect(watch!.x, 'the button after the date').toBeGreaterThan(date!.x)
  expect(await page.evaluate(() => document.querySelector('.MuiTableContainer-root')?.scrollLeft ?? 0), 'the table not scrolled').toBe(0)
})
