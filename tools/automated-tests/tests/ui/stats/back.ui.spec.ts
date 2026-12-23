import type { APIRequestContext, APIResponse, Locator, Page, Request } from '@playwright/test'
import { test, expect } from '../../../fixtures/test'
import { ALL_DEMOS, DEMOS } from '../../../lib/demos'
import { settings } from '../../../lib/settings'
import type { ReplayPage } from '../../../pages/ReplayPage'
import type { StatsPage } from '../../../pages/StatsPage'
import { viewData, type IMatchStats } from '../../../services/dem-manager/data'

// Back to the Stats page's tables as they were left (IX-073): the page of the table, its sort, search, filters,
// groups and hidden columns, the page's other tables, and the row used where it was on the screen, marked; after a
// replay (its own button, the browser's back) and after a match's, a map's or a player's page. On the PC and the
// phone. The matches are the named demos', 5 a page, and the players' numbers those of the first answer, whatever
// other tests add to the statistics meanwhile.

/** Pixels the row may move between leaving and coming back. */
const SAME_PLACE = 4

interface IMatchRow { match_id: number; match_date: string; mapname: string }
interface IView<T> { view_name: string; view_data: T[] }

const isView = (view: string) => (url: URL): boolean => url.pathname.endsWith(`/charts/view/${view}`)
/** What the leaderboard and the kill matrix are drawn from. */
const PLAYERS_VIEWS = ['PLAYER_OVERALL_STATS_EXTENDED_EXTENDED', 'PLAYER_KILL_COUNT', 'users'].map(isView)

/** A phone in the hand, upright and held sideways. */
const UPRIGHT = { width: 390, height: 844 }
const SIDEWAYS = { width: 844, height: 390 }

/** The matches the page is given: the named demos' own, and those a test adds. */
class Matches {
  private readonly added: IMatchRow[] = []
  /** What a deploy adds to every match's number. */
  private renumberedBy = 0
  /** How many of the named demos' matches there still are, the newest ones. */
  private kept = Infinity
  private isOldestFirst = false

  /** A match played after every other, so that each one moves one row down. */
  add(): void {
    this.added.push({ match_id: 900_000 + this.added.length, match_date: '2098-12-31T20:00:00', mapname: 'de_added' })
  }

  /** Only the newest matches are left. */
  keepNewest(count: number): void {
    this.kept = count
  }

  /** Given in another order than the one the table sorts them in as it starts. */
  oldestFirst(): void {
    this.isOldestFirst = true
  }

  /** The numbers a deploy can change: it reads every demo again. */
  renumber(): void {
    this.renumberedBy = 5_000
  }

  static async serve(page: Page, request: APIRequestContext): Promise<Matches> {
    const matches = new Matches()
    const named = new Set(ALL_DEMOS.map((demo) => demo.file))
    const ids = new Set((await viewData<IMatchStats>(request, 'MATCH_STATS')).filter((m) => named.has(m.match_filename.split('/').pop() ?? '')).map((m) => m.match_id))
    expect(ids.size, 'matches of the named demos').toBeGreaterThanOrEqual(14)
    await page.route(isView('MATCH_RESULTS'), async (route) => {
      const response = await route.fetch()
      const body = (await response.json()) as IView<IMatchRow>
      const all = new URL(route.request().url()).searchParams.has('match_id') ? [] : matches.added.map((match) => ({ ...body.view_data[0], ...match }))
      const named = body.view_data.filter((m) => ids.has(m.match_id)).sort((one, other) => other.match_date.localeCompare(one.match_date))
      const shown = [...all, ...matches.numbered(named.slice(0, matches.kept))]
      await route.fulfill({ response, json: { ...body, view_data: matches.isOldestFirst ? shown.reverse() : shown } })
    })
    // Where the page finds each match's demo
    await page.route(isView('MATCH_STATS'), async (route) => {
      const response = await route.fetch()
      const body = (await response.json()) as IView<IMatchStats>
      await route.fulfill({ response, json: { ...body, view_data: matches.numbered(body.view_data) } })
    })
    const first = new Map<string, APIResponse>()
    await page.route((url) => PLAYERS_VIEWS.some((isPlayers) => isPlayers(url)), async (route) => {
      const view = route.request().url()
      const response = first.get(view) ?? await route.fetch()
      first.set(view, response)
      await route.fulfill({ response })
    })
    return matches
  }

  private numbered<T extends { match_id: number }>(rows: T[]): T[] {
    return rows.map((row) => ({ ...row, match_id: row.match_id + this.renumberedBy }))
  }
}

/** The Stats page, its matches 5 a page. */
async function open(page: Page, request: APIRequestContext, statsPage: StatsPage): Promise<Matches> {
  const matches = await Matches.serve(page, request)
  await statsPage.gotoRecentMatches()
  await expect(statsPage.rows().getByTestId('watch-replay').first()).toBeVisible()
  await expect(statsPage.leaderboard()).toBeVisible()
  await statsPage.setRowsPerPage(5)
  await expect(statsPage.rows()).toHaveCount(5)
  return matches
}

interface ILeft { range: string; rowsPerPage: string; headers: string[]; rows: string[]; row: string; top: number }

/** Scrolls a row to the middle of the window and notes the table and the row's place, just before it is used. */
async function leaving(statsPage: StatsPage, row: Locator, table = statsPage.table()): Promise<ILeft> {
  await row.evaluate((element) => element.scrollIntoView({ block: 'center' }))
  await statsPage.settled()
  return leftAs(statsPage, row, table)
}

async function leftAs(statsPage: StatsPage, row: Locator, table = statsPage.table()): Promise<ILeft> {
  const text = (await row.innerText()).replace(/\s+/g, ' ').trim()
  return { range: await statsPage.range(table).innerText(), rowsPerPage: await statsPage.rowsPerPage(table).innerText(), headers: await statsPage.headerTexts(table), rows: await statsPage.rowTexts(table), row: text, top: (await row.boundingBox())?.y ?? -1000 }
}

