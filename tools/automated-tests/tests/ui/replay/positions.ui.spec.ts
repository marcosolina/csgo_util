import { test, expect } from '../../../fixtures/test'
import { DEMOS } from '../../../lib/demos'
import { radarToCanvas, readFrame } from '../../../lib/probe/frame'
import { deathsSoFar, framesInPlay, livingAt, tickOf, type IReplay } from '../../../lib/replay'
import { settings } from '../../../lib/settings'
import { waitForReplay } from '../../../services/dem-manager/replays'

// Every living player drawn where the demo puts them: a dot in the team's colour on the radar, at the
// game position projected through the radar's own numbers (radars.json) onto where the page drew the
// picture; the facing line along the player's yaw; the name above; an X in the team's colour where each
// player of the round so far died. At moments spread over the game, paused on a frame's tick.
const TOLERANCE_PX = 0.5

for (const demo of [DEMOS.quickInferno, DEMOS.longInferno]) {
  test(`${demo.file}: the players are drawn where the demo puts them`, async ({ request, replayPage }) => {
    test.setTimeout(120_000)
    const replay = (await waitForReplay(request, demo.file)).json as IReplay
    const radars = (await (await request.get(`${settings().ui}/radars/radars.json`)).json()) as Record<string, { pos_x: number; pos_y: number; scale: number }>

    await replayPage.recordDrawing()
    await replayPage.goto(demo.file)
    const { radar } = await replayPage.ready()
    expect(radar).toBe(demo.map)
    const numbers = new Map(Object.entries(radars)).get(demo.map)!

    for (const f of framesInPlay(replay, 6)) {
      const tick = tickOf(replay, f)
      const drawn = readFrame(await replayPage.frameAt(tick))
      // Where the radar picture lay when this frame was drawn.
      const toCanvas = radarToCanvas(numbers, drawn.map!)
      const living = livingAt(replay, f)
      expect(drawn.dots, `tick ${tick}: one dot per living player`).toHaveLength(living.length)

      for (const p of living) {
        const [x, y] = toCanvas(p.x, p.y)
        const dot = drawn.dots.filter((d) => d.team === p.team).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0]
        const where = `tick ${tick}, ${p.player.name}`
        expect(dot, where).toBeDefined()
        expect(Math.hypot(dot.x - x, dot.y - y), `${where}: pixels from the demo's position`).toBeLessThan(TOLERANCE_PX)

        expect(dot.facing, `${where}: a facing line`).not.toBeNull()
        const drawnYaw = (Math.atan2(-(dot.facing!.y - dot.y), dot.facing!.x - dot.x) * 180) / Math.PI
        const off = Math.abs((((drawnYaw - p.yaw) % 360) + 540) % 360 - 180)
        expect(off, `${where}: degrees between the facing line and the yaw`).toBeLessThan(0.5)

        const name = drawn.texts.find((t) => t.y < dot.y && dot.y - t.y < 40 && Math.abs(t.x - dot.x) < 60 && p.player.name.startsWith(t.text.replace(/…$/, '')))
        expect(name, `${where}: the name above the dot`).toBeDefined()
      }

      const deaths = deathsSoFar(replay, tick)
      expect(drawn.crosses, `tick ${tick}: one X per death of the round so far`).toHaveLength(deaths.length)
      for (const death of deaths) {
        const [x, y] = toCanvas(death.x!, death.y!)
        expect(drawn.crosses.some((c) => Math.hypot(c.x - x, c.y - y) < TOLERANCE_PX), `tick ${tick}: an X where player ${death.victim} died`).toBe(true)
      }
    }
  })
}
