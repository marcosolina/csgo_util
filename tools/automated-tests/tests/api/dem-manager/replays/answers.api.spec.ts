import { test, expect } from '../../../../fixtures/test'
import { DEMOS } from '../../../../lib/demos'
import { errorCodeOf } from '../../../../lib/errors'
import { readDemo, SCRATCH_NIGHTS } from '../../../../lib/scratchDemos'
import { serviceLog } from '../../../../lib/serviceLog'
import { replayUrl, requestReplay, waitForReplay, type Route } from '../../../../services/dem-manager/replays'

// dem-manager's replay endpoint (`GET /demmanager/replays/<demo file>`), reached three ways: directly,
// through the gateway and through the UI's forwarder, which must answer the same. A refusal is
// asserted by its error code. The named demos' replays were built by the setup.
const ROUTES: Route[] = ['direct', 'gateway', 'forwarder']
const quick = DEMOS.quickInferno

test('a built replay is the gzip of the format, with its headers, the same on every route', async ({ request }) => {
  const served = await Promise.all(ROUTES.map(async (route) => ({ route, ...(await waitForReplay(request, quick.file, { route })) })))
  for (const { route, response, gzip, json } of served) {
    const headers = response.headers()
    expect(headers['content-type'], route).toBe('application/gzip')
    expect(headers['cache-control'], route).toBe('no-store')
    expect(headers['content-disposition'], route).toBe(`inline; filename="${quick.file.replace(/\.dem$/, '')}.json.gz"`)
    expect(headers['content-encoding'], route).toBeUndefined()
    expect(json.format, route).toBe(2)
    expect(json.demo.file, route).toBe(quick.file)
    expect(json.demo.map, route).toBe(quick.map)
    expect(gzip.equals(served[0].gzip), `${route}: the same bytes as directly`).toBe(true)
  }
})

test('a replay asked again comes from the cache: the same bytes, at once', async ({ request }) => {
  const first = await waitForReplay(request, quick.file)
  const started = Date.now()
  const again = await requestReplay(request, quick.file)
  const took = Date.now() - started
  // At once: 200 to the first request, where a build answers 202 for seconds. The time only catches a
  // cache gone very slow (three workers and a parse share the PC: a few hundred ms at worst).
  expect(again.status(), 'the first answer to a replay already built').toBe(200)
  expect((await again.body()).equals(first.gzip), 'the same bytes as before').toBe(true)
  expect(took, 'milliseconds for a cached replay').toBeLessThan(5_000)
})

test('the served replay holds together', async ({ request }) => {
  const { json } = await waitForReplay(request, DEMOS.longInferno.file)
  expect(json.frameCount).toBeGreaterThan(0)
  expect(json.demo.addons === null || typeof json.demo.addons === 'string').toBe(true)
  const players = json.players as { steamId: string; x: unknown[]; y: unknown[]; alive: unknown[] }[]
  expect(players.length).toBeGreaterThan(0)
  for (const player of players) {
    expect(player.x, player.steamId).toHaveLength(json.frameCount)
    expect(player.y, player.steamId).toHaveLength(json.frameCount)
    expect(player.alive, player.steamId).toHaveLength(json.frameCount)
  }
  for (const round of json.rounds) {
    expect(round.startTick, `round ${round.number}`).toBeGreaterThanOrEqual(json.firstTick)
    expect(round.endTick, `round ${round.number}`).toBeGreaterThanOrEqual(round.startTick)
  }
})

test('a demo filed under another night than its name is found', async ({ request, scratchDemo }) => {
  // As a demo copied by hand into the wrong night: in the 2099-12-31 folder, named for 2099-12-29.
  const name = await scratchDemo(SCRATCH_NIGHTS.copies, quick.map, await readDemo(quick), { namedFor: SCRATCH_NIGHTS.misfiled })
  expect(name).toContain(`-${SCRATCH_NIGHTS.misfiled.replaceAll('-', '')}-`)
  const { json } = await waitForReplay(request, name)
  expect(json.demo.file).toBe(name)
})

for (const route of ROUTES) {
  test(`${route}: an unknown demo answers 404 DEM0009`, async ({ request }) => {
    const response = await requestReplay(request, 'auto-20991231-0000-de_none-Counter-Strike_2.dem', route)
    expect(response.status()).toBe(404)
    expect(await errorCodeOf(response)).toBe('DEM0009')
  })

  test(`${route}: a CSGO demo answers 422 DEM0011`, async ({ request }) => {
    const response = await requestReplay(request, DEMOS.csgoMirage.file, route)
    expect(response.status()).toBe(422)
    expect(await errorCodeOf(response)).toBe('DEM0011')
  })

  for (const name of ['whatever', 'a b.dem', 'notademo.txt']) {
    test(`${route}: the name "${name}" answers 400 DEM0010`, async ({ request }) => {
      const response = await requestReplay(request, name, route)
      expect(response.status()).toBe(400)
      expect(await errorCodeOf(response)).toBe('DEM0010')
    })
  }
}

test('a name that climbs out of the demo folder is refused', async ({ request }) => {
  // An encoded slash never reaches dem-manager: its web server refuses it first, with a page of its own.
  const slash = await request.get(replayUrl('x').replace(/x$/, '..%2Fsecret.dem'), { failOnStatusCode: false })
  expect(slash.status(), 'a name with an encoded slash').toBe(400)
})

for (const route of ROUTES) {
  test(`${route}: a name with two dots in a row answers 400 DEM0010`, async ({ request }) => {
    // It reaches dem-manager's own check, which refuses any ".." in a name.
    const response = await requestReplay(request, 'auto..secret.dem', route)
    expect(response.status()).toBe(400)
    expect(await errorCodeOf(response)).toBe('DEM0010')
  })
}

test('ten requests at once for a replay never built start one build, and get the same bytes', async ({ request, scratchDemo }) => {
  test.setTimeout(3 * 60_000)
  const name = await scratchDemo(SCRATCH_NIGHTS.copies, quick.map, await readDemo(quick))
  // A second back: docker's log times and this PC's clock may differ by a little.
  const since = new Date(Date.now() - 1_000)
  const served = await Promise.all(Array.from({ length: 10 }, () => waitForReplay(request, name)))
  for (const { gzip } of served) expect(gzip.equals(served[0].gzip), 'the same bytes for every request').toBe(true)
  expect(served[0].json.demo.file).toBe(name)
  // dem-manager logs one line per build that ends, built or failed.
  const builds = (await serviceLog('dem-manager', since)).filter((line) => line.includes(`Replay of ${name} `))
  expect(builds, 'the builds the ten requests started, by dem-manager\'s log').toHaveLength(1)
})

for (const method of ['POST', 'PUT', 'DELETE'] as const) {
  for (const path of ['/replays/', '//replays/']) {
    test(`the UI's forwarder answers ${method} to ${path} with 405`, async ({ request }) => {
      const url = replayUrl(quick.file, 'forwarder').replace('/replays/', path)
      const response = await request.fetch(url, { method, failOnStatusCode: false })
      expect(response.status()).toBe(405)
    })
  }
}
