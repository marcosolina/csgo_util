import http from 'node:http'
import { gunzipSync } from 'node:zlib'
import { test, expect } from '../../../../fixtures/test'
import { DEMOS } from '../../../../lib/demos'
import { settings } from '../../../../lib/settings'
import { waitForReplay } from '../../../../services/dem-manager/replays'

// What the UI host sends compressed (IX-110): the page's script, its texts and lists and the services' JSON, to who
// asks for it; pictures, meshes, replays and demos as they are. Read from the connection itself: Playwright's
// requests, like a browser, decompress what they are given.

interface IAnswer {
  status: number
  headers: http.IncomingHttpHeaders
  body: Buffer
}

const get = (path: string, headers: Record<string, string> = {}): Promise<IAnswer> =>
  new Promise((resolve, reject) => {
    http
      .get(`${settings().ui}${path}`, { headers }, (response) => {
        const chunks: Buffer[] = []
        response.on('data', (chunk: Buffer) => chunks.push(chunk))
        response.on('end', () => resolve({ status: response.statusCode!, headers: response.headers, body: Buffer.concat(chunks) }))
        response.on('error', reject)
      })
      .on('error', reject)
  })
const COMPRESSED = { 'accept-encoding': 'gzip, deflate, br' }

/** The page's script, as its page names it */
async function script(): Promise<string> {
  const page = (await get('/demfiles')).body.toString('utf8')
  return `/static/js/${/main\.[0-9a-f]+\.js/.exec(page)![0]}`
}

test("the page's script, its texts and lists and the services' JSON are sent compressed to who asks for it, and whole to who does not", async () => {
  for (const [path, most] of [
    [await script(), 0.35],
    ['/weapons/weapons.json', 0.35],
    ['/languages/en-GB.json', 0.3],
    ['/radars/radars.json', 0.3],
    ['/maps/cs2/maps.json', 0.3],
    ['/navmeshes/navmeshes.json', 0.3],
    ['/services/ixigo-dem-manager/demmanager/files', 0.4],
  ] as [string, number][]) {
    const whole = await get(path)
    expect([whole.status, whole.headers['content-encoding']], path).toEqual([200, undefined])
    const small = await get(path, COMPRESSED)
    expect([small.status, small.headers['content-encoding'], small.headers['content-type']], path).toEqual([200, 'gzip', whole.headers['content-type']])
    expect(small.body.length / whole.body.length, `${path}: its share of ${whole.body.length} bytes`).toBeLessThan(most)
    expect(gunzipSync(small.body).equals(whole.body), `${path}: the same`).toBe(true)
  }
})

test('pictures, meshes, replays and demos go as they are', async ({ request }) => {
  await waitForReplay(request, DEMOS.quickInferno.file)
  const services = '/services/ixigo-dem-manager/demmanager'
  for (const path of ['/radars/de_nuke.png', '/navmeshes/de_nuke.json.gz', `${services}/replays/${DEMOS.quickInferno.file}`, `${services}/files/${DEMOS.quickInferno.file}`]) {
    const [plain, asked] = [await get(path), await get(path, COMPRESSED)]
    expect([asked.status, asked.headers['content-encoding']], path).toEqual([200, undefined])
    expect(asked.body.length, path).toBeGreaterThan(1000)
    expect(asked.body.equals(plain.body), `${path}: the same bytes`).toBe(true)
  }
})

test('a second visit gets no file again', async () => {
  for (const path of [await script(), '/languages/en-GB.json']) {
    const first = await get(path, COMPRESSED)
    const again = await get(path, { ...COMPRESSED, 'if-modified-since': first.headers['last-modified']! })
    expect([again.status, again.body.length], path).toEqual([304, 0])
  }
})
