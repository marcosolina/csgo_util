import type { Page } from '@playwright/test'
import { PNG } from 'pngjs'

/**
 * The 3D view (IX-102) on the test's side. The graphics card's drawing cannot be read as the players' canvas is, so the
 * page tells what it drew last (`window.__ixigoReplay3d`, contents/replay/view3d): where its camera is and what stands on
 * the map. The tests compare that with the demo, put it on the screen with the projection below, their own, and look at
 * the pixels there.
 */
export interface IStanding {
  /** Its foot in the world, x, y, z, moved with its floor. */
  at: [number, number, number]
  /** Its height in game units. */
  size: number
  /** Radians. */
  yaw: number
}

export interface IThreeDrawn {
  /** The camera's matrix, column by column. */
  matrix: number[]
  /** How the map is held. */
  turn: number
  tilt: number
  zoom: number
  /** From 0, the flat map, to 1. */
  change: number
  /** The replay's time it shows. */
  seconds: number
  /** The real map is drawn (IX-130), open at the floor of this number, or with its floors apart (null); not there while the ground is drawn instead. */
  real?: { open: number | null }
  /** The living, each with the player's index in the replay, then the killed not long ago. */
  living: (IStanding & { player: number; isElsewhere: boolean; isChosen: boolean })[]
  fallen: (IStanding & { dead: number })[]
  outlines: (IStanding & { team: number; ink: number })[]
  /** Fires and scorch marks lying on the ground: the middle of each one's squares, moved with its floor. */
  decals: [number, number, number][]
  puffs: { at: [number, number, number]; radius: number; opacity: number }[]
  flames: { at: [number, number, number]; height: number; opacity: number }[]
}

/** How far apart the floors are pulled, in game units (Marco, 2026-12-22). */
export const PULL = 700
/** The men stand this much over their ground, in game units, so that a slope does not hide their ring. */
export const OVER_GROUND = 3

/** Where the camera puts a point of the world on the canvas, in CSS pixels. */
export const projectionOf =
  ({ matrix: m }: IThreeDrawn, canvas: { width: number; height: number }) =>
  ([x, y, z]: [number, number, number]): [number, number] => {
    const row = (r: number) => m.at(r)! * x + m.at(4 + r)! * y + m.at(8 + r)! * z + m.at(12 + r)!
    return [((row(0) / row(3) + 1) * canvas.width) / 2, ((1 - row(1) / row(3)) * canvas.height) / 2]
  }

/** How many CSS pixels a game unit takes at a point of the world, across the line of sight. */
export const scaleOf = (drawn: IThreeDrawn, canvas: { width: number; height: number }) => {
  const toCanvas = projectionOf(drawn, canvas)
  const right = [0, 4, 8].map((i) => drawn.matrix.at(i)! / Math.hypot(drawn.matrix.at(0)!, drawn.matrix.at(4)!, drawn.matrix.at(8)!))
  return ([x, y, z]: [number, number, number]): number => {
    const [ax, ay] = toCanvas([x, y, z])
    const [bx, by] = toCanvas([x + right[0], y + right[1], z + right[2]])
    return Math.hypot(bx - ax, by - ay)
  }
}

/** How far up or down something is drawn from a point of the demo, and how many pixels it is from there at the best: 0 up where a map has one floor. */
export function liftOf(toCanvas: ReturnType<typeof projectionOf>, [x, y, z]: [number, number, number], seen: { x: number; y: number }[], floors: number[]): { lift: number; pixels: number } {
  let best = { lift: 0, pixels: Infinity }
  // A little past the outermost floors, to tell what is over or under them
  const [from, to] = floors.length > 1 ? [Math.min(...floors) * PULL - 150, Math.max(...floors) * PULL + 150] : [0, 0]
  for (let lift = from; lift <= to; lift += 5) {
    const [px, py] = toCanvas([x, y, z + lift])
    for (const at of seen) {
      const pixels = Math.hypot(at.x - px, at.y - py)
      if (pixels < best.pixels) best = { lift, pixels }
    }
  }
  return best
}

/** The page as the screen shows it, to look at the colour of its places (CSS pixels of the window). */
export async function screenOf(page: Page): Promise<(x: number, y: number) => [number, number, number]> {
  const shot = PNG.sync.read(await page.screenshot())
  // The window's own width: a visible run has no fixed one
  const ratio = shot.width / (await page.evaluate(() => window.innerWidth))
  return (x, y) => {
    const i = (Math.min(shot.height - 1, Math.max(0, Math.floor(y * ratio))) * shot.width + Math.min(shot.width - 1, Math.max(0, Math.floor(x * ratio)))) * 4
    return [shot.data.at(i)!, shot.data.at(i + 1)!, shot.data.at(i + 2)!]
  }
}
