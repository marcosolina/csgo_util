import { expect, type Page, type TestInfo } from '@playwright/test'
import type { ITestOptions } from '../interfaces'

/**
 * The browser side of every UI test, replacing Playwright's own `page` (see fixtures/test.ts):
 * - requests other than GET and HEAD are aborted unless `allowWrites` is set;
 * - console errors, page errors and answers of 400 or more are collected: once the test's last step
 *   has passed, the page gets a moment to finish what it still does (its requests, then half a second
 *   more), and any problem `allowedProblems` does not expect fails the test. What was collected is
 *   attached to the report whatever the outcome, so a test that failed for another reason (a download
 *   that never came) still shows the 500 behind it.
 * API tests never ask for `page`, so they open no browser.
 */
/** How long a page may still be loading after the test's last step, and the quiet moment after it. */
const LOAD_AFTER_MS = 3_000
const QUIET_AFTER_MS = 500

export async function guardedPage(
  { page, allowWrites, allowedProblems }: { page: Page } & ITestOptions,
  use: (page: Page) => Promise<void>,
  testInfo: TestInfo,
): Promise<void> {
  if (!allowWrites) {
    await page.route('**/*', (route) => {
      const method = route.request().method()
      return method === 'GET' || method === 'HEAD' ? route.fallback() : route.abort('blockedbyclient')
    })
  }
  const problems: string[] = []
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(`console error: ${message.text()}`)
  })
  page.on('pageerror', (error) => problems.push(`page error: ${error.message}`))
  page.on('response', (response) => {
    if (response.status() >= 400) {
      problems.push(`${response.status()} ${response.request().method()} ${response.url()}`)
    }
  })

  await use(page)

  const passed = testInfo.status === testInfo.expectedStatus
  if (passed && !page.isClosed()) {
    await page.waitForLoadState('networkidle', { timeout: LOAD_AFTER_MS }).catch(() => undefined)
    await page.waitForTimeout(QUIET_AFTER_MS).catch(() => undefined)
  }
  if (problems.length > 0) await testInfo.attach('page problems', { body: problems.join('\n'), contentType: 'text/plain' })
  if (!passed) return
  const unexpected = problems.filter((problem) => !allowedProblems?.test(problem))
  expect(unexpected, 'console errors, page errors or answers of 400 or more the test did not expect').toEqual([])
}
