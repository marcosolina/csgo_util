import type { Page } from '@playwright/test'
import { test, expect } from '../../../fixtures/test'
import { STAND_IN } from '../../../lib/rcon/standIn'
import { settings } from '../../../lib/settings'
import { assertRconOnStandIn, letRconThrough, nonce, PASSWORD_KEY, rconPassword, receivedCommand, withRconPassword } from '../../../services/rcon-api/commands'

// The CS2 server page's commands go to rcon-api, which sends them to the game server, with the password, of its own
// settings: here the suite's stand-in (lib/rcon/standIn.ts), checked before any command is sent. The RCON tab is gone
// (Marco, 2026-12-19): this page is where commands are sent from.
test.beforeAll(async ({ request }) => {
  await assertRconOnStandIn(request)
})

const tile = (page: Page, command: string) => page.locator(`[data-testid="rcon-command"][data-command="${command}"]`)
const answer = (page: Page) => page.getByRole('dialog').getByRole('textbox', { name: 'RCON Server Response' })
/** Closes the messages shown, as a person does on a phone, where they lie over the tiles. */
const closeMessages = async (page: Page) => {
  for (const close of await page.getByRole('alert').getByRole('button', { name: 'Close' }).all()) {
    await close.click({ timeout: 2_000 }).catch(() => undefined) // one already on its way out
  }
  await expect(page.getByRole('alert')).toHaveCount(0)
}
const CUT = { status: 502, json: { http_status: 'BAD_GATEWAY', error_msg: "The game server's answer could not be read (the server closed the connection while sending the command)", error_code: 'RCON00007' } }

test("the list players tile shows the server's status in a dialog, the players' addresses masked", async ({ page, request }) => {
  const rcon = await letRconThrough(page)
  await withRconPassword(page)
  await page.goto(`${settings().ui}/cs2server`)
  await tile(page, 'status').click()
  await expect(answer(page)).toHaveValue(/---------players--------/)
  await expect(answer(page)).toHaveValue(/x\.x\.x\.x:27005 'Stand-in One'/)
  expect(await answer(page).inputValue()).not.toMatch(/\b\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}:\d/)
  expect(rcon.posted, 'the command, with the password typed in the tab').toEqual([{ rcon_command: 'status', rcon_passw: rconPassword() }])
  expect(rcon.toConsoleRoute).toEqual([])
  expect((await receivedCommand(request, 'status')).login?.body, "rcon-api's password, never the browser's").toBe(STAND_IN.password)
})

test('the tiles are commands CS2 has, none of the CSGO plugins; the RCON tab is gone', async ({ page, request }) => {
  await withRconPassword(page)
  await page.goto(`${settings().ui}/cs2server`)
  await expect(tile(page, 'status')).toBeVisible()
  const commands = await page.getByTestId('rcon-command').evaluateAll((elements) => elements.map((e) => e.getAttribute('data-command') ?? ''))
  expect(commands.filter((c) => c.startsWith('sm_') || c.startsWith('map workshop/'))).toEqual([])
  expect(commands).toEqual(expect.arrayContaining(['status', 'mp_restartgame 5', 'mp_pause_match', 'mp_unpause_match', 'bot_kick', 'bot_add_t', 'bot_add_ct']))
  const tabs = (await page.getByRole('tab').allInnerTexts()).map((t) => t.trim().toLowerCase()) // drawn in capitals
  expect(tabs).toContain('cs2 server')
  expect(tabs).not.toContain('rcon')
  expect((await request.get(`${settings().ui}/rcon`, { failOnStatusCode: false })).status(), 'no RCON page any more').toBe(404)
})

