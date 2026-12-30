import { test, expect } from '../../fixtures/test'
import { downloadMissingDemos } from '../../lib/demoDownloads'
import { PLAYED_DEMOS, DEMOS } from '../../lib/demos'
import { removeScratchNights } from '../../lib/scratchDemos'
import { signed } from '../../lib/security'
import { settings } from '../../lib/settings'
import { pollUntil } from '../../lib/wait'
import { viewData, type IMatchStats, type IQueueRow } from '../../services/dem-manager/data'
import { listDemFiles } from '../../services/dem-manager/files'
import { REAL_MAPS, waitForRealMap } from '../../services/dem-manager/realMaps'
import { waitForReplay } from '../../services/dem-manager/replays'
import { assertListenersOnThisPc } from '../../services/event-dispatcher/listeners'

// Runs before every project that touches the stack. In order: a stack that does not answer or a listener
// that points outside this PC makes the rest pointless or unsafe, and says what to do; the named demos the
// local folder lacks are downloaded, games not parsed yet are parsed, and the named demos' replays built.
test.describe.configure({ mode: 'serial' })

test('the local stack answers', async ({ request }) => {
  const s = settings()
  const checks: [string, string][] = [
    ['ui', `${s.ui}/actuator/health`],
    ['dem-manager', `${s.demManager}/actuator/health`],
    ['the gateway, to dem-manager', `${s.gateway}/ixigo-dem-manager/demmanager/actuator/health`],
    // The site passes on the pages' calls alone, and health is none of them
    ['the UI forwarder, to dem-manager', `${s.ui}/services/ixigo-dem-manager/demmanager/demdata/users`],
    ['event-dispatcher', `${s.eventDispatcher}/actuator/health`],
    ['players-manager', `${s.playersManager}/actuator/health`],
    ['rcon-api', `${s.rconApi}/actuator/health`],
    ['server-helper', `${s.serverHelper}/actuator/health`],
    ['the gateway, to rcon-api', `${s.gateway}/ixigo-rcon-api/rcon/actuator/health`],
  ]
  const down: string[] = []
  for (const [name, url] of checks) {
    const status = await request
      .get(url, { timeout: 10_000, failOnStatusCode: false })
      .then((r) => r.status())
      .catch(() => 0)
    if (status !== 200) down.push(`${name} (${url}: ${status === 0 ? 'no answer' : status})`)
  }
  expect(down, 'start the local stack: docker/local/local-stack.ps1 up').toEqual([])
})

test('no event listener points outside this PC', async () => {
  // Before anything makes dem-manager parse: each parse ends with an event every listener of its type
  // gets (DEM_FILES_PROCESSED, the Discord bot's), not only the events the suite dispatches itself.
  await assertListenersOnThisPc()
})

test('the scratch nights a crashed run left are gone', async () => {
  // Before the demos are listed: nothing else walks the demo folder yet.
  const removed = await removeScratchNights()
  test.info().annotations.push({ type: 'removed', description: removed.join(', ') || 'nothing' })
})

test('the named demos are in the local stack, downloaded from the live dem-manager when missing', async ({ request }) => {
  // The local folder is temporary (`local-stack.ps1 down` empties it, and so does Windows): what is
  // gone comes back from the live dem-manager, about a gigabyte in a minute and a half after a `down`.
  test.setTimeout(20 * 60_000)
  const downloaded = await downloadMissingDemos(PLAYED_DEMOS)
  const megabytes = Math.round(downloaded.reduce((sum, d) => sum + d.bytes, 0) / 1e6)
  const seconds = Math.round(downloaded.reduce((sum, d) => sum + d.seconds, 0))
  test.info().annotations.push({
    type: 'downloaded',
    description: downloaded.length === 0 ? 'nothing, every one was there' : `${downloaded.length} demos, ${megabytes} MB in ${seconds} s, from ${settings().demSource}`,
  })
  // By name: dem-manager lists a file under the date in its name.
  const listed = new Set(Object.values(await listDemFiles(request)).flatMap((files) => files.map((f) => f.name)))
  const missing = PLAYED_DEMOS.filter((demo) => !listed.has(demo.file)).map((demo) => `${demo.night}/${demo.file}`)
  expect(missing, `named demos dem-manager does not list, though in ${settings().demFolder}`).toEqual([])
})

test('the local statistics hold the named games, parsed now if they are not', async ({ request }) => {
  // After `local-stack.ps1 down` Postgres starts again from the seed SQL with no game parsed, and the
  // statistics pages' tests need one. Then every local demo is parsed (`parse/all`, a minute or two for
  // the named ones, once), as a deploy does; the guard above made sure the events a parse sends stay on
  // this PC.
  test.setTimeout(30 * 60_000)
  const named = DEMOS.quickInferno
  const hasNamed = async () => (await viewData<IMatchStats>(request, 'match_stats')).some((m) => m.match_filename.endsWith(named.file))
  if (await hasNamed()) {
    test.info().annotations.push({ type: 'parsed', description: 'already' })
    return
  }
  const response = await request.post(`${settings().demManager}/parse/all`, { headers: signed(), failOnStatusCode: false })
  expect(response.status(), 'parse/all').toBe(202)
  const queue = await pollUntil(
    () => viewData<IQueueRow>(request, 'dem_process_queue'),
    (rows) => rows.length > 0 && rows.every((r) => r.process_status !== 'NOT_PROCESSED'),
    { what: 'the parse of every local demo', timeoutMs: 25 * 60_000, intervalMs: 10_000 },
  )
  const processed = queue.filter((r) => r.process_status === 'PROCESSED').length
  test.info().annotations.push({ type: 'parsed', description: `${processed} of ${queue.length} local demos parsed now` })
  expect(await hasNamed(), `${named.file} among the parsed games`).toBe(true)
})

test('the named CS2 demos have their replays built', async ({ request }) => {
  // dem-manager keeps the 30 replays used last; building them here, one after the other, keeps the
  // browser tests from waiting on a build (at most about 8 s a demo, 2 minutes in all from cold).
  test.setTimeout(10 * 60_000)
  for (const demo of PLAYED_DEMOS.filter((d) => d.game === 'cs2')) {
    const { json } = await waitForReplay(request, demo.file)
    expect(json.demo.map, demo.file).toBe(demo.map)
  }
})

test('the real maps the 3D checks look at are made', async ({ request }) => {
  // Kept from one run to the next (LOCAL_MAPS_FOLDER): made here once, from this PC's own CS2, as the page would ask
  test.setTimeout(20 * 60_000)
  for (const name of Object.values(REAL_MAPS)) await waitForRealMap(request, name)
})
