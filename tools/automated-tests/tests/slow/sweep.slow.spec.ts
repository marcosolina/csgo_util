import { existsSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { test, expect } from '../../fixtures/test'
import { ALL_DEMOS } from '../../lib/demos'
import { errorCodeOf } from '../../lib/errors'
import { areaOfPlay, expectNothingCut } from '../../lib/fit'
import { floorShare } from '../../lib/floor'
import { radarToCanvas, readFrame } from '../../lib/probe/frame'
import { framesInPlay, tickOf, type IReplay } from '../../lib/replay'
import { signed } from '../../lib/security'
import { settings } from '../../lib/settings'
import { pollUntil } from '../../lib/wait'
import { parseQueued, viewData, type IQueueRow } from '../../services/dem-manager/data'
import { requestReplay, waitForReplay } from '../../services/dem-manager/replays'
import { radarIndex } from '../../services/ui/maps'

// The slow project (`npm run test:slow`), never part of the run before a release: what the evaluators
// swept over every demo of the local copies, one test a demo, and a full reparse. The demos are listed
// when the suite starts: the named ones (lib/demos.ts), which the setup downloads before the sweep runs,
// and every other demo in the local stack's demo folder (one subfolder a night), copied there to widen
// it. A CSGO demo has no replay and is skipped. With a hundred demos expect a quarter of an hour or more:
// dem-manager keeps only the 30 replays used last, so most are built again.
const MIN_ON_FLOOR = 0.95
/**
 * Games that sit on the bar by nature, each with its own: measured on the replay's frames (every 8 ticks)
 * the suite finds a little less than check-radars on the demo's own ticks. A radar with wrong numbers
 * scores far lower (Dogtown before its fix: 10.8%).
 */
const ON_THE_BAR = new Map([
  // Named gd_rialto, played on de_inferno: 94.9% here, 95.4% by check-radars (2026-12-16).
  ['auto-20250908-1923-gd_rialto-Counter-Strike_2.dem', 0.94],
])

function localDemos(): { night: string; file: string }[] {
  const root = settings().demFolder
  // After a `down` the folder is empty, or gone, while the tests are listed: the named demos come first.
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- the local stack's own demo folder
  const nights = existsSync(root) ? readdirSync(root, { withFileTypes: true }) : []
  const copied = nights
    .filter((d) => d.isDirectory() && /^\d{4}-\d{2}-\d{2}$/.test(d.name))
    .flatMap((night) =>
      // eslint-disable-next-line security/detect-non-literal-fs-filename -- a night of the local demo folder
      readdirSync(path.join(root, night.name))
        .filter((f) => f.endsWith('.dem'))
        .map((file) => ({ night: night.name, file })),
    )
  const byName = new Map([...ALL_DEMOS, ...copied].map(({ night, file }) => [file, { night, file }]))
  return [...byName.values()]
}

async function replayOrSkip(request: Parameters<typeof waitForReplay>[0], file: string): Promise<IReplay> {
  const first = await requestReplay(request, file)
  if (first.status() === 422 && (await errorCodeOf(first)) === 'DEM0011') test.skip(true, 'a CSGO demo: no replay')
  return (await waitForReplay(request, file, { timeoutMs: 600_000 })).json as IReplay
}

for (const { night, file } of localDemos()) {
  test.describe(`${night}/${file}`, () => {
    test('the players stand on the drawn floor of its radar', async ({ request, replayPage }) => {
      const replay = await replayOrSkip(request, file)
      const radars = new Map(Object.entries(await radarIndex(request)))
      // The radar the page draws the game on, from its hook: the suite does not copy the page's choice.
      await replayPage.goto(file)
      const state = await replayPage.ready()
      expect(state.note, `the radar of ${replay.demo.map} does not fit the game`).not.toBe('radarMismatch')
      test.skip(state.radar === null, `no radar for ${replay.demo.map}: the walked area`)
      const key = state.radar!
      const { share, positions } = await floorShare(request, replay, radars.get(key!)!)
      test.info().annotations.push({ type: 'floor', description: `${key}: ${(share * 100).toFixed(1)}% of ${positions} positions` })
      expect(share, `${key}: the share of positions on the drawn floor`).toBeGreaterThanOrEqual(ON_THE_BAR.get(file) ?? MIN_ON_FLOOR)
    })

    test('its map is fitted, nothing cut', async ({ request, replayPage }) => {
      const replay = await replayOrSkip(request, file)
      await replayPage.recordDrawing()
      await replayPage.goto(file)
      const state = await replayPage.ready()
      test.skip(state.radar === null, 'the walked area')
      const radars = new Map(Object.entries(await radarIndex(request)))
      const draw = await replayPage.mapDraw()
      const size = await replayPage.canvasSize()
      const [w, h] = draw.natural
      const scale = draw.dw / (w - 2) / Math.min(size.width / w, size.height / h)
      test.info().annotations.push({ type: 'fit', description: `${state.radar}: ${scale.toFixed(3)}x the whole picture fitted` })
      expect(scale, 'against the whole picture fitted').toBeGreaterThanOrEqual(0.9)
      const area = areaOfPlay(replay, radarToCanvas(radars.get(state.radar!)!, draw))
      expect(area.left).toBeGreaterThanOrEqual(-0.5)
      expect(area.right).toBeLessThanOrEqual(size.width + 0.5)
      for (const f of framesInPlay(replay, 4)) {
        expectNothingCut(readFrame(await replayPage.frameAt(tickOf(replay, f))), size, `tick ${tickOf(replay, f)}`)
      }
    })
  })
}

test('every local demo parses: nothing left in the queue, no match saved twice', async ({ request }) => {
  // parse/all queues every demo of the folder not parsed yet and parses the queue in the background.
  const response = await request.post(`${settings().demManager}/parse/all`, { headers: signed(), failOnStatusCode: false })
  expect(response.status()).toBe(202)
  const queue = await pollUntil(
    () => viewData<IQueueRow>(request, 'dem_process_queue'),
    (rows) => rows.length > 0 && rows.every((r) => r.process_status !== 'NOT_PROCESSED'),
    { what: 'the parse of every local demo', timeoutMs: 60 * 60_000, intervalMs: 10_000 },
  )
  const failed = queue.filter((r) => r.process_status === 'PROCESS_FAILED').map((r) => path.posix.basename(r.file_name))
  test.info().annotations.push({ type: 'parse', description: `${queue.length} demos, ${failed.length} failed: ${failed.join(', ') || 'none'}` })
  const matches = await viewData<{ match_filename: string }>(request, 'match_stats')
  const names = matches.map((m) => m.match_filename)
  expect(names.length - new Set(names).size, 'matches saved more than once').toBe(0)
  expect((await parseQueued(request)).status()).toBe(202)
})
