import { livingAt, tickOf, type IReplay, type IReplayKill } from './replay'
import { iconOfItem } from './weapons'

/**
 * What the players' cards and the kill feed must show at a moment, worked out from the replay alone:
 * the test's side of `services/IxigoUi/src/reactapp/src/contents/replay/panels/`.
 */

/**
 * The three sizes of a card, by what each has room for: `full` beside the map on a PC, `small` under it
 * on an upright phone (no assists, the armor without its number), `narrow` in the column of a phone held
 * sideways (no kills, deaths and assists either).
 */
export type CardSize = 'full' | 'small' | 'narrow'

/** A card as the page shows it; null for a part it does not show. */
export interface ICard {
  player: number
  panel: 'T' | 'CT'
  name: string | null
  alive: boolean
  dimmed: boolean
  /** The colour of the card's edge. */
  edge: string
  health: number | null
  /** The share of the health bar (or of the card's background) filled, in percent. */
  filled: number | null
  /** What the shield says under the mouse or to a screen reader: `Armor: 40`, `Armor and helmet: 87`. */
  armor: string | null
  /** The number beside the shield. */
  armorPoints: number | null
  /** The icon of the weapon in hand, by its first path. */
  weapon: string | null
  bullets: number | null
  /** The grenades' icons, by their first paths. */
  grenades: string[]
  kit: boolean
  bomb: boolean
  money: string | null
  kills: number | null
  deaths: number | null
  assists: number | null
}

const EDGE = { T: 'rgb(255, 165, 0)', CT: 'rgb(144, 202, 249)', dead: 'rgb(97, 97, 97)' }

/** The cards at a frame: the Terrorists' panel, then the Counter-Terrorists', each side in the replay's order. */
export function cardsAt(replay: IReplay, frame: number, size: CardSize): ICard[] {
  const cards = replay.players.flatMap((p, player): ICard[] => {
    const team = p.team.at(frame)
    if (team !== 2 && team !== 3) return []
    const panel = team === 2 ? 'T' : 'CT'
    const alive = p.alive.at(frame) === 1
    const health = alive ? (p.health.at(frame) ?? 0) : null
    const armor = alive ? (p.armor.at(frame) ?? 0) : 0
    const item = alive ? p.weapon.at(frame) : null
    const set = alive ? p.grenades.at(frame) : null
    return [
      {
        player,
        panel,
        name: p.name,
        alive,
        dimmed: !alive,
        edge: alive ? (team === 2 ? EDGE.T : EDGE.CT) : EDGE.dead,
        health,
        filled: health,
        armor: armor > 0 ? `${p.helmet.at(frame) === 1 ? 'Armor and helmet' : 'Armor'}: ${armor}` : null,
        armorPoints: armor > 0 && size === 'full' ? armor : null,
        weapon: item == null ? null : (iconOfItem(item) ?? null),
        bullets: alive ? (p.bullets.at(frame) ?? null) : null,
        grenades: set == null ? [] : replay.grenadeSets.at(set)!.map((grenade) => iconOfItem(grenade) ?? 'no icon'),
        kit: alive && p.kit.at(frame) === 1,
        bomb: alive && replay.bombCarrier.at(frame) === player,
        money: `$${p.money.at(frame)}`,
        kills: size === 'narrow' ? null : (p.kills.at(frame) ?? null),
        deaths: size === 'narrow' ? null : (p.deaths.at(frame) ?? null),
        assists: size === 'full' ? (p.assists.at(frame) ?? null) : null,
      },
    ]
  })
  return [...cards.filter((c) => c.panel === 'T'), ...cards.filter((c) => c.panel === 'CT')]
}

/**
 * The frame that holds the players of a tick: at a round's start the first one with everybody back, since
 * the demo's respawn comes up to 13 ticks after it; else the tick's own.
 */
export function playersFrame(replay: IReplay, tick: number): number {
  const round = roundOf(replay, tick)
  const own = Math.floor((tick - replay.firstTick) / replay.sampleEvery)
  if (!round || round.startTick === replay.firstTick) return own
  return Math.max(own, Math.ceil((round.startTick + 16 - replay.firstTick) / replay.sampleEvery))
}

