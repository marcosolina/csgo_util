import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import type { APIRequestContext, Locator, Page } from '@playwright/test'
import { test, expect } from '../../../fixtures/test'
import type { StatsPage } from '../../../pages/StatsPage'
import { ALL_DEMOS, DEMOS, type IDemo } from '../../../lib/demos'
import { settings } from '../../../lib/settings'
import { viewData, type IMatchStats } from '../../../services/dem-manager/data'
import { waitForReplay } from '../../../services/dem-manager/replays'

// A button on every round of a CS2 match's rounds page (IX-039), opening the replay at the start of
// that round's timeline (`?round=N`; round N of the statistics is the replay's, checked in
// tests/api/dem-manager/replays/rounds.api.spec.ts); its back button says "Rounds" and goes back.
// None on a CSGO match.
const demo = DEMOS.quickInferno

const matchIdOf = async (request: Parameters<typeof viewData>[0], file: string): Promise<number> => {
  const match = (await viewData<IMatchStats>(request, 'MATCH_STATS')).find((m) => m.match_filename.endsWith(`/${file}`))
  if (!match) throw new Error(`no match of ${file} in the local statistics`)
  return match.match_id
}

test("each round's button opens the replay at that round, and the replay's button goes back", async ({ page, request, statsPage, replayPage }) => {
  const replay = (await waitForReplay(request, demo.file)).json
  const id = await matchIdOf(request, demo.file)
  // A tab not shown: the replay does not play, so its tick stays at the round's start
  await page.addInitScript(() => {
    Object.defineProperty(document, 'visibilityState', { get: () => 'hidden', configurable: true })
  })
  await statsPage.gotoRounds(id)
  await expect(statsPage.roundButtons()).toHaveCount(replay.rounds.length)

  for (const n of [1, 3, replay.rounds.length]) {
    await page.getByRole('button', { name: `Watch round ${n} in the replay`, exact: true }).click()
    await expect(page).toHaveURL(`${settings().ui}/replay/${demo.file}?round=${n}`)
    const state = await replayPage.ready()
    expect(state.round, `round ${n}`).toBe(n)
    expect(state.tick, `round ${n}'s start`).toBe(replay.rounds[n - 1].startTick)
    await expect(replayPage.roundLabel, `round ${n}'s label`).toHaveText(`Round ${n}`)
    const back = page.getByTestId('replay-back')
    await expect(back).toHaveAccessibleName('Rounds')
    await back.click()
    await expect(page).toHaveURL(`${settings().ui}/stats/match/${id}/rounds`)
    await expect(statsPage.roundButtons()).toHaveCount(replay.rounds.length)
  }
})

/** Pixels the row may move between leaving and coming back. */
const SAME_PLACE = 4

