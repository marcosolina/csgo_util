import { expect, type APIRequestContext, type Page } from '@playwright/test'
import { STAND_IN, type IReceived } from '../../lib/rcon/standIn'
import { rconTarget, settings } from '../../lib/settings'

/** rcon-api's command route as the browser reaches it, through the UI host's forwarder and the gateway. */
export function rconCommandUrl(): string {
  return `${settings().ui}/services/ixigo-rcon-api/rcon/cmd`
}

export interface IRconAnswer {
  status: number
  /** rcon-api's JSON: `{ rcon_response }`, or its error (`error_code`, `error_msg`) or validation errors (`errors`). */
  body: { rcon_response?: string; error_code?: string; error_msg?: string; errors?: { error_code: string; error_field: string; error_value?: unknown }[] }
  milliseconds: number
}

/** The password rcon-api asks of every caller (rcon_passw): its command password when one is set, else the RCON password. */
export function rconPassword(): string {
  const target = rconTarget()
  return target.commandPassword || target.password
}

/** Where the pages keep the typed RCON password: the tab's sessionStorage. */
export const PASSWORD_KEY = 'ixigo.rcon.password'

/** The RCON password typed in this page's tab before it opens, as a person who typed it once in the tab. */
export async function withRconPassword(page: Page): Promise<void> {
  await page.addInitScript(([key, value]) => window.sessionStorage.setItem(key, value), [PASSWORD_KEY, rconPassword()] as const)
}

/**
 * Posts a body to rcon-api's command route, with the right password unless the body names one (an `rcon_passw` key,
 * undefined to send none); never throws on an error status.
 */
export async function sendRcon(request: APIRequestContext, body: Record<string, unknown>, timeout = 30_000): Promise<IRconAnswer> {
  const start = Date.now()
  const data = 'rcon_passw' in body ? body : { ...body, rcon_passw: rconPassword() }
  const response = await request.post(rconCommandUrl(), { data, failOnStatusCode: false, timeout })
  const text = await response.text()
  return { status: response.status(), body: text ? (JSON.parse(text) as IRconAnswer['body']) : {}, milliseconds: Date.now() - start }
}

/** What the stand-in received so far, from every test of the run. */
export async function standInReceived(request: APIRequestContext): Promise<IReceived[]> {
  const response = await request.get(`http://127.0.0.1:${STAND_IN.controlPort}/received`, { timeout: 5_000 })
  return (await response.json()) as IReceived[]
}

/** The login and the command of the connection that carried `command`, as the stand-in received them. */
export async function receivedCommand(request: APIRequestContext, command: string): Promise<{ login?: IReceived; command?: IReceived }> {
  const received = await standInReceived(request)
  const found = received.find((r) => r.kind === 'command' && r.body === command)
  if (!found) return {}
  return { command: found, login: received.find((r) => r.kind === 'login' && r.connection === found.connection) }
}

/** A text no other test sends. */
export function nonce(name: string): string {
  return `${name}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

/**
 * Stops a spec before it sends a command unless the local stack's rcon-api is pointed at the stand-in: docker/local/.env
 * must name it (else nothing is sent), and an echo must reach it (else the container still has older settings).
 * Pointed at a real CS2 server, the specs would change its map and restart its game.
 */
export async function assertRconOnStandIn(request: APIRequestContext): Promise<void> {
  const target = rconTarget()
  const fix = 'keep IXIGO_RCON_HOST=host.docker.internal, IXIGO_RCON_PORT=27115 and IXIGO_RCON_PASSW=local-stand-in in docker/local/.env (as env.example), then docker/local/local-stack.ps1 up'
  expect({ host: target.host, port: target.port, password: target.password }, `rcon-api must send its commands to the suite's stand-in: ${fix}`).toEqual({
    host: 'host.docker.internal',
    port: String(STAND_IN.port),
    password: STAND_IN.password,
  })
  const probe = `echo ${nonce('stand-in-check')}`
  let reachable = false
  try {
    await request.get(`http://127.0.0.1:${STAND_IN.controlPort}/received`, { timeout: 5_000 })
    reachable = true
  } catch {
    // no stand-in on this PC: said below
  }
  expect(reachable, 'the RCON stand-in is not running (its port was taken by another run of the suite?)').toBe(true)
  const answer = await sendRcon(request, { rcon_command: probe })
  const seen = await receivedCommand(request, probe)
  expect({ status: answer.status, seen: seen.command !== undefined }, `rcon-api did not reach the stand-in: ${fix}`).toEqual({ status: 200, seen: true })
}

/**
 * Lets the page's posts to rcon-api's command route through the guarded page (which aborts every other write)
 * and records their bodies; also records any post to server-helper's old console route, gone since iteration 11.
 */
export async function letRconThrough(page: Page): Promise<{ posted: unknown[]; toConsoleRoute: string[] }> {
  const posted: unknown[] = []
  const toConsoleRoute: string[] = []
  page.on('request', (request) => {
    if (request.url().includes('/ixigohelper/cs2input')) toConsoleRoute.push(request.postData() ?? '')
  })
  await page.route('**/ixigo-rcon-api/rcon/cmd', async (route) => {
    posted.push(route.request().postDataJSON())
    await route.continue()
  })
  return { posted, toConsoleRoute }
}
