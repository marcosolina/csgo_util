import { IReplay, IReplayPlayer } from "../../../services/dem-manager";
import { GRENADE_PATH_EVERY, IReplayBombEvent, IReplayGrenade } from "../../../services/dem-manager/replayInterfaces";
import { IRadar } from "../../../services/radars";
import { isInPlay } from "../canvas/projection";
import { FloorMark, steady } from "../floors/FloorView";
import { IMapFloor } from "../floors/mapFloors";
import { DROP_FALL_SECONDS } from "../playback/bombState";
import { floorOfPoint, heightAt, IHeights, isOutside, lowestAt } from "./ground";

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
/** So far out of the building the floors are of, in game units, one is still on its floor: on the eaves of Lake's house */
const EAVES = 48;
/** A player's change of floor shorter than this is a jump, or a step on the stairs */
const HOLD_SECONDS = 0.5;
/** As high as a jump goes, in game units: over ground of their floor by no more, who is killed lies on it, also where two floors meet */
const JUMP = 64;
/** The game's, in units a second every second */
const GRAVITY = 800;
/** From one floor to another a player glides this long, in seconds of the game */
const GLIDE_SECONDS = 0.5;
/** A grenade flies past a floor in less: a change this short is none */
const GRENADE_HOLD_SECONDS = 0.25;
/** Over another floor for less than this and back again, it never left its own: thrown over the bank it passes, or bounces on, its roof */
const GRENADE_VISIT_SECONDS = 2;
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

/** Whether a place, with its ground's height, is under what is drawn of the open floor */
type IIsUnder = (x: number, y: number, ground: number) => boolean;
type Tracks = Pick<IReplay, "players" | "kills" | "frameCount" | "sampleEvery" | "firstTick" | "bombEvents"> & { demo: Pick<IReplay["demo"], "tickRate"> };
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
  private readonly hold: number;
  /** How much less a player in the air climbs from one frame to the next */
  private readonly bend: number;

  constructor(private readonly replay: Tracks, private readonly radar: Pick<IRadar, "pos_x" | "pos_y" | "scale" | "width" | "height" | "floors_within">, private readonly floors: IMapFloor[], private readonly grids: IHeights[]) {
    const frames = (seconds: number) => Math.max(1, Math.ceil((seconds * replay.demo.tickRate) / replay.sampleEvery));
    this.glide = frames(GLIDE_SECONDS);
    this.bend = GRAVITY * (replay.sampleEvery / replay.demo.tickRate) ** 2;
    this.hold = frames(HOLD_SECONDS);
    this.tracks = floors.length > 1 ? replay.players.map((player, index) => this.trackOf(player, index, this.hold)) : [];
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
    // Away from the building the floors are of there is only the main one: whoever leaves the bank's roof along a wall is on it
    if (before !== null && least > NEAR) return isOutside(this.radar, x, y, EAVES) ? this.floorOfNumber(0) : before;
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

  /** The height of the ground somebody is over, whatever they stand on or how high they jump; their own where it is not known */
  groundOf(floor: number, x: number, y: number, z: number): number {
    return Math.min(z, this.groundUnder(floor, x, y, z) ?? z);
  }

  /**
   * Whether something on a floor is over the one that is open. Beside the building the floors are of, all the map is drawn
   * whichever is open: who and what is there is in sight, also while the floor open is one under the main one
   */
  isOver(open: number, floor: number, x: number, y: number): boolean {
    return floor > open && !(this.floors[floor].number === 0 && isOutside(this.radar, x, y));
  }

  /** Where something on a floor is against the one that is open: over it (1), hidden under it (-1), by whether a place and the ground there are, or in sight (0) */
  markOf(open: number, floor: number, x: number, y: number, z: number, isUnder: IIsUnder): FloorMark {
    if (this.isOver(open, floor, x, y)) return 1;
    return floor < open && isUnder(x, y, this.groundOf(floor, x, y, z)) ? -1 : 0;
  }

  /**
   * The same for every player at every frame; as with the floors, what lasts less than half a second changes nothing, as a
   * step to an edge. But who is killed right as they come to another floor is on it, however short (trackOf)
   */
  playerMarks(open: number, isUnder: IIsUnder): Int8Array[] {
    return this.tracks.map((track, index) => {
      const { x, y, z } = this.replay.players[index];
      const marks = Int8Array.from(track.floors, (floor, f) => {
        const [px, py, pz] = [x[f], y[f], z[f]];
        return px === null || py === null || pz === null ? 0 : this.markOf(open, floor, px, py, pz, isUnder);
      });
      for (let from = 0, to = 0; from < marks.length; from = to) {
        to = Math.max(from + 1, track.to[from]);
        let last = to - 1;
        while (last > from && track.floors[last - 1] === track.floors[last]) last--;
        steady(marks, from, to - last < this.hold ? last : to, this.hold);
      }
      return marks;
    });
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

  /**
   * The floor somebody killed at a place lies on: theirs while its ground is right under them, else the one whose ground
   * they have come near, however short. Near none they stay on theirs, since they can land on a box the mesh has a hole at
   * (Nuke's site A); but in the air beside the building the floors are of there is only the main one to fall to. `heights`:
   * theirs in the last three frames of their life.
   */
  private bodyFloor(x: number, y: number, z: number, theirs: number, heights: number[]): number {
    const ground = this.groundUnder(theirs, x, y, z);
    if (ground !== null && z - ground <= JUMP) return theirs;
    const floor = this.floorAt(x, y, z, theirs);
    const isBeside = isOutside(this.radar, x, y) && this.groundUnder(floor, x, y, z) === null;
    return isBeside && this.isInTheAir(heights) ? this.floorOfNumber(0) : floor;
  }

  /** Whether three heights bend as gravity bends a jump and a fall; on the ground, on a slope too, they do not */
  private isInTheAir([before, then, last]: number[]): boolean {
    return Math.abs(2 * then - before - last - this.bend) < this.bend * 0.4;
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

  private trackOf(player: IReplayPlayer, index: number, hold: number): ITrack {
    const { x, y, z } = player;
    const { frameCount } = this.replay;
    const deaths = this.replay.kills.filter((kill) => kill.victim === index);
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
        const seen = track.floors.slice(from, to);
        steady(track.floors, from, to, hold);
        const death = deaths.find((kill) => this.frameAt(kill.tick) >= to - 1 && this.frameAt(kill.tick) <= to);
        if (death) {
          const last = track.floors[to - 1];
          const lies = this.bodyFloor(death.x ?? (x[to - 1] as number), death.y ?? (y[to - 1] as number), death.z ?? (z[to - 1] as number), last, z.slice(Math.max(from, to - 3), to) as number[]);
          // Where they lie is where they were, however short: from when they came down to it, or as long as the glide there takes
          let came = Math.max(from, to - Math.ceil(this.glide / 2));
          while (came > from && seen[came - from - 1] === lies) came--;
          if (lies !== last) track.floors.fill(lies, came, to);
        }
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