test('back from a round: the open rounds open, the round watched in its place, sideways too, and marked (IX-073)', async ({ page, request, statsPage, replayPage, isMobile }) => {
  const id = await matchIdOf(request, DEMOS.mirageExplosion.file)
  await statsPage.gotoRounds(id)
  await expect(statsPage.roundButtons().first()).toBeVisible()
  const rounds = await statsPage.roundRows().count()
  expect(rounds, 'rounds enough to scroll').toBeGreaterThan(8)
  const open = [2, 5]
  const watched = rounds - 1
  for (const round of open) {
    await statsPage.expandRound(round)
    await expect(statsPage.roundPanel(round).getByTestId('round-kill').first()).toBeVisible()
  }
  const kills = await page.getByTestId('round-kill').count()
  const row = statsPage.roundRow(watched)
  const place = async () => row.evaluate((element) => ({ top: element.getBoundingClientRect().top, left: element.closest('.MuiTableContainer-root')?.scrollLeft ?? 0 }))
  // The panels above take a moment to open and push the row down: once it is still, to the middle of the window, whole
  // on screen so the click does not scroll the page
  let top = -1
  await expect.poll(async () => {
    const before = top
    top = (await place()).top
    return top === before
  }, { message: 'the panels open', intervals: [150] }).toBe(true)
  // Its button is in the last column: on the phone the table is scrolled sideways to reach it
  await row.getByTestId('watch-round').evaluate((button) => button.scrollIntoView({ block: 'center', inline: 'end' }))
  await statsPage.settled()
  const left = await place()
  if (isMobile) expect(left.left, 'the table scrolled sideways, else there is no place to keep').toBeGreaterThan(0)
  await row.getByTestId('watch-round').click()
  await replayPage.ready()

  await page.getByTestId('replay-back').click()

  await expect(statsPage.markedRows()).toHaveCount(1)
  await expect(row).toHaveAttribute('aria-current', 'true')
  for (const round of open) await expect(statsPage.roundPanel(round).getByTestId('round-kill').first(), `round ${round} open`).toBeVisible()
  await expect(page.getByTestId('round-kill'), 'no other round open').toHaveCount(kills)
  await expect.poll(async () => Math.abs((await place()).top - left.top), `pixels the round moved from ${left.top}`).toBeLessThanOrEqual(SAME_PLACE)
  expect((await place()).left, "the table's sideways scroll").toBe(left.left)
})

test('a round watched as soon as the Rounds tab shows it: back on the rounds', async ({ page, request, statsPage, replayPage }) => {
  const id = await matchIdOf(request, demo.file)
  await statsPage.gotoRounds(id)
  await expect(statsPage.roundButtons().first()).toBeVisible()
  // The rounds are in the browser from here: the tab draws them at once
  await page.getByRole('tab', { name: 'Scoreboard' }).click()
  await expect(statsPage.roundButtons()).toHaveCount(0)
  // The first round's button clicked as it is added to the page: a click of the test's own comes some frames later
  await page.evaluate(() => {
    const added = new MutationObserver(() => {
      const button = document.querySelector<HTMLElement>('[data-testid="watch-round"]')
      if (!button) return
      added.disconnect()
      button.click()
    })
    added.observe(document.body, { childList: true, subtree: true })
  })
  await page.getByRole('tab', { name: 'Rounds' }).click()
  await replayPage.ready()

  await page.getByTestId('replay-back').click()

  await expect(page).toHaveURL(`${settings().ui}/stats/match/${id}/rounds`)
  await expect(statsPage.markedRows()).toHaveCount(1)
})

test('a round cut by the lower edge of the window comes back cut as it was', async ({ page, request, statsPage, replayPage }) => {
  // As high as a phone held sideways, so that the rounds reach below the window
  await page.setViewportSize({ width: page.viewportSize()?.width ?? 1920, height: 390 })
  await statsPage.gotoRounds(await matchIdOf(request, DEMOS.mirageExplosion.file))
  const row = statsPage.roundRow(6)
  await row.getByTestId('watch-round').evaluate((button) => button.scrollIntoView({ block: 'center', inline: 'end' }))
  await statsPage.cutAtTheEdge(row, 'lower', 24)
  const place = async () => row.evaluate((element) => ({ top: element.getBoundingClientRect().top, left: element.closest('.MuiTableContainer-root')?.scrollLeft ?? 0 }))
  const left = await place()
  // In what is inside the window: a click below it scrolls the page
  await row.getByTestId('watch-round').click({ position: { x: 8, y: 4 } })
  await replayPage.ready()

  await page.getByTestId('replay-back').click()

  await expect(row).toHaveAttribute('aria-current', 'true')
  await expect.poll(async () => Math.abs((await place()).top - left.top), `pixels the round moved from ${left.top}`).toBeLessThanOrEqual(SAME_PLACE)
  expect((await place()).left, "the table's sideways scroll").toBe(left.left)
})

