import type { Locator } from '@playwright/test'
import { test, expect } from '../../../fixtures/test'
import { alterReplay, beforeThePanels, fiveASide, fullHands } from '../../../lib/alteredReplay'
import { DEMOS, type IDemo } from '../../../lib/demos'
import { cardsAt, momentName, playersFrame, telltaleFrames, type CardSize } from '../../../lib/panels'
import { readFrame } from '../../../lib/probe/frame'
import { framesInPlay, frameOf, tickOf, type IReplay } from '../../../lib/replay'
import type { ReplayPage } from '../../../pages/ReplayPage'
import { waitForReplay } from '../../../services/dem-manager/replays'

// The players' cards (IX-013, iteration 13): at any moment each player on a side has a card with the
// health, armor, helmet, defuse kit, bomb, money, weapon, bullets left, grenades, kills, deaths and
// assists the demo holds for it, on their side's panel; a dead player's is dimmed and holds none of what
// they carried, from the very tick of the kill; a player who joins or leaves appears and disappears; at
// the half the players change panel. The cards have three sizes, by the room: beside the map on a PC,
// smaller under it on an upright phone, narrow in the column of a phone held sideways, whose switch shows
// the players or the round buttons.
const UPRIGHT = { width: 390, height: 664 }
const SIDEWAYS = { width: 844, height: 390 }

const isPhone = () => test.info().project.use.hasTouch === true
/** Where the cards are read, and the size they must have there: the PC's window, or the phone upright and sideways. */
const places = (): { name: string; size: CardSize; view: typeof UPRIGHT | null }[] =>
  isPhone()
    ? [
        { name: 'upright', size: 'small', view: UPRIGHT },
        { name: 'sideways', size: 'narrow', view: SIDEWAYS },
      ]
    : [{ name: 'a PC', size: 'full', view: null }]

async function open(demo: IDemo, replayPage: ReplayPage, request: Parameters<typeof waitForReplay>[0]): Promise<IReplay> {
  const replay = (await waitForReplay(request, demo.file)).json as IReplay
  await replayPage.goto(demo.file)
  await replayPage.ready()
  return replay
}

/** Whether something in a card reaches past its edges: a name is cut short on purpose, with dots. */
const isCut = (card: Locator) => card.evaluate((el) => el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1)

/** The page paused at a frame shows the cards the demo gives for it. */
async function expectCards(replayPage: ReplayPage, replay: IReplay, frame: number, size: CardSize, where: string) {
  await replayPage.pauseAt(tickOf(replay, frame))
  await expect.poll(() => replayPage.cardsShown(), `${where}, ${momentName(replay, frame)}: the cards`).toEqual(cardsAt(replay, frame, size))
}

for (const demo of [DEMOS.longInferno, DEMOS.mirageExplosion]) {
  test(`${demo.file}: every player's card shows what the demo holds for the moment`, async ({ page, request, replayPage }) => {
    test.setTimeout(120_000)
    const replay = await open(demo, replayPage, request)
    const frames = telltaleFrames(replay, framesInPlay(replay, 6))
    expect(frames.length, 'moments looked at').toBeGreaterThanOrEqual(20)
    for (const { name, size, view } of places()) {
      if (view) await page.setViewportSize(view)
      for (const frame of frames) await expectCards(replayPage, replay, frame, size, name)
    }
  })
}

test('a player killed is dead on their card from the very tick of the kill, in their place, and back at the next round', async ({ page, request, replayPage }) => {
  const replay = await open(DEMOS.longInferno, replayPage, request)
  // Kills between two frames: the frame before still has the player alive
  const kills = replay.kills.filter((k) => (k.tick - replay.firstTick) % replay.sampleEvery !== 0 && replay.players.at(k.victim)!.alive.at(frameOf(replay, k.tick)) === 1)
  expect(kills.length, 'kills between two frames').toBeGreaterThanOrEqual(3)
  for (const { name, view } of places()) {
    if (view) await page.setViewportSize(view)
    for (const kill of kills.slice(0, 3)) {
      const card = replayPage.card(kill.victim)
      const where = `${name}, tick ${kill.tick}, ${replay.players.at(kill.victim)!.name}`
      await replayPage.pauseAt(kill.tick - 1)
      await expect(card, `${where}: alive a tick before`).toHaveAttribute('data-alive', 'true')
      const before = await replayPage.cardsShown()
      await replayPage.pauseAt(kill.tick)
      await expect(card, `${where}: dead at the kill`).toHaveAttribute('data-alive', 'false')
      const after = await replayPage.cardsShown()
      expect(after.map((c) => c.player), `${where}: every card in its place`).toEqual(before.map((c) => c.player))
      expect(after.find((c) => c.player === kill.victim), `${where}: dimmed and empty`).toMatchObject({ dimmed: true, health: null, weapon: null, bullets: null, armor: null, grenades: [], kit: false, bomb: false })
      const next = replay.rounds.find((r) => r.startTick > kill.tick)!
      await replayPage.pauseAt(next.startTick)
      await expect(card, `${where}: back at the next round`).toHaveAttribute('data-alive', 'true')
    }
  }
})