test.describe('the answer dialog', () => {
  test.use({ allowedProblems: /^502 POST .*\/ixigo-rcon-api\/rcon\/cmd$|^console error: Failed to load resource: the server responded with a status of 502/ })

  test('opens for a new answer only: not for an earlier one on a failure, nor for an empty one', async ({ page }) => {
    await letRconThrough(page)
    await withRconPassword(page)
    await page.goto(`${settings().ui}/cs2server`)
    await tile(page, 'status').click()
    await expect(answer(page)).toHaveValue(/#end/)
    await page.getByRole('dialog').getByRole('button').last().click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await closeMessages(page)

    await page.route('**/ixigo-rcon-api/rcon/cmd', (route) => route.fulfill(CUT), { times: 1 })
    await tile(page, 'status').click()
    await expect(page.getByText(/^RCON00007 - /)).toBeVisible()
    await page.waitForTimeout(500)
    await expect(page.getByRole('dialog'), 'no dialog with the earlier answer').toHaveCount(0)
    await closeMessages(page)

    await tile(page, 'bot_kick').click() // the stand-in answers it empty, as CS2 does
    await expect(page.getByText('The game server ran the command')).toBeVisible()
    await page.waitForTimeout(500)
    await expect(page.getByRole('dialog'), 'no dialog for an empty answer').toHaveCount(0)
  })

  test("opens for neither a map change's answer nor one of blank text", async ({ page }) => {
    // answered here as CS2 answers them: a map change with a few lines nobody needs to read, `echo` with a line break
    const answers = ['Changelevel to de_dust2\nchangelevel "de_dust2"\n', '\n']
    await page.route('**/ixigo-rcon-api/rcon/cmd', (route) => route.fulfill({ status: 200, json: { rcon_response: answers.shift() ?? '' } }))
    await withRconPassword(page)
    await page.goto(`${settings().ui}/cs2server`)
    await page.getByTestId('cs2-maps').getByTestId('rcon-command').first().click()
    await expect(page.getByText('The game server ran the command')).toBeVisible()
    await page.waitForTimeout(500)
    await expect(page.getByRole('dialog'), "no dialog for a map change's answer").toHaveCount(0)
    await closeMessages(page)

    await tile(page, 'status').click()
    // the closed message can still be leaving the page: the new one is the alert
    await expect(page.getByRole('alert').filter({ hasText: 'The game server ran the command' })).toBeVisible()
    await page.waitForTimeout(500)
    await expect(page.getByRole('dialog'), 'no dialog for an answer of blank text').toHaveCount(0)
  })

  test('does not open again with an answer received before the page opened', async ({ page }) => {
    await letRconThrough(page)
    await withRconPassword(page)
    await page.goto(`${settings().ui}/cs2server`)
    await tile(page, 'status').click()
    await expect(answer(page)).toHaveValue(/#end/)
    await page.getByRole('dialog').getByRole('button').last().click()
    await page.getByRole('tab', { name: 'Teams' }).click()
    await page.getByRole('tab', { name: 'CS2 Server' }).click()
    await expect(tile(page, 'status')).toBeVisible()
    await page.waitForTimeout(500)
    await expect(page.getByRole('dialog'), 'the earlier answer is not shown again').toHaveCount(0)
  })
})

test.describe('the last tile, at the bottom of the page', () => {
  test.use({ allowedProblems: /^502 POST .*\/ixigo-rcon-api\/rcon\/cmd$|^console error: Failed to load resource: the server responded with a status of 502/ })
  // the longest of rcon-api's messages, which on a phone stands above the leaving "Sending" message for half a second
  const CLOSED_AT_LOGIN = { status: 502, json: { http_status: 'BAD_GATEWAY', error_msg: 'The game server closed the connection at the login: it may still be starting, or this address was shut out after wrong passwords (the server closed the connection at the login)', error_code: 'RCON00011' } }

  for (const outcome of ['a success', 'a failure'] as const) {
    test(`stays clear of the messages at the window's bottom after ${outcome}, so it can be tapped while they show`, async ({ page }) => {
      await page.route('**/ixigo-rcon-api/rcon/cmd', (route) => (outcome === 'a success' ? route.fulfill({ status: 200, json: { rcon_response: '' } }) : route.fulfill(CLOSED_AT_LOGIN)))
      await withRconPassword(page)
      await page.goto(`${settings().ui}/cs2server`)
      const last = page.getByTestId('cs2-maps').getByTestId('rcon-command').last()
      await expect(last).toBeVisible()
      await last.evaluate(() => {
        const page = document.scrollingElement ?? document.documentElement
        page.scrollTop = page.scrollHeight // as far down as the page goes
      })
      await last.click()
      const covered: number[] = []
      for (let ms = 0; ms <= 1500; ms += 50) {
        const clear = await last.evaluate((tile) => {
          const box = tile.getBoundingClientRect()
          return tile.contains(document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2))
        })
        if (!clear) covered.push(ms)
        await page.waitForTimeout(50)
      }
      await expect(page.getByRole('alert').first()).toBeVisible()
      expect(covered, "moments (ms after the tap) when a message lay over the last tile's centre").toEqual([])
    })
  }
})

test.describe('the RCON password', () => {
  // Marco, 2026-12-20: only people who know the RCON password may send commands; rcon-api refuses the others (401)
  test.use({ allowedProblems: /^401 POST .*\/ixigo-rcon-api\/rcon\/cmd$|^console error: Failed to load resource: the server responded with a status of 401/ })
  const field = (page: Page) => page.getByTestId('rcon-password')

  test('nothing can be sent until it is typed; typed, every command carries it', async ({ page }) => {
    const rcon = await letRconThrough(page)
    await page.goto(`${settings().ui}/cs2server`)
    await expect(field(page)).toHaveValue('')
    await expect(page.getByText('Type the RCON password to send commands to the game server')).toBeVisible()
    const tiles = page.getByTestId('rcon-command')
    await expect(tiles.first()).toBeDisabled()
    expect(await tiles.evaluateAll((all) => all.filter((t) => !(t as HTMLButtonElement).disabled).length), 'no tile can send').toBe(0)
    await expect(tile(page, 'status'), 'dimmed, so a tap that does nothing says why').toHaveCSS('opacity', '0.5')
    await tile(page, 'status').click({ force: true })
    await page.waitForTimeout(300)
    expect(rcon.posted, 'nothing sent without the password').toEqual([])

    await field(page).fill(rconPassword())
    await expect(tile(page, 'status')).toBeEnabled()
    await expect(field(page), 'a password field: its text is not shown').toHaveAttribute('type', 'password')
    await tile(page, 'status').click()
    await expect(answer(page)).toHaveValue(/#end/)
    expect(rcon.posted).toEqual([{ rcon_command: 'status', rcon_passw: rconPassword() }])
  })

  test('a wrong one: rcon-api says so and sends nothing to the game server', async ({ page, request }) => {
    const command = `echo ${nonce('wrong-password')}`
    // the tile's command made unique, so that the stand-in's log can tell it never came
    await page.route('**/ixigo-rcon-api/rcon/cmd', (route) => route.continue({ postData: JSON.stringify({ ...route.request().postDataJSON(), rcon_command: command }) }))
    await page.goto(`${settings().ui}/cs2server`)
    await field(page).fill('not-the-password')
    await tile(page, 'status').click()
    await expect(page.getByText('RCON00012 - The RCON password is missing or wrong')).toBeVisible()
    await expect(page.getByText('The game server ran the command')).toHaveCount(0)
    await expect(page.getByRole('dialog')).toHaveCount(0)
    expect((await receivedCommand(request, command)).command, 'never reached the game server').toBeUndefined()
  })

  test('it is kept for this tab only: through a reload, but not in another tab nor in the lasting storage', async ({ page, context }) => {
    await page.goto(`${settings().ui}/cs2server`)
    await field(page).fill(rconPassword())
    expect(await page.evaluate((key) => window.sessionStorage.getItem(key), PASSWORD_KEY)).toBe(rconPassword())
    const lasting = await page.evaluate(() => Object.keys(window.localStorage).map((k) => window.localStorage.getItem(k) ?? ''))
    expect(lasting.filter((v) => v.includes(rconPassword())), 'nothing in localStorage holds it').toEqual([])
    expect((await context.cookies()).filter((c) => c.value.includes(rconPassword())), 'no cookie holds it').toEqual([])
    await page.reload()
    await expect(field(page)).toHaveValue(rconPassword())
    await expect(tile(page, 'status')).toBeEnabled()

    const other = await context.newPage()
    await other.goto(`${settings().ui}/cs2server`)
    await expect(other.getByTestId('rcon-password')).toHaveValue('')
    await expect(other.locator('[data-testid="rcon-command"][data-command="status"]')).toBeDisabled()
    await other.close()
  })

  test('the Teams page asks for it too, and shares the one typed in the tab', async ({ page }) => {
    await page.goto(`${settings().ui}/cs2server`)
    await field(page).fill(rconPassword())
    await page.getByRole('tab', { name: 'Teams' }).click()
    await expect(page.getByTestId('teams-password').getByTestId('rcon-password')).toHaveValue(rconPassword())
  })
})

test('a 200 with no answer (the gateway, when rcon-api is not running) is a failure, not a command that ran', async ({ page }) => {
  await page.route('**/ixigo-rcon-api/rcon/cmd', (route) => route.fulfill({ status: 200, body: '' }))
  await withRconPassword(page)
  await page.goto(`${settings().ui}/cs2server`)
  await tile(page, 'status').click()
  await expect(page.getByText('rcon-api did not answer: it is not running')).toBeVisible()
  await expect(page.getByText('The game server ran the command')).toHaveCount(0)
  await expect(page.getByRole('dialog')).toHaveCount(0)
})
