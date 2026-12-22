import type { Page } from '@playwright/test'
import { test, expect } from '../../../fixtures/test'
import { DEMOS } from '../../../lib/demos'
import { killsOfRound } from '../../../lib/panels'
import { frameOf, type IReplay } from '../../../lib/replay'
import type { IMarkShown } from '../../../pages/ReplayPage'
import { waitForReplay } from '../../../services/dem-manager/replays'

// The timeline's marks (IX-014, iteration 13): over the whole round, a cross for each kill in the victim's
// colour, the bomb planted, defused and gone off, and the end of the freeze time, each at its place along
// the rail and saying what it is. On a PC a click on one goes to 3 seconds before it; on a phone they let
// the finger through to the timeline.
const isPhone = () => test.info().project.use.hasTouch === true
const ORANGE = 'rgb(255, 165, 0)'
const BLUE = 'rgb(144, 202, 249)'
const RED = 'rgb(255, 82, 82)'
const CYAN = 'rgb(77, 208, 225)'

type Mark = Omit<IMarkShown, 'share'>

/** The marks of a round, by the replay. */
function marksOf(replay: IReplay, startTick: number): Mark[] {
  const nameOf = (player: number | null) => (player === null ? '?' : replay.players.at(player)!.name)
  const next = replay.rounds.find((r) => r.startTick > startTick)?.startTick ?? Infinity
  const kills = killsOfRound(replay, startTick).map((k): Mark => ({
    kind: 'kill',
    tick: k.tick,
    colour: replay.players.at(k.victim)!.team.at(frameOf(replay, k.tick)) === 2 ? ORANGE : BLUE,
    text: k.attacker === null || k.attacker === k.victim ? `${nameOf(k.victim)} died` : `${nameOf(k.attacker)} killed ${nameOf(k.victim)}`,
  }))
  const bomb = replay.bombEvents.flatMap((e): Mark[] => {
    if (e.tick < startTick || e.tick >= next) return []
    if (e.kind === 'plant') return [{ kind: e.kind, tick: e.tick, colour: RED, text: `${nameOf(e.player)} planted the bomb` }]
    if (e.kind === 'defuse') return [{ kind: e.kind, tick: e.tick, colour: CYAN, text: `${nameOf(e.player)} defused the bomb` }]
    if (e.kind === 'explode') return [{ kind: e.kind, tick: e.tick, colour: RED, text: 'The bomb exploded' }]
    return []
  })
  return [...kills, ...bomb].sort((a, b) => a.tick - b.tick)
}

// The first game on a phone held sideways, where the timeline is short; the second as the project's screen is
for (const [demo, view] of [[DEMOS.longInferno, { width: 844, height: 390 }], [DEMOS.mirageExplosion, null]] as const) {
  test(`${demo.file}${view ? ', held sideways' : ''}: every kill and bomb event of each round marked at its place`, async ({ page, request, replayPage }) => {
    test.setTimeout(90_000)
    if (view) await page.setViewportSize(view)
    const replay = (await waitForReplay(request, demo.file)).json as IReplay
    await replayPage.goto(demo.file)
    await replayPage.ready()
    const kinds = new Set<string>()
    for (const round of replay.rounds) {
      await replayPage.pauseAt(round.startTick)
      await expect(replayPage.roundLabel).toHaveText(`Round ${round.number}`)
      const expected = marksOf(replay, round.startTick)
      await expect.poll(async () => (await replayPage.marksShown()).map(({ kind, tick, colour, text }) => ({ kind, tick, colour, text })), `round ${round.number}: its marks`).toEqual(expected)
      expected.forEach((m) => kinds.add(m.kind))
      // Where they are, against the slider's own span and its rail; within a pixel and a half
      const min = Number(await replayPage.timeline.getAttribute('aria-valuemin'))
      const max = Number(await replayPage.timeline.getAttribute('aria-valuemax'))
      expect(min, `round ${round.number}: the timeline from its start`).toBe(round.startTick)
      const rail = (await replayPage.page.getByTestId('replay-timeline').boundingBox())!
      for (const mark of await replayPage.marksShown()) {
        expect(Math.abs(mark.share - (mark.tick - min) / (max - min)) * rail.width, `round ${round.number}: pixels from its place, the ${mark.kind} at ${mark.tick}`).toBeLessThan(1.5)
        expect(mark.share, `round ${round.number}: on the timeline`).toBeLessThanOrEqual(1.001)
      }
      const freeze = (await replayPage.freezeEndMark.boundingBox())!
      expect(Math.abs(freeze.x + freeze.width / 2 - rail.x - ((round.freezeEndTick! - min) / (max - min)) * rail.width), `round ${round.number}: the end of its freeze time`).toBeLessThan(1.5)
    }
    expect([...kinds], 'the kinds of mark met').toEqual(expect.arrayContaining(['kill', 'plant', 'defuse']))
    if (demo === DEMOS.mirageExplosion) expect([...kinds]).toContain('explode')
  })
}

