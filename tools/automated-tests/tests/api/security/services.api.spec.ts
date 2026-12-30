import type { APIRequestContext, APIResponse } from '@playwright/test'
import { test, expect } from '../../../fixtures/test'
import { DEMOS } from '../../../lib/demos'
import { errorCodeOf } from '../../../lib/errors'
import { routesOf, type IRoute } from '../../../lib/routes'
import { signed } from '../../../lib/security'
import { settings } from '../../../lib/settings'

// Our services answer to each other, by a signature made with a key only they have, and to a stranger only on the routes
// that are open (IX-133). Every route is taken from the sources, so a new one is asked here too. The Discord bot and the
// notifications are not in the local stack: their routes are in routes.unit.spec.ts, and the filter is the same library's.
const SERVICES = [
  { service: 'IxigoDemManager', direct: () => settings().demManager, gateway: '/ixigo-dem-manager/demmanager' },
  { service: 'IxigoPlayersManager', direct: () => settings().playersManager, gateway: '/ixigo-players-manager/playersmanager' },
  { service: 'IxigoRconApi', direct: () => settings().rconApi, gateway: '/ixigo-rcon-api/rcon' },
  { service: 'IxigoEventDispatcher', direct: () => settings().eventDispatcher, gateway: '/ixigo-event-dispatcher/eventsdispatcher' },
  { service: 'IxigoServerHelper', direct: () => settings().serverHelper, gateway: '/ixigo-server-helper/ixigohelper' },
] as const

const REFUSED = 'IXIGO0401'

/** The route with something in the places that change; a demo's name where there is one, of a night that has none */
const addressOf = (route: IRoute) => route.path.replace('{filename}', 'auto-20990101-0000-de_none.dem').replace(/\{\w+\}/g, 'x')

const ask = (request: APIRequestContext, route: IRoute, url: string, headers: Record<string, string> = {}): Promise<APIResponse> =>
  request.fetch(url, { method: route.method, headers, failOnStatusCode: false, maxRedirects: 0, ...(route.method === 'GET' ? {} : { data: {} }) })

for (const { service, direct, gateway } of SERVICES) {
  test(`${service}: a stranger reaches only what is open, straight or through the gateway`, async ({ request }) => {
    const routes = routesOf(service)
    expect(routes.length).toBeGreaterThan(0)
    for (const route of routes) {
      for (const base of [direct(), settings().gateway + gateway]) {
        const what = `${route.method} ${base}${route.path}`
        const response = await ask(request, route, base + addressOf(route))
        if (route.isOpen) expect(response.status(), what).not.toBe(401)
        else {
          expect(response.status(), what).toBe(401)
          expect(await errorCodeOf(response), what).toBe(REFUSED)
        }
      }
    }
  })
}

test('what is no route is closed too: the list of the routes, the settings, an address that is not there', async ({ request }) => {
  for (const { direct } of SERVICES) {
    for (const path of ['/v2/api-docs', '/swagger-ui.html', '/swagger-resources', '/actuator', '/actuator/env', '/actuator/heapdump', '/nowhere', '/']) {
      expect((await request.get(direct() + path, { failOnStatusCode: false, maxRedirects: 0 })).status(), direct() + path).toBe(401)
    }
    const health = await request.get(`${direct()}/actuator/health`)
    expect(health.status(), 'Docker asks how it is').toBe(200)
    expect(Object.keys((await health.json()) as object), 'and hears no more').toEqual(['status'])
  }
})

test('a signature that is not ours, or too old, opens nothing', async ({ request }) => {
  const url = `${settings().demManager}/demdata/usersscores?usersIDs=1`
  expect((await request.get(url, { headers: signed(), failOnStatusCode: false })).status(), 'ours').toBe(200)
  expect((await request.get(url, { headers: signed(240), failOnStatusCode: false })).status(), 'four minutes old').toBe(200)
  const good = Object.values(signed())[0]
  for (const [what, headers] of [
    ['of another key', signed(0, ['another-key-0123456789abcdefghijklmnop'])],
    ['six minutes old', signed(360)],
    ['six minutes ahead', signed(-360)],
    ['with another time', { 'X-Ixigo-Signature': good.replace(/^\d+/, (at) => String(Number(at) + 1)) }],
    ['cut', { 'X-Ixigo-Signature': good.slice(0, -1) }],
    ['the key itself', { 'X-Ixigo-Signature': 'local' }],
  ] as [string, Record<string, string>][]) {
    expect((await request.get(url, { headers, failOnStatusCode: false })).status(), what).toBe(401)
  }
})

test('the registry, which the gateway goes by, asks for its password', async ({ request }) => {
  const registry = 'http://localhost:8765/discovery'
  for (const [method, path] of [['GET', '/eureka/apps'], ['GET', '/'], ['POST', '/eureka/apps/IXIGO-RCON-API'], ['DELETE', '/eureka/apps/IXIGO-UI/x']]) {
    expect((await request.fetch(registry + path, { method, failOnStatusCode: false })).status(), `${method} ${path}`).toBe(401)
  }
  expect((await request.get(`${registry}/actuator/health`)).status()).toBe(200)
})

test('dem-manager gives a demo to anybody and lists them, the rest it keeps', async ({ request }) => {
  const url = `${settings().demManager}/files`
  expect((await request.get(url)).status()).toBe(200)
  const head = await request.fetch(`${url}/${encodeURIComponent(DEMOS.lakeNew.file)}`, { method: 'HEAD' })
  expect(head.status()).toBe(200)
  expect((await request.delete(`${url}/${encodeURIComponent(DEMOS.lakeNew.file)}`, { failOnStatusCode: false })).status()).toBe(401)
})
