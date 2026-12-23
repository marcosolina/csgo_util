import { expect, type Locator, type Page } from '@playwright/test'
import { settings } from '../lib/settings'

/** The Dem files page, `/demfiles`: one accordion per night, a row per demo with Watch and download. */
export class DemFilesPage {
  readonly page: Page

  constructor(page: Page) {
    this.page = page
  }

  /** Opens the page, with a query string (`?night=2026-12-14`) when given. */
  async goto(query = ''): Promise<void> {
    await this.page.goto(`${settings().ui}/demfiles${query}`)
  }

  /** A night's accordion button, by its date: `aria-expanded` says whether it is open. */
  night(night: string): Locator {
    return this.page.getByRole('button', { name: night, exact: true })
  }

  /** A demo's row, by its file name. */
  row(file: string): Locator {
    return this.page.locator(`[data-testid="dem-file"][data-file="${file}"]`)
  }

  /** A demo's download button: disabled while its download runs. */
  downloadButton(file: string): Locator {
    return this.row(file).locator('.MuiLoadingButton-root')
  }

  /** The rows marked as the replay just watched (`aria-current`). */
  markedRows(): Locator {
    return this.page.locator('[data-testid="dem-file"] [aria-current="true"]')
  }

  /**
   * The rows drawn as selected (the watched one's highlight). Read from the class rather than the colour, which a
   * row under the mouse also gets.
   */
  selectedRows(): Locator {
    return this.page.locator('[data-testid="dem-file"] .MuiListItemButton-root.Mui-selected')
  }

  /** A row's background as drawn: transparent unless it is marked (selected). */
  async rowBackground(file: string): Promise<string> {
    return this.row(file).locator('.MuiListItemButton-root').evaluate((element) => getComputedStyle(element).backgroundColor)
  }

  /** How far the window is scrolled down, in CSS pixels. */
  async scrollY(): Promise<number> {
    return this.page.evaluate(() => window.scrollY)
  }

  /** Opens (or closes) a night's accordion by its date, and waits until no accordion is still moving. */
  async openNight(night: string): Promise<void> {
    const button = this.night(night)
    const wasOpen = (await button.getAttribute('aria-expanded')) === 'true'
    await button.click()
    // First the page's answer to the click, then the end of the movement it starts
    await expect(button).toHaveAttribute('aria-expanded', wasOpen ? 'false' : 'true')
    await this.settled()
  }

  /** Waits until every accordion has finished opening or closing: until then the rows below move. */
  async settled(): Promise<void> {
    await this.page.waitForFunction(() => document.querySelector('.MuiCollapse-root:not(.MuiCollapse-entered):not(.MuiCollapse-hidden)') === null)
  }

  /** The Watch buttons on screen (those of the open nights). */
  visibleWatchButtons(): Locator {
    return this.page.getByTestId('watch-replay').filter({ visible: true })
  }
}
