import { test, expect } from '../../../fixtures/test'
import { playersAnswer, STAND_IN } from '../../../lib/rcon/standIn'
import { signIn } from '../../../lib/security'
import { TeamsPage } from '../../../pages/TeamsPage'
import { generateTeams, type ITeam } from '../../../services/players-manager/teams'
import { assertRconOnStandIn, letRconThrough, rconPassword, receivedCommand, withRconPassword } from '../../../services/rcon-api/commands'

// The Teams page's button that picks who is on the CS2 server (IX-080), by our plugin's `ixigo_players`. The stand-in
// server answers it as the plugin was measured to; for players the statistics know the answer is the test's own.
test.beforeAll(async ({ request }) => {
  await assertRconOnStandIn(request)
})

// Setting the teams on the server is for who is signed in and in the group (IX-133)
test.beforeEach(async ({ page }) => {
  await signIn(page)
})

test('one press picks who is on the server, and the teams are made of them', async ({ page }) => {
  await withRconPassword(page)
  const teamsPage = new TeamsPage(page)
  const users = await teamsPage.open()
  const [one, two, three, four, watching] = users
  // Ticked by hand before: not on the server, so no longer picked
  await page.getByLabel(users.at(5)!.user_name, { exact: true }).check()
  await teamsPage.serverAnswers('ixigo_players', playersAnswer([
    { ...one!, team: 'T' },
    { ...two!, team: 'T' },
    { ...three!, team: 'CT' },
    { ...four!, team: 'NONE' },
    { ...watching!, team: 'SPECTATOR' },
    { steam_id: '76561190000000009', team: 'CT', user_name: 'A guest' },
  ]))
  const teams = page.waitForRequest(/\/playersmanager\/teams\?/)
  await teamsPage.pickButton.click()
  await expect(page.getByText('Picked from the server: 4')).toBeVisible()
  await expect(page.getByText('Not in the statistics, so not picked: A guest.')).toBeVisible()
  const picked = [one!, two!, three!, four!].map((u) => u.steam_id).sort()
  expect((await teamsPage.ticked()).sort()).toEqual(picked)
  const asked = new URL((await teams).url()).searchParams.getAll('steamIDs').flatMap((ids) => ids.split(','))
  expect(asked.sort(), 'the players the teams are made of').toEqual(picked)
})

test('fewer players than teams are made of: picked, said, and no earlier teams left on the page', async ({ page, request }) => {
  await withRconPassword(page)
  const teamsPage = new TeamsPage(page)
  const users = await teamsPage.open()
  // Players with games in the local statistics: the others are in neither team
  const { teams } = (await (await generateTeams(request, users.map((u) => u.steam_id), { numberOfMatches: 20 })).json()) as { teams: ITeam[] }
  const [one, two, three, four, five] = teams.flatMap((team) => team.team_members)
  expect(five, 'five players with games in the local statistics').toBeDefined()
  await teamsPage.serverAnswers('ixigo_players', playersAnswer([one!, two!, three!, four!].map((u) => ({ ...u, team: 'T' }))))
  await teamsPage.pickButton.click()
  await expect(teamsPage.sendButton).toBeVisible()
  const inTeams = page.locator('li:not(:has(input))').getByText(three!.user_name, { exact: true })
  await expect(inTeams).toBeVisible()

  // Ticked just before, so that the teams with a fifth player are about to be asked for
  await page.getByLabel(five!.user_name, { exact: true }).check()
  let asked = 0
  page.on('request', (r) => void (asked += /\/playersmanager\/teams\?/.test(r.url()) ? 1 : 0))
  await teamsPage.serverAnswers('ixigo_players', playersAnswer([one!, two!].map((u) => ({ ...u, team: 'CT' }))))
  await teamsPage.pickButton.click()
  await expect(page.getByText('Picked from the server: 2. Teams are made of 3 players or more.')).toBeVisible()
  expect((await teamsPage.ticked()).sort()).toEqual([one!.steam_id, two!.steam_id].sort())
  await expect(inTeams).toHaveCount(0)
  await expect(teamsPage.sendButton).toHaveCount(0)
  await page.waitForTimeout(1_200)
  expect(asked, 'teams asked for of the earlier choice').toBe(0)
})

test("the command goes to the game server with the tab's password, and its answer comes back whole", async ({ page, request }) => {
  const rcon = await letRconThrough(page)
  await withRconPassword(page)
  const teamsPage = new TeamsPage(page)
  await teamsPage.open()
  await teamsPage.pickButton.click()
  // The stand-in's players are nobody's: named as they call themselves, whatever rcon-api masks, the spectator not among them
  await expect(page.getByText('Not in the statistics, so not picked: Stand-in 50% "One" password:, Stand-in Zoë.')).toBeVisible()
  await expect(page.getByText('Nobody to pick: no player of this list is playing on the server')).toBeVisible()
  expect(await teamsPage.ticked()).toEqual([])
  expect(rcon.posted).toEqual([{ rcon_command: 'ixigo_players', rcon_passw: rconPassword() }])
  expect((await receivedCommand(request, 'ixigo_players')).login?.body).toBe(STAND_IN.password)
})

test('without the RCON password there is nothing to press', async ({ page }) => {
  const teamsPage = new TeamsPage(page)
  await teamsPage.open()
  await expect(teamsPage.pickButton).toBeDisabled()
  await page.getByTestId('teams-password').getByTestId('rcon-password').fill('something')
  await expect(teamsPage.pickButton).toBeEnabled()
})

test("a server that cannot say leaves the choice as it was, and the page says why", async ({ page }) => {
  await withRconPassword(page)
  const teamsPage = new TeamsPage(page)
  const users = await teamsPage.open()
  const chosen = users.at(0)!
  await page.getByLabel(chosen.user_name, { exact: true }).check()
  for (const [text, message] of [
    ["Unknown command 'ixigo_players'!\n", 'The game server cannot say who is on it'],
    ['ixigo_players 0\n', 'Nobody to pick: nobody is playing on the server'],
    [playersAnswer([{ ...users.at(1)!, team: 'SPECTATOR' }]), 'Nobody to pick: nobody is playing on the server'],
  ] as const) {
    await teamsPage.serverAnswers('ixigo_players', text)
    await teamsPage.pickButton.click()
    // An earlier message on its way out is no alert any more
    const told = page.getByRole('alert').filter({ hasText: message })
    await expect(told).toBeVisible()
    expect(await teamsPage.ticked()).toEqual([chosen.steam_id])
    await told.getByRole('button').click()
    await expect(told).toHaveCount(0)
  }
})

test.describe('a refused password', () => {
  test.use({ allowedProblems: /^401 POST .*\/ixigo-rcon-api\/rcon\/cmd$|^console error: Failed to load resource: the server responded with a status of 401/ })

  test('is said, and picks nobody', async ({ page }) => {
    await letRconThrough(page)
    const teamsPage = new TeamsPage(page)
    await teamsPage.open()
    await page.getByTestId('teams-password').getByTestId('rcon-password').fill('not the password')
    await teamsPage.pickButton.click()
    await expect(page.getByText(/^RCON00012 - /)).toBeVisible()
    expect(await teamsPage.ticked()).toEqual([])
  })
})
