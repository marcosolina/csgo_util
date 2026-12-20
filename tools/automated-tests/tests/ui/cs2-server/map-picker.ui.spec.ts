import { test, expect } from '../../../fixtures/test'
import { settings } from '../../../lib/settings'
import { assertRconOnStandIn, letRconThrough, rconPassword, withRconPassword } from '../../../services/rcon-api/commands'

interface ICs2Map {
  name: string
  map: string
  workshop_id?: string
  picture: string
}

test('every map of maps.json is a tile that carries the command loading it', async ({ page, request }) => {
  const { maps } = (await (await request.get(`${settings().ui}/maps/cs2/maps.json`)).json()) as { maps: ICs2Map[] }
  await withRconPassword(page)
  await page.goto(`${settings().ui}/cs2server`)

  const tiles = page.getByTestId('cs2-maps').getByTestId('rcon-command')
  await expect(tiles).toHaveCount(maps.length)
  const commands = await tiles.evaluateAll((elements) => elements.map((e) => e.getAttribute('data-command')))
  const expected = maps.map((m) => (m.workshop_id ? `host_workshop_map ${m.workshop_id}` : `map ${m.map}`))
  expect([...commands].sort()).toEqual([...expected].sort())
})

test('the tiles are in name order, each with its picture, under 4 MB of pictures in all', async ({ page, request }) => {
  const { maps } = (await (await request.get(`${settings().ui}/maps/cs2/maps.json`)).json()) as { maps: ICs2Map[] }
  const pictures: number[] = []
  page.on('response', async (response) => {
    if (/\/maps\/cs2\/[^/]+\.(jpe?g|png)$/.test(response.url())) pictures.push((await response.body()).length)
  })
  await withRconPassword(page)
  await page.goto(`${settings().ui}/cs2server`)
  const tiles = page.getByTestId('cs2-maps').getByTestId('rcon-command')
  await expect(tiles).toHaveCount(maps.length)
  expect(await tiles.allInnerTexts()).toEqual(maps.map((m) => m.name))
  const backgrounds = await tiles.evaluateAll((elements) => elements.map((e) => getComputedStyle(e.querySelector('span') as Element).backgroundImage))
  expect(backgrounds.map((b) => decodeURIComponent(b.match(/\/maps\/cs2\/([^")]+)/)?.[1] ?? ''))).toEqual(maps.map((m) => m.picture))
  await expect.poll(() => pictures.length, { timeout: 30_000 }).toBe(maps.length)
  const total = pictures.reduce((sum, bytes) => sum + bytes, 0)
  expect(total, 'bytes of pictures').toBeLessThan(4 * 1024 * 1024)
})

test('a click on each tile asks the game server for its own map, through rcon-api', async ({ page, request }) => {
  test.setTimeout(120_000)
  // rcon-api sends the commands to the suite's stand-in, never to a game server: checked before any click
  await assertRconOnStandIn(request)
  const { maps } = (await (await request.get(`${settings().ui}/maps/cs2/maps.json`)).json()) as { maps: ICs2Map[] }
  const rcon = await letRconThrough(page)
  await withRconPassword(page)
  await page.goto(`${settings().ui}/cs2server`)
  const tiles = page.getByTestId('cs2-maps').getByTestId('rcon-command')
  await expect(tiles).toHaveCount(maps.length)
  for (const [i, map] of maps.entries()) {
    const command = map.workshop_id ? `host_workshop_map ${map.workshop_id}` : `map ${map.map}`
    await tiles.nth(i).click()
    await expect.poll(() => rcon.posted.length, `the request of the tile ${map.name}`).toBe(i + 1)
    expect(rcon.posted.at(i), `the request of the tile ${map.name}: its command, with the password typed in the tab`).toEqual({ rcon_command: command, rcon_passw: rconPassword() })
  }
  expect(rcon.toConsoleRoute, "nothing typed into the game's console through server-helper").toEqual([])
  await expect(page.getByText('The game server ran the command').first()).toBeVisible()
})

test('while a command waits for the game server, the tiles wait and say so, and a second click sends nothing', async ({ page }) => {
  // The game server slow to answer, as when it is off (up to 15 s): the test holds rcon-api's answer
  let release: () => void = () => undefined
  const held = new Promise<void>((resolve) => (release = resolve))
  const posted: string[] = []
  await page.route('**/ixigo-rcon-api/rcon/cmd', async (route) => {
    posted.push(route.request().postData() ?? '')
    await held
    await route.fulfill({ status: 200, json: { rcon_response: '' } })
  })
  await withRconPassword(page)
  await page.goto(`${settings().ui}/cs2server`)
  const tiles = page.getByTestId('cs2-maps').getByTestId('rcon-command')
  await tiles.first().click()
  await expect(page.getByText('Sending the command to the game server...')).toBeVisible()
  await expect(tiles.first()).toBeDisabled()
  await expect(tiles.nth(1)).toBeDisabled()
  await expect(page.getByTestId('rcon-command').first(), 'the default tiles too').toBeDisabled()
  await expect(tiles.nth(1), 'dimmed, so a tap that does nothing says why').toHaveCSS('opacity', '0.5')
  await tiles.first().click({ force: true })
  await page.waitForTimeout(300)
  expect(posted, 'one request').toHaveLength(1)
  release()
  await expect(page.getByText('The game server ran the command')).toBeVisible()
  await expect(page.getByText('Sending the command to the game server...'), 'gives way to the outcome').toHaveCount(0)
  await expect(tiles.first()).toBeEnabled()
  await expect(tiles.nth(1)).toHaveCSS('opacity', '1')
})

test.describe('a tile whose command fails', () => {
  // rcon-api's 502, and the browser's own line about it
  test.use({ allowedProblems: /^502 POST .*\/ixigo-rcon-api\/rcon\/cmd$|^console error: Failed to load resource: the server responded with a status of 502/ })

  test("says so with rcon-api's error, not as sent", async ({ page }) => {
    // The game server off, as rcon-api answers then: the test answers for it, nothing is sent anywhere
    await page.route('**/ixigo-rcon-api/rcon/cmd', (route) =>
      route.fulfill({ status: 502, json: { http_status: 'BAD_GATEWAY', error_msg: 'The game server cannot be reached: is it on? (ixigo.selfip.net:27015: ConnectException)', error_code: 'RCON00005' } }),
    )
    await withRconPassword(page)
    await page.goto(`${settings().ui}/cs2server`)
    await page.getByTestId('cs2-maps').getByTestId('rcon-command').first().click()
    await expect(page.getByText(/^RCON00005 - The game server cannot be reached: is it on\?/)).toBeVisible()
    await expect(page.getByText('The game server ran the command')).toHaveCount(0)
  })
})

test.describe('the list failing', () => {
  test.use({ allowedProblems: /maps\.json|Failed to load resource|500/ })

  test('while the list loads the page waits; a list that fails says so', async ({ page }) => {
  let release: () => void = () => undefined
  const held = new Promise<void>((resolve) => (release = resolve))
  await page.route('**/maps/cs2/maps.json', async (route) => {
    await held
    await route.fulfill({ status: 500, body: 'no list' })
  })
  await withRconPassword(page)
  await page.goto(`${settings().ui}/cs2server`)
  await expect(page.getByTestId('cs2-maps').getByRole('progressbar')).toBeVisible()
  release()
  await expect(page.getByTestId('cs2-maps').getByRole('alert')).toBeVisible()
  await expect(page.getByTestId('cs2-maps').getByTestId('rcon-command')).toHaveCount(0)
})
})
