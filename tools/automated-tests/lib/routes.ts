import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'

/** A route of a service, as its controller's source declares it */
export interface IRoute {
  service: string
  method: string
  /** After the service's context path; `{name}` where a part changes */
  path: string
  /** Marked @OpenToAll: anybody may call it */
  isOpen: boolean
}

const SERVICES = path.resolve(import.meta.dirname, '../../../services')
/** The services that answer to our own programs; the site's host, the gateway, the registry and the Config Server have rules of their own */
export const BEHIND_THE_KEY = ['IxigoDemManager', 'IxigoPlayersManager', 'IxigoRconApi', 'IxigoDiscordBot', 'IxigoEventDispatcher', 'IxigoNotification', 'IxigoServerHelper'] as const

const withoutComments = (source: string) => source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')

/* eslint-disable security/detect-non-literal-fs-filename -- the repository's own sources */
function controllersOf(folder: string): string[] {
  return readdirSync(folder, { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('.java'))
    .map((file) => withoutComments(readFileSync(path.join(folder, file), 'utf8')))
    .filter((source) => /@(Rest)?Controller\b/.test(source))
}

const pathIn = (annotation: string) => /"([^"]*)"/.exec(annotation)?.[1] ?? ''

/** Every route of a service, read from its sources: one that is added is in the tests the same day */
export function routesOf(service: string): IRoute[] {
  return controllersOf(path.join(SERVICES, service, 'src/main/java')).flatMap((source) => {
    const [head, ...rest] = source.split(/\bclass\s+\w+[^{]*\{/)
    const base = pathIn(/@RequestMapping\(([^)]*)\)/.exec(head)?.[1] ?? '')
    const isAllOpen = /@OpenToAll\b/.test(head)
    const body = rest.join('')
    return [...body.matchAll(/((?:@\w+(?:\((?:[^()"]|"(?:[^"\\]|\\.)*")*\))?\s+)*)public\s/g)].flatMap(([, annotations]) => {
      const mapping = /@(Get|Post|Put|Delete|Patch|Request)Mapping(\((?:[^()"]|"(?:[^"\\]|\\.)*")*\))?/.exec(annotations)
      if (!mapping) return []
      return [{ service, method: mapping[1].toUpperCase(), path: base + pathIn(mapping[2] ?? '').replace(/\{(\w+):[^}]*\}/g, '{$1}'), isOpen: isAllOpen || annotations.includes('@OpenToAll') }]
    })
  })
}

/** How many mappings a service's sources hold, counted in another way: what routesOf misses shows here */
export const mappingsIn = (service: string): number =>
  controllersOf(path.join(SERVICES, service, 'src/main/java')).reduce((sum, source) => sum + [...source.matchAll(/^\s*@(Get|Post|Put|Delete|Patch)Mapping\b/gm)].length, 0)