/** The table as it was left: the same columns, the same rows, the used one where it was on the screen, and the only one marked. */
async function expectAsLeft(statsPage: StatsPage, left: ILeft, table = statsPage.table()): Promise<void> {
  await expect(statsPage.range(table)).toHaveText(left.range)
  await expect(statsPage.rowsPerPage(table)).toHaveText(left.rowsPerPage)
  await expect.poll(() => statsPage.rowTexts(table), 'the rows shown').toEqual(left.rows)
  expect(await statsPage.headerTexts(table), "the columns' headers").toEqual(left.headers)
  await expectInPlace(statsPage, left)
}

async function expectInPlace(statsPage: StatsPage, left: ILeft): Promise<void> {
  const marked = statsPage.markedRows()
  await expect(marked).toHaveCount(1)
  expect((await marked.innerText()).replace(/\s+/g, ' ').trim(), 'the row marked').toBe(left.row)
  await expect.poll(async () => Math.abs(((await marked.boundingBox())?.y ?? -1000) - left.top), `pixels the row moved from ${left.top}`).toBeLessThanOrEqual(SAME_PLACE)
  // Marked for the eye too, each cell of it: a pinned column's cells have a background of their own. The pointer away
  // from the table, whose rows light up under it.
  await statsPage.page.mouse.move(0, 0)
  const alike = () => marked.evaluate((row) => {
    const other = (row.nextElementSibling ?? row.previousElementSibling) as HTMLTableRowElement
    const look = (cell: Element) => { const style = getComputedStyle(cell); return `${style.backgroundColor} ${style.backgroundImage}` }
    const plain = new Set([...other.cells].map(look))
    return [...(row as HTMLTableRowElement).cells].filter((cell) => plain.has(look(cell))).length
  })
  await expect.poll(alike, "the used row's cells that look like another row's").toBe(0)
}

/** Holds a view's answers back until the function returned is called. */
async function holdBack(page: Page, view: string): Promise<() => void> {
  let answer = (): void => undefined
  const held = new Promise<void>((resolve) => { answer = resolve })
  await page.route(isView(view), async (route) => {
    await held
    await route.fallback()
  })
  return answer
}

const watchRow = (statsPage: StatsPage, page: Page, nth: number): Locator => statsPage.rows().filter({ has: page.getByTestId('watch-replay') }).nth(nth)

/** Watches a row's game; the replay is open when this returns. */
async function watch(row: Locator, replayPage: ReplayPage): Promise<void> {
  await row.getByTestId('watch-replay').click()
  await replayPage.ready()
}

/** Another page of the Stats section is drawn: its address changes a moment before the Stats page leaves the screen. */
const awayFromStats = (page: Page): Promise<void> => expect(page.getByRole('navigation', { name: 'breadcrumb' }).getByRole('link')).not.toHaveCount(1)

for (const way of ["the replay's button", "the browser's back"] as const) {
  test(`back from a replay by ${way}: the same page of the table, the game marked and in its place`, async ({ page, request, statsPage, replayPage }) => {
    await open(page, request, statsPage)
    await statsPage.nextPage()
    await statsPage.nextPage()
    await expect(statsPage.range()).toHaveText(/^11-/)
    const row = watchRow(statsPage, page, 1)
    const left = await leaving(statsPage, row)
    const entries = await page.evaluate(() => history.length)
    await watch(row, replayPage)
    // The replay's alone: with one more, the browser's back would then show the Stats page twice
    expect(await page.evaluate(() => history.length), 'history entries added').toBe(entries + 1)

    if (way === "the replay's button") await page.getByTestId('replay-back').click()
    else await page.goBack()

    await expect(page).toHaveURL(`${settings().ui}/stats`)
    await expectAsLeft(statsPage, left)
  })
}

test('one game watched after another: the page is as it was left the last time', async ({ page, request, statsPage, replayPage }) => {
  await open(page, request, statsPage)
  await statsPage.nextPage()
  await watch(watchRow(statsPage, page, 1), replayPage)
  await page.getByTestId('replay-back').click()
  await expect(statsPage.markedRows()).toHaveCount(1)
  await statsPage.sortBy('Map')
  await expect(statsPage.range()).toHaveText(/^1-5 /)
  await statsPage.nextPage()
  await statsPage.nextPage()
  await expect(statsPage.range()).toHaveText(/^11-/)
  const row = watchRow(statsPage, page, 0)
  const left = await leaving(statsPage, row)
  await watch(row, replayPage)

  await page.getByTestId('replay-back').click()

  await expectAsLeft(statsPage, left)
  await expect(statsPage.header('Map').getByLabel('Sorted by Map ascending').first()).toBeVisible()
})

test('a game watched as soon as the Stats tab shows it: back on the Stats page, as left', async ({ page, request, statsPage, replayPage }) => {
  await open(page, request, statsPage)
  // The page's statistics are in the browser from here: the tables are drawn at once
  await page.getByRole('tab', { name: 'Teams' }).click()
  await expect(statsPage.rows()).toHaveCount(0)
  await page.getByRole('tab', { name: 'Stats' }).click()
  const row = watchRow(statsPage, page, 0)
  await watch(row, replayPage)

  await page.getByTestId('replay-back').click()

  await expect(page).toHaveURL(`${settings().ui}/stats`)
  await expect(page.getByRole('tab', { selected: true })).toHaveText('Stats')
  await expect(statsPage.markedRows()).toHaveCount(1)
  await expect(row).toHaveAttribute('aria-current', 'true')
})

/** Of a row (57 px): less than half of it, with enough of its buttons and links to click. */
const CUT_TO = 24

