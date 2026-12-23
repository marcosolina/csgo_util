import {
  IReplay,
  IReplayHit,
  IReplayKill,
  IReplayPlayer,
  IReplayRound,
  IReplayShot,
  TEAM_CT,
  TEAM_T,
} from "../../../services/dem-manager/replayInterfaces";

/** A move longer than this between two frames is a teleport (a respawn): no gliding across the map */
const TELEPORT_UNITS = 400;

/**
 * A round starts up to 13 ticks before its players respawn, and at the half change side (measured on every round of our
 * games): this long after the start they are all in place
 */
const RESPAWN_TICKS = 16;

/** Where a player is at a moment, between two frames */
export interface IPlayerSample {
  id: number;
  /** Index into the replay's players, how events refer to the player */
  index: number;
  name: string;
  team: number;
  x: number;
  y: number;
  /** The height of their feet, when the demo says it */
  z: number | null;
  yaw: number;
  health: number;
  /** The weapon in hand (item definition index), as of the frame at or before the moment */
  weapon: number | null;
}

/** A player's death: where the demo says they died, else the last place they were seen alive */
export interface IDeath {
  playerId: number;
  /** Index into the replay's players */
  index: number;
  name: string;
  team: number;
  tick: number;
  x: number;
  y: number;
  /** The height, when the demo says it: which floor of the map it is on */
  z: number | null;
  /** Where the player looked, in degrees */
  yaw: number;
}

/**
 * Answers the questions the viewer asks about a replay at a given tick (where is everyone, which
 * round, who died where, which shots, hits and kills are near) without scanning the whole replay each
 * frame.
 */
export class ReplayIndex {
  readonly firstTick: number;
  readonly lastTick: number;
  private readonly deaths: IDeath[];
  /** The ticks each player was killed at, by player index */
  private readonly killTicks = new Map<number, number[]>();

  constructor(readonly replay: IReplay) {
    this.firstTick = replay.firstTick;
    this.lastTick = replay.firstTick + Math.max(replay.frameCount - 1, 0) * replay.sampleEvery;
    this.deaths = replay.kills.length > 0 ? deathsFromKills(replay) : deathsFromFrames(replay);
    for (const kill of replay.kills) this.killTicks.set(kill.victim, [...(this.killTicks.get(kill.victim) ?? []), kill.tick]);
  }

  get rounds(): IReplayRound[] {
    return this.replay.rounds;
  }

  /** The round being played at the tick (its buy time included); -1 before the first */
  roundIndexAt(tick: number): number {
    let found = -1;
    this.replay.rounds.forEach((round, index) => {
      if (round.startTick <= tick) found = index;
    });
    return found;
  }

  /** From the round's start to the next round's start (or the end of the demo) */
  roundSpan(index: number): { start: number; end: number } {
    const round = this.replay.rounds[index];
    const next = this.replay.rounds[index + 1];
    const end = round.officialEndTick ?? next?.startTick ?? this.lastTick;
    return { start: round.startTick, end: Math.min(Math.max(end, round.startTick), this.lastTick) };
  }

  /** The first tick of the round played at the tick, or of the replay before the first round */
  roundStartAt(tick: number): number {
    const roundIndex = this.roundIndexAt(tick);
    return roundIndex >= 0 ? this.roundSpan(roundIndex).start : this.firstTick;
  }

  /**
   * Every player alive at the tick, on CT or T, placed between the two frames around it. A player
   * killed between the frame before the tick and the tick is gone already, so the dot never shows
   * beside the death's X.
   */
  samplesAt(tick: number): IPlayerSample[] {
    const frame = this.playersFrameAt(tick);
    const i0 = Math.floor(frame);
    const i1 = Math.min(i0 + 1, this.replay.frameCount - 1);
    const a = frame - i0;
    const frameTick = this.tickOfFrame(i0);
    const samples: IPlayerSample[] = [];
    this.replay.players.forEach((player, index) => {
      const sample = this.isKilledBetween(index, frameTick, tick) ? null : sampleOf(player, index, i0, i1, a);
      if (sample) samples.push(sample);
    });
    return samples;
  }

  /** Whether a player was killed from `from` to `to`, both included: a frame can still show them alive just before it */
  isKilledBetween(playerIndex: number, from: number, to: number): boolean {
    return this.killTicks.get(playerIndex)?.some((tick) => tick >= from && tick <= to) ?? false;
  }

  /** The side a player is on at the tick (2 T, 3 CT); null for a spectator, or while not in the game */
  sideAt(playerIndex: number, tick: number): number | null {
    const team = this.replay.players[playerIndex]?.team[Math.floor(this.playersFrameAt(tick))] ?? null;
    return team === TEAM_T || team === TEAM_CT ? team : null;
  }

  /**
   * Where a player is at the tick, alive or not, between the two frames around it (no gliding across a
   * teleport); null while the player is not in the game
   */
  positionAt(playerIndex: number, tick: number): { x: number; y: number; z: number | null } | null {
    const player = this.replay.players[playerIndex];
    if (!player) return null;
    const frame = this.frameAt(tick);
    const i0 = Math.floor(frame);
    const i1 = Math.min(i0 + 1, this.replay.frameCount - 1);
    const a = frame - i0;
    const x0 = player.x[i0];
    const y0 = player.y[i0];
    if (x0 === null || y0 === null) return null;
    const z0 = player.z[i0];
    const x1 = player.x[i1];
    const y1 = player.y[i1];
    if (a === 0 || x1 === null || y1 === null || Math.hypot(x1 - x0, y1 - y0) > TELEPORT_UNITS) return { x: x0, y: y0, z: z0 };
    return { x: x0 + (x1 - x0) * a, y: y0 + (y1 - y0) * a, z: heightBetween(z0, player.z[i1], a) };
  }

