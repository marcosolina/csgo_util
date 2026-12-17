import { createServer, type Server } from 'node:http'
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import type { AddressInfo } from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { test, expect } from '../../fixtures/test'
import { downloadDemo, downloadMissingDemos, localDemoPath, type IDownloadPlaces } from '../../lib/demoDownloads'
import type { IDemo } from '../../lib/demos'

// The setup's downloads (lib/demoDownloads.ts) against a server of the test's own on this PC, into a
// folder of its own under the temporary folder: a demo arrives whole under its name, or not at all.
const NIGHT = '2099-12-31'
const BYTES = Buffer.concat([Buffer.from('PBDEMS2\0'), Buffer.alloc(64 * 1024, 7)])

function demo(file: string): IDemo {
  return { night: NIGHT, file, map: 'de_none', game: 'cs2', why: 'a unit test' }
}

let server: Server
let places: IDownloadPlaces
let served: string[] = []

test.beforeAll(async () => {
  server = createServer((request, response) => {
    const name = decodeURIComponent((request.url ?? '').replace(/^\/files\//, ''))
    served.push(name)
    if (name === 'whole.dem') {
      response.writeHead(200, { 'Content-Length': BYTES.length })
      response.end(BYTES)
    } else if (name === 'cut.dem') {
      // A connection lost part way: the length announced, a part of the bytes, then nothing.
      response.writeHead(200, { 'Content-Length': BYTES.length })
      response.write(BYTES.subarray(0, 1000), () => setTimeout(() => response.destroy(), 50))
    } else if (name === 'chunked.dem') {
      response.writeHead(200)
      response.end(BYTES)
    } else {
      response.writeHead(404)
      response.end()
    }
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const folder = await mkdtemp(path.join(os.tmpdir(), 'ixigo-download-test-'))
  places = { source: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, folder }
})

test.afterAll(async () => {
  // Keep-alive connections first: a server closed with one open can stop Node on Windows.
  server.closeAllConnections()
  await new Promise((resolve) => server.close(resolve))
  await rm(places.folder, { recursive: true, force: true })
})

async function nightFiles(): Promise<string[]> {
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- the test's own temporary folder
  return readdir(path.join(places.folder, NIGHT)).catch(() => [])
}

test.describe.configure({ mode: 'serial' })

test('a demo arrives whole, under its name in its night', async () => {
  const done = await downloadDemo(demo('whole.dem'), places)
  expect(done.bytes).toBe(BYTES.length)
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- the test's own temporary folder
  expect((await readFile(localDemoPath(demo('whole.dem'), places))).equals(BYTES)).toBe(true)
  expect(await nightFiles()).toEqual(['whole.dem'])
})

test('a download cut short leaves nothing behind', async () => {
  await expect(downloadDemo(demo('cut.dem'), places)).rejects.toThrow()
  expect(await nightFiles()).toEqual(['whole.dem'])
})

test('an answer without its length is refused before a byte is written', async () => {
  await expect(downloadDemo(demo('chunked.dem'), places)).rejects.toThrow(/no length/)
  expect(await nightFiles()).toEqual(['whole.dem'])
})

test('a demo the source does not have names its answer', async () => {
  await expect(downloadDemo(demo('gone.dem'), places)).rejects.toThrow(/answered 404/)
  expect(await nightFiles()).toEqual(['whole.dem'])
})

test('only the demos the folder lacks are downloaded', async () => {
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- the test's own temporary folder
  await mkdir(path.join(places.folder, '2099-12-30'), { recursive: true })
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- the test's own temporary folder
  await writeFile(path.join(places.folder, '2099-12-30', 'whole.dem'), '')
  served = []
  const done = await downloadMissingDemos([demo('whole.dem'), { ...demo('whole.dem'), night: '2099-12-30' }], places)
  // whole.dem is in 2099-12-31 already; the empty file of the same name in 2099-12-30 counts as missing.
  expect(done.map((d) => d.demo.night)).toEqual(['2099-12-30'])
  expect(served).toEqual(['whole.dem'])
})
