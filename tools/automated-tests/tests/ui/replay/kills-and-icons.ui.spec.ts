import { readFileSync } from 'node:fs'
import path from 'node:path'
import { test, expect } from '../../../fixtures/test'
import { DEMOS } from '../../../lib/demos'
import { radarToCanvas, readFrame } from '../../../lib/probe/frame'
import { framesInPlay, livingAt, tickOf, type IReplay } from '../../../lib/replay'
import { settings } from '../../../lib/settings'
import { waitForReplay } from '../../../services/dem-manager/replays'

// Shots, hits and kills, and the weapon in each player's hand: a hit draws a red ring around the player
// hit and its shot a tracer from the shooter to them; a headshot kill draws its white ring where the
// victim died, wider than the red ring of the killing hit drawn over it (it was once hidden under it),
// and a kill line ending there; the icon above each name is the one weapons.json gives for the item the
// demo says is in the player's hand. The page's sizes: a hit ring 1.6 dot radii, a headshot ring 2.3
// (canvas/drawEvents.ts).
type Radars = Record<string, { pos_x: number; pos_y: number; scale: number }>
const WEAPONS = JSON.parse(
  readFileSync(path.resolve(import.meta.dirname, '../../../../../services/IxigoUi/src/reactapp/public/weapons/weapons.json'), 'utf8'),
) as { items: Record<string, string>; icons: Record<string, { paths: { d: string }[] }> }
const iconOfItem = (item: number) => {
  const name = new Map(Object.entries(WEAPONS.items)).get(String(item))
  return name ? new Map(Object.entries(WEAPONS.icons)).get(name)?.paths[0].d : undefined
}
const demo = DEMOS.longInferno
const HIT_RING = 1.6

test('a headshot kill draws its ring and its line where the victim died', async ({ request, replayPage }) => {
  test.setTimeout(120_000)
  const replay = (await waitForReplay(request, demo.file)).json as IReplay
  const radars = (await (await request.get(`${settings().ui}/radars/radars.json`)).json()) as Radars
  const headshots = replay.kills.filter((k) => k.headshot && k.attacker !== null && k.attacker !== k.victim && k.x !== null && k.y !== null)
  expect(headshots.length, 'headshot kills in the game').toBeGreaterThanOrEqual(3)

  await replayPage.recordDrawing()
  await replayPage.goto(demo.file)
  await replayPage.ready()
  const numbers = new Map(Object.entries(radars)).get(demo.map)!

  for (const kill of headshots.slice(0, 3)) {
    const drawn = readFrame(await replayPage.frameAt(kill.tick + replay.sampleEvery))
    const [x, y] = radarToCanvas(numbers, drawn.map!)(kill.x!, kill.y!)
    const where = `the headshot at tick ${kill.tick}`
    expect(drawn.whiteRings.some((r) => Math.hypot(r.x - x, r.y - y) < 0.5), `${where}: a white ring where the victim died`).toBe(true)
    expect(drawn.killLines.some((l) => Math.hypot(l.x1 - x, l.y1 - y) < 0.5), `${where}: a kill line ending there`).toBe(true)
  }
})

test('a hit draws a red ring around the player hit, and its shot a tracer from the shooter to them', async ({ request, replayPage }) => {
  test.setTimeout(120_000)
  const replay = (await waitForReplay(request, demo.file)).json as IReplay
  const radars = (await (await request.get(`${settings().ui}/radars/radars.json`)).json()) as Radars
  const numbers = new Map(Object.entries(radars)).get(demo.map)!
  // A bullet's hit on a frame's tick, both players alive then: every position is the demo's own.
  const alive = (player: number, f: number) => replay.players.at(player)?.alive.at(f) === 1
  const hits = replay.hits.filter((h) => {
    const f = (h.tick - replay.firstTick) / replay.sampleEvery
    return (
      h.attacker !== null &&
      h.attacker !== h.victim &&
      h.item != null &&
      Number.isInteger(f) &&
      alive(h.attacker, f) &&
      alive(h.victim, f) &&
      replay.shots.some((s) => s.tick === h.tick && s.player === h.attacker)
    )
  })
  expect(hits.length, 'bullet hits on a frame tick').toBeGreaterThanOrEqual(3)

  await replayPage.recordDrawing()
  await replayPage.goto(demo.file)
  await replayPage.ready()
  for (const hit of hits.slice(0, 3)) {
    const f = (hit.tick - replay.firstTick) / replay.sampleEvery
    const drawn = readFrame(await replayPage.frameAt(hit.tick))
    const toCanvas = radarToCanvas(numbers, drawn.map!)
    const victim = replay.players.at(hit.victim)!
    const shooter = replay.players.at(hit.attacker!)!
    const [vx, vy] = toCanvas(victim.x.at(f)!, victim.y.at(f)!)
    const [sx, sy] = toCanvas(shooter.x.at(f)!, shooter.y.at(f)!)
    const where = `${shooter.name} hitting ${victim.name} at tick ${hit.tick}`
    const dot = drawn.dots.find((d) => Math.hypot(d.x - vx, d.y - vy) < 0.5)
    expect(dot, `${where}: the victim's dot`).toBeDefined()
    expect(
      drawn.hitRings.some((r) => Math.hypot(r.x - vx, r.y - vy) < 0.5 && Math.abs(r.r - HIT_RING * dot!.r) < 0.5),
      `${where}: a red ring around the victim`,
    ).toBe(true)
    expect(
      drawn.tracers.some((t) => Math.hypot(t.x0 - sx, t.y0 - sy) < 0.5 && Math.hypot(t.x1 - vx, t.y1 - vy) < 0.5),
      `${where}: a tracer from the shooter to the victim`,
    ).toBe(true)
  }
})

