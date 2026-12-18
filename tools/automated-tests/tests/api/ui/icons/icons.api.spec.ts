import { test, expect } from '../../../../fixtures/test'
import { settings } from '../../../../lib/settings'

// The app's icons (IX-069): the page and its manifest name a favicon and two home screen pictures, and
// each is served as what it is, at the size given (they once answered 404).

/** The width and height a PNG's header gives. */
const pngSize = (bytes: Buffer) => [bytes.readUInt32BE(16), bytes.readUInt32BE(20)]

test('the favicon is an icon of 16, 32, 48 and 64 pixels', async ({ request }) => {
  const response = await request.get(`${settings().ui}/favicon.ico`)
  expect(response.status()).toBe(200)
  const bytes = await response.body()
  // An ICO file: reserved 0, type 1, then one 16-byte entry per picture, its width in the first byte
  expect([bytes.readUInt16LE(0), bytes.readUInt16LE(2)], 'the ICO header').toEqual([0, 1])
  const count = bytes.readUInt16LE(4)
  const widths = Array.from({ length: count }, (_, i) => bytes.readUInt8(6 + 16 * i))
  expect(widths).toEqual([16, 32, 48, 64])
})

test("the home screen pictures the page and its manifest name are served, square, at their sizes", async ({ request }) => {
  const page = await (await request.get(`${settings().ui}/demfiles`)).text()
  expect(page, 'the page names the favicon and the home screen picture').toContain('/ixigoui/favicon.ico')
  expect(page).toContain('/ixigoui/logo192.png')
  const manifest = (await (await request.get(`${settings().ui}/manifest.json`)).json()) as { icons: { src: string; sizes: string }[] }
  for (const icon of manifest.icons.filter((i) => i.src.endsWith('.png'))) {
    const response = await request.get(`${settings().ui}/${icon.src}`)
    expect(response.status(), icon.src).toBe(200)
    expect(response.headers()['content-type'], icon.src).toBe('image/png')
    const [width, height] = pngSize(await response.body())
    expect(`${width}x${height}`, icon.src).toBe(icon.sizes)
  }
})
