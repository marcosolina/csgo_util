import { IReplayKill } from "../../../services/dem-manager/replayInterfaces";
import { ReplayIndex } from "./replayIndex";

/**
 * How long a shot (the flash at the gun, the bullet's line, the red ring of a hit) stays on screen: an
 * eighth of a second of the game, or 120 ms of real time at the playback speed when that is longer, so
 * a shot is still seen at 8x and a spray stays lit. Paused, the eighth of a second before the moment.
 */
export const SHOT_MIN_TICKS = 8;
export const SHOT_REAL_MS = 120;
/** How long a kill's line stays: a second of the game, or half a second of real time at the speed */
export const KILL_MIN_TICKS = 64;
export const KILL_REAL_MS = 500;
/** A bullet that hit no one is drawn this long, in world units (the demo does not say where it landed) */
export const MISS_LENGTH_UNITS = 1000;

/** The ticks an event stays visible at a speed */
export const visibleTicks = (minTicks: number, realMs: number, speed: number, tickRate: number, playing: boolean): number =>
  playing ? Math.max(minTicks, (realMs / 1000) * tickRate * speed) : minTicks;

interface IPoint {
  x: number;
  y: number;
  /** The height of the feet, when the demo says it */
  z: number | null;
}

/** A bullet's line, in world units; `fade` goes from 1 when fired to 0 when it leaves the screen */
export interface ITracer {
  /** The player who fired, an index into the replay's players */
  shooter: number;
  from: IPoint;
  to: IPoint;
  /** The player it hit, null for a bullet that hit no one */
  victim: number | null;
  fade: number;
}

export interface IHitMark {
  victim: number;
  at: IPoint;
  fade: number;
}

export interface IKillMark {
  /** Null for deaths without a shooter (grenade, fire, fall, bomb): only the headshot ring, if any */
  from: IPoint | null;
  to: IPoint;
  /** The killer, when there is a line, and the victim, as indexes into the replay's players */
  killer: number | null;
  victim: number;
  team: number | null;
  headshot: boolean;
  fade: number;
}

/** What happens around one moment of the replay, ready to draw */
export interface IMoment {
  /** The players shooting right now: player index to the latest bullet's direction (yaw, degrees) */
  shooting: Map<number, number>;
  tracers: ITracer[];
  hits: IHitMark[];
  kills: IKillMark[];
}

/**
 * The shots, hits and kills to show at the tick: those of the last few ticks (see the durations above),
 * and only from the round being played, never one from the round before.
 */
export function momentAt(index: ReplayIndex, tick: number, speed: number, playing: boolean): IMoment {
  const tickRate = index.replay.demo.tickRate;
  const roundStart = index.roundStartAt(tick);
  const shotTicks = visibleTicks(SHOT_MIN_TICKS, SHOT_REAL_MS, speed, tickRate, playing);
  const killTicks = visibleTicks(KILL_MIN_TICKS, KILL_REAL_MS, speed, tickRate, playing);
  const fade = (eventTick: number, span: number) => 1 - (tick - eventTick) / span;
  const recent = <T extends { tick: number }>(events: T[], span: number) => events.filter((e) => tick - e.tick < span);

  const shots = recent(index.shotsBetween(Math.max(roundStart, tick - shotTicks), tick), shotTicks);
  const hits = recent(index.hitsBetween(Math.max(roundStart, tick - shotTicks), tick), shotTicks);
  const kills = recent(index.killsBetween(Math.max(roundStart, tick - killTicks), tick), killTicks);

  const shooting = new Map<number, number>();
  const tracers: ITracer[] = [];
  for (const shot of shots) {
    shooting.set(shot.player, shot.yaw);
    const from = index.positionAt(shot.player, shot.tick);
    if (!from) continue;
    // A bullet's hits fall on its tick; a shotgun shell or a wall bang can hit several players
    const victims = hits
      .filter((h) => h.tick === shot.tick && h.attacker === shot.player && h.victim !== shot.player && h.item !== null)
      .flatMap((h) => {
        const to = index.positionAt(h.victim, h.tick);
        return to ? [{ to, victim: h.victim }] : [];
      });
    const angle = (shot.yaw * Math.PI) / 180;
    if (victims.length === 0) {
      // A positive pitch looks down; no steeper than 45 degrees, or the line of a shot at one's feet would leave the map
      const slope = Math.min(1, Math.max(-1, Math.tan((shot.pitch * Math.PI) / 180)));
      const to = {
        x: from.x + Math.cos(angle) * MISS_LENGTH_UNITS,
        y: from.y + Math.sin(angle) * MISS_LENGTH_UNITS,
        z: from.z === null ? null : from.z - slope * MISS_LENGTH_UNITS,
      };
      tracers.push({ shooter: shot.player, from, to, victim: null, fade: fade(shot.tick, shotTicks) });
    }
    for (const { to, victim } of victims) tracers.push({ shooter: shot.player, from, to, victim, fade: fade(shot.tick, shotTicks) });
  }

  const hitMarks: IHitMark[] = [];
  for (const hit of hits) {
    const at = index.positionAt(hit.victim, Math.min(tick, index.lastTick));
    if (at) hitMarks.push({ victim: hit.victim, at, fade: fade(hit.tick, shotTicks) });
  }

  const killMarks: IKillMark[] = [];
  for (const kill of kills) {
    const to = kill.x !== null && kill.y !== null ? { x: kill.x, y: kill.y, z: kill.z } : index.positionAt(kill.victim, kill.tick);
    if (!to) continue;
    const from = hasShooter(index, kill) ? index.positionAt(kill.attacker as number, kill.tick) : null;
    killMarks.push({ from, to, killer: from ? kill.attacker : null, victim: kill.victim, team: from ? index.sideAt(kill.attacker as number, kill.tick) : null, headshot: kill.headshot, fade: fade(kill.tick, killTicks) });
  }

  return { shooting, tracers, hits: hitMarks, kills: killMarks };
}

/**
 * A kill has a line when the killer held what killed: a bullet (a hit of the killer on the victim at
 * that tick with the killer's item) or a knife. Grenades, fire, the bomb, falls and suicides have none.
 */
function hasShooter(index: ReplayIndex, kill: IReplayKill): boolean {
  if (kill.attacker === null || kill.attacker === kill.victim) return false;
  if (kill.weapon.startsWith("knife") || kill.weapon === "bayonet") return true;
  return index.hitsBetween(kill.tick, kill.tick).some((h) => h.attacker === kill.attacker && h.victim === kill.victim && h.item !== null);
}
