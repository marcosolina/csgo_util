import { test, expect } from '../../../fixtures/test'
import { DEMOS } from '../../../lib/demos'
import { radarToCanvas } from '../../../lib/probe/frame'
import { radarIndex, radarPicture, type IRadarEntry } from '../../../services/ui/maps'

// Which map a replay is drawn on (ADR-006): the radar of the demo's Workshop item when the UI has that
// item's own entry, else the map's; an alias for a map name the demos give differently; the walked
// area with its note when there is no radar, when the radar does not fit the game, or while it loads.
// The radar named by the hook is the one drawn: the map canvas has the colours of that entry's file (the two
// Lakes' files are the same picture: their numbers differ, which positions.ui.spec.ts and the 5% guard check).

type Picture = Awaited<ReturnType<typeof radarPicture>>
/** A picture's colour at a place, over the page's background */
const colourOf = ({ width, data }: Picture, px: number, py: number) => {
  const i = (py * width + px) * 4
  return [0, 1, 2].map((c) => (data.at(i + c)! * data.at(i + 3)! + 18 * (255 - data.at(i + 3)!)) / 255)
}
const isAlike = (one: number[], two: number[]) => one.every((value, c) => Math.abs(value - two.at(c)!) < 6)

/**
 * Places a radar's picture paints in one colour all around, where only that picture is drawn, with their colour: not the
 * floors of a building on it, nor, on a map with storeys all over it (Rush), where its main floor's picture is another
 */
function plainPlaces(entry: IRadarEntry, picture: Picture, main: Picture) {
  const { width, height } = picture
  const colour = (px: number, py: number) => colourOf(picture, px, py)
  const [left, top, right, bottom] = entry.floors_within ?? [0, 0, 0, 0]
  const places: { px: number; py: number; colour: number[] }[] = []
  for (let py = 24; py < height - 24; py += 9) {
    for (let px = 24; px < width - 24; px += 9) {
      if (px > left - 8 && px < right + 8 && py > top - 8 && py < bottom + 8) continue
      const here = colour(px, py)
      const isPlain = [-3, 0, 3].every((dx) => [-3, 0, 3].every((dy) => isAlike(colour(px + dx, py + dy), here) && isAlike(colourOf(main, px + dx, py + dy), here)))
      // Lit ones: the empty ground is the same dark on every map
      if (isPlain && Math.max(...here) > 50) places.push({ px, py, colour: here })
    }
  }
  return places
}

for (const [name, demo, radar] of [
  ['the older Lake item', DEMOS.lakeOld, 'de_lake@3070563536'],
  ['the newer Lake item', DEMOS.lakeNew, 'de_lake'],
  ['Rush, through its alias', DEMOS.rush, 'cs_rush_d_prefab'],
  ['Chalice, with its corrected numbers', DEMOS.chalice, 'de_chalice'],
  ['Dogtown, with its numbers fitted to the mesh', DEMOS.dogtown, 'de_dogtown'],
] as const) {
  test(`${name} is drawn on its radar`, async ({ request, replayPage }) => {
    const entry = new Map(Object.entries(await radarIndex(request))).get(radar)
    expect(entry, `${radar} in radars.json`).toBeDefined()
    await replayPage.recordDrawing()
    await replayPage.goto(demo.file)
    const state = await replayPage.ready()
    expect(state.radar).toBe(radar)
    expect(state.note).toBeNull()
    await expect(replayPage.walkedAreaNote).toHaveCount(0)
    const drawn = await replayPage.mapDraw()
    const toCanvas = radarToCanvas(entry!, drawn)
    const size = await replayPage.canvasSize()
    const main = entry!.floors_within ? undefined : entry!.floors?.find((floor) => floor.name === 'default')
    const places = plainPlaces(entry!, await radarPicture(request, entry!.image), await radarPicture(request, main?.image ?? entry!.image))
      .map((place) => ({ ...place, at: toCanvas(entry!.pos_x + (place.px + 0.5) * entry!.scale, entry!.pos_y - (place.py + 0.5) * entry!.scale) }))
      .filter(({ at: [x, y] }) => x > 2 && y > 2 && x < size.width - 2 && y < size.height - 2)
    expect(places.length, `lit places of ${entry!.image} on the screen`).toBeGreaterThan(40)
    const colours = await replayPage.mapColours(places.map(({ at }) => at))
    const right = colours.filter((drawnColour, i) => drawnColour.every((value, c) => Math.abs(value - places.at(i)!.colour.at(c)!) < 10)).length
    expect(right / places.length, `the share of the ${places.length} places in the colours of ${entry!.image}`).toBeGreaterThan(0.97)
  })
}

test('a map without a radar is drawn as the walked area, with its note', async ({ replayPage }) => {
  await replayPage.goto(DEMOS.cobblestoneCsgo.file)
  const state = await replayPage.ready()
  expect(state.radar).toBeNull()
  expect(state.note).toBe('walkedArea')
  await expect(replayPage.walkedAreaNote).toHaveAttribute('data-note', 'walkedArea')
})

test('a radar the players fall outside of is not drawn, and the note says so', async ({ page, replayPage }) => {
  // The UI's radar of the newer Lake moved far away: every position falls outside it (the 5% guard).
  await page.route('**/radars/radars.json', async (route) => {
    const response = await route.fetch()
    const radars = (await response.json()) as Record<string, { pos_x: number }>
    radars.de_lake.pos_x += 100_000
    await route.fulfill({ response, json: radars })
  })
  await replayPage.goto(DEMOS.lakeNew.file)
  const state = await replayPage.ready()
  expect(state.radar).toBeNull()
  expect(state.note).toBe('radarMismatch')
  await expect(replayPage.walkedAreaNote).toHaveAttribute('data-note', 'radarMismatch')
})

test('a radar still loading after 10 s leaves the walked area, then takes its place', async ({ page, replayPage }) => {
  let release: () => void = () => undefined
  const held = new Promise<void>((resolve) => (release = resolve))
  await page.route('**/radars/radars.json', async (route) => {
    await held
    await route.fallback()
  })
  await replayPage.goto(DEMOS.quickInferno.file)

  // The page shows the replay 10 s after it came, on the walked area.
  const state = await replayPage.ready()
  expect(state.radar).toBeNull()
  expect(state.note).toBe('radarLoading')
  await expect(replayPage.walkedAreaNote).toHaveAttribute('data-note', 'radarLoading')

  release()
  await expect.poll(async () => (await replayPage.hook())?.radar).toBe('de_inferno')
  await expect(replayPage.walkedAreaNote).toHaveCount(0)
})
