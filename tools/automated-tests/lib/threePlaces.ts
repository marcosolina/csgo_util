import { GRENADE_COLOURS, type IFrameContent } from './probe/frame'
import { pathOf, PATH_EVERY, positionAt, type IReplay } from './replay'
import { liftOf, OVER_GROUND, projectionOf, PULL, scaleOf, type IThreeDrawn } from './three'

type Point = [number, number, number]

/** How long the page shows a paused replay's shot or hit, kill and burst, in ticks (playback/moment.ts, grenadeMoment.ts), and an explosion, in seconds. */
const SHOT_TICKS = 8
const KILL_TICKS = 64
const BURST_TICKS = 24
const EXPLOSION_SECONDS = 1.5
/** The line of a bullet that hit nobody is this long, and an HE's ring grows to this reach, in game units (canvas/drawGrenades.ts). */
const MISS_UNITS = 1000
const HE_UNITS = 200
/** This near, in CSS pixels, is at its place; the far end of a miss, whose height on the screen depends on the camera, a little more. */
const NEAR = 1.5
const NEAR_MISS = 14

/**
 * What a moment of the 3D view shows over its map away from where the demo puts it, in words: the bullets' lines from the
 * body of who fired to the body hit or along the bullet's way, the red rings on who was hit, the kills' lines and white
 * rings, the grenades in the air on their paths, the bursts, the halos of the blinded, the rings of a plant, a defuse and
 * the bomb's time, and the explosion. Everything drawn must be at one of the places the demo has for its kind.
 */
