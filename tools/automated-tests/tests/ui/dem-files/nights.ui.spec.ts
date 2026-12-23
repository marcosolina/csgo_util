import { test, expect } from '../../../fixtures/test'
import { DEMOS } from '../../../lib/demos'

// Opening and closing a night (IX-104): the page holds the rows of the open night only. The live list has some
// 300 nights and 1,500 demos: with every row on the page, each tap drew them all again and stopped a phone.
test('only the open night holds its rows, and a closed one lets them go', async ({ page, demFilesPage }) => {
  const rows = page.getByTestId('dem-file')
  await demFilesPage.goto()
  await expect(demFilesPage.night(DEMOS.nuke.night)).toBeVisible()
  await expect(rows, 'no night open').toHaveCount(0)

  await demFilesPage.openNight(DEMOS.nuke.night)
  await expect(demFilesPage.row(DEMOS.nuke.file)).toBeVisible()
  await expect(demFilesPage.row(DEMOS.dust2.file)).toBeVisible()

  // Another night: its rows instead of the first one's
  await demFilesPage.openNight(DEMOS.longInferno.night)
  await expect(demFilesPage.row(DEMOS.longInferno.file)).toBeVisible()
  await expect(demFilesPage.row(DEMOS.nuke.file)).toHaveCount(0)
  await expect(demFilesPage.night(DEMOS.nuke.night)).toHaveAttribute('aria-expanded', 'false')

  await demFilesPage.openNight(DEMOS.longInferno.night)
  await expect(rows, 'closed again').toHaveCount(0)
  await expect(page).not.toHaveURL(/night=/)
})

test('taps in a hurry leave the last night open, alone', async ({ page, demFilesPage }) => {
  await demFilesPage.goto()
  await demFilesPage.openNight(DEMOS.nuke.night)
  // All in one go, each before the one before has had its rows or has slid shut; the first night ends it, opened again
  const taps = [DEMOS.longInferno.night, DEMOS.dogtown.night, DEMOS.nuke.night]
  for (const [index, night] of taps.entries()) {
    await demFilesPage.night(night).dispatchEvent('click')
    if (index === 1) await expect(demFilesPage.night(night)).toHaveAttribute('aria-expanded', 'true')
  }
  await expect(page).toHaveURL((url) => url.searchParams.get('night') === DEMOS.nuke.night)
  await expect(page.locator('.MuiAccordionSummary-root[aria-expanded="true"]')).toHaveText([DEMOS.nuke.night])
  await demFilesPage.settled()
  await expect(demFilesPage.row(DEMOS.nuke.file)).toBeVisible()
  await expect(demFilesPage.row(DEMOS.longInferno.file)).toHaveCount(0)
  await expect(demFilesPage.row(DEMOS.dogtown.file)).toHaveCount(0)
})

test('a tap leaves the nights it does not open or close as they are', async ({ page, demFilesPage }) => {
  await demFilesPage.goto()
  await demFilesPage.openNight(DEMOS.nuke.night)
  // React keeps what it drew each element from beside it: the same object after the tap means it was not drawn again
  const drawnFrom = (night: string) =>
    demFilesPage.night(night).evaluateHandle((button) => {
      const key = Object.keys(button).find((name) => name.startsWith('__reactProps$'))
      return (button as unknown as Record<string, unknown>)[key!]
    })
  const before = await drawnFrom(DEMOS.dogtown.night)
  await demFilesPage.openNight(DEMOS.longInferno.night)
  const after = await drawnFrom(DEMOS.dogtown.night)
  expect(await page.evaluate(([a, b]) => a !== undefined && a === b, [before, after] as const), 'a night not touched was drawn again').toBe(true)
})

test('a download goes on turning its button when its night is closed and opened again', async ({ page, demFilesPage }) => {
  let answer = () => {}
  const held = new Promise<void>((resolve) => (answer = resolve))
  await page.route(`**/demmanager/files/${DEMOS.nuke.file}`, async (route) => {
    await held
    await route.fulfill({ status: 200, contentType: 'application/octet-stream', body: 'a demo' })
  })
  await demFilesPage.goto()
  await demFilesPage.openNight(DEMOS.nuke.night)
  const button = demFilesPage.downloadButton(DEMOS.nuke.file)
  const other = demFilesPage.downloadButton(DEMOS.dust2.file)
  await button.click()
  await expect(button, 'turning, so not to be pressed twice').toBeDisabled()

  // Closed by another night, and opened again: the rows are new ones
  await demFilesPage.openNight(DEMOS.longInferno.night)
  await expect(demFilesPage.row(DEMOS.nuke.file)).toHaveCount(0)
  await demFilesPage.openNight(DEMOS.nuke.night)
  await expect(button, 'the download is still running').toBeDisabled()
  await expect(other).toBeEnabled()

  const saved = page.waitForEvent('download')
  answer()
  expect((await saved).suggestedFilename()).toBe(DEMOS.nuke.file)
  await expect(button).toBeEnabled()
})