test('back from a round: the rounds sorted as they were', async ({ page, request, statsPage, replayPage }) => {
  await statsPage.gotoRounds(await matchIdOf(request, DEMOS.mirageExplosion.file))
  await expect(statsPage.roundButtons().first()).toBeVisible()
  const order = () => statsPage.roundRows().locator('td:last-child').allInnerTexts()
  const played = await order()
  // From the first round first: a click for no sort at all, one for the last round first
  await statsPage.sortBy('R')
  await expect(statsPage.header('R').getByLabel('Unsorted').first()).toBeVisible()
  await statsPage.sortBy('R')
  const lastFirst = [...played].reverse()
  await expect.poll(order, 'the last round first').toEqual(lastFirst)
  await statsPage.roundRow(3).getByTestId('watch-round').click()
  await replayPage.ready()

  await page.getByTestId('replay-back').click()

  await expect(statsPage.roundRow(3)).toHaveAttribute('aria-current', 'true')
  await expect.poll(order, 'the last round first').toEqual(lastFirst)
})

test('after coming back, a round opened by a click alone stays where it is', async ({ page, request, statsPage, replayPage }) => {
  await statsPage.gotoRounds(await matchIdOf(request, DEMOS.mirageExplosion.file))
  await statsPage.roundRow(9).getByTestId('watch-round').click()
  await replayPage.ready()
  await page.getByTestId('replay-back').click()
  await expect(statsPage.roundRow(9)).toHaveAttribute('aria-current', 'true')
  const above = statsPage.roundRow(7)
  const top = () => above.evaluate((row) => row.getBoundingClientRect().top)
  const before = await top()

  // As a screen reader makes it, and the table's library stops it before it reaches the page: round 9, pushed down by
  // the panel, is no longer to be put back
  await above.getByRole('button', { name: 'Expand' }).dispatchEvent('click')

  const kill = statsPage.roundPanel(7).getByTestId('round-kill').first()
  await expect(kill).toBeVisible()
  let height = -1
  await expect.poll(async () => {
    const was = height
    height = (await statsPage.roundPanel(7).boundingBox())?.height ?? 0
    return height > 0 && height === was
  }, { message: 'the panel open', intervals: [150] }).toBe(true)
  expect(Math.abs((await top()) - before), 'pixels round 7 moved').toBeLessThanOrEqual(1)
})

test('the round left open is the one open, also when the statistics give the rounds in another order', async ({ page, request, statsPage, replayPage }) => {
  await statsPage.gotoRounds(await matchIdOf(request, DEMOS.mirageExplosion.file))
  await statsPage.expandRound(2)
  await expect(statsPage.roundPanel(2).getByTestId('round-kill').first()).toBeVisible()
  const kills = await page.getByTestId('round-kill').count()
  await statsPage.roundRow(3).getByTestId('watch-round').click()
  await replayPage.ready()
  // Nothing of the page's statistics is left in the browser: they are asked again
  await page.reload()
  await replayPage.ready()
  await page.route((url) => url.pathname.endsWith('/charts/view/ROUND_SCORECARD'), async (route) => {
    const response = await route.fetch()
    const body = (await response.json()) as { view_data: unknown[] }
    await route.fulfill({ response, json: { ...body, view_data: [...body.view_data].reverse() } })
  })

  await page.getByTestId('replay-back').click()

  await expect(statsPage.markedRows()).toHaveCount(1)
  await expect(statsPage.roundRow(3)).toHaveAttribute('aria-current', 'true')
  await expect(statsPage.roundPanel(2).getByTestId('round-kill').first(), 'round 2 open').toBeVisible()
  await expect(page.getByTestId('round-kill'), 'no other round open').toHaveCount(kills)
})

