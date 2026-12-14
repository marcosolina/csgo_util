import { IReplay, IReplayPlayer, IReplayRound, TEAM_CT, TEAM_T } from "../../../services/dem-manager/replayInterfaces";

/** A move longer than this between two frames is a teleport (a respawn): no gliding across the map */
const TELEPORT_UNITS = 400;

/** Where a player is at a moment, between two frames */
export interface IPlayerSample {
  id: number;
  name: string;
  team: number;
  x: number;
  y: number;
  yaw: number;
  health: number;
}

/** A player's death: the last place they were seen alive */
export interface IDeath {
  playerId: number;
  name: string;
  team: number;
  tick: number;
  x: number;
  y: number;
}

/**
 * Answers the questions the viewer asks about a replay at a given tick (where is everyone, which
 * round, who died where) without scanning the whole replay each frame.
 */
export class ReplayIndex {
  readonly firstTick: number;
  readonly lastTick: number;
  private readonly deaths: IDeath[];

  constructor(readonly replay: IReplay) {
    this.firstTick = replay.firstTick;
    this.lastTick = replay.firstTick + Math.max(replay.frameCount - 1, 0) * replay.sampleEvery;
    this.deaths = findDeaths(replay);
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

  /** Every player alive at the tick, on CT or T, placed between the two frames around it */
  samplesAt(tick: number): IPlayerSample[] {
    const frame = this.frameAt(tick);
    const i0 = Math.floor(frame);
    const i1 = Math.min(i0 + 1, this.replay.frameCount - 1);
    const a = frame - i0;
    const samples: IPlayerSample[] = [];
    for (const player of this.replay.players) {
      const sample = sampleOf(player, i0, i1, a);
      if (sample) samples.push(sample);
    }
    return samples;
  }

  /** Deaths of the round played at the tick, up to the tick */
  deathsAt(tick: number): IDeath[] {
    const roundIndex = this.roundIndexAt(tick);
    if (roundIndex < 0) return [];
    const { start } = this.roundSpan(roundIndex);
    return this.deaths.filter((d) => d.tick >= start && d.tick <= tick);
  }

  /** The tick as a fractional frame number, within the replay */
  frameAt(tick: number): number {
    const frame = (tick - this.firstTick) / this.replay.sampleEvery;
    return Math.min(Math.max(frame, 0), Math.max(this.replay.frameCount - 1, 0));
  }

  tickOfFrame(frame: number): number {
    return this.firstTick + frame * this.replay.sampleEvery;
  }
}

function sampleOf(player: IReplayPlayer, i0: number, i1: number, a: number): IPlayerSample | null {
  const x0 = player.x[i0];
  const y0 = player.y[i0];
  const team = player.team[i0];
  if (x0 === null || y0 === null || player.alive[i0] !== 1 || (team !== TEAM_T && team !== TEAM_CT)) {
    return null;
  }
  const yaw0 = player.yaw[i0] ?? 0;
  const health = player.health[i0] ?? 0;
  const x1 = player.x[i1];
  const y1 = player.y[i1];
  const glide =
    a > 0 && x1 !== null && y1 !== null && player.alive[i1] === 1 && Math.hypot(x1 - x0, y1 - y0) <= TELEPORT_UNITS;
  if (!glide) {
    return { id: player.id, name: player.name, team, x: x0, y: y0, yaw: yaw0, health };
  }
  return {
    id: player.id,
    name: player.name,
    team,
    x: x0 + (x1 - x0) * a,
    y: y0 + (y1 - y0) * a,
    yaw: lerpAngle(yaw0, player.yaw[i1] ?? yaw0, a),
    health,
  };
}

/** Turns the short way round: from 170 to -170 degrees through 180, not through 0 */
export function lerpAngle(from: number, to: number, a: number): number {
  const delta = ((((to - from) % 360) + 540) % 360) - 180;
  return from + delta * a;
}

/** Every change from alive to dead, placed where the player was last seen alive */
function findDeaths(replay: IReplay): IDeath[] {
  const deaths: IDeath[] = [];
  for (const player of replay.players) {
    for (let i = 1; i < replay.frameCount; i++) {
      if (player.alive[i - 1] !== 1 || player.alive[i] !== 0) continue;
      const x = player.x[i - 1];
      const y = player.y[i - 1];
      const team = player.team[i - 1];
      if (x === null || y === null || team === null) continue;
      deaths.push({ playerId: player.id, name: player.name, team, tick: replay.firstTick + i * replay.sampleEvery, x, y });
    }
  }
  return deaths.sort((d1, d2) => d1.tick - d2.tick);
}
