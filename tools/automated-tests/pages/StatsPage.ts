import { expect, type Locator, type Page } from '@playwright/test'
import { settings } from '../lib/settings'

/**
 * The Stats pages the replay is reached from: the recent matches (`/stats`, a table of 10 a page,
 * newest first) and a match's rounds (`/stats/match/<id>/rounds`, a row per round).
 */
export class StatsPage {
  readonly page: Page

  constructor(page: Page) {
    this.page = page
  }

  /** The recent matches, at `/stats`. */
  async gotoRecentMatches(): Promise<void> {
    await this.page.goto(`${settings().ui}/stats`)
  }

  /** A match's rounds. */
  async gotoRounds(matchId: number): Promise<void> {
    await this.page.goto(`${settings().ui}/stats/match/${matchId}/rounds`)
  }

  /**
   * The table of matches (the recent matches; `/stats` also has the leaderboard and the kill matrix), or
   * the page's only table (a match's rounds).
   */
  table(): Locator {
    return this.page.locator('.MuiPaper-root').filter({ has: this.page.locator('tbody') }).filter({ hasNot: this.page.locator('a[href*="/stats/player/"]') }).first()
  }

  /** The leaderboard of `/stats`: the table whose rows link to players. */
  leaderboard(): Locator {
    return this.page.locator('.MuiPaper-root').filter({ has: this.page.locator('tbody a[href*="/stats/player/"]') }).first()
  }

  /** The kill matrix of `/stats`: the page's last table. */
  killMatrix(): Locator {
    return this.page.locator('.MuiPaper-root').filter({ has: this.page.locator('tbody') }).last()
  }

  /** The table's body rows. */
  rows(): Locator {
    return this.table().locator('tbody tr')
  }

  /** A recent match's row, by the link of its date to its page. */
  matchRow(matchId: number): Locator {
    return this.rows().filter({ has: this.page.locator(`a[href$="/stats/match/${matchId}"]`) })
  }

  /** The match id a recent match's row links to. */
  async matchIdOf(row: Locator): Promise<number> {
    const href = await row.locator('a[href*="/stats/match/"]').first().getAttribute('href')
    const id = Number(href?.split('/').pop())
    if (!Number.isInteger(id)) throw new Error(`no match link in the row: ${href}`)
    return id
  }

  /** The round buttons of a match's rounds page, in the table's order. */
  roundButtons(): Locator {
    return this.page.getByTestId('watch-round')
  }

  /**
   * A round's row: its last cell holds the round's number (and, on a CS2 match, the round's Watch button), so a
   * CSGO match's rounds are found the same way.
   */
  roundRow(round: number): Locator {
    return this.rows().filter({ has: this.page.locator('td:last-child').getByText(String(round), { exact: true }) })
  }

  /** Every round's row (its last cell a number), not the detail panels between them. */
  roundRows(): Locator {
    return this.rows().filter({ has: this.page.locator('td:last-child', { hasText: /^\s*\d+\s*$/ }) })
  }

  /** Opens a round's detail panel (its kills and events), by the round's number. */
  async expandRound(round: number): Promise<void> {
    await this.roundRow(round).getByRole('button', { name: 'Expand' }).click()
  }

  /** A round's detail panel, once opened: the table's row just after the round's own. */
  roundPanel(round: number): Locator {
    return this.roundRow(round).locator('xpath=following-sibling::tr[1]')
  }

  /** Waits two frames, for the page to draw what has just answered. */
  async settled(): Promise<void> {
    await this.page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  }

  /** The recent matches' Refresh, in the table's toolbar: asks for the matches and their demos again. */
  async refresh(): Promise<void> {
    await this.refreshButton().click()
  }

  refreshButton(): Locator {
    return this.table().getByRole('button', { name: 'Refresh data', exact: true })
  }