for (const edge of ['lower', 'upper'] as const) {
  test(`a row cut by the ${edge} edge of the window comes back cut as it was, from a replay and from a page`, async ({ page, request, statsPage, replayPage }) => {
    /** Clicks what is in the row in its pixels inside the window: its first ones, or its last. */
    const clickInSight = async (target: Locator): Promise<void> => {
      const height = (await target.boundingBox())?.height ?? 0
      await target.click({ position: { x: 8, y: edge === 'lower' ? 4 : height - 3 } })
    }
    // Low enough that the row reaches the edge on the PC too, whose window holds most of the page
    await page.setViewportSize({ width: page.viewportSize()?.width ?? 1920, height: 600 })
    await open(page, request, statsPage)
    await statsPage.nextPage()
    await statsPage.nextPage()
    const row = watchRow(statsPage, page, 1)
    await statsPage.cutAtTheEdge(row, edge, CUT_TO)
    const left = await leftAs(statsPage, row)
    await clickInSight(row.getByTestId('watch-replay'))
    await replayPage.ready()
    await page.getByTestId('replay-back').click()
    await expectAsLeft(statsPage, left)

    await clickInSight(row.locator('a[href*="/stats/match/"]').first())
    await awayFromStats(page)
    await page.goBack()

    await expectAsLeft(statsPage, left)
  })
}

for (const { what, link, url } of [
  { what: "a match's", link: 'a[href*="/stats/match/"]', url: /\/stats\/match\/\d+$/ },
  { what: "a map's", link: 'a[href*="/stats/map/"]', url: /\/stats\/map\/\w+$/ },
]) {
  test(`back from ${what} page, opened from a row: as left`, async ({ page, request, statsPage }) => {
    await open(page, request, statsPage)
    await statsPage.nextPage()
    const row = statsPage.rows().nth(2)
    const left = await leaving(statsPage, row)
    await row.locator(link).first().click()
    await expect(page).toHaveURL(url)
    await awayFromStats(page)
    await expect(statsPage.markedRows()).toHaveCount(0)

    await page.goBack()

    await expectAsLeft(statsPage, left)
  })
}

test("back from a player's page, opened from the leaderboard's second page: as left", async ({ page, request, statsPage }) => {
  await open(page, request, statsPage)
  const leaderboard = statsPage.leaderboard()
  await statsPage.setRowsPerPage(5, leaderboard)
  await statsPage.nextPage(leaderboard)
  await expect(statsPage.range(leaderboard)).toHaveText(/^6-10 /)
  const row = leaderboard.locator('tbody tr').nth(3)
  const left = await leaving(statsPage, row, leaderboard)
  await row.locator('a[href*="/stats/player/"]').click()
  await expect(page).toHaveURL(/\/stats\/player\/\d+$/)
  await awayFromStats(page)

  await page.goBack()

  await expectAsLeft(statsPage, left, leaderboard)
})

/** Goes to another page of the app as a link of the page would, without loading the app again. */
const jump = (page: Page, address: string): Promise<void> => page.evaluate((to) => {
  window.history.pushState({}, '', to)
  window.dispatchEvent(new PopStateEvent('popstate'))
}, address)

/** Waits until the page has every answer it asked for and has asked for nothing more for half a second. */
function quietOf(page: Page): () => Promise<void> {
  const waiting = new Set<Request>()
  let last = 0
  const note = (change: (request: Request) => void) => (request: Request): void => {
    change(request)
    last = Date.now()
  }
  page.on('request', note((request) => waiting.add(request)))
  page.on('requestfinished', note((request) => waiting.delete(request)))
  page.on('requestfailed', note((request) => waiting.delete(request)))
  return async () => {
    last = Date.now()
    await expect.poll(() => waiting.size === 0 && Date.now() - last > 500, { message: 'the page has its answers', intervals: [100] }).toBe(true)
  }
}

test("the browser's back leaves every page opened from the Stats page", async ({ page, request, statsPage }) => {
  // A player's page once changed the address and stayed on the screen: a table of it set its data after every render,
  // without end, and the router never got to draw the page gone back to
  const match = (await viewData<IMatchStats>(request, 'MATCH_STATS')).find((m) => m.match_filename.endsWith(`/${DEMOS.quickInferno.file}`))
  const player = (await viewData<{ steamid: string }>(request, 'PLAYER_MATCH_STATS_EXTENDED', { match_id: String(match?.match_id) }))[0]
  const pages = [
    ...['overall', 'graphs', 'weapons', 'maps', 'matches'].map((tab) => `player/${player.steamid}/${tab}`),
    ...['scoreboard', 'rounds', 'weapons', 'duels'].map((tab) => `match/${match?.match_id}/${tab}`),
    `map/${DEMOS.quickInferno.map}`, 'player', 'match', 'map',
  ]
  const quiet = quietOf(page)
  await statsPage.gotoRecentMatches()
  for (const address of pages) {
    await expect(statsPage.leaderboard(), `the Stats page before ${address}`).toBeVisible()
    await jump(page, `${settings().ui}/stats/${address}`)
    await awayFromStats(page)
    // With its data drawn: before it, a page that renders without end does not yet (`networkidle` counts a load only)
    await quiet()

    await page.goBack()

    await expect(page).toHaveURL(`${settings().ui}/stats`)
    await expect(page.getByRole('navigation', { name: 'breadcrumb' }).getByRole('link'), `back from ${address}`).toHaveCount(1)
  }
})

test('a search, a sort by two columns, a hidden column and a pinned one come back with the page', async ({ page, request, statsPage, replayPage }) => {
  await open(page, request, statsPage)
  await statsPage.sortBy('Map')
  // The one map without "de_" comes first, until the search
  await expect(statsPage.rows().first()).toContainText('cs_')
  await statsPage.search('de_')
  await expect(statsPage.rows().filter({ hasText: 'cs_' })).toHaveCount(0)
  await statsPage.alsoSortBy('T Wins')
  await expect(statsPage.header('T Wins').getByLabel('Sorted by T Wins descending').first()).toBeVisible()
  await statsPage.columnAction('CT Wins', /^Hide CT Wins/)
  // The first column from here on
  await statsPage.columnAction('Map', 'Pin to left')
  await expect.poll(async () => (await statsPage.headerTexts())[0], 'the first column').toMatch(/^Map/)
  await statsPage.nextPage()
  const row = watchRow(statsPage, page, 1)
  const left = await leaving(statsPage, row)
  await watch(row, replayPage)

  await page.getByTestId('replay-back').click()

  await expectAsLeft(statsPage, left)
  await expect(statsPage.searchField()).toHaveValue('de_')
  await expect(statsPage.header('CT Wins')).toHaveCount(0)
  await expect(statsPage.header('Map').getByLabel('Sorted by Map ascending').first()).toBeVisible()
  await expect(statsPage.header('T Wins').getByLabel('Sorted by T Wins descending').first()).toBeVisible()
})

