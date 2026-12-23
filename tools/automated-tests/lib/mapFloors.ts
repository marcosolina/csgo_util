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
  /** The number of the floor whose ground a point stands on, by the mesh's highest area under it; null without one there. */
  floorUnder(x: number, y: number, z: number): number | null
  /** The numbers of the floors whose ground, on the mesh, is right at a height there: the feet of who stands on it. */
  floorsOn(x: number, y: number, z: number): number[]
  /** The middles of a floor's areas on the mesh, by the floor's number: places on its ground for sure. */
  groundOf(floor: number): [number, number, number][]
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
/** Feet this near a ground's height stand on it, in game units. */
const FEET = 12
/** Ground this little above a point is still under it: a step, in game units. */
const STEP = 18
const BACKGROUND = 18

interface IArea {
  xs: number[]
  ys: number[]
  zs: number[]
  /** Its middle height, and its lowest. */
  z: number
  low: number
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
    return { xs: corners.map((v) => vertices.at(v * 3)!), ys: corners.map((v) => vertices.at(v * 3 + 1)!), zs, z: (Math.min(...zs) + Math.max(...zs)) / 2, low: Math.min(...zs) }
  })
}

/** The middle of each area of a map's mesh, x, y, z: places on its ground. */
export const meshPlaces = async (request: APIRequestContext, map: string): Promise<[number, number, number][]> => (await meshAreas(request, map)).map(middleOf)

const middleOf = ({ xs, ys, z }: IArea): [number, number, number] => [xs.reduce((sum, x) => sum + x, 0) / xs.length, ys.reduce((sum, y) => sum + y, 0) / ys.length, z]

/** Whether a point is inside a convex area */
function isOver({ xs, ys }: IArea, x: number, y: number): boolean {
  const sides = xs.map((ax, i) => {
    const j = (i + 1) % xs.length
    return Math.sign((xs.at(j)! - ax) * (y - ys.at(i)!) - (ys.at(j)! - ys.at(i)!) * (x - ax))
  })
  return !(sides.includes(1) && sides.includes(-1))
}

/** Whether a point is outside the building a map's floors are of (Lake's house): everything there is on the main one */
function isOutsideBuilding(entry: IRadarEntry, x: number, y: number): boolean {
  if (!entry.floors_within) return false
  const [left, top, right, bottom] = entry.floors_within
  const [px, py] = [(x - entry.pos_x) / entry.scale, (entry.pos_y - y) / entry.scale]
  return px < left || px > right || py < top || py > bottom
}

/** The height of an area at a point over it, from the triangle of its corners the point is in */
function heightOf({ xs, ys, zs }: IArea, x: number, y: number): number | null {
  const at = (i: number) => ({ x: xs.at(i)!, y: ys.at(i)!, z: zs.at(i)! })
  for (let k = 1; k < xs.length - 1; k++) {
    const [a, b, c] = [at(0), at(k), at(k + 1)]
    const area = (b.y - c.y) * (a.x - c.x) + (c.x - b.x) * (a.y - c.y)
    if (area === 0) continue
    const p = ((b.y - c.y) * (x - c.x) + (c.x - b.x) * (y - c.y)) / area
    const q = ((c.y - a.y) * (x - c.x) + (a.x - c.x) * (y - c.y)) / area
    if (p >= -1e-6 && q >= -1e-6 && p + q <= 1 + 1e-6) return p * a.z + q * b.z + (1 - p - q) * c.z
  }
  return null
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
    floorUnder(x, y, z) {
      if (isOutsideBuilding(entry, x, y)) return 0
      const under = grounds.flat().filter((area) => area.low <= z + STEP && isOver(area, x, y))
      return under.length === 0 ? null : onFloor(Math.max(...under.map((area) => area.z))) - main
    },
    floorsOn(x, y, z) {
      const isOutside = isOutsideBuilding(entry, x, y)
      const on = grounds.flatMap((areas, i) => {
        const isThere = areas.some((area) => area.low <= z + FEET && isOver(area, x, y) && Math.abs((heightOf(area, x, y) ?? Infinity) - z) <= FEET)
        return isThere ? [isOutside ? 0 : i - main] : []
      })
      return [...new Set(on)]
    },
    groundOf: (floor) => grounds.at(floor + main)!.map(middleOf),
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
