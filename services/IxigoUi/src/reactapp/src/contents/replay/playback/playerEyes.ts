import { ReplayIndex } from "./replayIndex";

/** Where a player's eyes are and look at a moment */
export interface IEyes {
  player: number;
  x: number;
  y: number;
  z: number;
  /** Degrees: yaw from the X axis counter-clockwise, pitch down */
  yaw: number;
  pitch: number;
  /** The angle seen across a picture of 4 to 3, in degrees: 90, less through a scope */
  fov: number;
  /** False once they are killed: then it is what they saw last */
  isAlive: boolean;
}

/** The eyes over the feet, in game units, and how much lower all the way crouched */
const HEIGHT = 64;
const CROUCH = 18;
const USUAL_FOV = 90;
/** Farther than this between two frames, a player was moved (a respawn) */
const MOVED_UNITS = 200;

/** What each player sees, from the replay's own looks, 32 a second; an older replay has the frames' 8 */
export class PlayerEyes {
  private readonly aims = new Map<number, { yaw: Float32Array; pitch: Float32Array } | null>();

  constructor(private readonly index: ReplayIndex) {}

  /** Null for somebody not in the game, or not back in it yet */
  at(player: number, tick: number): IEyes | null {
    const frame = Math.floor(this.index.playersFrameAt(tick));
    // Who changes sides before the round begins is killed by the game, and back at once
    const isBackSince = (killed: number) => this.index.replay.players[player]?.alive[frame] === 1 && this.index.tickOfFrame(frame) > killed;
    const death = this.index.deathsAt(tick).find((d) => d.index === player && !isBackSince(d.tick));
    const eyes = this.seenAt(player, death ? Math.max(this.index.firstTick, death.tick - 1) : tick);
    return eyes && { ...eyes, isAlive: !death };
  }

  private seenAt(player: number, tick: number): IEyes | null {
    const { replay } = this.index;
    const track = replay.players[player];
    // As a round starts, the first frame with everybody back in it: where they stand, and where they look
    const frame = this.index.playersFrameAt(tick);
    const i = Math.floor(frame);
    const share = frame - i;
    const [x, y, z] = (["x", "y", "z"] as const).map((axis) => track?.[axis][i] ?? null);
    if (!track || x === null || y === null || z === null || track.alive[i] !== 1) return null;
    const isPlaced = (f: number) => track.x[f] !== null && track.x[f] !== undefined && track.alive[f] === 1 && Math.hypot((track.x[f] as number) - x, (track.y[f] as number) - y) < MOVED_UNITS;
    // Through the frame before and the one after the next too, so that a turn is round, not a corner every eighth of a second
    const next = isPlaced(i + 1) ? i + 1 : i;
    const [before, after] = [isPlaced(i - 1) ? i - 1 : i, isPlaced(next + 1) ? next + 1 : next];
    const along = (axis: "x" | "y" | "z") => curve(track[axis][before] as number, track[axis][i] as number, track[axis][next] as number, track[axis][after] as number, share);
    const crouch = mix(track.crouch?.[i] ?? 0, track.crouch?.[next] ?? track.crouch?.[i] ?? 0, share) / 10;
    return { player, x: along("x"), y: along("y"), z: along("z") + HEIGHT - CROUCH * crouch, ...this.aimAt(player, Math.max(tick, this.index.tickOfFrame(frame)), i, next, share), fov: track.fov?.[i] ?? USUAL_FOV, isAlive: true };
  }

  private aimAt(player: number, tick: number, i: number, next: number, share: number): { yaw: number; pitch: number } {
    const { players, firstTick, aimEvery = 0 } = this.index.replay;
    const aim = this.aimOf(player);
    if (aim && aimEvery > 0) {
      const at = Math.min(aim.yaw.length - 1, Math.max(0, (tick - firstTick) / aimEvery));
      const k = Math.floor(at);
      const n = Math.min(aim.yaw.length - 1, k + 1);
      return { yaw: mix(aim.yaw[k], aim.yaw[n], at - k), pitch: mix(aim.pitch[k], aim.pitch[n], at - k) };
    }
    const { yaw, pitch } = players[player];
    const [from, to] = [yaw[i] ?? 0, yaw[next] ?? yaw[i] ?? 0];
    // The short way round
    return { yaw: from + (((to - from + 540) % 360) - 180) * share, pitch: mix(pitch[i] ?? 0, pitch[next] ?? pitch[i] ?? 0, share) };
  }

  /** A player's looks added up, once; null when the replay has none */
  private aimOf(player: number) {
    const known = this.aims.get(player);
    if (known !== undefined) return known;
    const { aimYaw, aimPitch } = this.index.replay.players[player];
    const added = (differences: number[]) => {
      let sum = 0;
      return Float32Array.from(differences, (by) => (sum += by) / 10);
    };
    const aim = aimYaw?.length && aimPitch?.length === aimYaw.length ? { yaw: added(aimYaw), pitch: added(aimPitch) } : null;
    this.aims.set(player, aim);
    return aim;
  }
}

const mix = (from: number, to: number, share: number) => from + (to - from) * share;

/** From b to c, leaving as one came from a and arriving as one goes to d (Catmull and Rom's curve) */
const curve = (a: number, b: number, c: number, d: number, t: number) => b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
