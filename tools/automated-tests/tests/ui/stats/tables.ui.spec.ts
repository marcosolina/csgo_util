import { test, expect } from '../../../fixtures/test'

// The Stats page's tables (the leaderboard, the recent matches, the kill matrix) each open a column's menu
// ("Column Actions": sort, hide, group, pin) and the page stays: a table given no column visibility once
// turned the whole page blank as the menu opened (found by iteration 8's evaluator, older than it). A page
// error fails the test by itself (the guarded page).

test("each table's column menu opens, and the page stays", async ({ page, statsPage }) => {
  await statsPage.gotoRecentMatches()
  await expect(statsPage.rows().getByTestId('watch-replay').first(), 'the recent matches, drawn').toBeVisible()
  const tables = page.locator('.MuiTableContainer-root').filter({ has: page.getByRole('button', { name: 'Column Actions' }) })
  const count = await tables.count()
  expect(count, 'tables with a column menu').toBeGreaterThanOrEqual(3)

  for (let i = 0; i < count; i++) {
    await tables.nth(i).getByRole('button', { name: 'Column Actions' }).first().click()
    await expect(page.getByRole('menu'), `table ${i + 1}'s column menu`).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('menu')).toHaveCount(0)
    await expect(statsPage.rows().first(), `the page still drawn after table ${i + 1}'s menu`).toBeVisible()
  }
})
