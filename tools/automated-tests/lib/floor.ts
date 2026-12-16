import type { APIRequestContext } from '@playwright/test'
import { radarPicture, type IRadarEntry } from '../services/ui/maps'
// The radar check's own floor rule (tools/radars, check-radars.ts): the same pixels count as drawn floor.
import { drawnMask, floorImage, grow, toPixel } from '../../radars/measure'
import { frameOf, livingAt, type IReplay } from './replay'

/** Ticks between two positions measured, as check-radars' default (`--every 128`). */
const EVERY_TICKS = 128

/**
 * The share of the living players' positions on the radar's drawn floor, measured as check-radars does:
 * a position every 128 ticks from the first round's freeze end to the last round's end, each on the
 * picture of the floor its height is on (a two-floor map's lower floor has its own), with
 * tools/radars/measure.ts's rule for drawn floor and the 2 pixels a position may be off it.
 */
export async function floorShare(request: APIRequestContext, replay: IReplay, entry: IRadarEntry): Promise<{ share: number; positions: number }> {
  const masks = new Map<string, { width: number; height: number; near: Uint8Array }>()
  const maskOf = async (image: string) => {
    let mask = masks.get(image)
    if (!mask) {
      const picture = await radarPicture(request, image)
      mask = { width: picture.width, height: picture.height, near: grow(drawnMask(picture), picture.width, picture.height) }
      masks.set(image, mask)
    }
    return mask
  }
  const starts = replay.rounds.map((r) => r.freezeEndTick ?? r.startTick)
  const ends = replay.rounds.map((r) => r.endTick)
  let on = 0
  let positions = 0
  if (starts.length === 0) return { share: 1, positions: 0 }
  for (let tick = Math.min(...starts); tick < Math.max(...ends); tick += EVERY_TICKS) {
    const f = frameOf(replay, tick)
    if (f < 0 || f >= replay.frameCount) continue
    for (const p of livingAt(replay, f)) {
      const { width, height, near } = await maskOf(floorImage(entry, p.z))
      const [px, py] = toPixel(entry, p.x, p.y)
      positions++
      if (px >= 0 && py >= 0 && px < width && py < height && near.at(py * width + px) === 1) on++
    }
  }
  return { share: positions === 0 ? 1 : on / positions, positions }
}
