import { test, expect } from '../../fixtures/test'
import { ALL_DEMOS } from '../../lib/demos'
import { removeScratchNights } from '../../lib/scratchDemos'
import { settings } from '../../lib/settings'
import { listDemFiles } from '../../services/dem-manager/files'
import { waitForReplay } from '../../services/dem-manager/replays'
import { assertListenersOnThisPc } from '../../services/event-dispatcher/listeners'

// Runs before every project that touches the stack. In order: a stack that does not answer, a listener
// that points outside this PC, or a demo that is missing, makes the rest pointless or unsafe, and says
// what to do.
test.describe.configure({ mode: 'serial' })

test('the local stack answers', async ({ request }) => {
  const s = settings()
  const checks: [string, string][] = [
    ['ui', `${s.ui}/actuator/health`],
    ['dem-manager', `${s.demManager}/actuator/health`],
    ['the gateway, to dem-manager', `${s.gateway}/ixigo-dem-manager/demmanager/actuator/health`],
    ['the UI forwarder, to dem-manager', `${s.ui}/services/ixigo-dem-manager/demmanager/actuator/health`],
    ['event-dispatcher', `${s.eventDispatcher}/actuator/health`],
    ['players-manager', `${s.playersManager}/actuator/health`],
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

test('the named demos are in the local stack', async ({ request }) => {
  // By name: dem-manager lists a file under the date in its name, which is not always its folder
  // (the misfiled demo sits in 2023-10-02 and is listed under 2023-10-01).
  const listed = new Set(Object.values(await listDemFiles(request)).flatMap((files) => files.map((f) => f.name)))
  const missing = ALL_DEMOS.filter((demo) => !listed.has(demo.file)).map(
    (demo) => `${demo.night}/${demo.file} (copy it from the NAS night ${demo.night} into ${settings().demFolder}\\${demo.night})`,
  )
  expect(missing, 'demos the suite needs').toEqual([])
})

test('the named CS2 demos have their replays built', async ({ request }) => {
  // dem-manager keeps the 30 replays used last; building them here, one after the other, keeps the
  // browser tests from waiting on a build (at most about 8 s a demo, 2 minutes in all from cold).
  test.setTimeout(10 * 60_000)
  for (const demo of ALL_DEMOS.filter((d) => d.game === 'cs2')) {
    const { json } = await waitForReplay(request, demo.file)
    expect(json.demo.map, demo.file).toBe(demo.map)
  }
})