test('a table left with no sort comes back with none', async ({ page, request, statsPage, replayPage }) => {
  const matches = await open(page, request, statsPage)
  // Else no sort and the sort the table starts with show the same rows
  matches.oldestFirst()
  await statsPage.refresh()
  await statsPage.columnAction('Date', /^Clear sort/)
  await expect(statsPage.rows().first()).toContainText('2020')
  await statsPage.nextPage()
  await statsPage.nextPage()
  await expect(statsPage.range()).toHaveText(/^11-/)
  const row = watchRow(statsPage, page, 1)
  const left = await leaving(statsPage, row)
  await watch(row, replayPage)

  await page.getByTestId('replay-back').click()

  await expectAsLeft(statsPage, left)
  await expect(statsPage.header('Date').getByLabel('Unsorted').first()).toBeAttached()
})

test("a column's filter and its mode come back", async ({ page, request, statsPage, replayPage }) => {
  await open(page, request, statsPage)
  await statsPage.sortBy('Map')
  await expect(statsPage.rows().first()).toContainText('cs_')
  await statsPage.showFilters()
  const filter = statsPage.table().getByPlaceholder('Filter by Map')
  await filter.fill('de_')
  await statsPage.filterMode('Map', /Starts With/)
  await expect(statsPage.rows().filter({ hasText: 'cs_' })).toHaveCount(0)
  await statsPage.nextPage()
  const row = watchRow(statsPage, page, 0)
  const left = await leaving(statsPage, row)
  await watch(row, replayPage)

  await page.getByTestId('replay-back').click()

  await expectAsLeft(statsPage, left)
  await expect(filter).toHaveValue('de_')
  await expect(statsPage.table().getByText('Filter Mode: Starts With')).toBeVisible()
})

test('two filters, one of them a range, come back', async ({ page, request, statsPage, replayPage }) => {
  await open(page, request, statsPage)
  const [map, min, max] = ['Filter by Map', 'Min', 'Max'].map((name) => statsPage.table().getByPlaceholder(name, { exact: true }))
  await statsPage.showFilters()
  await statsPage.filterMode('CT Wins', /Between$/)
  await min.fill('4')
  await max.fill('10')
  // Its CTs won 3 rounds; the one below keeps its place in the range, until the map's filter (the footer counts every
  // match, filtered or not)
  await expect(statsPage.rows().filter({ hasText: 'de_bank' })).toHaveCount(0)
  await expect(statsPage.rows().filter({ hasText: 'cs_rush' })).toHaveCount(1)
  await map.fill('de_')
  await statsPage.filterMode('Map', /Starts With/)
  await expect(statsPage.rows().filter({ hasText: 'cs_rush' })).toHaveCount(0)
  await statsPage.nextPage()
  const row = watchRow(statsPage, page, 1)
  const left = await leaving(statsPage, row)
  await watch(row, replayPage)

  await page.getByTestId('replay-back').click()

  await expectAsLeft(statsPage, left)
  await expect(map).toHaveValue('de_')
  await expect(min).toHaveValue('4')
  await expect(max).toHaveValue('10')
})

test('the groups come back, the open ones open', async ({ page, request, statsPage, replayPage }) => {
  await open(page, request, statsPage)
  // Every group on one page, the open ones' games too
  await statsPage.setRowsPerPage(25)
  await statsPage.columnAction('Map', /^Group by Map/)
  for (const { group, games } of [{ group: /^\s*de_inferno/, games: 3 }, { group: /^\s*de_lake/, games: 5 }]) {
    await statsPage.rows().filter({ hasText: group }).getByRole('button', { name: 'Expand' }).click()
    await expect(statsPage.rows().getByTestId('watch-replay'), 'games shown').toHaveCount(games)
  }
  // A group's first game: the group's own row is drawn from it, and is not to be taken for it
  const row = watchRow(statsPage, page, 0)
  const left = await leaving(statsPage, row)
  await watch(row, replayPage)

  await page.getByTestId('replay-back').click()

  await expectAsLeft(statsPage, left)

  // From the group's row, by its map's link: back to that row, not to its first game
  const group = statsPage.rows().filter({ hasText: /^\s*de_lake/ })
  const leftFromGroup = await leaving(statsPage, group)
  await group.locator('a[href*="/stats/map/"]').click()
  await expect(page).toHaveURL(/\/stats\/map\/de_lake$/)
  await awayFromStats(page)

  await page.goBack()

  await expectAsLeft(statsPage, leftFromGroup)
})

test('every group opened at once comes back, on a page that only their games reach', async ({ page, request, statsPage, replayPage }) => {
  const matches = await open(page, request, statsPage)
  const total = Number((await statsPage.range().innerText()).split(' ').pop()) + 10
  // More matches than the groups closed fill pages with: three pages of groups, five of matches
  for (let i = 0; i < 10; i++) matches.add()
  await statsPage.refresh()
  await expect(statsPage.range()).toHaveText(`1-5 of ${total}`)
  await statsPage.columnAction('Map', /^Group by Map/)
  await statsPage.nextPage()
  await statsPage.nextPage()
  await expect(statsPage.rows(), "the groups' last page").not.toHaveCount(5)
  await statsPage.table().getByRole('button', { name: 'Expand all' }).click()
  await expect(statsPage.rows()).toHaveCount(5)
  await statsPage.nextPage()
  await statsPage.nextPage()
  await expect(statsPage.range()).toHaveText(/^21-25 /)
  const row = watchRow(statsPage, page, 1)
  const left = await leaving(statsPage, row)
  await watch(row, replayPage)

  await page.getByTestId('replay-back').click()

  await expectAsLeft(statsPage, left)
})

