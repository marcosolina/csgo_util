import { test, expect } from '@playwright/test'
import { BEHIND_THE_KEY, mappingsIn, routesOf } from '../../lib/routes'

// What a stranger may ask of our services, written down once more: a route opened, or a new one that is open, is a change
// of this list too, and not something that happens on the way.
const OPEN = [
  'GET /charts/view/{view_name}',
  'GET /demdata/users',
  'GET /files',
  'GET /files/{filename}',
  'GET /real-maps/{name}',
  'GET /real-maps/{name}/{filename}',
  'GET /replays/{filename}',
  'GET /teams',
  'GET /teams/scorestype',
]

test('only these routes of our services are open to anybody', () => {
  const routes = BEHIND_THE_KEY.flatMap(routesOf)
  expect(routes.filter((route) => route.isOpen).map((route) => `${route.method} ${route.path}`).sort()).toEqual(OPEN)
})

test('every route in the sources is read', () => {
  for (const service of BEHIND_THE_KEY) {
    expect(routesOf(service).length, service).toBe(mappingsIn(service))
    expect(routesOf(service).length, service).toBeGreaterThan(0)
  }
  expect(routesOf('IxigoDemManager')).toContainEqual({ service: 'IxigoDemManager', method: 'DELETE', path: '/files/{filename}', isOpen: false })
  expect(routesOf('IxigoRconApi')).toEqual([{ service: 'IxigoRconApi', method: 'POST', path: '/cmd', isOpen: false }])
})
