import { test, expect } from '../../../fixtures/test'
import { DEMOS } from '../../../lib/demos'
import { radarToCanvas, readFrame } from '../../../lib/probe/frame'
import { frameOf, type IReplay } from '../../../lib/replay'
import type { Radars } from '../../../lib/fit'
import { settings } from '../../../lib/settings'
import { waitForReplay } from '../../../services/dem-manager/replays'

// The score and the round's clock (IX-014, iteration 13). The score is the one before the round until
// the round is decided, then the one after it, also across the half, where each side's score goes with
// its players. The clock counts down as the game's: the freeze time left, the round's time (1:55 on our
// server, a minute more once a hostage is taken), then from the plant the bomb's, the same as the
// countdown drawn around the bomb; once the round is decided it stands still.
const BOMB_RED = '#ff5252'
const BOMB_SECONDS = 41

/** Seconds of a clock's text, m:ss at its end. */
const secondsOf = (text: string | null): number => {
  const [minutes, seconds] = (text ?? '').split(' ').at(-1)!.split(':').map(Number)
  return 60 * minutes + seconds
}

for (const demo of [DEMOS.longInferno, DEMOS.dust2]) {
  test(`${demo.map}: the score is the one before the round until it is decided, then the one after it, also across the half`, async ({ request, replayPage }) => {
    test.setTimeout(90_000)
    const replay = (await waitForReplay(request, demo.file)).json as IReplay
    await replayPage.goto(demo.file)
    await replayPage.ready()
    const sidesAt = (tick: number) => replay.players.map((p) => p.team.at(frameOf(replay, tick))).join()
    let swaps = 0
    for (const [i, round] of replay.rounds.entries()) {
      // The score after the round before, each side's with its players when they have changed place since
      const last = i === 0 ? null : replay.rounds.at(i - 1)!
      const swapped = last !== null && sidesAt(last.endTick) !== sidesAt(round.freezeEndTick!)
      if (swapped) swaps++
      const before = { t: (swapped ? last?.scoreCT : last?.scoreT) ?? 0, ct: (swapped ? last?.scoreT : last?.scoreCT) ?? 0 }
      const after = { t: round.scoreT, ct: round.scoreCT }
      const nextStart = replay.rounds.at(i + 1)?.startTick
      for (const [tick, score, when] of [
        [round.startTick, before, 'at its first tick'],
        [round.freezeEndTick!, before, 'at the end of its freeze time'],
        [round.endTick - 1, before, 'a tick before it is decided'],
        [round.endTick, after, 'once it is decided'],
        ...(nextStart === undefined ? [] : [[nextStart - 1, after, 'a tick before the next round'] as const]),
      ] as const) {
        await replayPage.pauseAt(tick)
        await expect(replayPage.scoreT, `round ${round.number} ${when}: the Terrorists`).toHaveText(String(score.t))
        await expect(replayPage.scoreCT, `round ${round.number} ${when}: the Counter-Terrorists`).toHaveText(String(score.ct))
      }
    }
    expect(swaps, 'the halves the players changed side at').toBe(1)
    await expect(replayPage.scoreT, 'each score in its side\'s colour').toHaveCSS('background-color', 'rgb(255, 165, 0)')
    await expect(replayPage.scoreCT).toHaveCSS('background-color', 'rgb(144, 202, 249)')
  })
}

