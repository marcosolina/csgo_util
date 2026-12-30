import { test, expect } from '../../../fixtures/test'
import { errorCodeOf } from '../../../lib/errors'
import { signed } from '../../../lib/security'
import { settings } from '../../../lib/settings'

// server-helper hands out the game's files that a map is made of (IX-128): a map's package, or a Workshop item's, and
// pieces of the game's shared one, by their names; read only, and nothing else of the disk. Here from this PC's own CS2.
const url = (path: string) => `${settings().serverHelper}/gamefiles${path}`

test('the files of a map, and of a Workshop item', async ({ request }) => {
  const { files } = (await (await request.get(url('/map?map=de_mirage'), { headers: signed() })).json()) as { files: { name: string; size: number; modified: number }[] }
  expect(files.map((f) => f.name)).toEqual(['de_mirage.vpk'])
  expect(files[0].size).toBeGreaterThan(1e8)
  expect(files[0].modified).toBeGreaterThan(Date.UTC(2023, 0))
  const item = (await (await request.get(url('/map?map=de_lake&workshop=3219506727'), { headers: signed() })).json()) as { files: { name: string }[] }
  expect(item.files.every((f) => f.name.startsWith('3219506727') && f.name.endsWith('.vpk')), JSON.stringify(item)).toBe(true)
})

test('a package comes whole, as the game has it', async ({ request }) => {
  // The first bytes are enough to know it: the whole one is some hundred megabytes
  const answer = await fetch(url('/map/package?map=de_mirage&file=de_mirage.vpk'), { headers: signed() })
  expect(answer.status).toBe(200)
  const { value } = await answer.body!.getReader().read()
  expect(Buffer.from(value!).readUInt32LE(0), 'a VPK').toBe(0x55aa1234)
  await answer.body?.cancel().catch(() => undefined)
  expect((await request.get(url('/map?map=de_mirage'), { headers: signed() })).ok()).toBe(true)
})

test('nothing outside the maps is given', async ({ request }) => {
  const refused: [string, number, string][] = [
    ['/map?map=..%2Fpak01_dir', 400, 'HELP00001'],
    ['/map?map=de_mirage&workshop=..%2F..', 400, 'HELP00001'],
    ['/map?map=de_there_is_no_such_map', 404, 'HELP00002'],
    ['/map?map=de_lake&workshop=1', 404, 'HELP00002'],
    ['/map/package?map=de_mirage&file=..%2Fgameinfo.gi', 404, 'HELP00002'],
    ['/map/package?map=de_mirage&file=de_nuke.vpk', 404, 'HELP00002'],
  ]
  for (const [path, status, code] of refused) {
    const response = await request.get(url(path), { headers: signed(), failOnStatusCode: false })
    expect(response.status(), path).toBe(status)
    expect(await errorCodeOf(response), path).toBe(code)
  }
})

test('pieces of the shared package in one answer, those it has', async ({ request }) => {
  const wanted = ['materials/skybox/sky_de_mirage.vmat_c', 'materials/there/is/no_such.vmat_c', '../../../etc/passwd']
  const body = await (await request.post(url('/shared'), { headers: signed(), data: { files: wanted } })).body()
  const nameLength = body.readUInt32BE(0)
  expect(body.toString('utf8', 4, 4 + nameLength)).toBe(wanted[0])
  const size = Number(body.readBigUInt64BE(4 + nameLength))
  expect(size).toBeGreaterThan(500)
  expect(body.readUInt32BE(12 + nameLength + size), 'nothing after it').toBe(0)
  expect(body.length).toBe(16 + nameLength + size)
  for (const files of [[], Array.from({ length: 501 }, (_, i) => `a${i}`)]) {
    const response = await request.post(url('/shared'), { headers: signed(), data: { files }, failOnStatusCode: false })
    expect(response.status(), `${files.length} files`).toBe(400)
    expect(await errorCodeOf(response)).toBe('HELP00003')
  }
})

test('nobody plays where there is no game server', async ({ request }) => {
  expect(await (await request.get(url('/players'), { headers: signed() })).json()).toEqual({ humans: 0 })
})
