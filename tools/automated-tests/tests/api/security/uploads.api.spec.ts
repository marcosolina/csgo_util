import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import type { APIRequestContext, APIResponse } from '@playwright/test'
import { test, expect } from '../../../fixtures/test'
import { errorCodeOf } from '../../../lib/errors'
import { query } from '../../../lib/database'
import { DEMOS } from '../../../lib/demos'
import { readDemo, scratchFile, SCRATCH_NIGHTS, writeScratchDemo } from '../../../lib/scratchDemos'
import { signed } from '../../../lib/security'
import { settings } from '../../../lib/settings'

// A demo on the disk is what everything else is made from: only who has the key may add one or put another in its place
// (Marco, 2026-12-26), and a name never leads out of the night's folder.
const upload = (request: APIRequestContext, name: string, bytes: Buffer, headers: Record<string, string>): Promise<APIResponse> =>
  request.post(`${settings().demManager}/files`, { headers, multipart: { file: { name, mimeType: 'application/octet-stream', buffer: bytes } }, failOnStatusCode: false })

const sha = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex')

test('without the key an upload leaves the demo that is there as it was, with it it takes its place', async ({ request, scratchDemo }) => {
  const [was, theirs, ours] = ['the demo that is there', 'a stranger\'s', 'ours, newer'].map((text) => Buffer.from(`PBDEMS2\0${text}`))
  const name = await scratchDemo(SCRATCH_NIGHTS.uploads, 'de_lake', was, { removeAfter: true })
  const onDisk = async () => sha(await readFile(scratchFile(SCRATCH_NIGHTS.uploads, name)))
  expect((await upload(request, name, theirs, {})).status()).toBe(401)
  expect((await upload(request, name, theirs, signed(0, ['another-key-0123456789abcdefghijklmnop']))).status()).toBe(401)
  expect(await onDisk()).toBe(sha(was))
  expect((await upload(request, name, ours, signed())).status()).toBe(201)
  expect(await onDisk()).toBe(sha(ours))
  // Its row waits to be parsed, and it is no demo
  await request.delete(`${settings().demManager}/files/${name}`, { headers: signed(), failOnStatusCode: false })
})

test('a name that leads elsewhere, or is no demo\'s, is refused with the key too', async ({ request }) => {
  const night = SCRATCH_NIGHTS.uploads.replaceAll('-', '')
  const outside = path.join(path.dirname(settings().demFolder), `x-${night}-0000-out.dem`)
  for (const name of [`../../x-${night}-0000-out.dem`, `..\\..\\x-${night}-0000-out.dem`, `/tmp/x-${night}-0000-out.dem`, `x-${night}-/../../out.dem`, `x-${night}-0000-a.ts`, `x-${night}-0000-a..dem`, 'x-20991301-0000-a.dem', `x-${night}-2500-a.dem`, `x-${night}-0060-a.dem`, 'a.dem', `x-${night}-0000-a b.dem`]) {
    const response = await upload(request, name, Buffer.from('PBDEMS2\0x'), signed())
    expect(response.status(), name).toBe(400)
    expect(await errorCodeOf(response), name).toBe('DEM0010')
  }
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- beside the suite's own demo folder
  expect(existsSync(outside)).toBe(false)
})

test('a demo that is there under a time that cannot be is still given, and can be taken off the queue', async ({ request }) => {
  const name = `auto-${SCRATCH_NIGHTS.copies.replaceAll('-', '')}-2500-de_lake-${Date.now().toString(36)}-Counter-Strike_2.dem`
  const bytes = await readDemo(DEMOS.onePosition)
  await writeScratchDemo(SCRATCH_NIGHTS.copies, name, bytes)
  const given = await request.get(`${settings().demManager}/files/${name}`, { failOnStatusCode: false })
  expect(given.status()).toBe(200)
  expect(sha(await given.body())).toBe(sha(bytes))
  // As it got there before such names were refused
  await query('demfiles', "INSERT INTO dem_process_queue (queued_on, file_name, process_status) SELECT now(), regexp_replace(file_name, '[^/]*/[^/]*$', '') || $1, 'NOT_PROCESSED' FROM dem_process_queue LIMIT 1", [`${SCRATCH_NIGHTS.copies}/${name}`])
  const inQueue = async () => (await query<{ n: number }>('demfiles', 'SELECT count(*)::int AS n FROM dem_process_queue WHERE file_name LIKE $1', [`%/${name}`]))[0].n
  expect(await inQueue()).toBe(1)
  expect((await request.delete(`${settings().demManager}/files/${name}`, { headers: signed(), failOnStatusCode: false })).status()).toBe(200)
  expect(await inQueue()).toBe(0)
})
