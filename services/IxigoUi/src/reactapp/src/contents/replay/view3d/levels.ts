import { IReplay, IReplayPlayer } from "../../../services/dem-manager";
import { GRENADE_PATH_EVERY, IReplayBombEvent, IReplayGrenade } from "../../../services/dem-manager/replayInterfaces";
import { IRadar } from "../../../services/radars";
import { isInPlay } from "../canvas/projection";
import { steady } from "../floors/FloorView";
import { IMapFloor } from "../floors/mapFloors";
import { DROP_FALL_SECONDS } from "../playback/bombState";
import { floorOfPoint, heightAt, IHeights, lowestAt } from "./ground";

/** How far apart the floors are pulled, in game units (Marco, 2026-12-22) */
export const PULL = 700;
/** Ground this little above something still counts as under it: a step's height */
const STEP = 18;
/**
 * On the stairs a square's ground can be higher than the player on it: up to this above them, in game units, it can be
 * theirs, but counts as so many times as far as ground under them. Higher ground is only taken where there is no other.
 */
const ABOVE = { most: 64, times: 3, higher: 1e5 };
/**
 * Where the mesh has no ground of a floor but the floor is widened to (a wall, a box in a corner), its ground counts as
 * this much farther away: where two floors join, on a ramp, each one's is widened over the other's
 */
const WIDENED = 64;
/** Farther than this from any ground, who or what was on a floor is still on it: on a box, on a rail, in a jump, in the air */
const NEAR = 128;
/** A player's change of floor shorter than this is a jump, or a step on the stairs */
const HOLD_SECONDS = 0.5;
/** From one floor to another a player glides this long, in seconds of the game */
const GLIDE_SECONDS = 0.5;
/** A grenade flies past a floor in less: a change this short is none */
const GRENADE_HOLD_SECONDS = 0.25;
/** Over another floor for less than this and back again, it never left its own */
const GRENADE_VISIT_SECONDS = 1;
/**
 * A grenade is on its thrower's floor this long, also when they stand at the edge of another one, and before it goes off on
 * the floor it does: its glide starts in the hand and is over by then
 */
const AT_ENDS_SECONDS = GLIDE_SECONDS / 2;
/** Farther than this between two frames, a player was moved (a respawn) */
const MOVED_UNITS = 300;

/** A player's floor at every frame, and the stretch of the game without a death or a respawn each frame is in: its first frame, and the one after its last */
interface ITrack {
  floors: Int8Array;
  from: Int32Array;
  to: Int32Array;
}

type Tracks = Pick<IReplay, "players" | "frameCount" | "sampleEvery" | "firstTick" | "bombEvents"> & { demo: Pick<IReplay["demo"], "tickRate"> };
type Flight = Pick<IReplayGrenade, "thrower" | "throwTick" | "path" | "x" | "y" | "z">;

/**
 * The floors pulled apart (IX-102): which one everything is on, and how far up or down that floor is drawn. The ground
 * near a point tells it; a player, a grenade or the bomb stays on the floor it was on until it comes near another one's
 * ground. A map with one floor stays where it is.
 */
export class Levels {
  /** Each player's floors, worked out once: a moment looks the same however it is reached */
  private readonly tracks: ITrack[];
  private readonly flights = new WeakMap<object, Int8Array>();
  private readonly glide: number;

  constructor(private readonly replay: Tracks, private readonly radar: Pick<IRadar, "pos_x" | "pos_y" | "scale" | "width" | "height" | "floors_within">, private readonly floors: IMapFloor[], private readonly grids: IHeights[]) {
    const frames = (seconds: number) => Math.max(1, Math.ceil((seconds * replay.demo.tickRate) / replay.sampleEvery));
    this.glide = frames(GLIDE_SECONDS);
    this.tracks = floors.length > 1 ? replay.players.map((player) => this.trackOf(player, replay.frameCount, frames(HOLD_SECONDS))) : [];
  }

  /** How far a floor is moved, by its index from the lowest: the main one stays */
  liftOf(floor: number): number {
    return this.floors.length > 1 ? this.floors[floor].number * PULL : 0;
  }

