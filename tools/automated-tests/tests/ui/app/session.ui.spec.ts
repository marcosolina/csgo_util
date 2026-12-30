import type { Page } from '@playwright/test'
import { test, expect } from '../../../fixtures/test'
import { MEMBER, signIn, STRANGER } from '../../../lib/security'
import { settings } from '../../../lib/settings'

// Signing in with Steam, as a person sees it (IX-133): what is public asks for nothing, the bot's page says what it needs.
const page_ = (path: string) => `${settings().ui}${path}`

/** The bot's own answers, which the local stack has no bot for */
const BOT = {
  config: { configs: [{ config_key: 'AUTOBALANCE', config_value: 'true', config_value_type: 'BOOLEAN' }] },
  'users/mapping': { players: [{ discord_details: { discord_id: '1', discord_name: 'Somebody' }, steam_details: { steam_id: MEMBER, user_name: 'Member' } }] },
  'users/discord': { members: [{ discord_id: '1', discord_name: 'Somebody' }] },
}
const answerForTheBot = async (page: Page) => {
  for (const [path, json] of Object.entries(BOT)) await page.route(`**/ixigo-discord-bot/discordbot/${path}`, (route) => route.fulfill({ json }))
}

/** Of the message and the page's boxes, the message has to be what is seen first: empty boxes said nothing for seconds */
const whatComesFirst = async (page: Page, why: string) => {
  await expect(page.getByTestId('bot-silent').or(page.getByText('Bot config')).first()).toBeVisible({ timeout: 20_000 })
  // Looked at once: an expectation that waits would wait until the boxes are gone
  expect(await page.getByText('Bot config').count(), why).toBe(0)
}

test('the pages for everybody ask nobody to sign in, and offer it', async ({ page }) => {
  for (const path of ['/demfiles', '/stats', '/teams', '/joinus', '/cs2server']) {
    await page.goto(page_(path))
    await expect(page.getByTestId('sign-in'), path).toBeVisible()
    await expect(page.locator('[data-testid^="group-"]'), path).toHaveCount(0)
  }
})

test('the bot\'s page tells who is not signed in what to do, and the button goes to Steam', async ({ page }) => {
  const toBot: string[] = []
  page.on('request', (request) => { if (request.url().includes('/ixigo-discord-bot/')) toBot.push(request.url()) })
  // Where the browser would be sent is enough: the suite asks nothing of Steam
  let steam = ''
  await page.route('**/session/steam?**', async (route) => {
    steam = (await route.fetch({ maxRedirects: 0 })).headers().location
    await route.fulfill({ body: 'Steam' })
  })
  await page.goto(page_('/discordbot'))
  await expect(page.getByTestId('group-signIn')).toContainText('This page is for our group')
  expect(toBot, 'nothing is asked for that would be refused').toEqual([])
  await page.getByTestId('group-signIn').getByRole('button', { name: 'Sign in with Steam' }).click()
  await expect.poll(() => steam).toContain('https://steamcommunity.com/openid/login?')
  expect(new URL(steam).searchParams.get('openid.realm')).toBe(settings().ui)
})

test('who is in the group sees the bot\'s page, and signs out of it', async ({ page }) => {
  await answerForTheBot(page)
  await signIn(page)
  await page.goto(page_('/discordbot'))
  await expect(page.getByText('Bot config')).toBeVisible()
  await expect(page.getByTestId('signed-in-as')).toBeVisible()
  await expect(page.getByTestId('sign-in')).toHaveCount(0)
  await page.route('**/session/end', (route) => route.continue())
  await page.getByTestId('sign-out').click()
  await expect(page.getByTestId('group-signIn')).toBeVisible()
  await expect(page.getByText('Bot config'), 'nothing of the page stays').toHaveCount(0)
  expect((await page.context().cookies()).filter((cookie) => cookie.name === 'ixigo-session')).toEqual([])
})