  /** Deaths of the round played at the tick, up to the tick */
  deathsAt(tick: number): IDeath[] {
    const roundIndex = this.roundIndexAt(tick);
    if (roundIndex < 0) return [];
    const { start } = this.roundSpan(roundIndex);
    return this.deaths.filter((d) => d.tick >= start && d.tick <= tick);
  }

  /** The shots fired from `from` to `to`, both included, oldest first */
  shotsBetween(from: number, to: number): IReplayShot[] {
    return between(this.replay.shots, from, to);
  }

  hitsBetween(from: number, to: number): IReplayHit[] {
    return between(this.replay.hits, from, to);
  }

  killsBetween(from: number, to: number): IReplayKill[] {
    return between(this.replay.kills, from, to);
  }

  /** The tick as a fractional frame number, within the replay */
  frameAt(tick: number): number {
    const frame = (tick - this.firstTick) / this.replay.sampleEvery;
    return Math.min(Math.max(frame, 0), Math.max(this.replay.frameCount - 1, 0));
  }

  /**
   * The frame the players are read from at a tick: the tick's own, but in a round's first quarter of a second the one
   * where everybody has respawned. The frames before it still hold the round before, its dead and its sides, beside the
   * new round's score and clock.
   */
  playersFrameAt(tick: number): number {
    const frame = this.frameAt(tick);
    const round = this.replay.rounds[this.roundIndexAt(tick)];
    if (!round || round.startTick <= this.firstTick) return frame;
    return Math.max(frame, Math.ceil(this.frameAt(round.startTick + RESPAWN_TICKS)));
  }

  tickOfFrame(frame: number): number {
    return this.firstTick + frame * this.replay.sampleEvery;
  }
}

/** The events with a tick from `from` to `to`, both included, from a list sorted by tick (binary search) */
export function between<T extends { tick: number }>(sorted: T[], from: number, to: number): T[] {
  if (to < from) return [];
  let low = 0;
  let high = sorted.length;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (sorted[mid].tick < from) low = mid + 1;
    else high = mid;
  }
  const found: T[] = [];
  for (let i = low; i < sorted.length && sorted[i].tick <= to; i++) found.push(sorted[i]);
  return found;
}

function sampleOf(player: IReplayPlayer, index: number, i0: number, i1: number, a: number): IPlayerSample | null {
  const x0 = player.x[i0];
  const y0 = player.y[i0];
  const team = player.team[i0];
  if (x0 === null || y0 === null || player.alive[i0] !== 1 || (team !== TEAM_T && team !== TEAM_CT)) {
    return null;
  }
  const yaw0 = player.yaw[i0] ?? 0;
  const health = player.health[i0] ?? 0;
  const weapon = player.weapon[i0] ?? null;
  const x1 = player.x[i1];
  const y1 = player.y[i1];
  const glide =
    a > 0 && x1 !== null && y1 !== null && player.alive[i1] === 1 && Math.hypot(x1 - x0, y1 - y0) <= TELEPORT_UNITS;
  if (!glide) {
    return { id: player.id, index, name: player.name, team, x: x0, y: y0, z: player.z[i0], yaw: yaw0, health, weapon };
  }
  return {
    id: player.id,
    index,
    name: player.name,
    team,
    x: x0 + (x1 - x0) * a,
    y: y0 + (y1 - y0) * a,
    z: heightBetween(player.z[i0], player.z[i1], a),
    yaw: lerpAngle(yaw0, player.yaw[i1] ?? yaw0, a),
    health,
    weapon,
  };
}

const heightBetween = (from: number | null, to: number | null, a: number): number | null => (from === null || to === null ? from : from + (to - from) * a);

/** Turns the short way round: from 170 to -170 degrees through 180, not through 0 */
export function lerpAngle(from: number, to: number, a: number): number {
  const delta = ((((to - from) % 360) + 540) % 360) - 180;
  return from + delta * a;
}

/** Each kill, at its exact tick and where the victim died (the last place seen alive if the demo does not say) */
function deathsFromKills(replay: IReplay): IDeath[] {
  const deaths: IDeath[] = [];
  for (const kill of replay.kills) {
    const player = replay.players[kill.victim];
    if (!player) continue;
    const frame = Math.min(Math.max(Math.floor((kill.tick - replay.firstTick) / replay.sampleEvery), 0), replay.frameCount - 1);
    const team = player.team[frame];
    const x = kill.x ?? player.x[frame];
    const y = kill.y ?? player.y[frame];
    if (x === null || y === null || team === null) continue;
    deaths.push({ playerId: player.id, index: kill.victim, name: player.name, team, tick: kill.tick, x, y, z: kill.z ?? player.z[frame], yaw: player.yaw[frame] ?? 0 });
  }
  return deaths;
}

/** Every change from alive to dead, placed where the player was last seen alive (a replay without kills) */
function deathsFromFrames(replay: IReplay): IDeath[] {
  const deaths: IDeath[] = [];
  replay.players.forEach((player, index) => {
    for (let i = 1; i < replay.frameCount; i++) {
      if (player.alive[i - 1] !== 1 || player.alive[i] !== 0) continue;
      const x = player.x[i - 1];
      const y = player.y[i - 1];
      const team = player.team[i - 1];
      if (x === null || y === null || team === null) continue;
      deaths.push({ playerId: player.id, index, name: player.name, team, tick: replay.firstTick + i * replay.sampleEvery, x, y, z: player.z[i - 1], yaw: player.yaw[i - 1] ?? 0 });
    }
  });
  return deaths.sort((d1, d2) => d1.tick - d2.tick);
}
