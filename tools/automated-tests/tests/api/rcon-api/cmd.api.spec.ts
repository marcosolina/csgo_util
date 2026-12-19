import { test, expect } from '../../../fixtures/test'
import { longText, STAND_IN } from '../../../lib/rcon/standIn'
import { assertRconOnStandIn, nonce, receivedCommand, sendRcon } from '../../../services/rcon-api/commands'

// rcon-api's command route, through the UI host as the browser reaches it, against the suite's stand-in server,
// which answers as a CS2 server was measured to (lib/rcon/standIn.ts). A wrong password and a closed port are in
// rcon-api's own JUnit tests (SourceRconClientTest): the stand-in serves every test of the run at once.
test.beforeAll(async ({ request }) => {
  await assertRconOnStandIn(request)
})

test('a command reaches the game server with the configured password, and its answer comes back', async ({ request }) => {
  const text = nonce('hello')
  const answer = await sendRcon(request, { rcon_command: `echo ${text}` })
  expect(answer.status).toBe(200)
  expect(answer.body).toEqual({ rcon_response: `${text}\n` })
  const seen = await receivedCommand(request, `echo ${text}`)
  expect(seen.login?.body, 'the login, with the password of rcon-api settings').toBe(STAND_IN.password)
})

test('the request names only the command: an address, port or password in it change nothing', async ({ request }) => {
  const text = nonce('routed')
  const answer = await sendRcon(request, { rcon_command: `echo ${text}`, rcon_host: '10.255.255.1', rcon_port: 1, rcon_passw: 'not-this-one' })
  expect(answer.status).toBe(200)
  expect(answer.body.rcon_response).toBe(`${text}\n`)
  const seen = await receivedCommand(request, `echo ${text}`)
  expect(seen.login?.body, 'the password of rcon-api settings, not the request').toBe(STAND_IN.password)
})

test("status answers with the server's players, their addresses masked", async ({ request }) => {
  const answer = await sendRcon(request, { rcon_command: 'status' })
  expect(answer.status).toBe(200)
  const text = answer.body.rcon_response ?? ''
  expect(text).toContain('---------players--------')
  expect(text).toContain("x.x.x.x:27005 'Stand-in One'")
  expect(text).toContain("x.x.x.x:27006 'Stand-in Two'")
  expect(text, 'the server line too').toContain('udp/ip   : x.x.x.x:27015')
  expect(text, 'no address left').not.toMatch(/\b\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}:\d/)
  expect(text, 'the version is no address').toContain('version  : 1.42.0.2/14202')
  expect(text.trimEnd().endsWith('#end')).toBe(true)
})

test("cvarlist answers with the cvars, the RCON and join passwords' values masked", async ({ request }) => {
  const answer = await sendRcon(request, { rcon_command: 'cvarlist' })
  expect(answer.status).toBe(200)
  const text = answer.body.rcon_response ?? ''
  expect(text).toContain('sv_cheats                                : false')
  expect(text).toMatch(/^rcon_password +: \*{8} : norecord/m)
  expect(text).toMatch(/^sv_password +: \*{8} : prot/m)
  expect(text, "rcon-api's own password").not.toContain(STAND_IN.password)
  expect(text, "the players' join password").not.toContain(STAND_IN.joinPassword)
})

test('a command that prints nothing answers an empty text', async ({ request }) => {
  const command = `mp_restartgame 0 // ${nonce('empty')}`
  const answer = await sendRcon(request, { rcon_command: command })
  expect(answer.status).toBe(200)
  expect(answer.body).toEqual({ rcon_response: '' })
  expect((await receivedCommand(request, command)).command, 'the command reached the server').toBeDefined()
})

test('a long answer in one packet comes back whole, as cvarlist on CS2 (about 360,000 characters)', async ({ request }) => {
  const answer = await sendRcon(request, { rcon_command: 'standin_long 400000' })
  expect(answer.status).toBe(200)
  expect(answer.body.rcon_response?.length).toBe(400_000)
  expect(answer.body.rcon_response).toBe(longText(400_000))
})

test('an answer split over packets by an older server comes back whole', async ({ request }) => {
  const answer = await sendRcon(request, { rcon_command: 'standin_split first part, |second part' })
  expect(answer.status).toBe(200)
  expect(answer.body.rcon_response).toBe('first part, second part')
})

test('text beyond ASCII comes back as sent', async ({ request }) => {
  const answer = await sendRcon(request, { rcon_command: 'standin_utf8' })
  expect(answer.body.rcon_response).toBe("Zoë's ✓ 日本語\n")
})

test('a server that does not answer is given up after 10 seconds: 504 RCON00010', async ({ request }) => {
  const answer = await sendRcon(request, { rcon_command: `standin_silent ${nonce('silent')}` })
  expect(answer.status).toBe(504)
  expect(answer.body.error_code).toBe('RCON00010')
  expect(answer.milliseconds).toBeGreaterThanOrEqual(9_500)
  expect(answer.milliseconds).toBeLessThan(11_000 + 2_000)
})

test('a connection closed in the middle of the answer: 502 RCON00007', async ({ request }) => {
  const answer = await sendRcon(request, { rcon_command: `standin_close ${nonce('close')}` })
  expect(answer.status).toBe(502)
  expect(answer.body.error_code).toBe('RCON00007')
})

test.describe('commands refused before they are sent', () => {
  for (const [name, command, code] of [
    ['empty', '', 'RCON00004'],
    ['of spaces only', '   ', 'RCON00004'],
    ['of 511 bytes', `echo ${'x'.repeat(506)}`, 'RCON00008'],
    ['of 511 bytes, most of them two-byte characters', `${'é'.repeat(255)}x`, 'RCON00008'],
    ['with a null character', 'echo a\u0000b', 'RCON00008'],
  ] as const) {
    test(`a command ${name}: 400 ${code}, nothing sent`, async ({ request }) => {
      const answer = await sendRcon(request, { rcon_command: command })
      expect(answer.status).toBe(400)
      expect(answer.body.errors?.map((e) => e.error_code)).toEqual([code])
      expect(answer.body.errors?.map((e) => e.error_value ?? ''), 'the command is not echoed back').toEqual([''])
      expect((await receivedCommand(request, command)).command).toBeUndefined()
    })
  }

  test('a command of 510 bytes, the most CS2 runs, is sent', async ({ request }) => {
    const command = `echo ${nonce('longest')}`.padEnd(510, 'y')
    const answer = await sendRcon(request, { rcon_command: command })
    expect(answer.status).toBe(200)
    expect((await receivedCommand(request, command)).command).toBeDefined()
  })

  test('no command at all: 400 RCON00004', async ({ request }) => {
    const answer = await sendRcon(request, {})
    expect(answer.status).toBe(400)
    expect(answer.body.errors?.map((e) => e.error_code)).toEqual(['RCON00004'])
  })
})