test('a round opens with everybody back and on their side, on the cards and on the map, at its very first tick', async ({ request, replayPage }) => {
  test.setTimeout(90_000)
  const replay = (await waitForReplay(request, DEMOS.longInferno.file)).json as IReplay
  await replayPage.recordDrawing()
  await replayPage.goto(DEMOS.longInferno.file)
  await replayPage.ready()
  const size = isPhone() ? 'small' : 'full'
  let stale = 0
  for (const round of replay.rounds.slice(1)) {
    const frame = playersFrame(replay, round.startTick)
    // The demo's frame at the start still has the round before, on most rounds
    if (replay.players.some((p) => p.alive.at(frameOf(replay, round.startTick)) !== p.alive.at(frame))) stale++
    const drawn = readFrame(await replayPage.frameAt(round.startTick))
    await expect.poll(() => replayPage.cardsShown(), `round ${round.number} at its start: the cards`).toEqual(cardsAt(replay, frame, size))
    const cards = await replayPage.cardsShown()
    expect(cards.filter((c) => !c.alive), `round ${round.number} at its start: everybody back`).toEqual([])
    expect(drawn.dots.length, `round ${round.number} at its start: a dot for everyone`).toBe(cards.length)
  }
  expect(stale, 'rounds whose first frame is still of the round before').toBeGreaterThan(5)
})

test('a player who leaves has no card until they are back', async ({ request, replayPage }) => {
  const replay = await open(DEMOS.lakeNew, replayPage, request)
  const onSide = (team: number | null | undefined) => team === 2 || team === 3
  const away = replay.players.map((p, player) => {
    const left = p.team.findIndex((team, f) => f > 0 && !onSide(team) && onSide(p.team.at(f - 1)))
    const back = left < 0 ? -1 : p.team.findIndex((team, f) => f > left && onSide(team))
    return { player, left, back }
  }).find((p) => p.back > 0)
  expect(away, `a player of ${DEMOS.lakeNew.file} who leaves and comes back`).toBeDefined()
  const { player, left, back } = away!
  for (const [frame, count, when] of [[left - 1, 1, 'before they leave'], [left, 0, 'once they have left'], [back - 1, 0, 'before they are back'], [back, 1, 'once they are back']] as const) {
    await replayPage.pauseAt(tickOf(replay, frame))
    await expect(replayPage.card(player), `${when} (${momentName(replay, frame)})`).toHaveCount(count)
    // Everybody else's card as theirs, not the one of the player before or after in the list
    await expect.poll(() => replayPage.cardsShown(), `${when}: a card for everyone on a side, each with its own values`).toEqual(cardsAt(replay, frame, isPhone() ? 'small' : 'full'))
  }
})

test('at the half the players change panel, the Terrorists still on the left', async ({ request, replayPage }) => {
  const replay = await open(DEMOS.longInferno, replayPage, request)
  const panels = async () => new Map((await replayPage.cardsShown()).map((c) => [c.player, c.panel]))
  const teamsAt = (tick: number) => replay.players.map((p) => p.team.at(frameOf(replay, tick))).join()
  const swap = replay.rounds.findIndex((r, i) => i > 0 && teamsAt(r.freezeEndTick!) !== teamsAt(replay.rounds.at(i - 1)!.endTick))
  expect(swap, 'the round after the half').toBeGreaterThan(0)
  await replayPage.pauseAt(replay.rounds.at(swap - 1)!.endTick)
  await expect(replayPage.roundLabel).toContainText(String(swap))
  const first = await panels()
  await replayPage.pauseAt(replay.rounds.at(swap)!.freezeEndTick!)
  await expect(replayPage.roundLabel).toContainText(String(swap + 1))
  await expect.poll(async () => [...(await panels())].filter(([player, panel]) => first.get(player) === panel), 'the players still on the panel they had').toEqual([])
  const t = (await replayPage.terrorists.boundingBox())!
  const ct = (await replayPage.counterTerrorists.boundingBox())!
  expect(t.x + t.width, 'the Terrorists on the left of the Counter-Terrorists').toBeLessThanOrEqual(ct.x)
})