test("a match's rounds carry nothing over to another match's", async ({ page, request, statsPage, replayPage }) => {
  const [one, other] = [await matchIdOf(request, DEMOS.mirageExplosion.file), await matchIdOf(request, demo.file)]
  const otherRounds = (await waitForReplay(request, demo.file)).json.rounds.length
  // As a jump in the browser's history does, without loading the app again: both matches are still in the browser
  const jump = (id: number) => page.evaluate((to) => {
    window.history.pushState({}, '', to)
    window.dispatchEvent(new PopStateEvent('popstate'))
  }, `${settings().ui}/stats/match/${id}/rounds`)
  await statsPage.gotoRounds(other)
  await expect(statsPage.roundButtons()).toHaveCount(otherRounds)
  await jump(one)
  await expect(statsPage.roundButtons()).not.toHaveCount(otherRounds)
  await statsPage.expandRound(1)
  await expect(page.getByTestId('round-kill').first()).toBeVisible()
  await statsPage.roundRow(1).getByTestId('watch-round').click()
  await replayPage.ready()
  await page.getByTestId('replay-back').click()
  await expect(statsPage.markedRows()).toHaveCount(1)

  await jump(other)

  await expect(statsPage.roundButtons()).toHaveCount(otherRounds)
  await expect(statsPage.markedRows()).toHaveCount(0)
  await expect(page.getByTestId('round-kill')).toHaveCount(0)
})

test('a CSGO match has no round buttons', async ({ page, request, statsPage }) => {
  // The buttons come with the match's demo (MATCH_STATS): checked once it has answered, not before
  const id = await matchIdOf(request, DEMOS.csgoMirage.file)
  const demoAnswered = page.waitForResponse((response) => response.url().includes('/charts/view/MATCH_STATS'))
  await statsPage.gotoRounds(id)
  // Its body, not only its headers: a slow answer can come in two parts
  await (await demoAnswered).finished()
  await statsPage.settled()
  // The table shows one placeholder row until its rounds come
  await expect.poll(() => statsPage.rows().count(), 'its rounds').toBeGreaterThan(1)
  await expect(statsPage.roundButtons()).toHaveCount(0)
})

// A match's rounds read as the statistics say (`ROUND_KILL_EVENTS` and `ROUND_EVENTS`, the names from
// `PLAYER_MATCH_STATS_EXTENDED` as the page has them), round by round, so that a kill read as a death, or a death as a
// kill, shows in whichever round it is: a death without a killer reads "<time>: <picture> <player> died", the player
// who died named; a kill "<time>: <killer>[ + <flash> <assister>] <weapon> [headshot] <victim>"; an event "<time>:
// <player> planted the bomb". The deaths without a killer: the weapon "world" (a fall, the server at a match's end;
// the quick Inferno has five) with the skull, and the bomb's explosion, "planted_c4" with no killer at all, once read
// as a kill by "Bot" (the Mirage game's round 4, the suite's only explosion), with the bomb; their picture compared
// byte for byte with the app's own file. A flash assist (Dogtown's rounds 5 and 6, the suite's only ones) was never
// shown: the panel read a field the statistics lack. The text as the screen shows it (`innerText` leaves out what is
// hidden), and each round's panel as drawn, compared with its picture saved beside this file (`--update-snapshots`
// writes them anew when the look changes on purpose), so that a part hidden, moved, see-through or drawn with
// another picture fails too; on the phone, whose table is wider than the screen, each part of the panel the table
// shows scrolled sideways. Every round of three matches, and in the other named games the fewest rounds that bring
// every weapon and every event of their statistics into a round the tests open. No picture of the rounds tab is
// broken (it once showed one, "world" flipped).
const NO_KILLER = ['world', 'planted_c4']
const BOMB = 'planted_c4'
const EVENTS = new Map([['bomb_planted', 'planted the bomb'], ['bomb_defused', 'defused the bomb'], ['hostage_rescued', 'rescued the hostage']])
const ICONS = path.resolve(import.meta.dirname, '../../../../../services/IxigoUi/src/reactapp/src/assets/icons')
const digest = (bytes: Buffer): string => createHash('sha256').update(bytes).digest('hex')
const PICTURE = { skull: digest(readFileSync(path.join(ICONS, 'death.png'))), bomb: digest(readFileSync(path.join(ICONS, 'bomb.png'))) }

