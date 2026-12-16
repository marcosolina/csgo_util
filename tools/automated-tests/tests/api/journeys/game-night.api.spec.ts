import { test, expect } from '../../../fixtures/test'
import { DEMOS } from '../../../lib/demos'
import { readDemo, scratchName, SCRATCH_NIGHTS } from '../../../lib/scratchDemos'
import { seededUsers } from '../../../lib/seed'
import { pollUntil } from '../../../lib/wait'
import { parseQueued, users, usersScores, viewData, type IMatchStats, type IQueueRow } from '../../../services/dem-manager/data'
import { downloadDemFile, listDemFiles, removeFromQueue, uploadDemFile } from '../../../services/dem-manager/files'
import { waitForReplay } from '../../../services/dem-manager/replays'
import { generateTeams, type ITeam } from '../../../services/players-manager/teams'

// One demo's way through the services, as on a game night: server-helper uploads it to dem-manager, it
// is queued and parsed, its match shows in the statistics and its players' scores, and players-manager
// splits those players into two teams (what `!balance` does). A journey, so its steps run in order. The
// demo is a copy of the quick Inferno under a 2099 name, so dem-manager files it in a night of its own,
// removed by the teardown; its rows stay in the database until the stack's next `down` (the database is
// rebuilt from the seed SQL), each run's under its own name.
test.describe.configure({ mode: 'serial' })

const source = DEMOS.quickInferno
const name = scratchName(SCRATCH_NIGHTS.uploads, source.map)
let bytes: Buffer
/** The match this upload's parse saved, found in the statistics. */
let matchId: number | undefined

test.beforeAll(async () => {
  bytes = await readDemo(source)
})

test.afterAll(async ({ request }) => {
  // The queue's row (the file goes with the teardown's scratch nights).
  await removeFromQueue(request, name)
})

test('an upload is stored: 201', async ({ request }) => {
  const response = await uploadDemFile(request, name, bytes)
  expect(response.status()).toBe(201)
})

test('the upload is listed under the night in its name, with its map', async ({ request }) => {
  // Asked again for a few seconds: a file another test removes while dem-manager walks the folder cuts
  // that list short (dem-manager logs a NoSuchFileException and answers with what it had).
  const entry = async () => ((await listDemFiles(request))[SCRATCH_NIGHTS.uploads] ?? []).find((f) => f.name === name)
  await expect.poll(entry, { message: `${name} under ${SCRATCH_NIGHTS.uploads}` }).toBeDefined()
  expect((await entry())?.map_name).toBe(source.map)
})

test('the upload downloads byte for byte; an unknown file answers 404', async ({ request }) => {
  const response = await downloadDemFile(request, name)
  expect(response.status()).toBe(200)
  expect((await response.body()).equals(bytes)).toBe(true)
  expect((await downloadDemFile(request, scratchName(SCRATCH_NIGHTS.uploads, 'de_none'))).status()).toBe(404)
})

test('the queued upload is parsed', async ({ request }) => {
  test.setTimeout(3 * 60_000)
  expect((await parseQueued(request)).status()).toBe(202)
  const row = await pollUntil(
    async () => (await viewData<IQueueRow>(request, 'dem_process_queue')).find((r) => r.file_name.endsWith(name)),
    (r) => r?.process_status !== undefined && r.process_status !== 'NOT_PROCESSED',
    { what: `the parse of ${name}`, timeoutMs: 150_000 },
  )
  expect(row?.process_status).toBe('PROCESSED')
})

test("the parsed match is in the statistics with its map", async ({ request }) => {
  const matches = await viewData<IMatchStats>(request, 'match_stats')
  const match = matches.find((m) => m.match_filename.endsWith(name.replace(/\.dem$/, '')) || m.match_filename.endsWith(name))
  expect(match, `${name} in match_stats`).toBeDefined()
  expect(match?.mapname).toBe(source.map)
  matchId = match?.match_id
})

test("the game's players have this match's scores; an unknown Steam id has none", async ({ request }) => {
  // The upload's own match, not any: the same players have scores from the demo's own night and from
  // earlier runs' uploads. Its 2099 date makes it their latest match.
  expect(matchId, 'the match of the step before').toBeDefined()
  const { json } = await waitForReplay(request, source.file)
  const players = (json.players as { steamId: string; isBot: boolean }[]).filter((p) => !p.isBot).map((p) => p.steamId)
  expect(players.length).toBeGreaterThan(0)
  const scores = new Map(Object.entries(await usersScores(request, [...players, '00000000000000000'])))
  for (const id of players) {
    const matches = (scores.get(id) ?? []).map((score) => score.match_id)
    expect(matches, `the matches scored for ${id}`).toContain(matchId)
  }
  expect(scores.get('00000000000000000'), 'scores of an unknown Steam id').toEqual([])
})

test("the game's players are split into two teams, each once, sizes within one", async ({ request }) => {
  const { json } = await waitForReplay(request, source.file)
  const players = (json.players as { steamId: string; isBot: boolean }[]).filter((p) => !p.isBot).map((p) => p.steamId)
  const response = await generateTeams(request, players)
  expect(response.status()).toBe(200)
  const { teams } = (await response.json()) as { teams: ITeam[] }
  expect(teams, 'teams').toHaveLength(2)
  const placed = teams.flatMap((t) => t.team_members.map((m) => m.steam_id))
  expect([...placed].sort(), 'every player placed, once').toEqual([...players].sort())
  expect(Math.abs(teams[0].team_members.length - teams[1].team_members.length), `players more in one team than the other (${teams[0].team_members.length} and ${teams[1].team_members.length})`).toBeLessThanOrEqual(1)
  for (const [i, team] of teams.entries()) {
    const sum = team.team_members.reduce((total, m) => total + m.split_score, 0)
    expect(team.team_score, `team ${i + 1}'s score against the sum of its members'`).toBeCloseTo(sum, 1)
  }
})

test('every seeded user is known, with a name', async ({ request }) => {
  // By Steam id: a parse renames a user to the name they played under (dem-manager updates
  // users.user_name), so after a reparse some names differ from the seed's.
  const known = new Map((await users(request)).map((u) => [u.steam_id, u.user_name]))
  const seeded = seededUsers()
  expect(seeded.length).toBeGreaterThan(0)
  for (const user of seeded) {
    expect(known.has(user.steam_id), `the seeded user ${user.steam_id} (${user.user_name})`).toBe(true)
    expect(known.get(user.steam_id)?.trim(), `the name of ${user.steam_id}`).toBeTruthy()
  }
})

test('the upload comes off the queue: 200, then 404', async ({ request }) => {
  expect((await removeFromQueue(request, name)).status()).toBe(200)
  expect((await removeFromQueue(request, name)).status()).toBe(404)
})