  /** The index of the floor a point is on: the one with the nearest ground there; `before`, the one it was on, while no ground is near */
  floorAt(x: number, y: number, z: number, before: number | null = null): number {
    let found = -1;
    let least = Infinity;
    for (let floor = 0; floor < this.grids.length; floor++) {
      const grid = this.grids[floor];
      const lowest = lowestAt(grid, x, y);
      const highest = heightAt(grid, x, y);
      // A storey over another one of the same floor: either can be the point's
      const away = Number.isNaN(lowest) ? awayFrom(highest, z) + WIDENED : Math.min(awayFrom(lowest, z), awayFrom(highest, z));
      if (away < least) {
        least = away;
        found = floor;
      }
    }
    if (before !== null && least > NEAR) return before;
    return found >= 0 ? found : floorOfPoint(this.radar, this.floors, x, y, z);
  }

  liftAt(x: number, y: number, z: number): number {
    return this.floors.length > 1 ? this.liftOf(this.floorAt(x, y, z)) : 0;
  }

  /** The height of a floor's ground under a point; null where it has none */
  groundUnder(floor: number, x: number, y: number, z: number): number | null {
    const grid = this.grids[floor];
    // Under a storey of the same floor, what is under the point is the lowest ground there
    return [heightAt(grid, x, y), lowestAt(grid, x, y)].find((ground) => ground <= z + STEP) ?? null;
  }

  /** The floor a player is on at a tick; the last they were on, dead */
  playerFloor(index: number, tick: number): number {
    const track = this.tracks[index];
    if (!track) return 0;
    return track.floors[Math.min(track.floors.length - 1, Math.max(0, Math.floor(this.frameAt(tick))))];
  }

  /** How far a player is moved at a frame (a fraction between two of them): gliding when they change floor */
  playerLift(index: number, frame: number): number {
    const track = this.tracks[index];
    if (!track) return 0;
    // A player who has just respawned does not come from where they were before
    const here = Math.min(track.floors.length - 1, Math.max(0, Math.floor(frame)));
    return this.gliding(track.floors, Math.max(frame - this.glide / 2, track.from[here]), Math.min(frame + this.glide / 2, track.to[here]));
  }

  /** The floor a grenade is on at a tick: its thrower's at first, then by where it flies, and where it lands */
  grenadeFloor(grenade: Flight, tick: number): number {
    if (this.floors.length < 2) return 0;
    const flight = this.flightOf(grenade);
    return flight[Math.min(flight.length - 1, Math.max(0, Math.floor((tick - grenade.throwTick) / GRENADE_PATH_EVERY)))];
  }

  /** How far a grenade, and what it leaves, is moved at a tick: from where its thrower is drawn, gliding as a player does */
  grenadeLift(grenade: Flight, tick: number): number {
    if (this.floors.length < 2) return 0;
    const flight = this.flightOf(grenade);
    const at = (tick - grenade.throwTick) / GRENADE_PATH_EVERY;
    const half = this.points(GLIDE_SECONDS) / 2;
    const lift = (point: number) => this.gliding(flight, point - half, point + half);
    const left = 1 - at / (2 * half);
    if (grenade.thrower === null || left <= 0) return lift(at);
    // Thrown by somebody on their way from one floor to another it starts between them too
    return lift(at) + (this.playerLift(grenade.thrower, this.frameAt(grenade.throwTick)) - lift(0)) * left;
  }

  /**
   * How far the bomb is moved at a tick, on the ground or planted: from the feet of who had it, as it falls, to where it
   * lies. The replay gives a bomb the height it lands at from the start of its fall.
   */
  bombLift(tick: number): number {
    let last: IReplayBombEvent | null = null;
    for (const event of this.replay.bombEvents) {
      if (event.tick > tick) break;
      if ((event.kind === "drop" || event.kind === "plant") && event.x !== null && event.y !== null) last = event;
    }
    if (!last) return 0;
    const from = last.player === null ? null : this.playerFloor(last.player, last.tick);
    const lies = this.liftOf(last.z === null ? from ?? this.floorOfNumber(0) : this.floorAt(last.x as number, last.y as number, last.z, from));
    if (last.kind === "plant" || last.player === null) return lies;
    const fallen = Math.min(1, (tick - last.tick) / (DROP_FALL_SECONDS * this.replay.demo.tickRate));
    const frame = this.frameAt(last.tick);
    const feet = this.replay.players[last.player]?.z[Math.floor(frame)] ?? last.z;
    const over = last.z === null || feet === null ? 0 : feet - last.z;
    return lies * fallen + (this.playerLift(last.player, frame) + over) * (1 - fallen);
  }