interface IKill {
  round: number
  weapon: string
  steamid: string | null
  victimsteamid: string
  assister: string | null
  flashassister: string | null
  headshot: boolean
  eventtime: number
}
interface IEvent { round: number; eventtype: string; steamid: string; eventtime: number }

/** A match's statistics the rounds tab shows. */
async function roundsData(request: APIRequestContext, game: IDemo): Promise<{ id: number; kills: IKill[]; events: IEvent[] }> {
  const id = await matchIdOf(request, game.file)
  const kills = await viewData<IKill>(request, 'ROUND_KILL_EVENTS', { match_id: String(id) })
  const events = await viewData<IEvent>(request, 'ROUND_EVENTS', { match_id: String(id) })
  return { id, kills, events }
}

/** What a round holds that a test should see drawn once: each weapon (the two of a death without a killer included), each event. */
const kindsOf = (kills: IKill[], events: IEvent[], round: number): string[] => [
  ...kills.filter((k) => k.round === round).map((k) => `weapon ${k.weapon}`),
  ...events.filter((e) => e.round === round).map((e) => `event ${e.eventtype}`),
]

/** The panel's clock for an event: minutes and seconds of its time in the demo. */
const clock = (eventtime: number): string => new Date(eventtime * 1000).toISOString().substring(14, 19)

/** A line's text as the screen shows it, its spaces made single. */
const shown = async (line: Locator): Promise<string> => (await line.innerText()).replace(/\s+/g, ' ').trim()

/**
 * A round's panel as a person sees it, compared with its saved picture: the panel whole when the table fits the screen
 * (the PC); else (the phone) each part of it the table shows scrolled sideways, as far as its lines reach.
 */
async function expectPanelDrawn(page: Page, panel: Locator, name: string): Promise<void> {
  // The pointer away from the table, whose rows light up under it; the panel done opening
  await page.mouse.move(0, 0)
  let height = -1
  for (let tries = 0; tries < 20; tries++) {
    const now = (await panel.boundingBox())?.height ?? 0
    if (now > 0 && now === height) break
    height = now
    await page.waitForTimeout(100)
  }
  const sideways = await panel.evaluate((row) => {
    const box = row.closest('.MuiTableContainer-root')
    if (!(box instanceof HTMLElement) || box.scrollWidth <= box.clientWidth) return null
    box.scrollLeft = 0
    const range = document.createRange()
    let reach = 0
    for (const line of row.querySelectorAll('[data-testid^="round-"]')) {
      range.selectNodeContents(line)
      reach = Math.max(reach, range.getBoundingClientRect().right - box.getBoundingClientRect().left)
    }
    return { width: box.clientWidth, parts: Math.max(1, Math.ceil(reach / box.clientWidth)) }
  })
  if (!sideways) {
    await expect.soft(panel, `${name} as drawn`).toHaveScreenshot(`${name}.png`)
    return
  }
  // Each part where the panel lies in the page, the page at its top: the same pixels every time, whatever the
  // scrolling left (the page's own scroll puts a panel a fraction of a pixel apart, which the phone's three device
  // pixels to one show at every letter's edge)
  for (let part = 0; part < sideways.parts; part++) {
    const clip = await panel.evaluate((row, left) => {
      window.scrollTo(0, 0)
      const box = row.closest('.MuiTableContainer-root') as HTMLElement
      box.scrollLeft = left
      const [visible, panelBox] = [box.getBoundingClientRect(), row.getBoundingClientRect()]
      return { x: visible.left, y: panelBox.top, width: box.clientWidth, height: panelBox.height }
    }, part * sideways.width)
    await expect.soft(page, `${name}, part ${part + 1} of ${sideways.parts}, as drawn`).toHaveScreenshot(`${name}-part-${part + 1}.png`, { fullPage: true, clip })
  }
  await panel.evaluate((row) => {
    ;(row.closest('.MuiTableContainer-root') as HTMLElement).scrollLeft = 0
  })
}

