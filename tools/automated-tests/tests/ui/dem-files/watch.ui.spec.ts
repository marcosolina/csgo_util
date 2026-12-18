import { readFile } from 'node:fs/promises'
import { test, expect } from '../../../fixtures/test'
import { DEMOS } from '../../../lib/demos'
import { readDemo } from '../../../lib/scratchDemos'
import { settings } from '../../../lib/settings'
import { listDemFiles } from '../../../services/dem-manager/files'

// The Dem files page's way into a replay: a Watch button on each CS2 demo, none on a CSGO one; and its
// download button, which gives the demo byte for byte.

test('a CS2 night shows Watch on each of its demos', async ({ request, demFilesPage }) => {
  const night = DEMOS.quickInferno.night
  // Tried again as a whole for a few seconds: dem-manager's list, which the page shows too, comes out
  // short while another test's file with no demo header is in the demo folder (lib/scratchDemos.ts).
  await expect(async () => {
    const files = new Map(Object.entries(await listDemFiles(request))).get(night) ?? []
    expect(files.length, `demos of ${night}`).toBeGreaterThan(0)
    await demFilesPage.goto()
    await demFilesPage.openNight(night)
    await expect(demFilesPage.visibleWatchButtons(), `Watch buttons of ${night}`).toHaveCount(files.length, { timeout: 5_000 })
  }).toPass({ timeout: 30_000 })
})

test('a CSGO night shows no Watch', async ({ page, demFilesPage }) => {
  await demFilesPage.goto()
  await demFilesPage.openNight(DEMOS.csgoMirage.night)
  await expect(page.getByText(DEMOS.csgoMirage.map, { exact: true }).filter({ visible: true })).toHaveCount(1)
  await expect(demFilesPage.visibleWatchButtons()).toHaveCount(0)
})

test('Watch opens the replay at its address; a reload keeps it; the back button returns', async ({ page, demFilesPage, replayPage }) => {
  const demo = DEMOS.quickInferno
  await demFilesPage.goto()
  await demFilesPage.openNight(demo.night)
  await demFilesPage.visibleWatchButtons().first().click()

  await expect(page).toHaveURL(/\/replay\/auto-20261207-/)
  const first = await replayPage.ready()
  await page.reload()
  const again = await replayPage.ready()
  expect(again.file).toBe(first.file)

  await page.locator('header').getByRole('button').first().click()
  // Back to the page as it was left, its night in the address (IX-047; the whole check in back.ui.spec.ts)
  await expect(page).toHaveURL(`${settings().ui}/demfiles?night=${demo.night}`)
})

test('the download button gives the demo byte for byte', async ({ page, demFilesPage }) => {
  test.setTimeout(90_000)
  const demo = DEMOS.quickInferno
  await demFilesPage.goto()
  await demFilesPage.openNight(demo.night)
  // The row of the demo, by its map (the night has one Inferno); the download is its last button.
  const row = page.getByRole('listitem').filter({ hasText: demo.map, visible: true })
  await expect(row).toHaveCount(1)
  const download = page.waitForEvent('download')
  await row.getByRole('button').last().click()
  const file = await download
  expect(file.suggestedFilename(), 'the name it is saved under').toBe(demo.file)
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- the file Playwright saved the download to
  const bytes = await readFile(await file.path())
  expect(bytes.equals(await readDemo(demo)), `the download, ${bytes.length} bytes, against the demo`).toBe(true)
})