test('kills, deaths and assists say what they are: an icon and a tooltip on a PC, a letter on a phone', async ({ page, request, replayPage }) => {
  if (isPhone()) await page.setViewportSize(UPRIGHT)
  const replay = await open(DEMOS.longInferno, replayPage, request)
  await replayPage.pauseAt(replay.rounds[2].endTick)
  const card = replayPage.cards.first()
  for (const [part, letter, text] of [
    ['kills', 'K', 'Kills'],
    ['deaths', 'D', 'Deaths'],
    ['assists', 'A', 'Assists (kills this player helped with)'],
  ]) {
    const counted = card.getByTestId(`card-${part}`)
    if (isPhone() && part === 'assists') {
      await expect(counted, 'no room for the assists on a phone').toHaveCount(0)
      continue
    }
    const value = await counted.locator('b').textContent()
    await expect(counted, `${part}, said whole to a screen reader`).toHaveAttribute('aria-label', `${text}: ${value}`)
    if (isPhone()) {
      expect((await counted.textContent())?.replace(/\d+$/, ''), `${part}, by its letter`).toBe(letter)
    } else {
      await expect(counted.getByTestId(`icon-${part}`), `${part}, by its icon`).toBeVisible()
      await counted.hover()
      await expect(page.getByRole('tooltip', { name: `${text}: ${value}` }), `${part}, explained under the mouse`).toBeVisible()
    }
  }
  // The other icons are explained the same way
  await replayPage.pauseAt(replay.rounds[2].freezeEndTick!)
  const bullets = page.getByTestId('card-bullets').first()
  await expect(bullets, 'the bullets, explained').toHaveAttribute('aria-label', `Bullets left in the weapon: ${await bullets.textContent()}`)
  // A name too long for its line is whole under the mouse
  if (!isPhone()) {
    const name = card.getByTestId('card-name')
    await name.hover()
    await expect(page.getByRole('tooltip', { name: (await name.textContent())! }), 'the whole name').toBeVisible()
  }
})

test('held sideways, a switch shows the players or the rounds, and keeps what was chosen across a turn', async ({ page, request, replayPage }) => {
  await page.setViewportSize(SIDEWAYS)
  const replay = await open(DEMOS.longInferno, replayPage, request)
  const press = (what: typeof replayPage.showRounds) => (isPhone() ? what.tap() : what.click())
  await expect(replayPage.cards.first(), 'the players first').toBeVisible()
  await expect(replayPage.rounds).toHaveCount(0)
  await press(replayPage.showRounds)
  await expect(replayPage.rounds.getByRole('button'), 'a button for each round').toHaveCount(replay.rounds.length)
  await expect(replayPage.cards, 'the rounds in the place of the players').toHaveCount(0)

  await page.setViewportSize(UPRIGHT)
  await expect(replayPage.cards.first(), 'upright, the players under the map').toBeVisible()
  await expect(replayPage.rounds, 'upright, the rounds too').toBeVisible()
  await page.setViewportSize(SIDEWAYS)
  await expect(replayPage.rounds, 'sideways again, still the rounds').toBeVisible()
  await expect(replayPage.cards).toHaveCount(0)
  await press(replayPage.showPlayers)
  await expect(replayPage.cards.first(), 'the players again').toBeVisible()
  // What is chosen cannot be unchosen: pressing it again leaves it
  await press(replayPage.showPlayers)
  await expect(replayPage.cards.first()).toBeVisible()
})

test('the cards and the feed follow the replay while it plays, slowly and at its fastest', async ({ page, request, replayPage }) => {
  if (isPhone()) await page.setViewportSize(UPRIGHT)
  const replay = await open(DEMOS.longInferno, replayPage, request)
  const kill = replay.kills.find((k) => k.attacker !== null && k.attacker !== k.victim)!
  for (const speed of [2, 8]) {
    await replayPage.pauseAt(kill.tick - speed * replay.demo.tickRate)
    await expect(replayPage.card(kill.victim)).toHaveAttribute('data-alive', 'true')
    await replayPage.speed(speed).click()
    await replayPage.play.click()
    await expect(replayPage.card(kill.victim), `${speed}x: dead once the kill has played`).toHaveAttribute('data-alive', 'false', { timeout: 5_000 })
    // Its line stays a second and a half at least
    await expect(page.locator(`[data-testid="kill-line"][data-tick="${kill.tick}"]`), `${speed}x: the kill in the feed`).toBeVisible({ timeout: 1_000 })
    const state = (await replayPage.hook())!
    expect(state.playing, `${speed}x: seen while it plays`).toBe(true)
    expect(state.tick, `${speed}x: not before the kill`).toBeGreaterThanOrEqual(kill.tick)
  }
})

