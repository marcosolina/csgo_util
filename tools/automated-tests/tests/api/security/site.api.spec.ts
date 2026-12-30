import { test, expect } from '../../../fixtures/test'
import { errorCodeOf } from '../../../lib/errors'
import { BEHIND_THE_KEY, routesOf } from '../../../lib/routes'
import { as, MEMBER, sessionOf, signed, STRANGER } from '../../../lib/security'
import { settings } from '../../../lib/settings'
import { rconPassword } from '../../../services/rcon-api/commands'

// The site's host signs what it passes on to the services, so what it passes on is a list (SiteCalls.java): the calls of
// the pages, for anybody or for who is signed in with a Steam account of the group (IX-133).
const PATHS: Record<(typeof BEHIND_THE_KEY)[number], string> = {
  IxigoDemManager: '/ixigo-dem-manager/demmanager',
  IxigoPlayersManager: '/ixigo-players-manager/playersmanager',
  IxigoRconApi: '/ixigo-rcon-api/rcon',
  IxigoDiscordBot: '/ixigo-discord-bot/discordbot',
  IxigoEventDispatcher: '/ixigo-event-dispatcher/eventsdispatcher',
  IxigoNotification: '/ixigo-notification/notification',
  IxigoServerHelper: '/ixigo-server-helper/ixigohelper',
}
const FOR_THE_GROUP = [
  'GET /ixigo-discord-bot/discordbot/config',
  'GET /ixigo-discord-bot/discordbot/config/{key}',
  'PUT /ixigo-discord-bot/discordbot/config',
  'GET /ixigo-discord-bot/discordbot/users/mapping',
  'PUT /ixigo-discord-bot/discordbot/users/mapping',
  'GET /ixigo-discord-bot/discordbot/users/discord',
  'POST /ixigo-discord-bot/discordbot/users/makeTeamsWithUsersInVoiceChannelAndMove',
  'POST /ixigo-discord-bot/discordbot/users/moveToGeneralVoiceChannel',
  'POST /ixigo-event-dispatcher/eventsdispatcher/event',
]
const site = (path: string) => `${settings().ui}/services${path}`
const bot = site('/ixigo-discord-bot/discordbot/config')

test('through the site a stranger does what is open, and nothing else', async ({ request }) => {
  const seen: string[] = []
  for (const service of BEHIND_THE_KEY) {
    for (const route of routesOf(service)) {
      const what = `${route.method} ${PATHS[service]}${route.path}`
      const url = site(PATHS[service] + route.path.replace('{filename}', 'auto-20990101-0000-de_none.dem').replace(/\{\w+\}/g, 'x'))
      // Signed or not: a signature is between our programs, and the site passes none on
      for (const headers of [{}, signed()]) {
        const response = await request.fetch(url, { method: route.method, headers, failOnStatusCode: false, maxRedirects: 0, ...(route.method === 'GET' ? {} : { data: {} }) })
        if (FOR_THE_GROUP.includes(what)) {
          expect(response.status(), what).toBe(401)
          expect(await errorCodeOf(response), what).toBe('UI00004')
          seen.push(what)
        } else if (route.isOpen) expect([401, 403, 405], what).not.toContain(response.status())
        else if (route.path !== '/cmd') expect([404, 405], `${what}: ${response.status()}`).toContain(response.status())
      }
    }
  }
  expect([...new Set(seen)].sort(), 'each of them was asked').toEqual([...FOR_THE_GROUP].sort())
})

test('an address that two programs could read differently is not there', async ({ request }) => {
  const dem = '/ixigo-dem-manager/demmanager'
  for (const path of [`${dem}/files%2F..%2Fparse/all`, `${dem};a=b/files`, `${dem}//files`, `${dem}/actuator`, `${dem}/v2/api-docs`, '/ixigo-config-server/config/ixigo-ui/default', '/ixigo-ui/ixigoui/', '/', `${dem}/files/a%252edem`]) {
    const status = (await request.get(site(path), { failOnStatusCode: false, maxRedirects: 0 })).status()
    // Tomcat refuses some of them by itself
    expect([400, 404], `${path}: ${status}`).toContain(status)
  }
})

