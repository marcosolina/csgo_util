import { test, expect } from '../../../fixtures/test'
import { alterReplay } from '../../../lib/alteredReplay'
import { DEMOS } from '../../../lib/demos'
import { feedAt, killsOfRound } from '../../../lib/panels'
import type { IReplay } from '../../../lib/replay'
import { iconOfName } from '../../../lib/weapons'
import { waitForReplay } from '../../../services/dem-manager/replays'

// The kill feed (IX-014, iteration 13): each kill comes in at its tick, with the killer, the assister and
// the victim in their sides' colours, the weapon's icon and the headshot, wall and smoke signs, and leaves
// after 8 seconds of the game (on a paused replay; the least time to read it at a high speed is in the
// Jest tests, playback/roundEvents.test.ts); at most 5 lines on a PC and 3 on a phone, never in the way of
// a click; the deaths the server causes once a round is decided are left out.
const most = () => (test.info().project.use.hasTouch === true ? 3 : 5)

test('on a phone held sideways the feed is there too, under the score', async ({ page, request, replayPage }) => {
  await page.setViewportSize({ width: 844, height: 390 })
  const replay = (await waitForReplay(request, DEMOS.longInferno.file)).json as IReplay
  await replayPage.goto(DEMOS.longInferno.file)
  await replayPage.ready()
  for (const kill of replay.kills.slice(0, 4)) {
    await replayPage.pauseAt(kill.tick)
    await expect.poll(() => replayPage.feedShown(), `tick ${kill.tick}`).toEqual(feedAt(replay, kill.tick, 3, iconOfName))
    await expect(page.getByTestId('kill-line').last(), `tick ${kill.tick}: on screen`).toBeInViewport({ ratio: 0.99 })
    const [score, line] = [(await replayPage.scoreboard.boundingBox())!, (await page.getByTestId('kill-line').first().boundingBox())!]
    expect(line.y, 'below the score').toBeGreaterThanOrEqual(score.y + score.height - 0.5)
  }
})

test('each kill comes into the feed at its tick, as the demo tells it, and leaves 8 seconds later; back in time too', async ({ request, replayPage }) => {
  test.setTimeout(150_000)
  // Between them: assists, headshots, through a wall and a smoke, a grenade, a fire, the bomb's own kill, falls
  const seen = new Set<string>()
  for (const demo of [DEMOS.longInferno, DEMOS.mirageExplosion, DEMOS.dogtown, DEMOS.quickInferno]) {
    const replay = (await waitForReplay(request, demo.file)).json as IReplay
    await replayPage.goto(demo.file)
    const { lastTick } = await replayPage.ready()
    const shows = async (tick: number, what: string) => {
      await replayPage.pauseAt(tick)
      const expected = feedAt(replay, tick, most(), iconOfName)
      await expect.poll(() => replayPage.feedShown(), `${demo.map}, tick ${tick}, ${what}`).toEqual(expected)
      return expected
    }
    const told = replay.kills.filter((k) => killsOfRound(replay, k.tick).includes(k))
    expect(told.length, `kills to look at on ${demo.map}`).toBeGreaterThanOrEqual(5)
    // The latest first: each is a jump back in time from the one before
    for (const [i, kill] of [...told].reverse().entries()) {
      const lines = await shows(kill.tick, `a kill of ${replay.players.at(kill.victim)!.name}`)
      expect(lines.some((l) => l.tick === kill.tick), 'the kill among the lines').toBe(true)
      const gone = kill.tick + 8 * replay.demo.tickRate
      if (i % 4 === 0 && gone <= lastTick) {
        await shows(kill.tick - 1, 'a tick before the kill')
        await shows(gone - 1, 'its last tick in the feed')
        await shows(gone, '8 seconds after the kill')
      }
      for (const line of lines) for (const sign of [...line.flags, ...(line.assister ? ['assist'] : []), ...(line.attacker ? [] : ['no killer'])]) seen.add(sign)
      seen.add(kill.weapon)
    }
  }
  expect([...seen], 'the kinds of kill met').toEqual(expect.arrayContaining(['headshot', 'wallbang', 'smoke', 'assist', 'no killer', 'inferno', 'planted_c4', 'world']))
})

