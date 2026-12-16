import { randomBytes } from 'node:crypto'
import { test, expect } from '../../../../fixtures/test'
import { DEMOS } from '../../../../lib/demos'
import { errorCodeOf } from '../../../../lib/errors'
import { readDemo, SCRATCH_NIGHTS } from '../../../../lib/scratchDemos'
import { requestReplay, waitForReplay } from '../../../../services/dem-manager/replays'
import { pollUntil } from '../../../../lib/wait'

// Files the suite puts into its own nights (lib/scratchDemos.ts) to see the endpoint's answers to a
// demo it never built, and to files that are no demo or a broken one.

test('a demo never asked before answers 202 while it is built, then 200', async ({ request, scratchDemo }) => {
  test.setTimeout(3 * 60_000)
  const name = await scratchDemo(SCRATCH_NIGHTS.copies, DEMOS.quickInferno.map, await readDemo(DEMOS.quickInferno))

  const first = await requestReplay(request, name)
  expect(first.status()).toBe(202)
  const { json } = await waitForReplay(request, name)
  expect(json.demo.file).toBe(name)
  expect(json.demo.map).toBe(DEMOS.quickInferno.map)
})

const HL2DEMO = Buffer.concat([Buffer.from('HL2DEMO\0', 'latin1'), Buffer.alloc(1024)])

// A text file has no demo header: dem-manager's list of files stops at it, so it goes when its test ends.
for (const [what, bytes, code, removeAfter] of [
  ['an empty file', Buffer.alloc(0), 'DEM0008', false],
  ['a 7-byte file', Buffer.from('PBDEMS2', 'latin1'), 'DEM0008', false],
  ['a text file', Buffer.from('this is not a demo\n'.repeat(50), 'utf8'), 'DEM0008', true],
  ['a CSGO header', HL2DEMO, 'DEM0011', false],
] as const) {
  test(`${what} answers 422 ${code}`, async ({ request, scratchDemo }) => {
    const name = await scratchDemo(SCRATCH_NIGHTS.bad, 'de_bad', bytes, { removeAfter })
    const response = await requestReplay(request, name)
    expect(response.status()).toBe(422)
    expect(await errorCodeOf(response)).toBe(code)
  })
}

test('a CS2 header over random bytes fails its build: 422 DEM0012', async ({ request, scratchDemo }) => {
  test.setTimeout(3 * 60_000)
  const bytes = Buffer.concat([Buffer.from('PBDEMS2\0', 'latin1'), randomBytes(64 * 1024)])
  const name = await scratchDemo(SCRATCH_NIGHTS.bad, 'de_bad', bytes)

  const response = await pollUntil(
    () => requestReplay(request, name),
    (r) => r.status() !== 202 && r.status() !== 503,
    { what: `the build of ${name}`, timeoutMs: 150_000 },
  )
  expect(response.status()).toBe(422)
  expect(await errorCodeOf(response)).toBe('DEM0012')
  // Remembered: asking again does not start the build again.
  const again = await requestReplay(request, name)
  expect(again.status()).toBe(422)
  expect(await errorCodeOf(again)).toBe('DEM0012')
})