  /** A tick's place among the replay's frames */
  private frameAt(tick: number): number {
    return (tick - this.replay.firstTick) / this.replay.sampleEvery;
  }

  /** So many seconds of the game in points of a grenade's path */
  private points(seconds: number): number {
    return (seconds * this.replay.demo.tickRate) / GRENADE_PATH_EVERY;
  }

  private floorOfNumber(number: number): number {
    return Math.max(0, this.floors.findIndex((floor) => floor.number === number));
  }

  /** The mean of the lifts from one place of a list of floors to another, the ones at its ends by their part in it */
  private gliding(floors: Int8Array, from: number, to: number): number {
    if (to <= from) return this.liftOf(floors[Math.min(floors.length - 1, Math.max(0, Math.floor(from)))]);
    let sum = 0;
    for (let f = Math.floor(from); f < to; f++) sum += (Math.min(f + 1, to) - Math.max(f, from)) * this.floors[floors[Math.min(floors.length - 1, Math.max(0, f))]].number;
    return (sum / (to - from)) * PULL;
  }

  /** A grenade's floor at each point of its path, then where it is at work */
  private flightOf(grenade: Flight): Int8Array {
    const known = this.flights.get(grenade);
    if (known) return known;
    const { path, x, y, z } = grenade;
    const points = Math.floor(path.length / 3);
    const isAtWork = x !== null && y !== null && z !== null;
    const flight = new Int8Array(Math.max(1, points + (isAtWork ? 1 : 0)));
    const from = grenade.thrower === null ? null : this.playerFloor(grenade.thrower, grenade.throwTick);
    let floor = from;
    if (points === 0 && !isAtWork) flight[0] = floor ?? this.floorOfNumber(0);
    for (let i = 0; i < points; i++) flight[i] = floor = this.floorAt(path[i * 3], path[i * 3 + 1], path[i * 3 + 2], floor);
    if (isAtWork) flight[points] = this.floorAt(x, y, z, floor);
    const atEnds = Math.ceil(this.points(AT_ENDS_SECONDS));
    if (from !== null) flight.fill(from, 0, Math.min(points, atEnds));
    if (isAtWork) flight.fill(flight[points], Math.max(0, points - atEnds - 1), points);
    // Where it ends is where it is, however short it was there
    steady(flight, 0, flight.length - 1, Math.max(1, Math.ceil(this.points(GRENADE_HOLD_SECONDS))));
    withoutVisits(flight, this.points(GRENADE_VISIT_SECONDS));
    this.flights.set(grenade, flight);
    return flight;
  }

  private trackOf(player: IReplayPlayer, frameCount: number, hold: number): ITrack {
    const { x, y, z } = player;
    const isPlaced = (f: number) => x[f] !== null && y[f] !== null && z[f] !== null && isInPlay(player, f);
    const isMoved = (f: number) => Math.hypot((x[f] as number) - (x[f - 1] as number), (y[f] as number) - (y[f - 1] as number)) > MOVED_UNITS;
    const track: ITrack = { floors: new Int8Array(frameCount), from: new Int32Array(frameCount), to: new Int32Array(frameCount) };
    let from = 0;
    while (from < frameCount) {
      let to = from + 1;
      if (isPlaced(from)) {
        while (to < frameCount && isPlaced(to) && !isMoved(to)) to++;
        let floor: number | null = null;
        for (let f = from; f < to; f++) track.floors[f] = floor = this.floorAt(x[f] as number, y[f] as number, z[f] as number, floor);
        steady(track.floors, from, to, hold);
      } else track.floors[from] = from > 0 ? track.floors[from - 1] : 0;
      track.from.fill(from, from, to);
      track.to.fill(to, from, to);
      from = to;
    }
    return track;
  }
}

/** Gives every run of a floor shorter than `least`, with one and the same floor before and after it, that floor */
const withoutVisits = (flight: Int8Array, least: number) => {
  for (let start = 0, end = 0; start < flight.length; start = end) {
    while (end < flight.length && flight[end] === flight[start]) end++;
    const isVisit = start > 0 && end < flight.length && end - start < least && flight[start - 1] === flight[end];
    if (isVisit) flight.fill(flight[end], start, end);
  }
};

/** How far a height is from the ground, in game units; not a number without ground */
const awayFrom = (ground: number, z: number): number => {
  const over = z - ground;
  if (over >= 0) return over;
  return over >= -ABOVE.most ? -over * ABOVE.times : ABOVE.higher - over;
};
