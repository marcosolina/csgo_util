import { test, expect } from '../../../fixtures/test'
import { DEMOS } from '../../../lib/demos'
import { areaOfPlay, expectNothingCut } from '../../../lib/fit'
import { radarToCanvas, readFrame } from '../../../lib/probe/frame'
import { framesInPlay, tickOf, type IReplay } from '../../../lib/replay'
import { settings } from '../../../lib/settings'
import { waitForReplay } from '../../../services/dem-manager/replays'
import type { ReplayPage } from '../../../pages/ReplayPage'

// The map fitted to the space the page leaves it (IX-054): the area of play, not the radar's whole
// picture, is what fills the canvas; nothing a player shows (dot, name, icon) is cut by the canvas's
// edges; a resized window fits again. Without copying the page's rule: the picture's place is read
// from the page's own drawing and the area of play from the demo, and the map's size is compared with
// the whole picture fitted to the canvas (the page before IX-054). On a wide canvas the games whose
// play sits far from the picture's edges are drawn much larger than that (round 3 of IX-054 measured
// 1.19x to 1.77x on the PC); nothing is drawn markedly smaller (Dust II's players at the picture's top
// edge leave it at 0.99x, by the names' room). The part of the map the page fitted (its view, which the
// map canvas carries as `data-view`), projected through the picture's place, fills the canvas between
// two opposite edges and is centred the other way, both within the room the page keeps for the players'
// names and icons (at most 48 px at an edge, and it moves the view off centre only as far as they need).
const FIT_DEMOS: { demo: (typeof DEMOS)[keyof typeof DEMOS]; gains: boolean }[] = [
  { demo: DEMOS.nuke, gains: true },
  { demo: DEMOS.dust2, gains: false },
  { demo: DEMOS.bank, gains: true },
  { demo: DEMOS.mirageFit, gains: true },
  { demo: DEMOS.chalice, gains: true },
]
/** The least the map may be, against the whole picture fitted. */
const NEVER_UNDER = 0.98
/** The least a game that gains is, on a canvas at least 1.5 times as wide as high. */
const WIDE_GAIN = 1.15
/** The most room the page keeps at an edge for the names and icons, in CSS pixels. */
const LABEL_ROOM = 50

type Radars = Record<string, { pos_x: number; pos_y: number; scale: number }>

async function checkFit(replayPage: ReplayPage, replay: IReplay, radars: Radars, map: string, gains: boolean, label: string) {
  const size = await replayPage.canvasSize()
  const draw = await replayPage.mapDraw()
  const toCanvas = radarToCanvas(new Map(Object.entries(radars)).get(map)!, draw)
  const area = areaOfPlay(replay, toCanvas)
  // Against the whole picture fitted to the canvas: canvas pixels per picture pixel, drawn and whole.
  const [w, h] = draw.natural
  const scale = draw.dw / (w - 2) / Math.min(size.width / w, size.height / h)
  expect(scale, `${label}: the map's size against the whole picture fitted`).toBeGreaterThanOrEqual(NEVER_UNDER)
  if (gains && size.width / size.height >= 1.5) {
    expect(scale, `${label}: on a wide canvas, against the whole picture fitted`).toBeGreaterThanOrEqual(WIDE_GAIN)
  }
  // The view fills the canvas between two opposite edges and is centred the other way.
  const view = await replayPage.view()
  expect(view, `${label}: the view the page fitted (data-view)`).not.toBeNull()
  const [left, top] = toCanvas(view!.minX, view!.maxY)
  const [right, bottom] = toCanvas(view!.maxX, view!.minY)
  const gaps = { left, right: size.width - right, top, bottom: size.height - bottom }
  for (const [edge, gap] of Object.entries(gaps)) expect(gap, `${label}: the view past the ${edge} edge`).toBeGreaterThanOrEqual(-0.5)
  const across = gaps.left <= LABEL_ROOM && gaps.right <= LABEL_ROOM
  const down = gaps.top <= LABEL_ROOM && gaps.bottom <= LABEL_ROOM
  expect(across || down, `${label}: the view reaches two opposite edges (gaps ${JSON.stringify(gaps)})`).toBe(true)
  const offCentre = down && !across ? Math.abs(gaps.left - gaps.right) / 2 : across && !down ? Math.abs(gaps.top - gaps.bottom) / 2 : 0
  expect(offCentre, `${label}: the view off centre the other way, in px (gaps ${JSON.stringify(gaps)})`).toBeLessThanOrEqual(LABEL_ROOM)
  // The area of play is inside the canvas.
  expect(area.left, `${label}: the area of play's left`).toBeGreaterThanOrEqual(-0.5)
  expect(area.right, `${label}: the area of play's right`).toBeLessThanOrEqual(size.width + 0.5)
  expect(area.top, `${label}: the area of play's top`).toBeGreaterThanOrEqual(-0.5)
  expect(area.bottom, `${label}: the area of play's bottom`).toBeLessThanOrEqual(size.height + 0.5)
  for (const f of framesInPlay(replay, 8)) {
    expectNothingCut(readFrame(await replayPage.frameAt(tickOf(replay, f))), size, `${label}, tick ${tickOf(replay, f)}`)
  }
}

for (const { demo, gains } of FIT_DEMOS) {
  test(`${demo.file}: the area of play fitted, nothing cut, and again after a resize`, async ({ page, request, replayPage }) => {
    test.setTimeout(120_000)
    const replay = (await waitForReplay(request, demo.file)).json as IReplay
    const radars = (await (await request.get(`${settings().ui}/radars/radars.json`)).json()) as Radars
    await replayPage.recordDrawing()
    await replayPage.goto(demo.file)
    await replayPage.ready()
    await checkFit(replayPage, replay, radars, demo.map, gains, 'as opened')

    // A smaller window, as a laptop's: the map fits again.
    const before = await replayPage.mapDraw()
    const viewport = page.viewportSize()!
    await page.setViewportSize({ width: Math.round(viewport.width * 0.7), height: Math.round(viewport.height * 0.75) })
    await expect.poll(async () => JSON.stringify(await replayPage.mapDraw()), 'the map drawn again for the new size').not.toBe(JSON.stringify(before))
    await checkFit(replayPage, replay, radars, demo.map, gains, 'resized')
  })
}

test('a game whose only player never moves is not zoomed into one point', async ({ request, replayPage }) => {
  const demo = DEMOS.onePosition
  await waitForReplay(request, demo.file)
  await replayPage.recordDrawing()
  await replayPage.goto(demo.file)
  await replayPage.ready()
  const size = await replayPage.canvasSize()
  const draw = await replayPage.mapDraw()
  // The whole radar picture is at most a few canvases wide (it once was 44,000 times too large).
  expect(draw.dw / size.width, 'the picture as drawn, in canvas widths').toBeLessThan(5)
  expect(draw.dh / size.height, 'the picture as drawn, in canvas heights').toBeLessThan(5)
})
