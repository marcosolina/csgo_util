import { GRENADE_PATH_EVERY, IReplayGrenade } from "../../../services/dem-manager/replayInterfaces";
import { FIRE_TIMING, SMOKE_TIMING } from "../floor/floorConstants";
import { visibleTicks } from "./moment";
import { ReplayIndex } from "./replayIndex";

/** How much of a flight's past is drawn behind the grenade, in ticks (about a third of a second) */
export const TRAIL_TICKS = 24;
/** An HE's or a flash's burst stays this long: a third of a second of the game, or 400 ms of real time at the speed */
export const BURST_MIN_TICKS = 24;
export const BURST_REAL_MS = 400;
/** A decoy plays for about 15 s */
export const DECOY_SECONDS = 15;

interface IPoint {
  x: number;
  y: number;
  /** The height, when the demo says it: which floor of the map it is on */
  z: number | null;
}

/** A grenade in the air: where it is and the trail behind it, newest last */
export interface IFlight {
  grenade: IReplayGrenade;
  at: IPoint;
  trail: IPoint[];
}

/** An HE or a flash going off; `age` from 0 at the burst to 1 when it leaves the screen */
export interface IBurst {
  grenade: IReplayGrenade;
  at: IPoint;
  age: number;
}

/** A smoke, a fire or a decoy at work: since when (ticks after the burst) and until when */
export interface IEffect {
  grenade: IReplayGrenade;
  at: IPoint;
  /** Ticks since the burst */
  elapsed: number;
  /** Ticks from the burst to the end (the end event, or the round's end) */
  duration: number;
}

/** A player blinded at the moment: the share of the blindness still to come, from 1 down to 0 */
export interface IBlinded {
  player: number;
  left: number;
}

export interface IGrenadeMoment {
  flights: IFlight[];
  bursts: IBurst[];
  smokes: IEffect[];
  fires: IEffect[];
  /** Fires that have ended, while their scorch mark stays (FIRE_TIMING.scorchSeconds, never past their round's end): `elapsed` past `duration` */
  scorches: IEffect[];
  decoys: IEffect[];
  blinded: IBlinded[];
}

/** Where a grenade is at a tick of its flight, between two points of its path; null outside the flight */
export function positionOnPath(grenade: IReplayGrenade, tick: number): IPoint | null {
  const points = grenade.path.length / 3;
  if (points === 0 || tick < grenade.throwTick || tick > grenade.landTick) return null;
  const tickOf = (i: number) => (i === points - 1 ? grenade.landTick : grenade.throwTick + i * GRENADE_PATH_EVERY);
  let i = Math.min(Math.floor((tick - grenade.throwTick) / GRENADE_PATH_EVERY), points - 1);
  // The last point can lie closer than one step after the one before it
  while (i > 0 && tickOf(i) > tick) i--;
  if (i >= points - 1) return { x: grenade.path[(points - 1) * 3], y: grenade.path[(points - 1) * 3 + 1], z: grenade.path[(points - 1) * 3 + 2] };
  const t0 = tickOf(i);
  const t1 = tickOf(i + 1);
  const a = t1 > t0 ? (tick - t0) / (t1 - t0) : 0;
  const x0 = grenade.path[i * 3];
  const y0 = grenade.path[i * 3 + 1];
  const z0 = grenade.path[i * 3 + 2];
  const [x1, y1, z1] = grenade.path.slice((i + 1) * 3, (i + 2) * 3);
  return { x: x0 + (x1 - x0) * a, y: y0 + (y1 - y0) * a, z: z0 + (z1 - z0) * a };
}

/**
 * The grenades at the tick: those in the air with their trail, the HE and flash bursts of the last moment,
 * the smokes, fires and decoys at work, and the blinded players. Nothing from before the round's start.
 */
export function grenadeMomentAt(index: ReplayIndex, tick: number, speed: number, playing: boolean): IGrenadeMoment {
  const replay = index.replay;
  const roundStart = index.roundStartAt(tick);
  const burstTicks = visibleTicks(BURST_MIN_TICKS, BURST_REAL_MS, speed, replay.demo.tickRate, playing);
  const moment: IGrenadeMoment = { flights: [], bursts: [], smokes: [], fires: [], scorches: [], decoys: [], blinded: [] };

  for (const grenade of replay.grenades) {
    if (grenade.throwTick > tick) break;
    if (grenade.throwTick < roundStart && (grenade.detonateTick ?? grenade.landTick) < roundStart) continue;

    // In the air until its burst (a molotov's fire starts a tick after the bottle's last point)
    const flying = tick <= grenade.landTick && tick < (grenade.detonateTick ?? grenade.landTick + 1);
    if (flying && tick >= roundStart) {
      const at = positionOnPath(grenade, tick);
      if (at) {
        const trail: IPoint[] = [];
        for (let t = Math.max(grenade.throwTick, tick - TRAIL_TICKS); t < tick; t += GRENADE_PATH_EVERY) {
          const p = positionOnPath(grenade, t);
          if (p) trail.push(p);
        }
        trail.push(at);
        moment.flights.push({ grenade, at, trail });
      }
    }

    const burst = grenade.detonateTick;
    if (burst === null || grenade.x === null || grenade.y === null || tick < burst || burst < roundStart) continue;
    const at = { x: grenade.x, y: grenade.y, z: grenade.z };
    if (grenade.type === "he" || grenade.type === "flash") {
      if (tick - burst < burstTicks) moment.bursts.push({ grenade, at, age: (tick - burst) / burstTicks });
      continue;
    }
    // Without an end event (the round ended first): the round's end, never past the effect's usual length
    const roundEnd = roundEndOf(index, burst);
    const end = grenade.endTick ?? Math.min(roundEnd, burst + Math.round(usualSeconds(grenade) * replay.demo.tickRate));
    const effect = { grenade, at, elapsed: tick - burst, duration: end - burst };
    if (tick >= end) {
      // A fire's scorch mark stays a few seconds after it, within its round
      const fire = grenade.type === "molotov" || grenade.type === "incendiary";
      if (fire && tick < Math.min(roundEnd, end + Math.round(FIRE_TIMING.scorchSeconds * replay.demo.tickRate))) moment.scorches.push(effect);
      continue;
    }
    if (grenade.type === "smoke") moment.smokes.push(effect);
    else if (grenade.type === "decoy") moment.decoys.push(effect);
    else moment.fires.push(effect);
  }

  const tickRate = replay.demo.tickRate;
  for (const blind of replay.blinds) {
    if (blind.tick > tick) break;
    const lasts = blind.duration * tickRate;
    if (blind.tick < roundStart || tick - blind.tick >= lasts) continue;
    moment.blinded.push({ player: blind.player, left: 1 - (tick - blind.tick) / lasts });
  }
  return moment;
}

/** How long a smoke, a fire or a decoy lasts when nothing ends it sooner */
function usualSeconds(grenade: IReplayGrenade): number {
  if (grenade.type === "smoke") return SMOKE_TIMING.endSeconds;
  if (grenade.type === "decoy") return DECOY_SECONDS;
  return grenade.type === "incendiary" ? FIRE_TIMING.incendiarySeconds : FIRE_TIMING.molotovSeconds;
}

/** The end of the round a tick belongs to (its official end, or the next round's start, or the replay's end) */
function roundEndOf(index: ReplayIndex, tick: number): number {
  const roundIndex = index.roundIndexAt(tick);
  return roundIndex >= 0 ? index.roundSpan(roundIndex).end : index.lastTick;
}
