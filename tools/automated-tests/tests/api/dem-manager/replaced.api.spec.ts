import { stat } from 'node:fs/promises'
import { gunzipSync } from 'node:zlib'
import type { APIRequestContext } from '@playwright/test'
import { test, expect } from '../../../fixtures/test'
import { query } from '../../../lib/database'
import { DEMOS, type IDemo } from '../../../lib/demos'
import { readDemo, scratchFile, scratchName, SCRATCH_NIGHTS } from '../../../lib/scratchDemos'
import { pollUntil } from '../../../lib/wait'
import { parseQueued, viewData, type IMatchStats, type IQueueRow } from '../../../services/dem-manager/data'
import { removeFromQueue, uploadDemFile } from '../../../services/dem-manager/files'
import { requestReplay, waitForReplay, type IReplayHead } from '../../../services/dem-manager/replays'

// Who has the key may put another demo in the place of one that is there (Marco, 2026-12-26). Its match and its replay
// have to follow: the match was once saved beside the old one, after which no queued demo was parsed any more, and the
// replay stayed the old demo's until dem-manager's next start.
const [short, longer, large] = [DEMOS.onePosition, DEMOS.quickInferno, DEMOS.mirageExplosion]
/** Everything that is saved of a match, table by table */
const TABLES = ['player_stats', 'player_round_stats', 'round_stats', 'round_events', 'round_kill_events', 'round_hit_events', 'round_shot_events'] as const

async function upload(request: APIRequestContext, name: string, demo: IDemo): Promise<void> {
  expect((await uploadDemFile(request, name, await readDemo(demo))).status()).toBe(201)
}

/** How the parse of a demo ended, once it has */
async function endOf(request: APIRequestContext, name: string) {
  const row = await pollUntil(
    async () => (await viewData<IQueueRow>(request, 'dem_process_queue')).find((r) => r.file_name.endsWith(name)),
    (r) => r?.process_status !== undefined && r.process_status !== 'NOT_PROCESSED',
    { what: `the parse of ${name}`, timeoutMs: 60_000 },
  )
  return row?.process_status
}

async function parse(request: APIRequestContext, name: string): Promise<IMatchStats[]> {
  expect((await parseQueued(request)).status()).toBe(202)
  expect(await endOf(request, name)).toBe('PROCESSED')
  return (await viewData<IMatchStats>(request, 'match_stats')).filter((match) => match.match_filename.endsWith(name))
}

const rowsOf = async (matchId: number): Promise<Record<string, number>> => {
  const [row] = await query<Record<string, number>>('demfiles', `SELECT ${TABLES.map((table) => `(SELECT count(*)::int FROM ${table} WHERE match_id = $1) AS ${table}`).join(', ')}`, [matchId])
  return row
}

/** The rows the demo's own match has in the local statistics */
const rowsOfTheOriginal = async (request: APIRequestContext, demo: IDemo) => {
  const match = (await viewData<IMatchStats>(request, 'match_stats')).find((m) => m.match_filename.endsWith(demo.file))
  if (!match) throw new Error(`${demo.file} is not in the local statistics`)
  return rowsOf(match.match_id)
}

test('a demo that takes the place of another takes the place of its match and its replay', async ({ request }) => {
  test.setTimeout(3 * 60_000)
  const name = scratchName(SCRATCH_NIGHTS.uploads, short.map)
  await upload(request, name, short)
  const [first, ...more] = await parse(request, name)
  expect(more).toEqual([])
  expect(await rowsOf(first.match_id)).toEqual(await rowsOfTheOriginal(request, short))
  expect((await waitForReplay(request, name)).json.rounds).toHaveLength((await waitForReplay(request, short.file)).json.rounds.length)

  await upload(request, name, longer)
  const matches = await parse(request, name)
  expect(matches, 'one match, not two').toHaveLength(1)
  expect(await rowsOf(matches[0].match_id), 'all of the new demo').toEqual(await rowsOfTheOriginal(request, longer))
  expect(Object.values(await rowsOf(first.match_id)).every((rows) => rows === 0), 'nothing of the old one').toBe(true)
  const [replay, own] = [await waitForReplay(request, name), await waitForReplay(request, longer.file)]
  expect(replay.json.rounds).toEqual(own.json.rounds)
  await removeFromQueue(request, name)
})