/** Things a card can show, each to be seen at least once: a check that never met one says nothing of it. */
const SITUATIONS: Record<string, (replay: IReplay, player: number, frame: number) => boolean> = {
  'damaged armor': (r, p, f) => r.players.at(p)!.armor.at(f)! > 0 && r.players.at(p)!.armor.at(f)! < 90,
  'a defuse kit': (r, p, f) => r.players.at(p)!.kit.at(f) === 1,
  'the bomb': (r, p, f) => r.bombCarrier.at(f) === p,
  'three grenades or more': (r, p, f) => (r.grenadeSets.at(r.players.at(p)!.grenades.at(f) ?? -1)?.length ?? 0) >= 3,
  'a weapon without bullets': (r, p, f) => r.players.at(p)!.weapon.at(f) != null && r.players.at(p)!.bullets.at(f) === null,
  'an empty magazine': (r, p, f) => r.players.at(p)!.bullets.at(f) === 0,
  'little health': (r, p, f) => r.players.at(p)!.health.at(f)! <= 20,
}

/**
 * Frames that between them show everything a card can: for each of the situations above the middle one of
 * the frames where a living player is in it, six frames spread over the rounds' play, and every round's
 * freeze time, where the dead come back and the weapons are bought.
 */
export function telltaleFrames(replay: IReplay, spread: number[]): number[] {
  const found = Object.entries(SITUATIONS).flatMap(([what, holds]) => {
    const frames: number[] = []
    for (let f = 0; f < replay.frameCount; f++) if (livingAt(replay, f).some((p) => holds(replay, p.index, f))) frames.push(f)
    if (frames.length === 0) throw new Error(`${replay.demo.file} never shows a player with ${what}`)
    return [frames[Math.floor(frames.length / 2)]]
  })
  const freezes = replay.rounds.map((r) => Math.floor(((r.startTick + (r.freezeEndTick ?? r.startTick)) / 2 - replay.firstTick) / replay.sampleEvery))
  return [...new Set([0, ...found, ...spread, ...freezes, replay.frameCount - 1])].sort((a, b) => a - b)
}

/** A kill as a line of the feed shows it. */
export interface IKillLine {
  tick: number
  attacker: string | null
  assister: string | null
  victim: string
  /** The sides' colours of the three names. */
  colours: (string | null)[]
  /** The weapon's icon by its first path, `skull` for the world and for what has no icon. */
  weapon: string
  flags: string[]
}

/** The kill feed's names that weapons.json calls otherwise. */
const FEED_NAMES = new Map([['inferno', 'molotov'], ['planted_c4', 'c4']])

/** The round a tick is played in: its whole timeline, up to the next round's start. */
export const roundOf = (replay: IReplay, tick: number) => replay.rounds.filter((r) => r.startTick <= tick).at(-1)

/**
 * The deaths of a tick's round the page tells of: all but those the server causes once it is decided, at the
 * very tick of its end only when there are several (a fall can be what decided it).
 */
export function killsOfRound(replay: IReplay, tick: number): IReplayKill[] {
  const round = roundOf(replay, tick)
  if (!round) return []
  const kills = replay.kills.filter((k) => roundOf(replay, k.tick) === round)
  const atItsEnd = kills.filter((k) => k.weapon === 'world' && k.tick === round.endTick).length
  return kills.filter((k) => k.weapon !== 'world' || k.tick < round.endTick || (k.tick === round.endTick && atItsEnd === 1))
}

/** The kill feed of a paused replay: the round's kills of the last 8 seconds, oldest first, `most` at the most. */
export function feedAt(replay: IReplay, tick: number, most: number, iconOf: (name: string) => string | undefined): IKillLine[] {
  const nameOf = (player: number | null) => (player === null ? null : replay.players.at(player)!.name)
  const colourOf = (player: number | null, at: number) => {
    if (player === null) return null
    const team = replay.players.at(player)!.team.at(Math.floor((at - replay.firstTick) / replay.sampleEvery))
    return team === 2 ? EDGE.T : EDGE.CT
  }
  return killsOfRound(replay, tick)
    .filter((k) => k.tick <= tick && tick - k.tick < 8 * replay.demo.tickRate)
    .slice(-most)
    .map((k) => {
      const attacker = k.attacker === k.victim ? null : k.attacker
      return {
        tick: k.tick,
        attacker: nameOf(attacker),
        assister: nameOf(k.assister),
        victim: nameOf(k.victim)!,
        colours: [colourOf(attacker, k.tick), colourOf(k.assister, k.tick), colourOf(k.victim, k.tick)],
        weapon: iconOf(FEED_NAMES.get(k.weapon) ?? k.weapon) ?? 'skull',
        flags: [...(k.headshot ? ['headshot'] : []), ...(k.wallbang ? ['wallbang'] : []), ...(k.throughSmoke ? ['smoke'] : [])],
      }
    })
}

/** The tick of a frame, for a message. */
export const momentName = (replay: IReplay, frame: number): string => `frame ${frame} (tick ${tickOf(replay, frame)}, round ${roundOf(replay, tickOf(replay, frame))?.number ?? 'none'})`