test('five players a side: every card shown whole, or reached by scrolling the panel', async ({ page, request, replayPage }) => {
  await alterReplay(page, fiveASide)
  const replay = fiveASide((await waitForReplay(request, DEMOS.longInferno.file)).json as IReplay)
  await replayPage.goto(DEMOS.longInferno.file)
  await replayPage.ready()
  const frame = framesInPlay(replay, 3)[1]
  // A laptop's low window too, whose panels do not have room for five
  const windows = isPhone() ? places() : [...places(), { name: 'a laptop', size: 'full' as const, view: { width: 1366, height: 650 } }]
  for (const { name, size, view } of windows) {
    if (view) await page.setViewportSize(view)
    await expectCards(replayPage, replay, frame, size, `five a side, ${name}`)
    await expect(replayPage.cards).toHaveCount(10)
    for (const card of await replayPage.cards.all()) {
      await card.scrollIntoViewIfNeeded()
      await expect(card, `${name}: a card in full`).toBeInViewport({ ratio: 0.95 })
      expect(await isCut(card), `${name}: a card with a part cut off`).toBe(false)
    }
    // A panel that does not hold its cards scrolls under a finger or the wheel, not only for a script
    const stuck = await page.evaluate(() =>
      [...document.querySelectorAll('[data-testid="player-card"]')].filter((card) => {
        for (let box = card.parentElement; box; box = box.parentElement) if (box.scrollHeight > box.clientHeight + 1) return !/auto|scroll/.test(getComputedStyle(box).overflowY)
        return false
      }).length,
    )
    expect(stuck, `${name}: cards in a box that does not scroll`).toBe(0)
    expect(await page.evaluate(() => [window.scrollX, window.scrollY]), `${name}: the page itself does not scroll`).toEqual([0, 0])
  }
})

test('hands full: nothing of a card is cut off, down to a small phone', async ({ page, request, replayPage }) => {
  await alterReplay(page, fullHands)
  const replay = fullHands((await waitForReplay(request, DEMOS.longInferno.file)).json as IReplay)
  await replayPage.goto(DEMOS.longInferno.file)
  await replayPage.ready()
  const frame = framesInPlay(replay, 3)[1]
  expect(cardsAt(replay, frame, 'full').some((c) => c.bomb) && cardsAt(replay, frame, 'full').some((c) => c.kit), 'the bomb and a kit among the cards').toBe(true)
  const windows = isPhone() ? [...places(), { name: 'a small phone', size: 'small' as const, view: { width: 360, height: 640 } }] : places()
  for (const { name, size, view } of windows) {
    if (view) await page.setViewportSize(view)
    await expectCards(replayPage, replay, frame, size, `hands full, ${name}`)
    for (const card of await replayPage.cards.all()) expect(await isCut(card), `${name}: ${await card.getByTestId('card-name').textContent()}: a part cut off`).toBe(false)
  }
})

test('armor without a helmet, and no armor', async ({ page, request, replayPage }) => {
  // Everybody buys both at once in our games, so two players here lose the helmet and the armor
  const change = (replay: IReplay): IReplay => ({
    ...replay,
    players: replay.players.map((p, i) => ({ ...p, helmet: i < 2 ? p.helmet.map((v) => (v === null ? null : 0)) : p.helmet, armor: i === 1 ? p.armor.map((v) => (v === null ? null : 0)) : p.armor })),
  })
  await alterReplay(page, change)
  const replay = change((await waitForReplay(request, DEMOS.longInferno.file)).json as IReplay)
  await replayPage.goto(DEMOS.longInferno.file)
  await replayPage.ready()
  const frame = frameOf(replay, replay.rounds[2].freezeEndTick!)
  const expected = cardsAt(replay, frame, 'full')
  expect(expected.filter((c) => c.player < 2).map((c) => c.armor?.split(':')[0] ?? null).sort()).toEqual(['Armor', null])
  for (const { name, size, view } of places()) {
    if (view) await page.setViewportSize(view)
    await expectCards(replayPage, replay, frame, size, name)
    await expect(replayPage.card(0).getByTestId('icon-armor'), `${name}: the shield alone`).toBeVisible()
    await expect(replayPage.card(2).getByTestId('icon-helmet'), `${name}: the shield with the helmet`).toBeVisible()
  }
})

test('a replay built before the panels still plays: the cards without what it lacks', async ({ page, replayPage }) => {
  await alterReplay(page, beforeThePanels)
  await replayPage.goto(DEMOS.longInferno.file)
  const { rounds } = await replayPage.ready()
  await replayPage.pauseAt(rounds[1].startTick + 30 * 64)
  await expect(replayPage.cards.first()).toBeVisible()
  const cards = await replayPage.cardsShown()
  expect(cards.length, 'the players, by name').toBeGreaterThanOrEqual(4)
  for (const card of cards) {
    expect(card, `${card.name}: only what the replay holds`).toMatchObject({ armor: null, bullets: null, grenades: [], kit: false, money: null, kills: null, deaths: null, assists: null })
    if (card.alive) expect(card.health, `${card.name}: the health`).toBeGreaterThan(0)
  }
  await expect(replayPage.clock, 'the clock counts from our 1:55').toHaveText(/^1:\d\d$/)
})
