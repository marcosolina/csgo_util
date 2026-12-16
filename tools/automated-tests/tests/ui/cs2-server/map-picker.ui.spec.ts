import { test, expect } from '../../../fixtures/test'
import { settings } from '../../../lib/settings'

interface ICs2Map {
  name: string
  map: string
  workshop_id?: string
  picture: string
}

test('every map of maps.json is a tile that carries the command loading it', async ({ page, request }) => {
  const { maps } = (await (await request.get(`${settings().ui}/maps/cs2/maps.json`)).json()) as { maps: ICs2Map[] }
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

test('a click on each tile asks the game server for its own map', async ({ page, request }) => {
  test.setTimeout(120_000)
  const { maps } = (await (await request.get(`${settings().ui}/maps/cs2/maps.json`)).json()) as { maps: ICs2Map[] }
  // The local stack has no server-helper: the test answers the request, so nothing reaches a game server.
  const posted: string[] = []
  await page.route('**/ixigohelper/cs2input', async (route) => {
    posted.push(route.request().postData() ?? '')
    await route.fulfill({ status: 200, json: {} })
  })
  await page.goto(`${settings().ui}/cs2server`)
  const tiles = page.getByTestId('cs2-maps').getByTestId('rcon-command')
  await expect(tiles).toHaveCount(maps.length)
  for (const [i, map] of maps.entries()) {
    const command = map.workshop_id ? `host_workshop_map ${map.workshop_id}` : `map ${map.map}`
    await tiles.nth(i).click()
    await expect.poll(() => posted.length, `the request of the tile ${map.name}`).toBe(i + 1)
    expect(posted.at(i), `the command of the tile ${map.name}`).toContain(command)
  }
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
  await page.goto(`${settings().ui}/cs2server`)
  await expect(page.getByTestId('cs2-maps').getByRole('progressbar')).toBeVisible()
  release()
  await expect(page.getByTestId('cs2-maps').getByRole('alert')).toBeVisible()
  await expect(page.getByTestId('cs2-maps').getByTestId('rcon-command')).toHaveCount(0)
})
})