test("the kill matrix comes back with its filter on a player, a player hidden and its page", async ({ page, request, statsPage, replayPage }) => {
  // Its columns, the players, come with its data: when the page is drawn again it has none of them yet
  await open(page, request, statsPage)
  const matrix = statsPage.killMatrix()
  // The headers read more than the names: a sort's badge too
  const [, filtered, hidden] = await matrix.locator('thead .Mui-TableHeadCell-Content-Wrapper').allInnerTexts()
  const kills = async () => Math.max(...(await matrix.locator('tbody td:nth-child(2)').allInnerTexts()).map(Number))
  const most = await kills()
  await statsPage.columnAction(hidden, `Hide ${hidden} column`, matrix)
  await statsPage.showFilters(matrix)
  await statsPage.filterMode(filtered, /Less Than$/, matrix)
  await matrix.getByPlaceholder(`Filter by ${filtered}`).fill(String(most))
  await expect.poll(kills, 'the most kills shown').toBeLessThan(most)
  await statsPage.setRowsPerPage(5, matrix)
  await statsPage.nextPage(matrix)
  const matrixNow = async () => ({ range: await statsPage.range(matrix).innerText(), headers: await statsPage.headerTexts(matrix), rows: await statsPage.rowTexts(matrix) })
  await expect(statsPage.range(matrix)).toHaveText(/^6-10 /)
  const before = await matrixNow()
  expect(before.headers.filter((header) => header.startsWith(hidden)), 'the player hidden').toHaveLength(0)
  const row = watchRow(statsPage, page, 1)
  const left = await leaving(statsPage, row)
  await watch(row, replayPage)

  await page.getByTestId('replay-back').click()

  await expectAsLeft(statsPage, left)
  await expect.poll(matrixNow, 'the kill matrix').toEqual(before)
  await expect(matrix.getByPlaceholder(`Filter by ${filtered}`)).toHaveValue(String(most))
})

test("the page's other tables come back as they were too", async ({ page, request, statsPage, replayPage }) => {
  await open(page, request, statsPage)
  await statsPage.sortBy('KILLS', statsPage.leaderboard())
  await statsPage.nextPage(statsPage.leaderboard())
  await statsPage.setRowsPerPage(5, statsPage.killMatrix())
  // By the kills of the first player it names
  const kills = statsPage.killMatrix().getByRole('columnheader').nth(1)
  await kills.getByRole('button', { name: 'Unsorted' }).click()
  await expect(kills.getByLabel(/^Sorted by /).first()).toBeVisible()
  await statsPage.nextPage(statsPage.killMatrix())
  await expect(statsPage.range(statsPage.killMatrix())).toHaveText(/^6-/)
  const otherRows = async () => [await statsPage.rowTexts(statsPage.leaderboard()), await statsPage.rowTexts(statsPage.killMatrix())]
  const others = await otherRows()
  const row = watchRow(statsPage, page, 1)
  const left = await leaving(statsPage, row)
  await watch(row, replayPage)

  await page.getByTestId('replay-back').click()

  await expectAsLeft(statsPage, left)
  // Asked again when half a minute has passed since: polled
  await expect.poll(otherRows, 'the rows of the leaderboard and of the kill matrix').toEqual(others)
})

for (const late of ['PLAYER_OVERALL_STATS_EXTENDED_EXTENDED', 'MATCH_RESULTS']) {
  test(`the row keeps its place when the statistics are asked again, ${late} answering last`, async ({ page, request, statsPage, replayPage }) => {
    await open(page, request, statsPage)
    await statsPage.nextPage()
    const row = watchRow(statsPage, page, 1)
    const left = await leaving(statsPage, row)
    await watch(row, replayPage)
    // A long replay: nothing of the page's statistics is left in the browser
    await page.reload()
    await replayPage.ready()
    await page.route(isView(late), async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 1_000))
      await route.fallback()
    })
    const answered = page.waitForResponse((response) => isView(late)(new URL(response.url())))

    await page.getByTestId('replay-back').click()

    await (await answered).finished()
    await expect(statsPage.leaderboard()).toBeVisible()
    await expectAsLeft(statsPage, left)
  })
}

for (const { what, scroll } of [
  { what: 'scrolls by a key', scroll: (page: Page) => page.keyboard.press('PageUp') },
  // A press with no click and no key. The tests' browser draws no scrollbar: the page is scrolled for it
  { what: 'drags the scrollbar', scroll: async (page: Page) => {
    await page.mouse.move(1, 300)
    await page.mouse.down()
    await page.evaluate(() => window.scrollBy(0, -150))
  } },
]) {
  test(`once the person ${what}, a late table does not scroll the page`, async ({ page, request, statsPage, replayPage }) => {
    await open(page, request, statsPage)
    await statsPage.nextPage()
    const row = watchRow(statsPage, page, 1)
    await leaving(statsPage, row)
    await watch(row, replayPage)
    await page.reload()
    await replayPage.ready()
    const answer = await holdBack(page, 'PLAYER_KILL_COUNT')
    await page.getByTestId('replay-back').click()
    await expect(statsPage.markedRows()).toBeVisible()
    await expect(statsPage.leaderboard()).toBeVisible()
    const scrollY = () => page.evaluate(() => window.scrollY)
    const cameBackAt = await scrollY()
    expect(cameBackAt, 'the page came back scrolled, else there is nowhere to go').toBeGreaterThan(0)
    // The page is the person's from here (the wheel and a finger: the Dem files' way back)
    await scroll(page)
    let scrolled = -1
    await expect.poll(async () => {
      const before = scrolled
      scrolled = await scrollY()
      return scrolled < cameBackAt && scrolled === before
    }, { message: 'the page scrolled, and it is still', intervals: [150] }).toBe(true)

    answer()

    await expect(statsPage.killMatrix().getByRole('columnheader').nth(3)).toBeAttached()
    await statsPage.settled()
    expect(await scrollY(), 'the page scrolled by itself').toBe(scrolled)
  })
}

