import type { Locator, Page } from '@playwright/test'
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
    await this.table().getByRole('button', { name: 'Refresh data', exact: true }).click()
  }

  /** The table's next page. */
  async nextPage(): Promise<void> {
    await this.table().getByRole('button', { name: 'Go to next page' }).click()
  }
}
