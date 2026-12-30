import type { APIRequestContext } from '@playwright/test'
import { test, expect } from '../../../fixtures/test'
import { playersAnswer, STAND_IN } from '../../../lib/rcon/standIn'
import { signIn, STRANGER } from '../../../lib/security'
import { TeamsPage, type IListedPlayer } from '../../../pages/TeamsPage'
import { generateTeams, type ITeam } from '../../../services/players-manager/teams'
import { assertRconOnStandIn, letRconThrough, rconPassword, receivedCommand, withRconPassword } from '../../../services/rcon-api/commands'

// The Teams page's button that sets the teams on the CS2 server, by our plugin's `ixigo_move` (IX-080): the command, and what
// the page says of the plugin's answer, which alone tells whether anybody was moved.
test.beforeAll(async ({ request }) => {
  await assertRconOnStandIn(request)
})

// Setting the teams on the server is for who is signed in and in the group (IX-133)
test.beforeEach(async ({ page }) => {
  await signIn(page)
})

/** Four players with games in the local statistics: the others are in neither team. */
async function fourPlayers(request: APIRequestContext, users: IListedPlayer[]): Promise<IListedPlayer[]> {
  const { teams } = (await (await generateTeams(request, users.map((u) => u.steam_id), { numberOfMatches: 20 })).json()) as { teams: ITeam[] }
  const players = teams.flatMap((team) => team.team_members).slice(0, 4)
  expect(players, 'players with games in the local statistics').toHaveLength(4)
  return players
}

test("the Terrorists on the page go to the game server, and the page says how many players it moved", async ({ page, request }) => {
  const rcon = await letRconThrough(page)
  await withRconPassword(page)
  const teamsPage = new TeamsPage(page)
  const players = await fourPlayers(request, await teamsPage.open())
  await teamsPage.serverAnswers('ixigo_players', playersAnswer(players.map((p) => ({ ...p, team: 'CT' }))))
  const answer = page.waitForResponse(/\/playersmanager\/teams\?/)
  await teamsPage.pickButton.click()
  const { teams } = (await (await answer).json()) as { teams: ITeam[] }
  for (const [title, team] of [['Terrorists', teams[0]!], ['Counter Terrorists', teams[1]!]] as const) {
    await expect(teamsPage.team(title).locator('li')).toHaveCount(team.team_members.length)
    for (const member of team.team_members) await expect(teamsPage.team(title).getByText(member.user_name, { exact: true })).toBeVisible()
  }
  expect(teams[0]!.team_members.length, 'players in the first team').toBeGreaterThan(0)

  await teamsPage.sendButton.click()
  // The stand-in moves whoever plays on it and answers as the plugin does: its spectator stays
  await expect(page.getByText('Players moved: 2. The match restarts in 10 seconds.')).toBeVisible()
  await expect(page.getByText('The game server ran the command')).toHaveCount(0)
  const command = `ixigo_move ${teams[0]!.team_members.map((member) => member.steam_id).join(',')}`
  expect(rcon.posted).toEqual([{ rcon_command: command, rcon_passw: rconPassword() }])
  expect((await receivedCommand(request, command)).login?.body).toBe(STAND_IN.password)
})

test('a move the game server did not make is not told as made', async ({ page, request }) => {
  await withRconPassword(page)
  const teamsPage = new TeamsPage(page)
  const players = await fourPlayers(request, await teamsPage.open())
  await teamsPage.serverAnswers('ixigo_players', playersAnswer(players.map((p) => ({ ...p, team: 'T' }))))
  await teamsPage.pickButton.click()
  for (const [text, message] of [
    ["Unknown command 'ixigo_move'!\n", 'The game server did not say that it moved the players'],
    ['', 'The game server did not say that it moved the players'],
    ['ixigo_move 0\n', 'Nobody was moved: nobody is playing on the server'],
  ] as const) {
    await teamsPage.serverAnswers('ixigo_move', text)
    await teamsPage.sendButton.click()
    const told = page.getByRole('alert').filter({ hasText: message })
    await expect(told).toBeVisible()
    await expect(page.getByText(/^Players moved|The game server ran the command/)).toHaveCount(0)
    await told.getByRole('button').click()
    await expect(told).toHaveCount(0)
  }
})

test('there is nothing to send until the teams are there', async ({ page, request }) => {
  await withRconPassword(page)
  const teamsPage = new TeamsPage(page)
  const players = await fourPlayers(request, await teamsPage.open())
  await teamsPage.serverAnswers('ixigo_players', playersAnswer(players.map((p) => ({ ...p, team: 'T' }))))
  let letTeamsThrough = (): void => undefined
  const held = new Promise<void>((resolve) => (letTeamsThrough = resolve))
  await page.route(/\/playersmanager\/teams\?/, async (route) => {
    await held
    await route.continue()
  })
  const asked = page.waitForRequest(/\/playersmanager\/teams\?/)
  await teamsPage.pickButton.click()
  await asked
  await page.waitForTimeout(300)
  await expect(teamsPage.sendButton).toHaveCount(0)
  letTeamsThrough()
  await expect(teamsPage.sendButton).toBeVisible()
})

