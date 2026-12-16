import type { Locator, Page } from '@playwright/test'
import { settings } from '../lib/settings'

/** The Dem files page, `/demfiles`: one accordion per night, a row per demo with Watch and download. */
export class DemFilesPage {
  readonly page: Page

  constructor(page: Page) {
    this.page = page
  }

  async goto(): Promise<void> {
    await this.page.goto(`${settings().ui}/demfiles`)
  }

  /** Opens a night's accordion by its date. */
  async openNight(night: string): Promise<void> {
    await this.page.getByRole('button', { name: night, exact: true }).click()
  }

  /** The Watch buttons on screen (those of the open nights). */
  visibleWatchButtons(): Locator {
    return this.page.getByTestId('watch-replay').filter({ visible: true })
  }
}