test('the clock counts the freeze time down, then the round, and stands still once it is decided', async ({ request, replayPage }) => {
  const demo = DEMOS.dust2
  const replay = (await waitForReplay(request, demo.file)).json as IReplay
  const rate = replay.demo.tickRate
  await replayPage.goto(demo.file)
  await replayPage.ready()
  // A game without a plant, so every round's clock is the round's own
  expect(replay.bombEvents.filter((e) => e.kind === 'plant')).toEqual([])
  let checked = 0
  for (const round of replay.rounds) {
    const play = round.freezeEndTick!
    const lasted = (round.endTick - play) / rate
    // From the round's start, however long its freeze time: after a restart and at the half it is longer
    await replayPage.pauseAt(round.startTick)
    await expect.poll(async () => secondsOf(await replayPage.clock.textContent()), `round ${round.number} at its first tick: its freeze time`).toBe(Math.ceil((play - round.startTick) / rate))
    for (const [tick, phase, text] of [
      [play - 5 * rate, 'freeze', 'Freeze 0:05'],
      [play - 1, 'freeze', 'Freeze 0:01'],
      [play, 'round', '1:55'],
      [play + 15 * rate, 'round', '1:40'],
      [play + 40.5 * rate, 'round', '1:15'],
    ] as const) {
      if (tick < round.startTick || tick > round.endTick) continue
      await replayPage.pauseAt(tick)
      await expect(replayPage.clock, `round ${round.number}, ${(tick - play) / rate} s from the end of its freeze time`).toHaveText(text)
      await expect(replayPage.clock).toHaveAttribute('data-phase', phase)
      checked++
    }
    // The seconds after the round is decided, while its winner is announced
    const left = 115 - lasted
    for (const after of [0, 2]) {
      await replayPage.pauseAt(round.endTick + after * rate)
      await expect.poll(async () => secondsOf(await replayPage.clock.textContent()), `round ${round.number}, ${after} s after its end: the time that was left`).toBe(Math.max(0, Math.ceil(left)))
    }
  }
  expect(checked, 'moments checked').toBeGreaterThan(3 * replay.rounds.length)
  const freezes = new Set(replay.rounds.map((r) => Math.round((r.freezeEndTick! - r.startTick) / rate)))
  expect(freezes.size, `freeze times of different lengths (${[...freezes].join(', ')} s)`).toBeGreaterThan(1)
})

test('the clock runs down while the replay plays', async ({ request, replayPage }) => {
  const replay = (await waitForReplay(request, DEMOS.dust2.file)).json as IReplay
  await replayPage.goto(DEMOS.dust2.file)
  await replayPage.ready()
  await replayPage.pauseAt(replay.rounds[1].freezeEndTick!)
  await expect(replayPage.clock).toHaveText('1:55')
  for (const speed of [4, 8]) {
    await replayPage.pauseAt(replay.rounds[1].freezeEndTick!)
    await replayPage.speed(speed).click()
    await replayPage.play.click()
    await expect.poll(async () => secondsOf(await replayPage.clock.textContent()), { message: `${speed}x: eight seconds on`, timeout: 5_000 }).toBeLessThanOrEqual(107)
    expect((await replayPage.hook())?.playing, `${speed}x: seen while it plays`).toBe(true)
    // Not a clock of its own: it says the time left at the tick shown
    await replayPage.play.click()
    const played = ((await replayPage.hook())!.tick - replay.rounds[1].freezeEndTick!) / replay.demo.tickRate
    await expect.poll(async () => secondsOf(await replayPage.clock.textContent()), `${speed}x, paused: the time left at the tick shown`).toBe(Math.ceil(115 - played))
  }
})

test('a round whose freeze time\'s end the demo does not hold has its freeze time all the same', async ({ request, replayPage }) => {
  // Round 6 of the older Lake: no round_freeze_end in the demo, so the builder asks the game rules
  const replay = (await waitForReplay(request, DEMOS.lakeOld.file)).json as IReplay
  const round = replay.rounds[5]
  const buys = (round.freezeEndTick! - round.startTick) / replay.demo.tickRate
  const others = replay.rounds.filter((r) => r !== round).map((r) => (r.freezeEndTick! - r.startTick) / replay.demo.tickRate)
  expect(Math.abs(buys - others[2]), `${buys} s of freeze time, ${others[2]} in another round`).toBeLessThanOrEqual(0.25)
  await replayPage.goto(DEMOS.lakeOld.file)
  await replayPage.ready()
  await replayPage.pauseAt(round.startTick)
  await expect(replayPage.clock).toHaveAttribute('data-phase', 'freeze')
  await replayPage.pauseAt(round.freezeEndTick! + 10 * replay.demo.tickRate)
  await expect(replayPage.clock).toHaveText('1:45')
  await expect(replayPage.freezeEndMark, 'and its mark on the timeline').toBeVisible()
})

test('a hostage taken adds its minute to the clock', async ({ request, replayPage }) => {
  const replay = (await waitForReplay(request, DEMOS.rush.file)).json as IReplay
  const rate = replay.demo.tickRate
  await replayPage.goto(DEMOS.rush.file)
  await replayPage.ready()
  const longer = replay.rounds.filter((r) => r.timeLimits.length > 1)
  expect(longer.length, `rounds of ${DEMOS.rush.file} where a hostage was taken`).toBeGreaterThanOrEqual(2)
  for (const round of longer) {
    const [first, more] = round.timeLimits
    expect([first.seconds, more.seconds], `round ${round.number}: its limits`).toEqual([115, 175])
    for (const [tick, limit] of [[more.tick - 1, 115], [more.tick, 175]] as const) {
      await replayPage.pauseAt(tick)
      const left = Math.ceil(limit - (tick - round.freezeEndTick!) / rate)
      await expect.poll(async () => secondsOf(await replayPage.clock.textContent()), `round ${round.number} at tick ${tick}, of ${limit} s`).toBe(left)
    }
  }
})