test('who is signed in and in the group is let through, others are told why not', async ({ request }) => {
  const status = async (headers: Record<string, string>) => (await request.get(bot, { headers, failOnStatusCode: false })).status()
  expect(await status(as(MEMBER)), 'passed on: there is no bot in the local stack, for which the gateway answers with nothing').toBe(200)
  // Not in the list of the local stack, and there is no bot to ask about them
  expect(await status(as(STRANGER))).toBe(503)
  for (const [what, cookie] of [
    ['signed with another key', sessionOf(MEMBER, { key: 'another-key-0123456789abcdefghijklmnop' })],
    ['31 days old', sessionOf(MEMBER, { secondsOld: 31 * 24 * 3600 })],
    ['unsigned', `${Buffer.from('{"alg":"none"}').toString('base64url')}.${sessionOf(MEMBER).split('.')[1]}.`],
    ['cut', sessionOf(MEMBER).slice(0, -2)],
  ]) expect(await status({ cookie: `ixigo-session=${cookie}` }), what).toBe(401)
  expect(await status({ ...as(MEMBER), origin: 'https://elsewhere.example' }), 'asked by another site\'s page').toBe(401)
})

test('the command that sets the teams is for the group, with the RCON password besides', async ({ request }) => {
  const send = async (command: string, headers = {}, password = rconPassword()) => {
    const response = await request.post(site('/ixigo-rcon-api/rcon/cmd'), { headers, data: { rcon_command: command, rcon_passw: password }, failOnStatusCode: false })
    return { status: response.status(), code: response.ok() ? '' : await errorCodeOf(response) }
  }
  expect(await send('status')).toEqual({ status: 200, code: '' })
  for (const command of ['ixigo_move 1', 'status; IXIGO_MOVE 1']) expect(await send(command), command).toEqual({ status: 401, code: 'UI00004' })
  expect(await send('ixigo_move 1', as(MEMBER), 'not the password')).toEqual({ status: 401, code: 'RCON00012' })
  expect((await send('ixigo_move 1', as(MEMBER))).status).toBe(200)
})

test('the page says nothing of where our services are', async ({ request }) => {
  const page = await (await request.get(`${settings().ui}/demfiles`)).text()
  expect(page).toContain('srvContextPath')
  expect(page).not.toMatch(/host\.docker\.internal|192\.168\.|:8763|ixigoproxy/)
})

test('signing in goes to Steam itself, and comes back only here', async ({ request }) => {
  const go = async (from: string, host?: string) => {
    const response = await request.get(`${settings().ui}/session/steam?from=${encodeURIComponent(from)}`, { maxRedirects: 0, headers: host ? { host } : {} })
    expect(response.status()).toBe(302)
    return new URL(response.headers().location)
  }
  const steam = await go('/ixigoui/discordbot')
  expect(steam.origin + steam.pathname).toBe('https://steamcommunity.com/openid/login')
  expect(steam.searchParams.get('openid.realm')).toBe('http://localhost:8086/ixigoui')
  expect(steam.searchParams.get('openid.return_to')).toMatch(/^http:\/\/localhost:8086\/ixigoui\/session\/steam\/back\?state=[\w-]{32}$/)
  expect((await go('/ixigoui/', 'elsewhere.example')).searchParams.get('openid.return_to')).toMatch(/^http:\/\/localhost:8086\//)
  // Coming back with a statement Steam did not make signs nobody in: refused before Steam is asked
  const back = await request.get(`${settings().ui}/session/steam/back?state=x&openid.mode=id_res&openid.claimed_id=${encodeURIComponent(`https://steamcommunity.com/openid/id/${MEMBER}`)}`, { maxRedirects: 0 })
  expect(back.headers().location).toContain('signin=failed')
  expect(back.headers()['set-cookie'] ?? '').not.toMatch(/ixigo-session=[^;]/)
})
