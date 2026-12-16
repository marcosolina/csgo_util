import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'

/**
 * Where the suite finds the local stack (docker/local). Every address is this PC's: the suite never
 * talks to production, so a setting that names any other host stops the run before a request leaves
 * (playwright.config.ts loads the settings first).
 *
 * Defaults are the ports the local stack publishes; IXIGO_TESTS_<NAME> overrides one (the guard
 * still applies). The demo folder is always LOCAL_DEM_FOLDER of docker/local/.env, the folder
 * dem-manager mounts (the suite's files must be where dem-manager looks), and never a network path: the
 * suite writes and removes night folders there. The database's user and password are the local stack's
 * POSTGRES_USER and POSTGRES_PASSWORD there (local test values, as env.example says).
 */
export interface ISettings {
  /** The UI host, its context path included: http://localhost:8086/ixigoui */
  ui: string
  /** The Zuul gateway: http://localhost:8763/ixigoproxy */
  gateway: string
  /** dem-manager, direct: http://localhost:8090/demmanager */
  demManager: string
  /** event-dispatcher, direct: http://localhost:8081/eventsdispatcher */
  eventDispatcher: string
  /** players-manager, direct: http://localhost:8082/playersmanager */
  playersManager: string
  /** The folder of .dem files dem-manager reads (one subfolder per night), on this PC. */
  demFolder: string
  /** The local stack's Postgres, published on this PC. */
  database: { host: string; port: number; user: string; password: string }
}

/** The host names that are this PC. */
export const LOCAL_HOSTS: ReadonlySet<string> = new Set(['localhost', '127.0.0.1', '[::1]'])

/** Throws unless the address is on this PC; returns it otherwise. */
export function assertLocal(name: string, url: string): string {
  let host: string
  try {
    host = new URL(url).hostname
  } catch {
    throw new Error(`${name} is not an address: "${url}"`)
  }
  if (!LOCAL_HOSTS.has(host)) {
    throw new Error(`${name} points at ${host}: the suite runs against the local stack on this PC only (${url})`)
  }
  return url.replace(/\/+$/, '')
}

/**
 * Throws unless the folder is an absolute path on this PC's own disks; returns it otherwise. A UNC path
 * (`\\server\share`, `//server/share`) is a shared folder: the suite never writes there.
 */
export function assertLocalFolder(name: string, folder: string): string {
  const value = folder.trim()
  if (/^[\\/]{2}/.test(value)) {
    throw new Error(`${name} is a network path (${value}): the suite writes only into a folder on this PC`)
  }
  if (!/^[A-Za-z]:[\\/]/.test(value) && !value.startsWith('/')) {
    throw new Error(`${name} is not an absolute path: "${value}"`)
  }
  return value
}

/** KEY=value lines of a dotenv file; quotes around a value are dropped. */
export function parseDotEnv(text: string): Record<string, string> {
  const entries: [string, string][] = []
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    if (line === '' || line.startsWith('#')) continue
    const eq = line.indexOf('=')
    if (eq <= 0) continue
    entries.push([line.slice(0, eq).trim(), line.slice(eq + 1).trim().replace(/^(["'])(.*)\1$/, '$2')])
  }
  return Object.fromEntries(entries)
}

const LOCAL_ENV = path.resolve(import.meta.dirname, '../../../docker/local/.env')

function localEnv(): Record<string, string> {
  if (!existsSync(LOCAL_ENV)) {
    throw new Error(`${LOCAL_ENV} is missing: start the local stack once (docker/local/local-stack.ps1 up)`)
  }
  return parseDotEnv(readFileSync(LOCAL_ENV, 'utf8'))
}

function fromLocalEnv(key: string): string {
  const value = new Map(Object.entries(localEnv())).get(key)
  if (!value) throw new Error(`${key} is not set in ${LOCAL_ENV}`)
  return value
}

let cached: ISettings | undefined

/** The settings, read once per process. */
export function settings(): ISettings {
  if (cached) return cached
  const env = process.env
  cached = {
    ui: assertLocal('IXIGO_TESTS_UI', env.IXIGO_TESTS_UI ?? 'http://localhost:8086/ixigoui'),
    gateway: assertLocal('IXIGO_TESTS_GATEWAY', env.IXIGO_TESTS_GATEWAY ?? 'http://localhost:8763/ixigoproxy'),
    demManager: assertLocal('IXIGO_TESTS_DEM_MANAGER', env.IXIGO_TESTS_DEM_MANAGER ?? 'http://localhost:8090/demmanager'),
    eventDispatcher: assertLocal(
      'IXIGO_TESTS_EVENT_DISPATCHER',
      env.IXIGO_TESTS_EVENT_DISPATCHER ?? 'http://localhost:8081/eventsdispatcher',
    ),
    playersManager: assertLocal(
      'IXIGO_TESTS_PLAYERS_MANAGER',
      env.IXIGO_TESTS_PLAYERS_MANAGER ?? 'http://localhost:8082/playersmanager',
    ),
    demFolder: assertLocalFolder('LOCAL_DEM_FOLDER', fromLocalEnv('LOCAL_DEM_FOLDER')),
    database: {
      host: new URL(assertLocal('IXIGO_TESTS_DATABASE', env.IXIGO_TESTS_DATABASE ?? 'postgres://localhost:5432')).hostname,
      port: Number(new URL(env.IXIGO_TESTS_DATABASE ?? 'postgres://localhost:5432').port || 5432),
      user: fromLocalEnv('POSTGRES_USER'),
      password: fromLocalEnv('POSTGRES_PASSWORD'),
    },
  }
  return cached
}