test('from the plant the clock is the bomb\'s, the same as the countdown around it, until it explodes, also once the round is decided, or is defused', async ({ request, replayPage }) => {
  test.setTimeout(90_000)
  const demo = DEMOS.mirageExplosion
  const replay = (await waitForReplay(request, demo.file)).json as IReplay
  const radars = (await (await request.get(`${settings().ui}/radars/radars.json`)).json()) as Radars
  const rate = replay.demo.tickRate
  await replayPage.recordDrawing()
  await replayPage.goto(demo.file)
  await replayPage.ready()
  const explode = replay.bombEvents.find((e) => e.kind === 'explode')!
  const plant = replay.bombEvents.filter((e) => e.kind === 'plant' && e.tick < explode.tick).at(-1)!

  await replayPage.pauseAt(plant.tick - 1)
  await expect(replayPage.clock, 'a tick before the plant: the round\'s').toHaveAttribute('data-phase', 'round')
  await replayPage.pauseAt(plant.tick)
  await expect(replayPage.clock, 'at the plant').toHaveText('Bomb 0:40')
  await expect(replayPage.clock, 'in red').toHaveCSS('color', 'rgb(255, 82, 82)')
  await replayPage.pauseAt(plant.tick + 10 * rate)
  await expect(replayPage.clock, '10 s in: it explodes 41 s after the plant').toHaveText('Bomb 0:31')
  await replayPage.pauseAt(explode.tick)
  await expect(replayPage.clock, 'as it explodes').toHaveText('Bomb 0:00')

  // The round is decided before, by the last Counter-Terrorist's death: the bomb still ticks
  const decided = replay.rounds.find((r) => r.startTick < plant.tick && r.endTick > plant.tick)!.endTick
  expect(explode.tick - decided, 'ticks from the round\'s end to the explosion').toBeGreaterThan(2 * rate)
  await replayPage.pauseAt(decided + rate)
  await expect.poll(async () => secondsOf(await replayPage.clock.textContent()), 'a second after the round is decided').toBe(Math.ceil(BOMB_SECONDS - (decided + rate - plant.tick) / rate))

  // The countdown drawn around the bomb (read before its last 10 seconds, when it blinks)
  const numbers = new Map(Object.entries(radars)).get(demo.map)!
  for (const seconds of [5, 17.3, 30]) {
    const drawn = readFrame(await replayPage.frameAt(plant.tick + Math.round(seconds * rate)))
    const [x, y] = radarToCanvas(numbers, drawn.map!)(plant.x!, plant.y!)
    const ring = drawn.progressArcs.find((a) => a.style === BOMB_RED && Math.hypot(a.x - x, a.y - y) < 0.5)
    expect(ring, `${seconds} s in: the countdown around the bomb`).toBeDefined()
    await expect
      .poll(async () => Math.abs(secondsOf(await replayPage.clock.textContent()) - ring!.fraction * BOMB_SECONDS), `${seconds} s in: seconds between the clock and the countdown around the bomb`)
      .toBeLessThanOrEqual(1)
  }

  // Every plant of the game starts it, the one a moment after its round was decided too
  const plants = replay.bombEvents.filter((e) => e.kind === 'plant')
  expect(plants.some((p) => replay.rounds.some((r, i) => p.tick > r.endTick && p.tick < (replay.rounds.at(i + 1)?.startTick ?? 0))), 'a plant after its round was decided').toBe(true)
  for (const { tick } of plants) {
    await replayPage.pauseAt(tick)
    await expect(replayPage.clock, `the plant at ${tick}`).toHaveText('Bomb 0:40')
  }

  const defuse = replay.bombEvents.find((e) => e.kind === 'defuse')!
  await replayPage.pauseAt(defuse.tick)
  await expect(replayPage.clock).toHaveAttribute('data-phase', 'bomb')
  const left = await replayPage.clock.textContent()
  await replayPage.pauseAt(defuse.tick + 3 * rate)
  await expect(replayPage.roundLabel).toBeVisible()
  await expect(replayPage.clock, 'defused: it stands still').toHaveText(left!)
})
