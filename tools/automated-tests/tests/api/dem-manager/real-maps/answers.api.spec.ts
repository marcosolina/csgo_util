import { test, expect } from '../../../../fixtures/test'
import { errorCodeOf } from '../../../../lib/errors'
import { settings } from '../../../../lib/settings'
import { REAL_MAPS, requestRealMap, requestRealMapFile, waitForRealMap, type IRealMapAnswer } from '../../../../services/dem-manager/realMaps'

// dem-manager's real maps (`GET /demmanager/real-maps/<map>[@<Workshop item>]`, IX-129): where a map stands, and its
// three files by the stamp of their version, directly and through the UI's forwarder, which must answer the same.
const ROUTES = ['direct', 'forwarder'] as const
const PART = 4 * 1024 * 1024

test('a map that is there is ready, by the stamp of its version, on every route', async ({ request }) => {
  const stamp = await waitForRealMap(request, REAL_MAPS.lake)
  // The size and the time of the item's package, after the builder's own number
  expect(stamp).toMatch(/^\d+-[\d_-]+$/)
  for (const route of ROUTES) {
    const response = await requestRealMap(request, REAL_MAPS.lake, route)
    expect(response.status(), route).toBe(200)
    expect(response.headers()['cache-control'], route).toBe('no-store')
    expect((await response.json()) as IRealMapAnswer, route).toEqual({ state: 'READY', stamp, step: null, sizes: { 'map.json': expect.any(Number), 'pictures.bin': expect.any(Number), 'shape.bin.gz': expect.any(Number) } })
  }
})

test('its files are what they say, the same on every route, for the browser to keep for good', async ({ request }) => {
  const stamp = await waitForRealMap(request, REAL_MAPS.lake)
  const bodies = new Map<string, Buffer>()
  for (const route of ROUTES) {
    for (const [file, type] of [['map.json', 'application/json'], ['shape.bin.gz', 'application/octet-stream'], ['pictures.bin', 'application/octet-stream']]) {
      const response = await requestRealMapFile(request, REAL_MAPS.lake, file, stamp, route)
      const what = `${file}, ${route}`
      expect(response.status(), what).toBe(200)
      expect(response.headers()['content-type'], what).toBe(type)
      expect(response.headers()['cache-control'], what).toBe('public, max-age=31536000, immutable')
      expect(response.headers()['content-encoding'] ?? 'none', `${what}: not packed twice`).not.toBe(file === 'map.json' ? 'nothing' : 'gzip')
      const body = await response.body()
      expect(body.equals(bodies.get(file) ?? body), `${what}: the same bytes`).toBe(true)
      bodies.set(file, body)
    }
  }
  const head = JSON.parse(bodies.get('map.json')!.toString('utf8')) as { format: number; map: string; workshop: string; pictures: { at: number; size: number }[] }
  expect([head.format, head.map, head.workshop]).toEqual([2, 'de_lake', '3219506727'])
  const last = head.pictures.at(-1)!
  expect(last.at + last.size, 'the pictures fill their file').toBe(bodies.get('pictures.bin')!.length)
})

test('a large file comes in parts of 4 MiB too, which a browser keeps where it does not keep the whole', async ({ request }) => {
  const stamp = await waitForRealMap(request, REAL_MAPS.lake)
  const { sizes } = (await (await requestRealMap(request, REAL_MAPS.lake)).json()) as IRealMapAnswer
  const whole = await (await requestRealMapFile(request, REAL_MAPS.lake, 'pictures.bin', stamp)).body()
  expect(whole.length).toBe(sizes!['pictures.bin'])
  const count = Math.ceil(whole.length / PART)
  const parts = await Promise.all(Array.from({ length: count }, (_, part) => requestRealMapFile(request, REAL_MAPS.lake, 'pictures.bin', stamp, 'forwarder', part)))
  for (const [i, part] of parts.entries()) {
    expect(part.status(), `part ${i}`).toBe(200)
    expect(part.headers()['cache-control'], `part ${i}`).toBe('public, max-age=31536000, immutable')
  }
  const bodies = await Promise.all(parts.map((part) => part.body()))
  expect(bodies.slice(0, -1).every((body) => body.length === PART)).toBe(true)
  expect(Buffer.concat(bodies).equals(whole)).toBe(true)
  for (const part of [count, -1]) expect((await requestRealMapFile(request, REAL_MAPS.lake, 'pictures.bin', stamp, 'direct', part)).status(), `part ${part}`).toBe(404)
})

test('a file of another version, or that is none of the three, is not given', async ({ request }) => {
  const stamp = await waitForRealMap(request, REAL_MAPS.lake)
  for (const [file, version] of [['map.json', '1-2-3'], ['made.json', stamp], ['..%2Fde_mirage%2Fmap.json', stamp]]) {
    const status = (await requestRealMapFile(request, REAL_MAPS.lake, file, version)).status()
    expect([400, 404], `${file} of ${version}: ${status}`).toContain(status)
  }
})

test('names that are no map are refused, and a map the game does not have is said to be absent', async ({ request }) => {
  for (const name of ['de_lake@', 'de_lake@12a', '.hidden', 'a'.repeat(65), 'de lake']) {
    const response = await requestRealMap(request, name)
    expect(response.status(), name).toBe(400)
    expect(await errorCodeOf(response), name).toBe('DEM0014')
  }
  for (const name of ['de_there_is_no_such_map', 'de_lake@1']) {
    const response = await requestRealMap(request, name)
    expect(response.status(), name).toBe(404)
    expect(await errorCodeOf(response), name).toBe('DEM0015')
  }
})

test('the UI host only reads them', async ({ request }) => {
  const response = await request.post(`${settings().ui}/services/ixigo-dem-manager/demmanager/real-maps/${REAL_MAPS.lake}`, { data: {}, failOnStatusCode: false })
  expect(response.status()).toBe(405)
})
