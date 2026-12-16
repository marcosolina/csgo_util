import { test, expect } from '../../../fixtures/test'
import { DEMOS } from '../../../lib/demos'
import { radarIndex } from '../../../services/ui/maps'

// Which map a replay is drawn on (ADR-006): the radar of the demo's Workshop item when the UI has that
// item's own entry, else the map's; an alias for a map name the demos give differently; the walked
// area with its note when there is no radar, when the radar does not fit the game, or while it loads.
// The radar named by the hook is the one drawn: the picture on the map canvas is that entry's file.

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
    expect(decodeURIComponent(drawn.src?.split('/radars/').at(-1) ?? ''), 'the picture drawn on the map canvas').toBe(entry!.image)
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
