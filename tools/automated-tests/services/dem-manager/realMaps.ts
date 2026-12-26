import type { APIRequestContext, APIResponse } from '@playwright/test'
import { settings } from '../../lib/settings'
import { pollUntil } from '../../lib/wait'

/** Where a map stands, as dem-manager says it (its SvcRealMap). */
export interface IRealMapAnswer {
  state: 'READY' | 'WAITING' | 'WAITING_FOR_PLAYERS' | 'MAKING'
  stamp: string | null
  step: string | null
  /** How large a ready map's files are, by their names */
  sizes: Record<string, number> | null
}

/** The real maps the page's checks look at: three floors, a Workshop item's; one floor, the game's own; one without a radar; two with two floors, one of them under slabs nobody walks on, or with boxes under them; and three whose floors we draw. Before them the one that is made again for an arriving demo. */
export const REAL_MAPS = { arriving: 'de_lake@3070563536', lake: 'de_lake@3219506727', mirage: 'de_mirage', cobblestone: 'de_cbble_csgo@3070293560', vertigo: 'de_vertigo', bank: 'de_bank@3070581293', museum: 'cs_museum_d@3276538015', safehouse: 'de_safehouse@3070550406', westwood: 'de_westwood@3108198185' } as const

const baseOf = (route: 'direct' | 'forwarder') => (route === 'direct' ? settings().demManager : `${settings().ui}/services/ixigo-dem-manager/demmanager`)

export function requestRealMap(request: APIRequestContext, name: string, route: 'direct' | 'forwarder' = 'direct'): Promise<APIResponse> {
  return request.get(`${baseOf(route)}/real-maps/${encodeURIComponent(name)}`, { maxRedirects: 0, failOnStatusCode: false })
}

export function requestRealMapFile(request: APIRequestContext, name: string, file: string, stamp: string, route: 'direct' | 'forwarder' = 'direct', part?: number): Promise<APIResponse> {
  return request.get(`${baseOf(route)}/real-maps/${encodeURIComponent(name)}/${file}?v=${encodeURIComponent(stamp)}${part === undefined ? '' : `&part=${part}`}`, { maxRedirects: 0, failOnStatusCode: false })
}

/** A kind of surface of a real map, by its name in the game, and the boxes it is in: least x, y, z, most x, y, z. */
export interface ISurface {
  kind: 'solid' | 'cutout' | 'overlay' | 'water' | 'glass'
  name: string
  boxes: [number, number, number, number, number, number][]
}

/** What a made map is of, as its own file says: where on it something with holes, painted on or wet is to be seen. */
export async function realMapSurfaces(request: APIRequestContext, name: string): Promise<ISurface[]> {
  const response = await requestRealMapFile(request, name, 'map.json', await waitForRealMap(request, name))
  if (response.status() !== 200) throw new Error(`map.json of the real map ${name}: ${response.status()}`)
  const { materials } = (await response.json()) as { materials: { kind: ISurface['kind']; name: string; squares: number[][] }[] }
  // Each square has how many triangles are in it before its box, and how many from afar after it
  return materials.map((m) => ({ kind: m.kind, name: m.name, boxes: m.squares.map((square) => square.slice(1, 7) as ISurface['boxes'][number]) }))
}

/** Asks for a map until it is there; one that is not is made meanwhile, in a minute or two. */
export async function waitForRealMap(request: APIRequestContext, name: string, timeoutMs = 10 * 60_000): Promise<string> {
  const ready = await pollUntil(
    async () => {
      const response = await requestRealMap(request, name)
      if (response.status() !== 200 && response.status() !== 202) throw new Error(`the real map ${name}: ${response.status()} ${await response.text()}`)
      return (await response.json()) as IRealMapAnswer
    },
    (answer) => answer.state === 'READY',
    { what: `the real map ${name}`, timeoutMs, intervalMs: 3000 },
  )
  return ready.stamp!
}
