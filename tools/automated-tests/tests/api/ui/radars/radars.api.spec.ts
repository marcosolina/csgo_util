import { test, expect } from '../../../../fixtures/test'
import { DEMOS } from '../../../../lib/demos'
import { floorShare } from '../../../../lib/floor'
import type { IReplay } from '../../../../lib/replay'
import { settings } from '../../../../lib/settings'
import { waitForReplay } from '../../../../services/dem-manager/replays'
import { meshIndex, radarIndex, radarPicture } from '../../../../services/ui/maps'

// The maps the UI serves for the replays: every file its indexes list is there, at the size they say,
// and our games' players stand on the drawn floor of the radar each game is drawn on (95% of their
// positions, as tools/radars/check-radars.ts --min 95 asks; a radar with wrong numbers puts them off it).

test('every radar and mesh the indexes list is served, each picture at its size', async ({ request }) => {
  test.setTimeout(120_000)
  const radars = await radarIndex(request)
  expect(Object.keys(radars).length).toBeGreaterThan(50)
  for (const [key, entry] of Object.entries(radars)) {
    const picture = await radarPicture(request, entry.image)
    expect([picture.width, picture.height], `${key}: ${entry.image}`).toEqual([entry.width, entry.height])
  }
  const meshes = await meshIndex(request)
  for (const [key, entry] of Object.entries(meshes)) {
    const response = await request.head(`${settings().ui}/navmeshes/${encodeURIComponent(entry.file)}`)
    expect(response.status(), `${key}: ${entry.file}`).toBe(200)
  }
})

test("a Workshop map's radar and mesh come from the same item", async ({ request }) => {
  // A mesh from a Workshop item has its radar from that item. An official mesh may sit beside a radar an
  // alias took from an item (Debris: the game ships its mesh, not its radar).
  const radars = new Map(Object.entries(await radarIndex(request)))
  let compared = 0
  for (const [key, mesh] of Object.entries(await meshIndex(request))) {
    const radar = radars.get(key)
    if (!radar || !mesh.workshop_id) continue
    expect(radar.workshop_id, key).toBe(mesh.workshop_id)
    compared++
  }
  expect(compared).toBeGreaterThan(10)
})

const FLOOR_DEMOS = [DEMOS.quickInferno, DEMOS.lakeOld, DEMOS.lakeNew, DEMOS.rush, DEMOS.chalice, DEMOS.dogtown]
const MIN_ON_FLOOR = 0.95

for (const demo of FLOOR_DEMOS) {
  test(`${demo.file}: the players stand on the drawn floor of its radar`, async ({ request }) => {
    const replay = (await waitForReplay(request, demo.file)).json as IReplay
    const radars = new Map(Object.entries(await radarIndex(request)))
    // The entry the page draws the game on (lib/demos.ts; the radar-choice tests check the page picks it).
    const key = demo.radar!
    const entry = radars.get(key)
    expect(entry, `${key} in radars.json`).toBeDefined()
    const { share, positions } = await floorShare(request, replay, entry!)
    expect(positions).toBeGreaterThan(0)
    expect(share, `${key}: the share of positions on the drawn floor`).toBeGreaterThanOrEqual(MIN_ON_FLOOR)
  })
}