/**
 * Opens the given rounds of a match on its rounds tab and checks each one: its lines against the statistics, its
 * panel against its saved pictures (named `<slug>-round-<n>`).
 */
async function checkRounds(page: Page, request: APIRequestContext, statsPage: StatsPage, game: IDemo, slug: string, which: (rounds: number) => number[]): Promise<void> {
  const { id, kills, events } = await roundsData(request, game)
  const names = new Map((await viewData<{ steamid: string; usernames: string }>(request, 'PLAYER_MATCH_STATS_EXTENDED', { match_id: String(id) })).map((p) => [p.steamid, p.usernames]))
  const name = (steamid: string | null): string => {
    const found = steamid ? names.get(steamid) : undefined
    if (!found) throw new Error(`no name for ${steamid} in match ${id}`)
    return found
  }

  await statsPage.gotoRounds(id)
  await expect(statsPage.roundRow(1), `${slug}: its first round`).toBeVisible()
  const count = await statsPage.roundRows().count()
  expect(count, `${slug}: rounds with a kill`).toBeGreaterThanOrEqual(Math.max(...kills.map((k) => k.round)))
  const rounds = which(count)

  const order = <T>(lines: T[]): T[] => lines.sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)))
  const expected = []
  const drawn = []
  for (const round of rounds) {
    const ofRound = kills.filter((k) => k.round === round)
    expected.push({
      round,
      deaths: order(ofRound.filter((k) => NO_KILLER.includes(k.weapon)).map((k) => ({
        text: `${clock(k.eventtime)}: ${name(k.victimsteamid)} died`,
        pictures: [k.weapon === BOMB ? 'bomb' : 'skull'],
      }))),
      kills: order(ofRound.filter((k) => !NO_KILLER.includes(k.weapon)).map((k) => {
        const flash = k.flashassister || null
        const helpers = [k.assister ? ` + ${name(k.assister)}` : '', flash && flash !== k.assister ? ` + ${name(flash)}` : ''].join('')
        return {
          text: `${clock(k.eventtime)}: ${name(k.steamid)}${helpers} ${name(k.victimsteamid)}`,
          pictures: [...(flash ? ['Flash Assist'] : []), k.weapon, ...(k.headshot ? ['Headshot'] : [])],
        }
      })),
      events: order(events.filter((e) => e.round === round).map((e) => `${clock(e.eventtime)}: ${name(e.steamid)} ${EVENTS.get(e.eventtype) ?? e.eventtype}`)),
    })

    await statsPage.expandRound(round)
    const panel = statsPage.roundPanel(round)
    await expect(panel, `${slug}: round ${round}'s panel`).toBeVisible()
    const deathLines = []
    for (const line of await panel.getByTestId('round-death').all()) {
      await expect(line).toBeVisible()
      const pictures = []
      for (const picture of await line.locator('img').all()) {
        const src = (await picture.getAttribute('src')) ?? ''
        const bytes = src.startsWith('data:') ? Buffer.from(src.split(',')[1], 'base64') : await (await request.get(new URL(src, page.url()).href)).body()
        pictures.push(Object.entries(PICTURE).find(([, hash]) => hash === digest(bytes))?.[0] ?? `another picture (${src.slice(0, 60)})`)
      }
      deathLines.push({ text: await shown(line), pictures })
    }
    const killLines = []
    for (const line of await panel.getByTestId('round-kill').all()) {
      await expect(line).toBeVisible()
      killLines.push({ text: await shown(line), pictures: await line.locator('img').evaluateAll((images) => images.map((image) => image.getAttribute('alt') ?? '')) })
    }
    const eventLines = []
    for (const line of await panel.getByTestId('round-event').all()) {
      await expect(line).toBeVisible()
      eventLines.push(await shown(line))
    }
    drawn.push({ round, deaths: order(deathLines), kills: order(killLines), events: order(eventLines) })
    await expectPanelDrawn(page, panel, `${slug}-round-${round}`)
  }
  expect(drawn, `${slug}: each round's lines, its deaths without a killer (the player who died, the picture), its kills and its events`).toEqual(expected)
  const bombs = kills.filter((k) => k.weapon === BOMB && rounds.includes(k.round)).length
  await expect(page.getByTestId('round-death').filter({ has: page.getByRole('img', { name: 'The bomb', exact: true }) }), `${slug}: the bomb named for a screen reader`).toHaveCount(bombs)
  await expect(page.getByText(BOMB), `${slug}: the bomb's weapon name`).toHaveCount(0)
  const broken = await page.evaluate(() => [...document.images].filter((image) => !image.complete || image.naturalWidth === 0).map((image) => image.alt || image.src))
  expect(broken, `${slug}: pictures that did not load`).toEqual([])
}

