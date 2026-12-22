import { test, expect } from '../../../../fixtures/test'
import { DEMOS } from '../../../../lib/demos'
import { frameOf, type IReplay } from '../../../../lib/replay'
import { waitForReplay } from '../../../../services/dem-manager/replays'

// What a replay says of its players for their cards (iteration 13), held against the rest of the same
// replay, which the builder reads from the demo in other ways: the bullets left in a gun against the
// shots fired, the kills, deaths and assists against the list of kills, the defuse kits against the
// defuses, the time limits against the rounds.
const NAMED = [DEMOS.longInferno, DEMOS.mirageExplosion, DEMOS.rush, DEMOS.lakeNew]

for (const demo of NAMED) {
  test(`${demo.file}: the players' tracks hold together`, async ({ request }) => {
    const replay = (await waitForReplay(request, demo.file)).json as IReplay
    const ranges = {
      health: [0, 100],
      weapon: [1, 600],
      bullets: [0, 150],
      grenades: [0, replay.grenadeSets.length - 1],
      armor: [0, 100],
      helmet: [0, 1],
      kit: [0, 1],
      money: [0, 16_000],
      kills: [0, replay.kills.length],
      deaths: [0, replay.kills.length],
      assists: [0, replay.kills.length],
    }
    for (const player of replay.players) {
      for (const [name, [low, high]] of Object.entries(ranges)) {
        const track = new Map(Object.entries(player)).get(name) as (number | null)[]
        expect(track, `${player.name}: ${name}, a value for each frame`).toHaveLength(replay.frameCount)
        expect(track.filter((v) => v !== null && (v < low || v > high || !Number.isInteger(v))), `${player.name}: ${name} from ${low} to ${high}`).toEqual([])
        // What everybody on a side has, alive: all but the bullets, which a knife has none of
        if (name === 'bullets') continue
        const missing = track.filter((v, f) => v === null && player.alive.at(f) === 1 && (player.team.at(f) === 2 || player.team.at(f) === 3))
        expect(missing.length / replay.frameCount, `${player.name}: ${name} missing while alive`).toBeLessThan(0.005)
      }
      const holding = player.alive.flatMap((alive, f) => (alive === 0 && [player.weapon, player.bullets, player.grenades].some((track) => track.at(f) !== null) ? [f] : []))
      expect(holding, `${player.name}: nothing in hand while dead`).toEqual([])
    }
    for (const set of replay.grenadeSets) for (const item of set) expect([43, 44, 45, 46, 47, 48], 'a grenade').toContain(item)
    for (const round of replay.rounds) {
      const seconds = round.timeLimits.map((l) => l.seconds)
      expect(seconds, `round ${round.number}: its limit, and a minute more when a hostage is taken on a hostage map`).toEqual(seconds.length > 1 && demo === DEMOS.rush ? [115, 175] : [115])
    }
  })

  test(`${demo.file}: the bullets left go down by the shots fired`, async ({ request }) => {
    const replay = (await waitForReplay(request, demo.file)).json as IReplay
    let agree = 0
    const wrong: string[] = []
    for (const [index, player] of replay.players.entries()) {
      const shots = replay.shots.filter((s) => s.player === index)
      for (let f = 1; f < replay.frameCount; f++) {
        const before = player.bullets.at(f - 1)
        const now = player.bullets.at(f)
        if (before == null || now == null || player.weapon.at(f) !== player.weapon.at(f - 1)) continue
        const from = replay.firstTick + (f - 1) * replay.sampleEvery
        const fired = shots.filter((s) => s.tick > from && s.tick <= from + replay.sampleEvery).length
        // More bullets than before is a reload; the same gun picked up again is another gun
        if (fired === 0 || now > before) continue
        if (before - now === fired) agree++
        else wrong.push(`${player.name} at ${from}: ${before} to ${now} with ${fired} fired`)
      }
    }
    expect(agree, 'frames with shots').toBeGreaterThan(200)
    expect(wrong.length / (agree + wrong.length), `frames that disagree: ${wrong.slice(0, 5).join('; ')}`).toBeLessThan(0.02)
  })

  test(`${demo.file}: whoever defuses with a kit has one, and whoever plants had the bomb`, async ({ request }) => {
    const replay = (await waitForReplay(request, demo.file)).json as IReplay
    for (const event of replay.bombEvents) {
      if (event.player === null) continue
      const f = frameOf(replay, event.tick)
      const player = replay.players.at(event.player)!
      if (event.kind === 'defuse_start' && event.kit != null) expect(player.kit.at(f), `${player.name} defusing at ${event.tick}`).toBe(event.kit ? 1 : 0)
      if (event.kind === 'plant_start') expect(replay.bombCarrier.at(f), `${player.name} planting at ${event.tick}`).toBe(event.player)
    }
  })

  test(`${demo.file}: kills, deaths and assists follow the list of kills`, async ({ request }) => {
    const replay = (await waitForReplay(request, demo.file)).json as IReplay
    const teamOf = (player: number, tick: number) => replay.players.at(player)!.team.at(frameOf(replay, tick))
    for (const [index, player] of replay.players.entries()) {
      // Two frames after each round's end, since the game's count follows a kill by a frame. It counts by
      // itself and may differ by one: a death by the bomb is none of its deaths (IX-099)
      for (const round of replay.rounds) {
        const f = frameOf(replay, round.endTick) + 2
        if (player.team.at(f) == null) continue
        const until = replay.kills.filter((k) => k.tick <= round.endTick && k.tick >= replay.rounds[0].startTick)
        const counts = {
          kills: until.filter((k) => k.attacker === index && k.victim !== index && teamOf(k.victim, k.tick) !== teamOf(index, k.tick)).length,
          deaths: until.filter((k) => k.victim === index).length,
          assists: until.filter((k) => k.assister === index).length,
        }
        for (const [name, count] of Object.entries(counts)) {
          const told = new Map(Object.entries(player)).get(name) as (number | null)[]
          expect(Math.abs(told.at(f)! - count), `${player.name} at the end of round ${round.number}: ${name} ${told.at(f)} against ${count} in the list`).toBeLessThanOrEqual(1)
        }
      }
    }
  })
}
