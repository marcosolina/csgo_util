import type { Page } from '@playwright/test'
import { DemFilesPage } from '../pages/DemFilesPage'
import { ReplayPage } from '../pages/ReplayPage'
import { StatsPage } from '../pages/StatsPage'

/** The page objects, one per page of the UI the suite drives. */
export interface IPageObjects {
  replayPage: ReplayPage
  demFilesPage: DemFilesPage
  statsPage: StatsPage
}

export const pageObjectFixtures = {
  replayPage: async ({ page }: { page: Page }, use: (replayPage: ReplayPage) => Promise<void>) => {
    await use(new ReplayPage(page))
  },
  demFilesPage: async ({ page }: { page: Page }, use: (demFilesPage: DemFilesPage) => Promise<void>) => {
    await use(new DemFilesPage(page))
  },
  statsPage: async ({ page }: { page: Page }, use: (statsPage: StatsPage) => Promise<void>) => {
    await use(new StatsPage(page))
  },
}
