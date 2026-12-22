import type { Page } from '@playwright/test'
import { test, expect } from '../../../fixtures/test'
import { DEMOS } from '../../../lib/demos'
import { settings } from '../../../lib/settings'
import { viewData, type IMatchStats } from '../../../services/dem-manager/data'

// The tabs of the app, of a match and of a player say the page the address names (IX-092): a click changes both, and
// so do the browser's back and forward. They once kept the open tab beside the address: back changed the address and
// left the page.

/** Clicks each tab, then goes all the way back and forward again: every time the address, the tab and its page. */
async function throughAndBack(page: Page, tabs: { tab: string; path: string; shows: string }[]): Promise<void> {
  const list = page.getByRole('tablist').last()
  const expectOpen = async ({ tab, path, shows }: { tab: string; path: string; shows: string }): Promise<void> => {
    await expect(page, `the address of ${tab}`).toHaveURL(`${settings().ui}${path}`)
    await expect(list.getByRole('tab', { selected: true })).toHaveText(tab)
    await expect(page.locator(shows).first(), `the page of ${tab}`).toBeVisible()
    for (const other of tabs.filter((one) => one.shows !== shows)) await expect(page.locator(other.shows), `${other.tab}'s page while on ${tab}`).toHaveCount(0)
  }
  await expectOpen(tabs[0])
  for (const next of tabs.slice(1)) {
    await list.getByRole('tab', { name: next.tab, exact: true }).click()
    await expectOpen(next)
  }
  for (const before of tabs.slice(0, -1).reverse()) {
    await page.goBack()
    await expectOpen(before)
  }
  await page.goForward()
  await expectOpen(tabs[1])
}

test("the app's tabs follow the browser's back and forward", async ({ page }) => {
  await page.goto(`${settings().ui}/demfiles`)
  await throughAndBack(page, [
    { tab: 'Dem Files', path: '/demfiles', shows: '[id^="night-"][id$="-header"]' },
    { tab: 'Teams', path: '/teams', shows: 'text="Matches to consider"' },
    { tab: 'Stats', path: '/stats', shows: 'nav[aria-label="breadcrumb"]' },
    { tab: 'Join us', path: '/joinus', shows: '[data-testid="join-steps"]' },
  ])
})

test('the site opened without a tab is on the Dem files, and comes back to them', async ({ page }) => {
  await page.goto(`${settings().ui}/`)
  const selected = page.getByRole('tab', { selected: true })
  await expect(selected).toHaveText('Dem Files')
  await page.getByRole('tab', { name: 'Join us' }).click()
  await expect(selected).toHaveText('Join us')

  await page.goBack()

  await expect(selected).toHaveText('Dem Files')
  await expect(page.locator('[id^="night-"][id$="-header"]').first()).toBeVisible()
})

test("a match's and a player's tabs follow the browser's back and forward", async ({ page, request, statsPage }) => {
  const match = (await viewData<IMatchStats>(request, 'MATCH_STATS')).find((m) => m.match_filename.endsWith(`/${DEMOS.quickInferno.file}`))
  const id = match?.match_id
  await page.goto(`${settings().ui}/stats/match/${id}`)
  const list = page.getByRole('tablist').last()
  const selected = list.getByRole('tab', { selected: true })
  await expect(selected).toHaveText('Scoreboard')
  await list.getByRole('tab', { name: 'Rounds' }).click()
  await expect(statsPage.roundButtons().first()).toBeVisible()
  await expect(page).toHaveURL(`${settings().ui}/stats/match/${id}/rounds`)
  await list.getByRole('tab', { name: 'Weapons' }).click()
  await expect(selected).toHaveText('Weapons')
  await expect(statsPage.roundButtons()).toHaveCount(0)
  await page.goBack()
  await expect(selected).toHaveText('Rounds')
  await expect(statsPage.roundButtons().first()).toBeVisible()
  await page.goBack()
  await expect(selected).toHaveText('Scoreboard')
  await expect(statsPage.roundButtons()).toHaveCount(0)
  await page.goForward()
  await expect(statsPage.roundButtons().first()).toBeVisible()

  const player = (await viewData<{ steamid: string }>(request, 'PLAYER_MATCH_STATS_EXTENDED', { match_id: String(id) }))[0]
  await page.goto(`${settings().ui}/stats/player/${player.steamid}`)
  await expect(selected).toHaveText('Overall')
  await list.getByRole('tab', { name: 'Maps' }).click()
  await expect(page).toHaveURL(`${settings().ui}/stats/player/${player.steamid}/maps`)
  await expect(selected).toHaveText('Maps')
  await page.goBack()
  await expect(selected).toHaveText('Overall')
})