for (const { what, comeBack, then } of [
  { what: "the key that pressed the replay's button is let go", comeBack: async (page: Page) => {
    await page.getByTestId('replay-back').focus()
    await page.keyboard.down('Enter')
  }, then: (page: Page) => page.keyboard.up('Enter') },
  { what: 'the mouse only moves over the page', comeBack: (page: Page) => page.getByTestId('replay-back').click(), then: (page: Page) => page.mouse.move(200, 300, { steps: 5 }) },
]) {
  test(`the row keeps its place when ${what} before the late tables answer`, async ({ page, request, statsPage, replayPage }) => {
    await open(page, request, statsPage)
    await statsPage.nextPage()
    const row = watchRow(statsPage, page, 1)
    const left = await leaving(statsPage, row)
    await watch(row, replayPage)
    await page.reload()
    await replayPage.ready()
    const answers = [await holdBack(page, 'PLAYER_OVERALL_STATS_EXTENDED_EXTENDED'), await holdBack(page, 'PLAYER_KILL_COUNT')]
    await comeBack(page)
    await expect(statsPage.markedRows()).toBeVisible()
    await statsPage.settled()

    await then(page)
    answers.forEach((answer) => answer())

    await expect(statsPage.leaderboard()).toBeVisible()
    await expect(statsPage.killMatrix().getByRole('columnheader').nth(3)).toBeAttached()
    await expectAsLeft(statsPage, left)
  })
}

test('a match added meanwhile: the table opens on the page the row moved to, and Refresh then stays there', async ({ page, request, statsPage, replayPage }) => {
  const matches = await open(page, request, statsPage)
  // The last row of the page: one more match moves it to the next
  await statsPage.nextPage()
  const row = statsPage.rows().last()
  await expect(row.getByTestId('watch-replay')).toBeVisible()
  const left = await leaving(statsPage, row)
  await watch(row, replayPage)
  matches.add()
  await page.reload()
  await replayPage.ready()

  await page.getByTestId('replay-back').click()

  await expect(statsPage.range()).toHaveText(/^11-15 of /)
  await expectInPlace(statsPage, left)

  // Asked by the person, more matches move the rows and not the page: with five, the row goes to the next page and the
  // first rows of the page it was left on, then on this one's
  const total = Number((await statsPage.range().innerText()).split(' ').pop())
  for (let i = 0; i < 5; i++) matches.add()
  await statsPage.refresh()
  await expect(statsPage.range()).toHaveText(`11-15 of ${total + 5}`)
  await expect.poll(async () => (await statsPage.rowTexts()).slice(1), 'the rows moved by the matches added').toEqual(left.rows.slice(0, 4))
  await expect(statsPage.markedRows()).toHaveCount(0)
})

test('matches gone meanwhile: the last page there is, with nothing marked', async ({ page, request, statsPage, replayPage }) => {
  const matches = await open(page, request, statsPage)
  // Filtered: the library knows only how many matches there are, not how many the filter leaves
  await statsPage.showFilters()
  await statsPage.table().getByPlaceholder('Filter by Map').fill('de_')
  await statsPage.filterMode('Map', /Starts With/)
  await expect(statsPage.rows().filter({ hasText: 'cs_' })).toHaveCount(0)
  await statsPage.nextPage()
  await statsPage.nextPage()
  await expect(statsPage.range()).toHaveText(/^11-/)
  await watch(watchRow(statsPage, page, 0), replayPage)
  // Ten of these on a map with "de_": two pages, where the matches are still enough for three
  matches.keepNewest(11)
  await page.reload()
  await replayPage.ready()

  await page.getByTestId('replay-back').click()

  await expect(statsPage.range()).toHaveText(/^6-10 /)
  await expect(statsPage.rows().getByTestId('watch-replay')).toHaveCount(5)
  await expect(statsPage.markedRows()).toHaveCount(0)
})

test('the matches numbered again by a deploy meanwhile: the game marked and in its place', async ({ page, request, statsPage, replayPage }) => {
  const matches = await open(page, request, statsPage)
  await statsPage.nextPage()
  const row = watchRow(statsPage, page, 1)
  const left = await leaving(statsPage, row)
  const number = await statsPage.matchIdOf(row)
  await watch(row, replayPage)
  matches.renumber()
  await page.reload()
  await replayPage.ready()

  await page.getByTestId('replay-back').click()

  await expectAsLeft(statsPage, left)
  expect(await statsPage.matchIdOf(statsPage.markedRows()), "the match's number").not.toBe(number)
})

for (const { what, use } of [
  { what: 'a key', use: (button: Locator) => button.press('Enter') },
  // As a screen reader makes it: no pointer and no key
  { what: 'a click alone', use: (button: Locator) => button.dispatchEvent('click') },
]) {
  test(`after coming back, Refresh by ${what} stays on the page shown when the game moved to the next one`, async ({ page, request, statsPage, replayPage }) => {
    const matches = await open(page, request, statsPage)
    await statsPage.nextPage()
    const row = watchRow(statsPage, page, 1)
    const left = await leaving(statsPage, row)
    await watch(row, replayPage)
    await page.getByTestId('replay-back').click()
    await expectAsLeft(statsPage, left)
    const total = Number(left.range.split(' ').pop())
    for (let i = 0; i < 5; i++) matches.add()

    await use(statsPage.refreshButton())

    await expect(statsPage.range()).toHaveText(`6-10 of ${total + 5}`)
    await expect(statsPage.markedRows()).toHaveCount(0)
  })
}