  /**
   * Scrolls the page until only `shown` pixels of a row are inside the window: its first ones at the lower edge, its
   * last ones at the upper edge. What is then clicked in the row must be clicked in those pixels: a click outside them
   * scrolls the page.
   */
  async cutAtTheEdge(row: Locator, edge: 'lower' | 'upper', shown: number): Promise<void> {
    const inside = () => row.evaluate((element, at) => {
      const { top, bottom } = element.getBoundingClientRect()
      return at === 'lower' ? window.innerHeight - top : bottom
    }, edge)
    const now = await inside()
    await this.page.evaluate((by) => window.scrollBy(0, by), edge === 'lower' ? shown - now : now - shown)
    await this.settled()
    expect(await inside(), 'pixels of the row inside the window').toBeCloseTo(shown, 0)
  }

  /** The table's next page. */
  async nextPage(table = this.table()): Promise<void> {
    await table.getByRole('button', { name: 'Go to next page' }).click()
  }

  /** The rows shown and how many there are, as the table says it: `11-15 of 15`. */
  range(table = this.table()): Locator {
    return table.getByText(/^\d+-\d+ of \d+$/)
  }

  /** The table's choice of rows per page, reading the one in use. */
  rowsPerPage(table = this.table()): Locator {
    return table.getByRole('button', { name: /^Rows per page/ })
  }

  /** Chooses how many rows a page of the table has. */
  async setRowsPerPage(rows: number, table = this.table()): Promise<void> {
    await this.rowsPerPage(table).click()
    await this.page.getByRole('option', { name: String(rows), exact: true }).click()
    await expect(this.page.getByRole('listbox')).toHaveCount(0)
  }

  /** A column's header cell, by its title. */
  header(title: string, table = this.table()): Locator {
    return table.getByRole('columnheader').filter({ has: this.page.getByText(title, { exact: true }) }).first()
  }

  /** Sorts by a column, as a click on its title does. */
  async sortBy(title: string, table = this.table()): Promise<void> {
    await this.header(title, table).getByText(title, { exact: true }).click()
  }

  /** Adds a column to the sort, as a click on its title with Shift held does. */
  async alsoSortBy(title: string, table = this.table()): Promise<void> {
    await this.header(title, table).getByText(title, { exact: true }).click({ modifiers: ['Shift'] })
  }

  /** Chooses how a column's filter compares, from the menu beside its field; the filters are shown. */
  async filterMode(title: string, mode: RegExp, table = this.table()): Promise<void> {
    await this.header(title, table).getByRole('button', { name: 'Change filter mode' }).click()
    await this.page.getByRole('menuitem', { name: mode }).click()
    await expect(this.page.getByRole('menu')).toHaveCount(0)
  }

  /** Shows the columns' filters. */
  async showFilters(table = this.table()): Promise<void> {
    await table.getByRole('button', { name: 'Show/Hide filters' }).first().click()
  }

  /** Chooses an entry of a column's menu. */
  async columnAction(title: string, action: string | RegExp, table = this.table()): Promise<void> {
    await this.header(title, table).getByRole('button', { name: 'Column Actions' }).click()
    await this.page.getByRole('menuitem', { name: action }).click()
    await expect(this.page.getByRole('menu')).toHaveCount(0)
  }

  /** Types in the table's search, opening it when it is closed. */
  async search(text: string): Promise<void> {
    const field = this.searchField()
    if (!(await field.isVisible())) await this.table().getByRole('button', { name: 'Show/Hide search' }).first().click()
    await field.fill(text)
  }

  searchField(): Locator {
    return this.table().getByPlaceholder('Search', { exact: true })
  }

  /** The rows marked as the one the page was left from, in any table. */
  markedRows(): Locator {
    return this.page.locator('tbody tr[aria-current="true"]')
  }

  /** What each column's header reads, left to right: its title and, with the filters shown, its filter's mode. */
  async headerTexts(table = this.table()): Promise<string[]> {
    return (await table.getByRole('columnheader').allInnerTexts()).map((text) => text.replace(/\s+/g, ' ').trim())
  }

  /** What each row of a table reads, top to bottom. */
  async rowTexts(table = this.table()): Promise<string[]> {
    return (await table.locator('tbody tr').allInnerTexts()).map((text) => text.replace(/\s+/g, ' ').trim())
  }
}