test('at a headshot, its white ring is wider than the red ring of the killing hit drawn over it', async ({ request, replayPage }) => {
  test.setTimeout(120_000)
  const replay = (await waitForReplay(request, demo.file)).json as IReplay
  const radars = (await (await request.get(`${settings().ui}/radars/radars.json`)).json()) as Radars
  const numbers = new Map(Object.entries(radars)).get(demo.map)!
  const headshots = replay.kills.filter(
    (k) => k.headshot && k.attacker !== null && k.attacker !== k.victim && k.x !== null && k.y !== null && replay.hits.some((h) => h.tick === k.tick && h.victim === k.victim),
  )
  expect(headshots.length, 'headshot kills with their killing hit').toBeGreaterThanOrEqual(3)

  await replayPage.recordDrawing()
  await replayPage.goto(demo.file)
  await replayPage.ready()
  for (const kill of headshots.slice(0, 3)) {
    // The moment of the kill: the killing hit's red ring is drawn too.
    const drawn = readFrame(await replayPage.frameAt(kill.tick))
    const [x, y] = radarToCanvas(numbers, drawn.map!)(kill.x!, kill.y!)
    const where = `the headshot at tick ${kill.tick}`
    const white = drawn.whiteRings.find((r) => Math.hypot(r.x - x, r.y - y) < 0.5)
    const red = drawn.hitRings.filter((r) => Math.hypot(r.x - x, r.y - y) < 2).sort((a, b) => b.r - a.r)[0]
    expect(white, `${where}: the white ring`).toBeDefined()
    expect(red, `${where}: the killing hit's red ring`).toBeDefined()
    expect(white!.r - red!.r, `${where}: pixels the white ring reaches past the red one`).toBeGreaterThanOrEqual(2)
  }
})

test("the icon above each name is the weapon in the player's hand", async ({ request, replayPage }) => {
  test.setTimeout(120_000)
  const replay = (await waitForReplay(request, demo.file)).json as IReplay
  const radars = (await (await request.get(`${settings().ui}/radars/radars.json`)).json()) as Radars
  await replayPage.recordDrawing()
  await replayPage.goto(demo.file)
  await replayPage.ready()
  const numbers = new Map(Object.entries(radars)).get(demo.map)!

  let checked = 0
  for (const f of framesInPlay(replay, 5)) {
    const tick = tickOf(replay, f)
    const drawn = readFrame(await replayPage.frameAt(tick))
    const toCanvas = radarToCanvas(numbers, drawn.map!)
    for (const p of livingAt(replay, f)) {
      const item = p.player.weapon.at(f)
      const expected = item == null ? undefined : iconOfItem(item)
      if (!expected) continue
      const where = `tick ${tick}, ${p.player.name}`
      const [x, y] = toCanvas(p.x, p.y)
      const dot = drawn.dots.find((d) => Math.hypot(d.x - x, d.y - y) < 0.5)
      expect(dot, `${where}: the dot`).toBeDefined()
      // The player's own name, just above the dot (centred on it unless pushed in from a side edge), then
      // the icon centred on that name, just above it.
      const name = drawn.texts
        .filter((t) => t.y < dot!.y && dot!.y - t.y < 40 && Math.abs(t.x - dot!.x) < 60 && p.player.name.startsWith(t.text.replace(/\u2026$/, '')))
        .sort((a, b) => Math.abs(a.x - dot!.x) - Math.abs(b.x - dot!.x))[0]
      expect(name, `${where}: the name`).toBeDefined()
      const icon = drawn.icons
        .filter((i) => i.dy + i.dh <= name!.y && name!.y - (i.dy + i.dh) < 40 && Math.abs(i.dx + i.dw / 2 - name!.x) < 1.5)
        .sort((a, b) => b.dy - a.dy)[0]
      expect(icon, `${where}: an icon above the name`).toBeDefined()
      expect(icon!.d === expected, `${where}: the icon of item ${item}`).toBe(true)
      checked++
    }
  }
  expect(checked, 'players checked').toBeGreaterThan(10)
})