test('after coming back, a filter, its mode and a grouping open on their first page', async ({ page, request, statsPage, replayPage }) => {
  await open(page, request, statsPage)
  await statsPage.nextPage()
  await watch(watchRow(statsPage, page, 1), replayPage)
  await page.getByTestId('replay-back').click()
  await expect(statsPage.range()).toHaveText(/^6-10 /)

  await statsPage.showFilters()
  await statsPage.table().getByPlaceholder('Filter by Map').fill('de_')
  await expect(statsPage.range()).toHaveText(/^1-5 /)
  await expect(statsPage.rows()).toHaveCount(5)
  await statsPage.nextPage()
  await expect(statsPage.range()).toHaveText(/^6-10 /)
  await statsPage.filterMode('Map', /Starts With/)
  await expect(statsPage.range()).toHaveText(/^1-5 /)
  await statsPage.nextPage()
  await expect(statsPage.range()).toHaveText(/^6-10 /)
  await statsPage.columnAction('Map', /^Group by Map/)

  await expect(statsPage.range()).toHaveText(/^1-5 /)
  await expect(statsPage.rows()).toHaveCount(5)
})

test('after coming back, a range changed on a later page opens on its first page', async ({ page, request, statsPage, replayPage }) => {
  // The library changes a range in place: the value before the change is then the one after it
  await open(page, request, statsPage)
  const [min, max] = ['Min', 'Max'].map((name) => statsPage.table().getByPlaceholder(name, { exact: true }))
  await statsPage.showFilters()
  await statsPage.filterMode('CT Wins', /Between$/)
  // The table takes the range a moment after it is typed, the end typed first before the other: a match it leaves out
  // has to be on the first page to tell (the count under the table is of every match, filtered or not)
  const leftOut = statsPage.rows().filter({ hasText: 'de_train' })
  await expect(leftOut, 'on the first page without a range').toHaveCount(1)
  await max.fill('12')
  await min.fill('2')
  await expect(leftOut, 'its CTs won 1 round').toHaveCount(0)
  await statsPage.nextPage()
  await watch(watchRow(statsPage, page, 1), replayPage)
  await page.getByTestId('replay-back').click()
  await expect(statsPage.range()).toHaveText(/^6-10 /)
  await expect(statsPage.markedRows()).toHaveCount(1)

  // More than five matches are left, enough for the second page
  await max.fill('9')

  await expect(statsPage.range()).toHaveText(/^1-5 /)
  await expect(statsPage.rows().filter({ hasText: 'de_dust2' }), 'its CTs won 9 rounds').toHaveCount(0)
  await expect(statsPage.rows()).toHaveCount(5)
})

test('after coming back, a search and a sort open on their first page', async ({ page, request, statsPage, replayPage }) => {
  await open(page, request, statsPage)
  await statsPage.nextPage()
  await watch(watchRow(statsPage, page, 1), replayPage)
  await page.getByTestId('replay-back').click()
  await expect(statsPage.range()).toHaveText(/^6-10 /)

  await statsPage.sortBy('Map')
  await expect(statsPage.range()).toHaveText(/^1-5 /)
  await statsPage.nextPage()
  await expect(statsPage.range()).toHaveText(/^6-10 /)
  await statsPage.search('de_')

  await expect(statsPage.range()).toHaveText(/^1-5 /)
  await expect(statsPage.rows()).toHaveCount(5)
})

for (const { what, before, use } of [
  // The table's library stops this click before it reaches the page
  { what: 'a sort by a click alone', before: '', use: (statsPage: StatsPage) => statsPage.header('Map').getByRole('button', { name: 'Unsorted' }).dispatchEvent('click') },
  // Its field was left open: no click to open it
  { what: 'a search whose text comes with no key and no click', before: 'de_', use: (statsPage: StatsPage) => statsPage.searchField().fill('de') },
]) {
  test(`after coming back, ${what} opens on its first page`, async ({ page, request, statsPage, replayPage }) => {
    await open(page, request, statsPage)
    await statsPage.nextPage()
    await expect(statsPage.range()).toHaveText(/^6-10 /)
    if (before) {
      await statsPage.search(before)
      await expect(statsPage.range()).toHaveText(/^1-5 /)
      await statsPage.nextPage()
    }
    // On a later page of the sort by map (more than five matches are on the maps before de_i) and of the new search
    // too: held, it would keep the table there
    const row = watchRow(statsPage, page, 3)
    await expect(row).toContainText(/de_[i-z]/)
    const left = await leaving(statsPage, row)
    await watch(row, replayPage)
    await page.getByTestId('replay-back').click()
    await expectAsLeft(statsPage, left)

    await use(statsPage)

    await expect(statsPage.range()).toHaveText(/^1-5 /)
    await expect(statsPage.markedRows()).toHaveCount(0)
  })
}

test('a phone turned sideways while away: the row on the screen, and in its place once the phone is upright again', async ({ page, request, statsPage, replayPage }) => {
  await page.setViewportSize(UPRIGHT)
  await open(page, request, statsPage)
  await statsPage.nextPage()
  const row = watchRow(statsPage, page, 2)
  await row.evaluate((element) => element.scrollIntoView({ block: 'end' }))
  await statsPage.settled()
  const top = (await row.boundingBox())?.y ?? -1000
  expect(top, 'a place a phone held sideways does not have').toBeGreaterThan(SIDEWAYS.height)
  await watch(row, replayPage)
  await page.setViewportSize(SIDEWAYS)

  await page.getByTestId('replay-back').click()

  const marked = statsPage.markedRows()
  await expect(marked).toHaveCount(1)
  await expect(statsPage.leaderboard()).toBeVisible()
  // Whole from top to bottom: the table is wider than the phone
  await expect.poll(async () => { const box = await marked.boundingBox(); return !!box && box.y >= 0 && box.y + box.height <= SIDEWAYS.height + 0.5 }, 'the row on the screen held sideways').toBe(true)
  await page.setViewportSize(UPRIGHT)
  await expect.poll(async () => Math.abs(((await marked.boundingBox())?.y ?? -1000) - top), `pixels the row moved from ${top}`).toBeLessThanOrEqual(SAME_PLACE)
})