export function outOfPlace(replay: IReplay, tick: number, floors: number[], drawn: IThreeDrawn, content: IFrameContent, canvas: { width: number; height: number }): string[] {
  const toCanvas = projectionOf(drawn, canvas)
  const second = replay.demo.tickRate
  const recent = <T extends { tick: number }>(events: T[], ticks: number) => events.filter((e) => e.tick <= tick && tick - e.tick < ticks)
  /** The pixels from something drawn to a place; without one, no end of them */
  const from = (x: number, y: number, place: [number, number] | null) => (place === null ? Infinity : Math.hypot(place[0] - x, place[1] - y))
  const nearest = <T>(all: T[], pixels: (one: T) => number) => Math.min(Infinity, ...all.map(pixels))
  // Also of the seconds between a round's last kill and the next round
  const round = replay.rounds.findLast((r) => r.startTick <= tick)
  const deaths = replay.kills.filter((k) => k.tick <= tick && k.tick >= (round?.startTick ?? 0) && k.x !== null && k.y !== null && k.z !== null)

  /** The middle of a player's body at a point, on the floor their man stands or lies on and as high as he is; null for who is not there */
  const bodyAt = (player: number, at: Point | null): [number, number] | null => {
    if (!at) return null
    const now = positionAt(replay, player, tick)
    const man = drawn.living.find((m) => m.player === player)
    if (man && now) return toCanvas([at[0], at[1], at[2] + man.at[2] - OVER_GROUND - now[2] + man.size / 2])
    const death = deaths.findLast((k) => k.victim === player)
    const fallen = death && drawn.fallen.find((m) => Math.hypot(m.at[0] - death.x!, m.at[1] - death.y!) < 0.1)
    return fallen ? toCanvas([at[0], at[1], at[2] + Math.round((fallen.at[2] - death.z!) / PULL) * PULL + fallen.size / 2]) : null
  }
  /** The pixels from something drawn to a place, on one of the map's floors or on its way between two */
  const over = (x: number, y: number, at: Point) => liftOf(toCanvas, at, [{ x, y }], floors).pixels

  const wrong: string[] = []
  const check = (what: string, x: number, y: number, pixels: number, most = NEAR) => {
    if (pixels >= most) wrong.push(`${what} at ${Math.round(x)}, ${Math.round(y)}, ${pixels.toFixed(1)} pixels from its place`)
  }

  for (const line of content.tracers) {
    const ways = recent(replay.shots, SHOT_TICKS).flatMap((shot) => {
      const start = positionAt(replay, shot.player, shot.tick)
      if (!start) return []
      const away = from(line.x0, line.y0, bodyAt(shot.player, start))
      const hits = replay.hits.filter((h) => h.tick === shot.tick && h.attacker === shot.player && h.victim !== shot.player && h.item != null)
      if (hits.length > 0) return hits.map((h) => Math.max(away, from(line.x1, line.y1, bodyAt(h.victim, positionAt(replay, h.victim, h.tick)))))
      const [yaw, pitch] = [(shot.yaw * Math.PI) / 180, (shot.pitch * Math.PI) / 180]
      const down = Math.min(1, Math.max(-1, Math.tan(pitch)))
      const end = bodyAt(shot.player, [start[0] + Math.cos(yaw) * MISS_UNITS, start[1] + Math.sin(yaw) * MISS_UNITS, start[2] - down * MISS_UNITS])
      return [Math.max(away, (from(line.x1, line.y1, end) * NEAR) / NEAR_MISS)]
    })
    check("a bullet's line", line.x0, line.y0, nearest(ways, (pixels) => pixels))
  }
  for (const ring of content.hitRings) check("a hit's ring", ring.x, ring.y, nearest(recent(replay.hits, SHOT_TICKS), (h) => from(ring.x, ring.y, bodyAt(h.victim, positionAt(replay, h.victim, tick)))))

  const kills = recent(replay.kills, KILL_TICKS).filter((k) => k.x !== null && k.y !== null && k.z !== null)
  const placeOf = (kill: (typeof kills)[number]) => bodyAt(kill.victim, [kill.x!, kill.y!, kill.z!])
  for (const line of content.killLines) {
    const byPlayers = kills.filter((k) => k.attacker !== null)
    check("a kill's line", line.x0, line.y0, nearest(byPlayers, (k) => Math.max(from(line.x1, line.y1, placeOf(k)), from(line.x0, line.y0, bodyAt(k.attacker!, positionAt(replay, k.attacker!, k.tick))))))
  }
  for (const ring of content.whiteRings) check("a headshot's ring", ring.x, ring.y, nearest(kills.filter((k) => k.headshot), (k) => from(ring.x, ring.y, placeOf(k))))

  for (const disc of content.discs) {
    if (![...GRENADE_COLOURS.values()].includes(disc.style)) continue
    const flying = replay.grenades.flatMap((g) => {
      const points = pathOf(g)
      const step = (tick - g.throwTick) / PATH_EVERY
      const start = GRENADE_COLOURS.get(g.type) === disc.style && step >= 0 && tick <= g.landTick ? points.at(Math.floor(step)) : undefined
      if (!start) return []
      const end = points.at(Math.min(points.length - 1, Math.floor(step) + 1))!
      return [start.map((value, axis) => value + (end.at(axis)! - value) * (step - Math.floor(step))) as Point]
    })
    check('a grenade in the air', disc.x, disc.y, nearest(flying, (at) => over(disc.x, disc.y, at)))
  }

  const bursts = replay.grenades.flatMap((g) => (g.detonateTick !== null && g.x !== null && g.y !== null && g.z !== null ? [{ type: g.type, tick: g.detonateTick, at: [g.x, g.y, g.z] as Point }] : []))
  const flashes = recent(bursts.filter((b) => b.type === 'flash'), BURST_TICKS)
  const scale = scaleOf(drawn, canvas)
  for (const ring of content.rings.filter((r) => r.style === GRENADE_COLOURS.get('he'))) {
    const he = recent(bursts.filter((b) => b.type === 'he'), BURST_TICKS)
    check("an HE's burst", ring.x, ring.y, nearest(he, (b) => over(ring.x, ring.y, b.at)))
    // Nor is it smaller or larger than it reaches
    const burst = he.find((b) => over(ring.x, ring.y, b.at) < NEAR)
    const reach = burst ? HE_UNITS * scale(burst.at) * (1 - (1 - (tick - burst.tick) / BURST_TICKS) ** 3) : 0
    if (reach > 12 && Math.abs(ring.r / reach - 1) > 0.1) wrong.push(`an HE's burst ${Math.round(ring.r)} pixels wide, not ${Math.round(reach)}`)
  }
  for (const ray of content.rays) check("a flashbang's ray", ray.x, ray.y, nearest(flashes, (b) => over(ray.x, ray.y, b.at)))

  const plant = replay.bombEvents.findLast((e) => e.kind === 'plant' && e.tick <= tick && e.x !== null && e.y !== null && e.z !== null)
  const bomb: Point[] = plant ? [[plant.x!, plant.y!, plant.z!]] : []
  const hasExploded = recent(replay.bombEvents.filter((e) => e.kind === 'explode'), EXPLOSION_SECONDS * second).length > 0
  const blinded = replay.blinds.filter((b) => b.tick <= tick && tick - b.tick < b.duration * second)
  for (const glow of content.glows) {
    const places = [...flashes.map((b) => b.at), ...(hasExploded ? bomb : [])]
    check('a glow', glow.x, glow.y, Math.min(nearest(places, (at) => over(glow.x, glow.y, at)), nearest(blinded, (b) => from(glow.x, glow.y, bodyAt(b.player, positionAt(replay, b.player, tick))))))
  }
  const atWork = recent(replay.bombEvents.filter((e) => (e.kind === 'plant_start' || e.kind === 'defuse_start') && e.player !== null), 11 * second)
  for (const arc of content.progressArcs) {
    check('a ring of progress', arc.x, arc.y, Math.min(nearest(bomb, (at) => over(arc.x, arc.y, at)), nearest(atWork, (e) => from(arc.x, arc.y, bodyAt(e.player!, positionAt(replay, e.player!, tick))))))
  }
  return wrong
}
