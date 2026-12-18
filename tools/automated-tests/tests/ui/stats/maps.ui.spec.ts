import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import type { Locator } from '@playwright/test'
import { PNG } from 'pngjs'
import { test, expect } from '../../../fixtures/test'
import { DEMOS } from '../../../lib/demos'
import { settings } from '../../../lib/settings'
import { viewData, type IMatchStats } from '../../../services/dem-manager/data'

// Each match's page and each map's page show their map's picture: the header's background,
// `public/maps/<map>.jpg`. Three maps once lacked one (Dogtown, the Cobblestone of CS:GO, Rush), a 404 on every tab
// of their matches that the broken-picture checks, which read `document.images`, did not see. For the named games'
// matches and their maps: the picture asked for is the page's own map's, its bytes are the repository's file and the
// browser can read them, and the header as drawn, reduced to blocks of its average colour, equals its small picture
// saved beside this file (`--update-snapshots` writes them anew when the look changes on purpose), so that another
// map's picture, or one not drawn, drawn small or covered, fails.
const PICTURES = path.resolve(import.meta.dirname, '../../../../../services/IxigoUi/src/reactapp/public/maps')
const digest = (bytes: Buffer): string => createHash('sha256').update(bytes).digest('hex')

/** The picture's name the Stats pages give a map: a Workshop map's first two underscores become dashes. */
const pictureName = (map: string): string => {
  let count = 0
  return map.startsWith('workshop_') ? map.replace(/_/g, (underscore) => (++count <= 2 ? '-' : underscore)) : map
}

/** A part of the page as drawn, reduced to 64 by 12 blocks of its average colour: a small picture. */
async function blocks(part: Locator): Promise<Buffer> {
  const shot = PNG.sync.read(await part.screenshot({ scale: 'css', animations: 'disabled' }))
  const [columns, rows] = [64, 12]
  const out = new PNG({ width: columns, height: rows })
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const [x0, x1] = [Math.floor((column * shot.width) / columns), Math.max(Math.floor(((column + 1) * shot.width) / columns), Math.floor((column * shot.width) / columns) + 1)]
      const [y0, y1] = [Math.floor((row * shot.height) / rows), Math.max(Math.floor(((row + 1) * shot.height) / rows), Math.floor((row * shot.height) / rows) + 1)]
      const sum = [0, 0, 0]
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          const i = (y * shot.width + x) * 4
          for (const c of [0, 1, 2]) sum.splice(c, 1, (sum.at(c) ?? 0) + shot.data.readUInt8(i + c))
        }
      }
      const n = (x1 - x0) * (y1 - y0)
      const o = (row * columns + column) * 4
      for (const c of [0, 1, 2]) out.data.writeUInt8(Math.round((sum.at(c) ?? 0) / n), o + c)
      out.data.writeUInt8(255, o + 3)
    }
  }
  return PNG.sync.write(out)
}

test("each match's page and each map's page show the map's picture", async ({ page, request }) => {
  test.slow()
  const named = new Map(Object.entries(DEMOS).map(([key, demo]) => [demo.file, key]))
  const matches = (await viewData<IMatchStats>(request, 'MATCH_STATS')).filter((m) => named.has(m.match_filename.split('/').pop() ?? ''))
  expect(matches.length, "the named games' matches").toBe(named.size)
  const pages = [
    ...matches.map((m) => ({ what: `the match of ${named.get(m.match_filename.split('/').pop() ?? '')}`, name: `match-${named.get(m.match_filename.split('/').pop() ?? '')}`, map: m.mapname, path: `/stats/match/${m.match_id}` })),
    ...[...new Set(matches.map((m) => m.mapname))].map((map) => ({ what: `the map ${map}`, name: `map-${map}`, map, path: `/stats/map/${map}` })),
  ]
  const wrong: string[] = []
  for (const { what, name, map, path: address } of pages) {
    await page.goto(`${settings().ui}${address}`)
    const header = page.locator('[style*="/maps/"]').first()
    await expect(header, `${what}: its header`).toBeVisible()
    const url = /url\("?([^")]+)"?\)/.exec(await header.evaluate((element) => getComputedStyle(element).backgroundImage))?.[1] ?? ''
    const own = `${settings().ui}/maps/${pictureName(map)}.jpg`
    if (url !== own) wrong.push(`${what}: asks for ${url}, not ${own}`)
    const response = await request.get(own)
    // eslint-disable-next-line security/detect-non-literal-fs-filename -- a map picture of the UI's public folder, named after a map of the statistics
    const file = readFileSync(path.join(PICTURES, `${pictureName(map)}.jpg`))
    if (!response.ok() || digest(await response.body()) !== digest(file)) wrong.push(`${what}: ${own} answered ${response.status()} with other bytes than public/maps/${pictureName(map)}.jpg`)
    const size = await page.evaluate(async (source) => {
      const picture = new Image()
      picture.src = source
      return picture.decode().then(() => `${picture.naturalWidth}x${picture.naturalHeight}`, () => 'not a picture')
    }, url)
    if (!/^[1-9]\d*x[1-9]\d*$/.test(size)) wrong.push(`${what}: ${url} is ${size} for the browser`)
    // The header as drawn, once it is the same twice in a row (the picture painted)
    let drawn = await blocks(header)
    for (let tries = 0; tries < 10; tries++) {
      await page.waitForTimeout(200)
      const again = await blocks(header)
      if (again.equals(drawn)) break
      drawn = again
    }
    // A tight tolerance (a block may differ by about 4 levels): the blocks of the page as it is equal the saved ones,
    // and a pale picture turned grey or a little darker moves its blocks by only 6 to 26 levels
    expect.soft(drawn, `${what}: its header as drawn`).toMatchSnapshot(`${name}.png`, { threshold: 0.02 })
  }
  expect(wrong, "pages whose map picture is not their map's").toEqual([])
})