test('a phone turned upright while away: each table keeps as few columns pinned as a new visit', async ({ page, request, statsPage, replayPage }) => {
  // Three pinned columns leave a phone held upright no room to scroll the others
  const pinned = () => statsPage.leaderboard().locator('thead tr').first().locator('th').evaluateAll((cells) => cells.filter((cell) => { const { position, left } = getComputedStyle(cell); return position === 'sticky' && left !== 'auto' }).length)
  await page.setViewportSize(SIDEWAYS)
  await open(page, request, statsPage)
  await expect.poll(pinned, 'columns pinned held sideways').toBe(3)
  await watch(watchRow(statsPage, page, 1), replayPage)
  await page.setViewportSize(UPRIGHT)

  await page.getByTestId('replay-back').click()

  await expect(statsPage.markedRows()).toHaveCount(1)
  await expect(statsPage.leaderboard()).toBeVisible()
  await expect.poll(pinned, 'columns pinned upright').toBe(1)
})

test('a new visit starts fresh: the Stats tab, a link opened in a new tab', async ({ page, request, statsPage, replayPage }) => {
  await open(page, request, statsPage)
  await statsPage.nextPage()
  await watch(watchRow(statsPage, page, 1), replayPage)
  await page.getByTestId('replay-back').click()
  await expect(statsPage.markedRows()).toHaveCount(1)

  await page.getByRole('tab', { name: 'Teams' }).click()
  await page.getByRole('tab', { name: 'Stats' }).click()
  await expect(statsPage.range()).toHaveText(/^1-10 /)
  await expect(statsPage.markedRows()).toHaveCount(0)

  // A link opened in a new tab is no way out: nothing is kept of the page it is on
  await statsPage.nextPage()
  await expect(statsPage.range()).toHaveText(/^11-/)
  const opened = page.context().waitForEvent('page')
  await statsPage.rows().first().locator('a[href*="/stats/match/"]').first().click({ modifiers: ['ControlOrMeta'] })
  await (await opened).close()
  await page.reload()
  await expect(statsPage.range()).toHaveText(/^1-10 /)
  await expect(statsPage.markedRows()).toHaveCount(0)

  // Another page of matches, reached without loading the app again: a table of its own
  await statsPage.nextPage()
  await watch(watchRow(statsPage, page, 1), replayPage)
  await page.getByTestId('replay-back').click()
  await expect(statsPage.markedRows()).toHaveCount(1)
  await jump(page, `${settings().ui}/stats/match`)
  await awayFromStats(page)
  await expect(statsPage.range()).toHaveText(/^1-10 /)
  await expect(statsPage.markedRows()).toHaveCount(0)
  await page.goBack()
  await expect(statsPage.markedRows()).toHaveCount(1)

  const other = await page.context().newPage()
  await other.goto(page.url())
  await expect(other.locator('a[href*="/stats/match/"]').first()).toBeVisible()
  await expect(other.locator('tbody tr[aria-current]')).toHaveCount(0)
  expect(await other.evaluate(() => window.scrollY)).toBe(0)
  await other.close()
})

test("a sort on a table that is not kept (a match's weapons) goes to its first page too", async ({ page, request, statsPage }) => {
  const match = (await viewData<IMatchStats>(request, 'MATCH_STATS')).find((m) => m.match_filename.endsWith(`/${DEMOS.mirageExplosion.file}`))
  await page.goto(`${settings().ui}/stats/match/${match?.match_id}/weapons`)
  const table = statsPage.killMatrix()
  await expect(table.locator('a[href*="/stats/player/"]').first()).toBeVisible()
  await statsPage.setRowsPerPage(5, table)
  await statsPage.nextPage(table)
  await expect(statsPage.range(table)).toHaveText(/^6-10 /)

  await statsPage.sortBy('HITS', table)

  await expect(statsPage.range(table)).toHaveText(/^1-5 /)
  await expect(statsPage.header('HITS', table).getByLabel(/^Sorted by HITS/).first()).toBeVisible()
})

test('the tables that are not kept start with their own rows per page and groups', async ({ page, request, statsPage }) => {
  const match = (await viewData<IMatchStats>(request, 'MATCH_STATS')).find((m) => m.match_filename.endsWith(`/${DEMOS.mirageExplosion.file}`))
  const player = (await viewData<{ steamid: string }>(request, 'PLAYER_MATCH_STATS_EXTENDED', { match_id: String(match?.match_id) }))[0]
  for (const { address, isGrouped } of [
    { address: `match/${match?.match_id}/weapons`, isGrouped: true },
    { address: `player/${player.steamid}/weapons`, isGrouped: false },
    { address: `map/${DEMOS.mirageExplosion.map}`, isGrouped: false },
  ]) {
    await page.goto(`${settings().ui}/stats/${address}`)
    const table = statsPage.killMatrix()
    await expect(table.locator('tbody a, tbody img').first(), `${address}, drawn`).toBeVisible()
    await expect(statsPage.rowsPerPage(table), address).toHaveText('20')
    await expect(table.getByText(/^Grouped by/), address).toHaveCount(isGrouped ? 1 : 0)
  }
})

test("the matches' own page keeps its table too", async ({ page, request, statsPage, replayPage }) => {
  await Matches.serve(page, request)
  await page.goto(`${settings().ui}/stats/match`)
  await expect(statsPage.rows().getByTestId('watch-replay').first()).toBeVisible()
  await statsPage.setRowsPerPage(5)
  await statsPage.nextPage()
  const row = watchRow(statsPage, page, 2)
  const left = await leaving(statsPage, row)
  await watch(row, replayPage)

  await page.getByTestId('replay-back').click()

  await expect(page).toHaveURL(`${settings().ui}/stats/match`)
  await expectAsLeft(statsPage, left)
})
