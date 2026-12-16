import { test as base, expect } from '@playwright/test'
import { guardedPage } from './browser/page'
import { demFileFixtures, type IDemFileFixtures } from './demFiles'
import { eventFixtures, type IEventFixtures } from './events'
import type { ITestOptions } from './interfaces'
import { pageObjectFixtures, type IPageObjects } from './pages'

// The suite's extended `test`. Specs import `{ test, expect }` from here, never from
// '@playwright/test', so every browser test gets the guarded page (GET only, no unexpected console
// error) and the page objects. Fixtures are written by concern in the files beside this one and
// gathered here; Playwright orders their setup and teardown by their dependencies.
export const test = base.extend<ITestOptions & IPageObjects & IDemFileFixtures & IEventFixtures>({
  allowedProblems: [null, { option: true }],
  allowWrites: [false, { option: true }],
  page: guardedPage,
  ...pageObjectFixtures,
  ...demFileFixtures,
  ...eventFixtures,
})

export { expect }