const every = (rounds: number): number[] => Array.from({ length: rounds }, (_, i) => i + 1)
/** The matches whose every round the tests open, each with what it is here for. */
const WHOLE = [
  { what: 'the quick Inferno: the weapon "world"', game: DEMOS.quickInferno, slug: 'quick-inferno', needs: (k: IKill[]) => k.filter((d) => d.weapon === 'world').length },
  { what: "the Mirage game: the bomb's explosion", game: DEMOS.mirageExplosion, slug: 'mirage-explosion', needs: (k: IKill[]) => k.filter((d) => d.weapon === BOMB).length },
  { what: 'Dogtown: flash assists', game: DEMOS.dogtown, slug: 'dogtown', needs: (k: IKill[]) => k.filter((d) => d.flashassister).length },
]

for (const { what, game, slug, needs } of WHOLE) {
  test(`a match's every round reads as the statistics and is drawn as saved, ${what}; no picture is broken`, async ({ page, request, statsPage }) => {
    test.slow()
    expect(needs((await roundsData(request, game)).kills), `what this match is here for: ${what}`).toBeGreaterThan(0)
    await checkRounds(page, request, statsPage, game, slug, every)
  })
}

test("every weapon and every event of the named games is in a round read as the statistics and drawn as saved; no picture is broken", async ({ page, request, statsPage }) => {
  test.setTimeout(300_000)
  // What the whole matches above already open, then, game by game in the named demos' order, each round that brings
  // something no opened round has
  const games = await Promise.all(ALL_DEMOS.map(async (game) => ({ game, ...(await roundsData(request, game)) })))
  const seen = new Set<string>()
  for (const { kills, events } of games.filter(({ game }) => WHOLE.some((w) => w.game === game))) {
    for (const round of new Set(kills.map((k) => k.round))) for (const kind of kindsOf(kills, events, round)) seen.add(kind)
  }
  const extra: { game: IDemo; rounds: number[] }[] = []
  for (const { game, kills, events } of games.filter(({ game }) => !WHOLE.some((w) => w.game === game))) {
    const rounds = [...new Set([...kills.map((k) => k.round), ...events.map((e) => e.round)])].sort((a, b) => a - b).filter((round) => {
      const kinds = kindsOf(kills, events, round)
      if (kinds.every((kind) => seen.has(kind))) return false
      for (const kind of kinds) seen.add(kind)
      return true
    })
    if (rounds.length) extra.push({ game, rounds })
  }
  const everything = new Set(games.flatMap(({ kills, events }) => [...kills.map((k) => `weapon ${k.weapon}`), ...events.map((e) => `event ${e.eventtype}`)]))
  expect([...everything].filter((kind) => !seen.has(kind)), 'weapons and events in no round opened').toEqual([])
  expect(extra.length, 'games with a weapon or an event the whole matches lack').toBeGreaterThan(0)
  for (const { game, rounds } of extra) {
    const key = Object.entries(DEMOS).find(([, demo]) => demo === game)?.[0] ?? game.file
    await checkRounds(page, request, statsPage, game, key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`), () => rounds)
  }
})
