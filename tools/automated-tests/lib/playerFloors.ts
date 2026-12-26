import type { IFloorTruth } from './mapFloors'
import type { IReplay } from './replay'

/** A player this far from where they were a frame before was moved (a respawn), in game units. */
const MOVED = 300
/** Whoever has not come down by more than this since they last stood on a floor has not left it, in game units. */
const DOWN = 40
/** Whoever has gone up by as much as a storey since then may be on another one, on a roof the mesh has no ground on. */
const UP = 90

/**
 * The floors a player is on in a game, for sure: at a frame with their feet on the mesh's ground of one floor alone it is
 * that one; between two such frames of the same floor they never left it, on a box, on a rail or in a jump; and who dies
 * there died on it. Null where it cannot be told. By the mesh alone (`floorUnder`), somebody on a box over a hole of it
 * would be on the floor far below.
 */
export function playerFloors(replay: IReplay, truth: IFloorTruth, player: number): (frame: number) => number | null {
  const p = replay.players.at(player)!
  const known = new Map<number, number | null>()
  const isPlaced = (f: number) => f >= 0 && f < replay.frameCount && p.alive.at(f) === 1 && p.x.at(f) != null && p.y.at(f) != null && p.z.at(f) != null
  const standsOn = (f: number): number | null => {
    if (!known.has(f)) {
      const on = truth.floorsOn(p.x.at(f)!, p.y.at(f)!, p.z.at(f)!)
      known.set(f, on.length === 1 ? on[0] : null)
    }
    return known.get(f)!
  }
  /** The nearest frame one way with the feet on a floor; null when they die or are moved first. */
  const nearest = (from: number, step: 1 | -1): number | null => {
    for (let f = from; isPlaced(f); f += step) {
      if (standsOn(f) !== null) return f
      const next = f + step
      if (!isPlaced(next) || Math.hypot(p.x.at(next)! - p.x.at(f)!, p.y.at(next)! - p.y.at(f)!) > MOVED) return null
    }
    return null
  }
  return (frame) => {
    if (!isPlaced(frame)) return null
    const before = nearest(frame, -1)
    if (before === null) return null
    const after = nearest(frame, 1)
    if (after === null) {
      const up = p.z.at(frame)! - p.z.at(before)!
      return up >= -DOWN && up < UP ? standsOn(before) : null
    }
    return standsOn(before) === standsOn(after) ? standsOn(before) : null
  }
}