test('teams of nobody are not sent: none of the players picked has statistics', async ({ page }) => {
  await withRconPassword(page)
  const teamsPage = new TeamsPage(page)
  const users = await teamsPage.open()
  await teamsPage.serverAnswers('ixigo_players', playersAnswer(users.slice(0, 4).map((user) => ({ ...user, team: 'T' }))))
  await page.route(/\/playersmanager\/teams\?/, (route) => route.fulfill({ json: { teams: [0, 1].map(() => ({ team_score: 0, team_members: [] })) } }))
  const answer = page.waitForResponse(/\/playersmanager\/teams\?/)
  await teamsPage.pickButton.click()
  await answer
  await expect(page.getByText('Picked from the server: 4')).toBeVisible()
  await page.waitForTimeout(300)
  await expect(teamsPage.sendButton).toHaveCount(0)
})

test('a setting changed while the game server is asked counts for the teams', async ({ page, request }) => {
  await withRconPassword(page)
  const teamsPage = new TeamsPage(page)
  const players = await fourPlayers(request, await teamsPage.open())
  let answerNow: (text: string) => void = () => undefined
  await teamsPage.serverAnswers('ixigo_players', new Promise<string>((resolve) => (answerNow = resolve)))
  await teamsPage.pickButton.click()
  await page.getByLabel('Matches to consider').fill('7')
  const teams = page.waitForRequest(/\/playersmanager\/teams\?/)
  answerNow(playersAnswer(players.map((p) => ({ ...p, team: 'T' }))))
  expect(new URL((await teams).url()).searchParams.get('numberOfMatches')).toBe('7')
})

test('the button stays clear of the messages', async ({ page, request }) => {
  await withRconPassword(page)
  const teamsPage = new TeamsPage(page)
  const players = await fourPlayers(request, await teamsPage.open())
  const guest = { steam_id: '76561190000000009', team: 'CT', user_name: 'A guest with quite a long name' }
  await teamsPage.serverAnswers('ixigo_players', playersAnswer([...players.map((p) => ({ ...p, team: 'T' })), guest]))
  await teamsPage.serverAnswers('ixigo_move', 'ixigo_move 4\n')
  await teamsPage.pickButton.click()
  await expect(teamsPage.sendButton).toBeVisible()
  await expect(page.getByRole('alert')).toHaveCount(2)
  const coveredFor = async (): Promise<number[]> => {
    const covered: number[] = []
    for (let ms = 0; ms <= 1_000; ms += 50) {
      const clear = await teamsPage.sendButton.evaluate((button) => {
        const box = button.getBoundingClientRect()
        const points = [[0.5, 0.5], [0.5, 0.05], [0.05, 0.5]] as const
        return points.every(([x, y]) => button.contains(document.elementFromPoint(box.left + box.width * x, box.top + box.height * y)))
      })
      if (!clear) covered.push(ms)
      await page.waitForTimeout(50)
    }
    return covered
  }
  expect(await coveredFor(), 'moments (ms) when a message lay over the button after the pick').toEqual([])
  await teamsPage.sendButton.click()
  await expect(page.getByText('Players moved: 4.')).toBeVisible()
  await expect(teamsPage.sendButton).toBeVisible()
  // The pointer off the button, whose tooltip would lie beside it
  await page.mouse.move(5, 5)
  expect(await coveredFor(), 'moments (ms) when a message lay over the button after the move').toEqual([])
})

test('teams are worked out for anybody, and set on the server by the group alone', async ({ page, request }) => {
  const rcon = await letRconThrough(page)
  await withRconPassword(page)
  await page.context().clearCookies()
  const teamsPage = new TeamsPage(page)
  const players = await fourPlayers(request, await teamsPage.open())
  await teamsPage.serverAnswers('ixigo_players', playersAnswer(players.map((p) => ({ ...p, team: 'CT' }))))
  const note = page.getByTestId('teams-for-the-group')
  await expect(note).toContainText('Setting the teams on the server is for our group')
  await expect(note.getByRole('button', { name: 'Sign in with Steam' })).toBeVisible()
  await teamsPage.pickButton.click()
  await expect(teamsPage.team('Terrorists').locator('li').first(), 'the teams are there').toBeVisible()
  await expect(teamsPage.sendButton).toHaveCount(0)
  // Signed in and in no group: no button either, and the reason
  await page.route('**/ixigoui/session', (route) => route.fulfill({ json: { can_sign_in: true, is_asked: true, steam_id: STRANGER, name: null, in_group: false } }))
  await teamsPage.open()
  await expect(note).toContainText('your Steam account is not in it')
  await expect(note.getByRole('button')).toHaveCount(0)
  expect(rcon.posted).toEqual([])
})