test('who is signed in but not in the group is told whom to ask, with their Steam ID', async ({ page }) => {
  await signIn(page, STRANGER)
  // The local stack has no bot to say who is in the group: that it says no is answered here
  await page.route('**/ixigoui/session', (route) => route.fulfill({ json: { can_sign_in: true, is_asked: true, steam_id: STRANGER, name: null, in_group: false } }))
  await page.goto(page_('/discordbot'))
  await expect(page.getByTestId('group-notInGroup')).toContainText(STRANGER)
})

test('while the bot does not answer, the page says so and asks again', async ({ page }) => {
  await signIn(page, STRANGER)
  await page.goto(page_('/discordbot'))
  await expect(page.getByTestId('group-unknown')).toContainText('The Discord bot does not answer')
  await page.route('**/ixigoui/session', (route) => route.fulfill({ json: { can_sign_in: true, is_asked: false, steam_id: null, name: null, in_group: null } }))
  await answerForTheBot(page)
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByText('Bot config')).toBeVisible()
})

test('who is in the group is told that the bot does not answer, instead of an empty page', async ({ page }) => {
  // No bot in the local stack: the gateway gives an empty "OK" for a service that is not there
  await signIn(page)
  await page.goto(page_('/discordbot'))
  await expect(page.getByTestId('bot-silent')).toContainText('The Discord bot does not answer')
  await expect(page.getByText('Bot config'), 'no empty boxes').toHaveCount(0)
  // Asked again while it is still off, its settings the last to come
  await page.route('**/ixigo-discord-bot/discordbot/config', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1_500))
    await route.fulfill({ body: '' })
  })
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByTestId('bot-silent')).toHaveCount(0)
  await whatComesFirst(page, 'the bot is still off')
  await answerForTheBot(page)
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByText('Autobalance')).toBeVisible()
  await expect(page.getByTestId('bot-silent')).toHaveCount(0)
})

test.describe('a bot that fails', () => {
  test.use({ allowedProblems: /50[0-9]/ })

  // One answer of the three is enough: the page is made of all of them
  for (const failing of Object.keys(BOT)) {
    test(`is told too, once it was asked for its ${failing} a few times`, async ({ page }) => {
      await signIn(page)
      await answerForTheBot(page)
      await page.route(`**/ixigo-discord-bot/discordbot/${failing}`, (route) => route.fulfill({ status: 502, json: {} }))
      await page.goto(page_('/discordbot'))
      await whatComesFirst(page, 'nothing of the page before it is known')
    })
  }

  test('does not keep the page away while a setting is saved', async ({ page }) => {
    await signIn(page)
    await answerForTheBot(page)
    await page.goto(page_('/discordbot'))
    await expect(page.getByText('Autobalance')).toBeVisible()
    let asked = 0
    await page.route('**/ixigo-discord-bot/discordbot/config', async (route) => {
      if (route.request().method() === 'PUT') return route.fulfill({ json: {} })
      asked++
      await new Promise((resolve) => setTimeout(resolve, 1_500))
      await route.fulfill({ json: BOT.config })
    })
    await page.getByLabel('Autobalance').click()
    await expect.poll(() => asked, 'the settings are asked again').toBe(1)
    // Looked at once too, while the answer is on its way
    expect(await page.getByLabel('Autobalance').count()).toBe(1)
  })
})

test('a sign-in that Steam did not confirm is said once', async ({ page }) => {
  await page.goto(page_('/stats?signin=failed'))
  await expect(page.getByText('You were not signed in')).toBeVisible()
  await expect(page).toHaveURL(page_('/stats'))
})

test('the header holds its button beside the title', async ({ page }) => {
  await page.goto(page_('/demfiles'))
  const box = (await page.getByTestId('sign-in').boundingBox())!
  const width = await page.evaluate(() => document.documentElement.clientWidth)
  expect(box.x).toBeGreaterThan(width / 2)
  expect(box.x + box.width).toBeLessThanOrEqual(width - 8)
  expect(await page.evaluate(() => document.documentElement.scrollWidth), 'nothing sticks out').toBeLessThanOrEqual(width)
})
