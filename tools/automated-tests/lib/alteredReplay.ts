import type { Page } from '@playwright/test'
import { gunzipSync, gzipSync } from 'node:zlib'
import type { IReplay } from './replay'

/**
 * The replay the page asks for, changed on its way to it: for what no demo of ours holds (a very long
 * game, five players a side, a replay built before a layer existed). Call it before the page opens.
 */
export async function alterReplay(page: Page, change: (replay: IReplay) => IReplay): Promise<void> {
  await page.route('**/replays/**', async (route) => {
    const response = await route.fetch()
    if (response.status() !== 200) return route.fulfill({ response })
    const replay = JSON.parse(gunzipSync(await response.body()).toString()) as IReplay
    const body = gzipSync(Buffer.from(JSON.stringify(change(replay))))
    // The answer's own headers, but the new body's length
    await route.fulfill({ response, body, headers: { ...response.headers(), 'content-length': String(body.length) } })
  })
}

/** The layers of the players' panels, which a replay built before iteration 13 lacks. */
const PANEL_LAYERS = ['grenadeSets', 'timeLimits', 'bullets', 'grenades', 'armor', 'helmet', 'kit', 'money', 'kills', 'deaths', 'assists']

const without = <T extends object>(value: T, keys: string[]): T => Object.fromEntries(Object.entries(value).filter(([key]) => !keys.includes(key))) as T

/** The replay as it was built before the players' panels (the kills of the match itself stay). */
export function beforeThePanels(replay: IReplay): IReplay {
  return {
    ...without(replay, ['grenadeSets']),
    rounds: replay.rounds.map((round) => without(round, PANEL_LAYERS)),
    players: replay.players.map((player) => without(player, PANEL_LAYERS)),
  }
}

/**
 * Every living player with all a card can have to hold at once: four grenades, a rifle with a long picture, money and
 * counts at their widest, the Counter-Terrorists a kit each and the first Terrorist the bomb.
 */
export function fullHands(replay: IReplay): IReplay {
  const all = (value: number) => new Array<number>(replay.frameCount).fill(value)
  const AK47 = 7
  const at = Math.floor(replay.frameCount / 2)
  const players = replay.players.map((player) => ({
    ...player,
    weapon: player.weapon.map((item) => (item === null ? null : AK47)),
    bullets: player.weapon.map((item) => (item === null ? null : 30)),
    grenades: player.grenades.map((set) => (set === null ? null : 0)),
    kit: player.team.map((team) => (team === null ? null : team === 3 ? 1 : 0)),
    money: all(16_000),
    kills: all(28),
    deaths: all(24),
    assists: all(20),
  }))
  return { ...replay, players, grenadeSets: [[44, 43, 45, 46]], bombCarrier: all(replay.players.findIndex((p) => p.team.at(at) === 2 && p.alive.at(at) === 1)) }
}

/** Five players on each side at every moment: each side's own players copied, with names as long as a name can be. */
export function fiveASide(replay: IReplay): IReplay {
  const last = replay.frameCount - 1
  const copies = [2, 3].flatMap((side) => {
    const own = replay.players.filter((p) => p.team.at(last) === side)
    if (own.length === 0) throw new Error(`no player on side ${side} at the end of ${replay.demo.file}`)
    return Array.from({ length: Math.max(0, 5 - own.length) }, (_, i) => {
      const player = own.at(i % own.length)!
      return { ...player, name: `Copy ${i + 1} of ${player.name} the Long` }
    })
  })
  return { ...replay, players: [...replay.players, ...copies] }
}