/**
 * A finger put down at an exact point, looked at, and taken away: as it lifts, this browser sends a click of its
 * own up to 9 px aside, towards the nearest button, which is as far as 3 seconds are on a phone's timeline.
 */
async function whileTouching(page: Page, x: number, y: number, look: () => Promise<void>) {
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, radiusX: 0.5, radiusY: 0.5 }] })
  await look()
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] })
  await cdp.detach()
}

test('a mark on a PC says what it is and goes to 3 seconds before it; on a phone the finger moves the timeline', async ({ page, request, replayPage }) => {
  const replay = (await waitForReplay(request, DEMOS.mirageExplosion.file)).json as IReplay
  const round = replay.rounds.find((r) => replay.bombEvents.some((e) => e.kind === 'explode' && e.tick >= r.startTick && e.tick <= (r.officialEndTick ?? r.endTick)))!
  await replayPage.goto(DEMOS.mirageExplosion.file)
  await replayPage.ready()
  await replayPage.pauseAt(round.startTick)
  await expect(replayPage.roundLabel).toHaveText(`Round ${round.number}`)
  const rail = (await page.getByTestId('replay-timeline').boundingBox())!
  const marks = await replayPage.marksShown()
  // Those with no other over them: a click on two at once goes to one of the two
  const alone = marks.filter((m) => marks.every((o) => o === m || Math.abs(o.share - m.share) * rail.width > 13))
  expect(alone.length, 'marks to press').toBeGreaterThanOrEqual(2)
  if (!isPhone()) {
    // Between two marks the timeline's upper edge, where they lie, is still the timeline's
    const shares = [...marks.map((m) => m.share), (round.freezeEndTick! - round.startTick) / (Number(await replayPage.timeline.getAttribute('aria-valuemax')) - round.startTick)]
    const free = [0.35, 0.45, 0.55, 0.65].find((s) => shares.every((o) => Math.abs(o - s) * rail.width > 20))!
    await page.mouse.click(rail.x + free * rail.width, rail.y + 2)
    const span = Number(await replayPage.timeline.getAttribute('aria-valuemax')) - round.startTick
    await expect.poll(async () => ((await replayPage.hook())!.tick - round.startTick) / span, 'a click on the timeline\'s upper edge').toBeCloseTo(free, 2)
  }
  for (const mark of alone) {
    const x = rail.x + mark.share * rail.width
    const box = (await page.locator(`[data-testid="mark-${mark.kind}"][data-tick="${mark.tick}"]`).boundingBox())!
    const y = box.y + box.height / 2
    if (isPhone()) {
      const span = Number(await replayPage.timeline.getAttribute('aria-valuemax')) - round.startTick
      await whileTouching(page, x, y, () =>
        expect.poll(async () => Math.abs((await replayPage.hook())!.tick - mark.tick) / span, `the ${mark.kind} at ${mark.tick} under the finger: the timeline there, not 3 seconds before`).toBeLessThan(0.01),
      )
    } else {
      await page.mouse.move(x, y)
      await expect(page.getByRole('tooltip', { name: mark.text!, exact: true }), `the ${mark.kind} at ${mark.tick}: what it is`).toBeVisible()
      await page.mouse.click(x, y)
      await expect.poll(async () => (await replayPage.hook())?.tick, `the ${mark.kind} at ${mark.tick}: 3 seconds before it`).toBe(Math.max(round.startTick, mark.tick - 3 * replay.demo.tickRate))
    }
    expect((await replayPage.hook())?.playing, 'still paused').toBe(false)
  }
  if (!isPhone()) {
    // On a replay that plays, a click on a mark goes on playing from there
    const mark = alone.at(-1)!
    const from = Math.max(round.startTick, mark.tick - 3 * replay.demo.tickRate)
    await replayPage.pauseAt(round.startTick)
    await replayPage.play.click()
    await page.locator(`[data-testid="mark-${mark.kind}"][data-tick="${mark.tick}"]`).click()
    await expect.poll(async () => (await replayPage.hook())!.tick, 'past the place it went to').toBeGreaterThan(from)
    const state = (await replayPage.hook())!
    expect(state.playing, 'still playing').toBe(true)
    expect(state.tick, 'from 3 seconds before the mark').toBeLessThan(mark.tick + 5 * replay.demo.tickRate)
  }
})