// After the round is decided on Nuke; at the very tick of its end on the quick Inferno, all four at once
for (const [demo, least] of [[DEMOS.nuke, 1], [DEMOS.quickInferno, 4]] as const) {
  test(`${demo.map}: the deaths the server causes as the match ends are left out`, async ({ request, replayPage }) => {
    const replay = (await waitForReplay(request, demo.file)).json as IReplay
    const server = replay.kills.filter((k) => k.weapon === 'world' && k.tick >= replay.rounds.at(-1)!.endTick)
    expect(server.length, 'deaths by the server at the end of the game').toBeGreaterThanOrEqual(least)
    const timelineEnd = replay.rounds.at(-1)!.officialEndTick ?? replay.firstTick + (replay.frameCount - 1) * replay.sampleEvery
    expect(server.at(-1)!.tick, 'within the last round\'s timeline, so the page has to leave them out').toBeLessThanOrEqual(timelineEnd)
    await replayPage.goto(demo.file)
    await replayPage.ready()
    await replayPage.pauseAt(server.at(-1)!.tick)
    await expect(replayPage.roundLabel).toHaveText(`Round ${replay.rounds.length}`)
    await expect.poll(async () => (await replayPage.feedShown()).map((l) => l.tick)).toEqual(feedAt(replay, server.at(-1)!.tick, most(), iconOfName).map((l) => l.tick))
    const shown = [...(await replayPage.feedShown()), ...(await replayPage.marksShown())].map((m) => m.tick)
    for (const { tick } of server) expect(shown, 'in the feed or on the timeline').not.toContain(tick)
  })
}

test('many kills at once: the last ones, no more than fit', async ({ page, request, replayPage }) => {
  // Seven kills half a second apart, in the second round, of players with long names, each with an assister: no
  // game of ours has so many, nor lines so long
  const crowd = (replay: IReplay): IReplay => {
    const from = replay.rounds[1].freezeEndTick! + 640
    const kills = replay.kills.slice(0, 7).map((kill, i) => ({ ...kill, tick: from + 32 * i, attacker: i % 2, assister: 2, victim: 3 + (i % 2), weapon: 'awp', headshot: true }))
    return { ...replay, kills, players: replay.players.map((p) => ({ ...p, name: `${p.name} the Magnificent` })) }
  }
  await alterReplay(page, crowd)
  const replay = crowd((await waitForReplay(request, DEMOS.longInferno.file)).json as IReplay)
  await replayPage.goto(DEMOS.longInferno.file)
  await replayPage.ready()
  const last = replay.kills.at(-1)!.tick
  await replayPage.pauseAt(last)
  await expect.poll(() => replayPage.feedShown()).toEqual(feedAt(replay, last, most(), iconOfName))
  expect(await replayPage.feedShown(), 'the lines at the most').toHaveLength(most())

  // Every line inside the window on a PC, inside the map on a phone however small and however held (never over the
  // controls beside it), its victim's name to the end of it; and a press on one reaches what is under it
  const isPhone = test.info().project.use.hasTouch === true
  const views = isPhone ? [[390, 664], [360, 640], [844, 390], [750, 340], [568, 320]] : [[1920, 1080], [1366, 650]]
  for (const [width, height] of views) {
    await page.setViewportSize({ width, height })
    const where = `${width} by ${height}`
    await expect(page.getByTestId('kill-line'), `${where}: the lines`).toHaveCount(most())
    const map = (await replayPage.canvas.boundingBox())!
    const [left, right] = isPhone ? [map.x, map.x + map.width] : [0, width]
    for (const line of await page.getByTestId('kill-line').all()) {
      const box = (await line.boundingBox())!
      expect(box.x, `${where}: a line past the left edge`).toBeGreaterThanOrEqual(left - 0.5)
      expect(box.x + box.width, `${where}: a line past the right edge`).toBeLessThanOrEqual(right + 0.5)
      const victim = (await line.getByTestId('kill-victim').boundingBox())!
      expect(victim.x + victim.width, `${where}: the victim's name inside its line`).toBeLessThanOrEqual(box.x + box.width + 0.5)
      expect(victim.width, `${where}: the victim's name shown`).toBeGreaterThan(10)
      const taken = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest('[data-testid="replay-kill-feed"]') != null, [box.x + box.width / 2, box.y + box.height / 2])
      expect(taken, `${where}: the feed takes the press`).toBe(false)
    }
  }
})
