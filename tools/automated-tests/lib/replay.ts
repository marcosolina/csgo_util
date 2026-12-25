import type { IReplayHead } from '../services/dem-manager/replays'

/**
 * Reading a replay (parsers/DemoParserCS2/replay/FORMAT.md) on the test's side: the demo's truth the
 * drawing is checked against. Only the parts the tests read are typed.
 */
export type Track = (number | null)[]

export interface IReplayPlayer {
  name: string
  steamId: string
  isBot: boolean
  x: Track
  y: Track
  z: Track
  yaw: Track
  alive: Track
  /** 2 T, 3 CT */
  team: Track
  health: Track
  /** The weapon in hand, by its item definition index. */
  weapon: Track
  /** The bullets left in the gun in hand; null for anything else. */
  bullets: Track
  /** The grenades carried: an index into the replay's grenadeSets. */
  grenades: Track
  armor: Track
  /** 1 with, 0 without. */
  helmet: Track
  kit: Track
  money: Track
  /** So far in the match, as the game counts them. */
  kills: Track
  deaths: Track
  assists: Track
  /** Crouching, in tenths; and the angle through a scope, in degrees. */
  crouch: Track
  fov: Track
  /** Where they look, every aimEvery ticks: differences, in tenths of a degree. */
  aimYaw: number[]
  aimPitch: number[]
}

export interface IReplayKill {
  tick: number
  attacker: number | null
  victim: number
  assister: number | null
  /** The kill feed's name for it: ak47, hegrenade, inferno, world, ... */
  weapon: string
  headshot: boolean
  wallbang: boolean
  throughSmoke: boolean
  x: number | null
  y: number | null
  z: number | null
}

export interface IReplayBombEvent {
  kind: 'pickup' | 'drop' | 'plant_start' | 'plant' | 'defuse_start' | 'defuse' | 'explode'
  tick: number
  player: number | null
  x: number | null
  y: number | null
  z: number | null
  kit?: boolean | null
  /** A start that stopped short: the frame tick where it stopped. */
  stopTick?: number
}

export interface IReplayGrenade {
  type: 'he' | 'flash' | 'smoke' | 'molotov' | 'incendiary' | 'decoy'
  /** An index into players. */
  thrower: number | null
  throwTick: number
  landTick: number
  detonateTick: number | null
  endTick: number | null
  x: number | null
  y: number | null
  z: number | null
  /** x, y, z, ... a point every 4 ticks from throwTick */
  path: number[]
}

/** A bullet fired (FORMAT.md, Shots). */
export interface IReplayShot {
  tick: number
  player: number
  item: number | null
  /** Where the bullet goes, degrees; a positive pitch is down. */
  yaw: number
  pitch: number
}

/** A player hurt (FORMAT.md, Hits). */
export interface IReplayHit {
  tick: number
  attacker: number | null
  victim: number
  health: number
  hitgroup: string
  weapon: string
  item?: number | null
}

/** A player blinded by a flash (FORMAT.md, Blinds). */
export interface IReplayBlind {
  tick: number
  player: number
  thrower: number | null
  /** Seconds. */
  duration: number
}

export interface IReplay extends IReplayHead {
  aimEvery: number
  players: IReplayPlayer[]
  kills: IReplayKill[]
  shots: IReplayShot[]
  hits: IReplayHit[]
  blinds: IReplayBlind[]
  bombEvents: IReplayBombEvent[]
  grenades: IReplayGrenade[]
  /** The bomb's carrier per frame, an index into players. */
  bombCarrier: Track
  /** The sets of grenades carried in the game, by item definition index. */
  grenadeSets: number[][]
}

/** The tick of a frame. */
export const tickOf = (replay: IReplay, frame: number): number => replay.firstTick + frame * replay.sampleEvery

/** The frame at a tick (the one at or before it). */
export const frameOf = (replay: IReplay, tick: number): number => Math.floor((tick - replay.firstTick) / replay.sampleEvery)

/** A step longer than this between two frames is no way walked: the player was moved, in game units. */
const MOVED = 300

/** Where a player is at any tick, x, y, z: on the way between the two frames around it. */
export function positionAt(replay: IReplay, player: number, tick: number): [number, number, number] | null {
  const p = replay.players.at(player)!
  const frame = (tick - replay.firstTick) / replay.sampleEvery
  const at = (f: number): [number, number, number] | null => {
    const [x, y] = [p.x.at(f), p.y.at(f)]
    return x == null || y == null ? null : [x, y, p.z.at(f) ?? 0]
  }
  const from = at(Math.floor(frame))
  const to = at(Math.min(replay.frameCount - 1, Math.floor(frame) + 1))
  if (!from || !to || Math.hypot(to[0] - from[0], to[1] - from[1]) > MOVED) return from
  const share = frame - Math.floor(frame)
  return [from[0] + (to[0] - from[0]) * share, from[1] + (to[1] - from[1]) * share, from[2] + (to[2] - from[2]) * share]
}

/** A grenade's path has a point every so many ticks. */
export const PATH_EVERY = 4

/** The points of a grenade's path, x, y, z, the first at its throw and one every PATH_EVERY ticks. */
export const pathOf = ({ path }: IReplayGrenade): [number, number, number][] => Array.from({ length: Math.floor(path.length / 3) }, (_, i) => [path.at(i * 3)!, path.at(i * 3 + 1)!, path.at(i * 3 + 2)!])

/** The players on the map at a frame: alive, on T or CT, with a position. */
export function livingAt(replay: IReplay, frame: number) {
  return replay.players.flatMap((player, index) => {
    const x = player.x.at(frame)
    const y = player.y.at(frame)
    const team = player.team.at(frame)
    if (player.alive.at(frame) !== 1 || (team !== 2 && team !== 3) || x == null || y == null) return []
    return [{ index, player, x, y, z: player.z.at(frame) ?? 0, yaw: player.yaw.at(frame) ?? 0, team: team === 3 ? ('CT' as const) : ('T' as const) }]
  })
}

/** The round a tick falls in, if any. */
export const roundAt = (replay: IReplay, tick: number) => replay.rounds.find((r) => r.startTick <= tick && tick <= r.endTick)

/** The deaths of the tick's round up to it, where they happened. */
export function deathsSoFar(replay: IReplay, tick: number) {
  const round = roundAt(replay, tick)
  if (!round) return []
  return replay.kills.filter((k) => k.tick >= round.startTick && k.tick <= tick && k.x !== null && k.y !== null)
}

/**
 * Frames spread over the replay where players are on the map, `count` of them, each in a round's play
 * (after its freeze time); always the same for the same replay.
 */
export function framesInPlay(replay: IReplay, count: number): number[] {
  const candidates: number[] = []
  for (const round of replay.rounds) {
    const from = frameOf(replay, Math.max(round.freezeEndTick ?? round.startTick, replay.firstTick)) + 1
    const to = frameOf(replay, round.endTick) - 1
    for (let f = from; f <= to; f++) if (livingAt(replay, f).length > 0) candidates.push(f)
  }
  if (candidates.length <= count) return candidates
  return Array.from({ length: count }, (_, i) => candidates[Math.floor(((i + 0.5) * candidates.length) / count)])
}
