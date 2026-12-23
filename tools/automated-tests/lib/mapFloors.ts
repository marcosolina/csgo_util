import type { APIRequestContext } from '@playwright/test'
import { gunzipSync } from 'node:zlib'
import { meshIndex, radarPicture, type IRadarEntry } from '../services/ui/maps'
import { settings } from './settings'

/**
 * The truth the floors' marks are checked against (IX-015), from radars.json, the map's navigation mesh and
 * the pictures of its floors: which floor a height is on, whether the floor shown has ground over or under the
 * place, and otherwise whether the two are drawn alike there. Written apart from the page's own rule, and only
 * where there is no doubt: near a boundary's height, at the edge of the other floor's ground, or where the
 * pictures differ a little, it does not say.
 */
export type Mark = 1 | 0 | -1

export interface IFloorTruth {
  /** The floors' numbers, from the lowest up: 0 is the main one. */
  numbers: number[]
  images: string[]
  pictures: { width: number; height: number; colour: (px: number, py: number) => [number, number, number] }[]
  /** Above, on or below floor `shown` (a number); null where it cannot be said for sure. */
  mark(x: number, y: number, z: number, shown: number): Mark | null
  /** The number of the floor a height is on. */
  floorAt(z: number): number
}

/** A height this close to a boundary between two floors is left out, in game units. */
const NEAR_BOUNDARY = 20
/** The square around a place its colours are compared on, in pixels each way. */
const AROUND = 6
/** Colours no farther apart than this everywhere in it are the same drawing; farther than DIFFERENT on average, another one. */
const SAME = 8
const DIFFERENT = 45
/** Ground of the floor shown right over or under a place, this far in height, puts them on two storeys; none this near, in game units, on one ground. */
const STOREY = 110
const NO_GROUND = 90
const BACKGROUND = 18

interface IArea {
  xs: number[]
  ys: number[]
  z: number
}

/** The mesh's areas (tools/navmesh/README.md), each with its corners and its middle height */
async function meshAreas(request: APIRequestContext, map: string): Promise<IArea[]> {
  const mesh = new Map(Object.entries(await meshIndex(request))).get(map)
  if (!mesh) throw new Error(`${map} has no navigation mesh`)
  const response = await request.get(`${settings().ui}/navmeshes/${encodeURIComponent(mesh.file)}`)
  const body = await response.body()
  const text = body[0] === 0x1f ? gunzipSync(body).toString('utf8') : body.toString('utf8')
  const { vertices, areas } = JSON.parse(text) as { vertices: number[]; areas: number[][] }
  return areas.map((corners) => {
    const zs = corners.map((v) => vertices.at(v * 3 + 2)!)
    return { xs: corners.map((v) => vertices.at(v * 3)!), ys: corners.map((v) => vertices.at(v * 3 + 1)!), z: (Math.min(...zs) + Math.max(...zs)) / 2 }
  })
}

/** Whether a point is inside a convex area */
function isOver({ xs, ys }: IArea, x: number, y: number): boolean {
  const sides = xs.map((ax, i) => {
    const j = (i + 1) % xs.length
    return Math.sign((xs.at(j)! - ax) * (y - ys.at(i)!) - (ys.at(j)! - ys.at(i)!) * (x - ax))
  })
  return !(sides.includes(1) && sides.includes(-1))
}

export async function floorTruth(request: APIRequestContext, entry: IRadarEntry, map: string): Promise<IFloorTruth> {
  const floors = [...(entry.floors ?? [])].sort((a, b) => a.altitude_min - b.altitude_min)
  const main = floors.findIndex((floor) => floor.name === 'default')
  const onFloor = (z: number) => floors.findIndex((floor, i) => z < floor.altitude_max || i === floors.length - 1)
  const grounds = floors.map((): IArea[] => [])
  for (const area of await meshAreas(request, map)) grounds.at(onFloor(area.z))!.push(area)
  // Floors of one building only: their pictures hold it alone, and lie over the map's own
  const map0 = entry.floors_within ? await radarPicture(request, entry.image) : null
  const pictures = await Promise.all(
    floors.map(async (floor) => {
      const { width, height, data } = await radarPicture(request, floor.image)
      // Over the page's background, as the page draws it
      const colour = (px: number, py: number): [number, number, number] => {
        const i = (Math.min(height - 1, Math.max(0, py)) * width + Math.min(width - 1, Math.max(0, px))) * 4
        const under = (c: number) => (map0 ? (map0.data.at(i + c)! * map0.data.at(i + 3)! + BACKGROUND * (255 - map0.data.at(i + 3)!)) / 255 : BACKGROUND)
        const over = (c: number) => (data.at(i + c)! * data.at(i + 3)! + under(c) * (255 - data.at(i + 3)!)) / 255
        return [over(0), over(1), over(2)]
      }
      return { width, height, colour }
    }),
  )
  const compare = (a: number, b: number, px: number, py: number): 'same' | 'different' | null => {
    let most = 0
    let sum = 0
    let count = 0
    for (let y = py - AROUND; y <= py + AROUND; y++) {
      for (let x = px - AROUND; x <= px + AROUND; x++) {
        const one = pictures.at(a)!.colour(x, y)
        const other = pictures.at(b)!.colour(x, y)
        const apart = Math.max(...one.map((value, c) => Math.abs(value - other.at(c)!)))
        most = Math.max(most, apart)
        sum += apart
        count++
      }
    }
    return most <= SAME ? 'same' : sum / count >= DIFFERENT ? 'different' : null
  }
  return {
    numbers: floors.map((_, i) => i - main),
    images: floors.map((floor) => floor.image),
    pictures,
    floorAt: (z) => onFloor(z) - main,
    mark(x, y, z, shown) {
      if (entry.floors_within) {
        const [left, top, right, bottom] = entry.floors_within
        const [px, py] = [(x - entry.pos_x) / entry.scale, (entry.pos_y - y) / entry.scale]
        if (px < left - AROUND || px > right + AROUND || py < top - AROUND || py > bottom + AROUND) return 0
        // At the walls themselves it depends on the pixel
        if (px < left + AROUND || px > right - AROUND || py < top + AROUND || py > bottom - AROUND) return null
      }
      if (floors.slice(1).some((floor) => Math.abs(z - floor.altitude_min) < NEAR_BOUNDARY)) return null
      const on = onFloor(z)
      const at = shown + main
      if (on === at) return 0
      const side = on > at ? 1 : -1
      // The floor shown right above or below: another storey, whatever the colours
      const shownThere = grounds.at(at)!.filter((area) => isOver(area, x, y))
      if (shownThere.length > 0) return shownThere.every((area) => Math.abs(area.z - z) >= STOREY) ? side : null
      if (grounds.at(at)!.some(({ xs, ys }) => Math.min(...xs) < x + NO_GROUND && Math.max(...xs) > x - NO_GROUND && Math.min(...ys) < y + NO_GROUND && Math.max(...ys) > y - NO_GROUND)) return null
      const drawn = compare(on, at, Math.floor((x - entry.pos_x) / entry.scale), Math.floor((entry.pos_y - y) / entry.scale))
      return drawn === null ? null : drawn === 'same' ? 0 : side
    },
  }
}
