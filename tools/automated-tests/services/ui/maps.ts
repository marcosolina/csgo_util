import type { APIRequestContext } from '@playwright/test'
import { PNG } from 'pngjs'
import { settings } from '../../lib/settings'

/** An entry of the UI's radars.json (public/radars, written by tools/radars/extract-radars.ts). */
export interface IRadarEntry {
  image: string
  pos_x: number
  pos_y: number
  scale: number
  width: number
  height: number
  source: 'official' | 'workshop'
  workshop_id?: string
  /** A two-floor map's pictures, by height (the default floor's is `image`). */
  floors?: { name: string; image: string; altitude_min: number; altitude_max: number }[]
  /** The building the floors are of, on the picture: left, top, right, bottom; the rest of the map is one ground. */
  floors_within?: number[]
}

/** An entry of the UI's navmeshes.json (public/navmeshes). */
export interface IMeshEntry {
  file: string
  source: 'official' | 'workshop'
  workshop_id?: string
}

async function json<T>(request: APIRequestContext, path: string): Promise<T> {
  const response = await request.get(`${settings().ui}${path}`)
  if (!response.ok()) throw new Error(`GET ${path} answered ${response.status()}`)
  return (await response.json()) as T
}

export const radarIndex = (request: APIRequestContext) => json<Record<string, IRadarEntry>>(request, '/radars/radars.json')
export const meshIndex = (request: APIRequestContext) => json<Record<string, IMeshEntry>>(request, '/navmeshes/navmeshes.json')

/** A radar picture as the UI serves it (an entry's `image`, or one of its floors'), decoded: four bytes a pixel. */
export async function radarPicture(request: APIRequestContext, image: string): Promise<{ width: number; height: number; data: Uint8Array }> {
  const response = await request.get(`${settings().ui}/radars/${encodeURIComponent(image)}`)
  if (!response.ok()) throw new Error(`GET /radars/${image} answered ${response.status()}`)
  const png = PNG.sync.read(await response.body())
  return { width: png.width, height: png.height, data: png.data }
}