test('a demo replaced while its replay is being built gives the new one\'s replay', async ({ request }) => {
  const name = scratchName(SCRATCH_NIGHTS.uploads, large.map)
  await upload(request, name, large)
  expect((await requestReplay(request, name)).status(), 'being built').toBe(202)
  // Late enough for the builder to have read the demo, long before it is done with it
  await new Promise((resolve) => setTimeout(resolve, 2_000))
  expect((await requestReplay(request, name)).status(), 'still being built').toBe(202)
  const own = await waitForReplay(request, short.file)
  await upload(request, name, short)
  // Asked without a pause: a page takes the first replay it gets, and the old one's was there for some 50 ms once
  let first = await requestReplay(request, name)
  const until = Date.now() + 40_000
  while (first.status() === 202 && Date.now() < until) first = await requestReplay(request, name)
  expect(first.status()).toBe(200)
  expect((JSON.parse(gunzipSync(await first.body()).toString('utf8')) as IReplayHead).rounds).toEqual(own.json.rounds)
  await removeFromQueue(request, name)
})

test('a demo replaced while it is being parsed is parsed again', async ({ request }) => {
  test.setTimeout(3 * 60_000)
  const name = scratchName(SCRATCH_NIGHTS.uploads, large.map)
  await upload(request, name, large)
  expect((await parseQueued(request)).status()).toBe(202)
  await new Promise((resolve) => setTimeout(resolve, 2_000))
  await upload(request, name, short)
  const waiting = (await viewData<IQueueRow>(request, 'dem_process_queue')).find((row) => row.file_name.endsWith(name))
  expect(waiting?.process_status, 'waits for a parse of its own, whatever the one that runs says at its end').toBe('NOT_PROCESSED')
  const matches = await parse(request, name)
  expect(matches).toHaveLength(1)
  expect(await rowsOf(matches[0].match_id), 'the second demo, not the first').toEqual(await rowsOfTheOriginal(request, short))
  await removeFromQueue(request, name)
})

test('a demo that cannot be parsed, under a name without its map, does not stop the one after it', async ({ request }) => {
  const [night, time] = scratchName(SCRATCH_NIGHTS.uploads, short.map).split('-').slice(1)
  const broken = `auto-${night}-${time}-${Date.now().toString(36)}.dem`
  const name = scratchName(SCRATCH_NIGHTS.uploads, short.map)
  try {
    expect((await uploadDemFile(request, broken, Buffer.from('PBDEMS2\0 and nothing more'))).status()).toBe(201)
    await upload(request, name, short)
    expect(await parse(request, name), 'parsed').toHaveLength(1)
    // Several are parsed at a time, so the one that came first may end last
    expect(await endOf(request, broken)).toBe('PROCESS_FAILED')
  } finally {
    for (const file of [broken, name]) await removeFromQueue(request, file)
  }
})

test('while another demo takes its place, the one that is there stays whole', async ({ request }) => {
  const name = scratchName(SCRATCH_NIGHTS.uploads, short.map)
  const sizes = await Promise.all([short, large].map(async (demo) => (await readDemo(demo)).length))
  await upload(request, name, short)
  let isDone = false
  const replaced = upload(request, name, large).finally(() => { isDone = true })
  const seen = new Set<number>()
  while (!isDone) {
    // eslint-disable-next-line security/detect-non-literal-fs-filename -- the suite's own scratch night
    seen.add((await stat(scratchFile(SCRATCH_NIGHTS.uploads, name)).catch(() => ({ size: -1 }))).size)
  }
  await replaced
  expect([...seen].filter((size) => !sizes.includes(size)), 'sizes that are neither the old demo nor the new one').toEqual([])
  await removeFromQueue(request, name)
})
