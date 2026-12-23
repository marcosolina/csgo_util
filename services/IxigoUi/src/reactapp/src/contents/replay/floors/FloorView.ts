import { IReplay, IReplayPlayer } from "../../../services/dem-manager";
import { IRadar } from "../../../services/radars";
import { isInPlay } from "../canvas/projection";
import { FLOOR_CELL_PIXELS } from "./floorPicture";
import { floorIndexAt, IMapFloor } from "./mapFloors";
import { IFloorGround } from "./meshCells";

/** Where something is against the floor shown: on it (0), below it (-1) or above it (1) */
export type FloorMark = -1 | 0 | 1;

/** At one frame of the replay, what is on the floor shown and what is on another */
export interface IFloorMarks {
  /** A player's mark; a dead player keeps the last one */
  player(index: number): FloorMark;
  /** The mark of a point of the map; without a height it counts as on the floor shown */
  point(x: number, y: number, z: number | null): FloorMark;
  /** The mark of something in the air, by the ground under it: a grenade leaves the hand above the height where the next floor starts */
  air(x: number, y: number, z: number | null): FloorMark;
}

/** The marks over the whole replay */
export interface IFloorView {
  at(frame: number): IFloorMarks;
}

/** On a map with one floor everything is on it */
export const ONE_FLOOR: IFloorMarks = { player: () => 0, point: () => 0, air: () => 0 };
export const ONE_FLOOR_VIEW: IFloorView = { at: () => ONE_FLOOR };

/** How much of its opacity what happens on another floor keeps */
const FAINT = 0.4;
export const opacityOf = (mark: FloorMark): number => (mark === 0 ? 1 : FAINT);

/** A mark shorter than this is a jump or a step on the stairs: the mark before it goes on */
const HOLD_SECONDS = 0.5;
/** A player's eyes and hands above their feet, in game units: what flies over no known ground is taken this much lower */
const EYE_HEIGHT = 64;
/** A step's height: ground this little above something still counts as under it */
const STEP = 18;
/** Farther than this between two frames, a player was moved (a respawn): what came before says nothing */
const MOVED_UNITS = 300;

/**
 * The marks of a whole replay for one floor shown. A player is on it where their height is, or where their floor
 * and it are the same ground (`same`, meshCells.ts): on Train nearly everywhere.
 * Every player's marks are worked out when the floor is chosen, so a moment looks the same however it is reached.
 */
export class FloorView implements IFloorView {
  private readonly columns: number;
  private readonly rows: number;
  private readonly tracks: Int8Array[];

  constructor(
    replay: Pick<IReplay, "players" | "frameCount" | "sampleEvery"> & { demo: Pick<IReplay["demo"], "tickRate"> },
    private readonly radar: Pick<IRadar, "pos_x" | "pos_y" | "scale" | "width" | "height">,
    private readonly floors: IMapFloor[],
    private readonly same: Uint8Array[][],
    private readonly grounds: IFloorGround[] | null,
    private readonly shown: number
  ) {
    this.columns = Math.ceil(radar.width / FLOOR_CELL_PIXELS);
    this.rows = Math.ceil(radar.height / FLOOR_CELL_PIXELS);
    const hold = Math.max(1, Math.ceil((HOLD_SECONDS * replay.demo.tickRate) / replay.sampleEvery));
    this.tracks = replay.players.map((player) => this.trackOf(player, replay.frameCount, hold));
  }

  at(frame: number): IFloorMarks {
    return { player: (index) => (this.tracks[index]?.[frame] ?? 0) as FloorMark, point: (x, y, z) => this.point(x, y, z), air: (x, y, z) => this.air(x, y, z) };
  }

  private point(x: number, y: number, z: number | null): FloorMark {
    if (z === null) return 0;
    return this.markOf(floorIndexAt(this.floors, z), this.cellAt(x, y));
  }

  private air(x: number, y: number, z: number | null): FloorMark {
    if (z === null) return 0;
    const cell = this.cellAt(x, y);
    if (this.grounds && cell >= 0) {
      for (let floor = this.floors.length - 1; floor >= 0; floor--) {
        if (this.grounds[floor].lowest[cell] <= z + STEP) return this.markOf(floor, cell);
      }
    }
    return this.markOf(floorIndexAt(this.floors, z - EYE_HEIGHT), cell);
  }

  /** The picture's square a point is on, -1 off the picture */
  private cellAt(x: number, y: number): number {
    const column = Math.floor((x - this.radar.pos_x) / this.radar.scale / FLOOR_CELL_PIXELS);
    const row = Math.floor((this.radar.pos_y - y) / this.radar.scale / FLOOR_CELL_PIXELS);
    return column >= 0 && row >= 0 && column < this.columns && row < this.rows ? row * this.columns + column : -1;
  }

  private markOf(floor: number, cell: number): FloorMark {
    if (floor === this.shown || (cell >= 0 && this.same[this.shown][floor][cell] === 1)) return 0;
    return floor < this.shown ? -1 : 1;
  }

  private trackOf(player: IReplayPlayer, frameCount: number, hold: number): Int8Array {
    const track = new Int8Array(frameCount);
    let from = 0;
    while (from < frameCount) {
      if (!this.isPlaced(player, from)) {
        track[from] = from > 0 ? track[from - 1] : 0;
        from++;
        continue;
      }
      // A stretch of the game without a death or a respawn
      let to = from + 1;
      while (to < frameCount && this.isPlaced(player, to) && !movedBetween(player, to - 1, to)) to++;
      for (let f = from; f < to; f++) track[f] = this.point(player.x[f] as number, player.y[f] as number, player.z[f]);
      steady(track, from, to, hold);
      from = to;
    }
    return track;
  }

  private isPlaced(player: IReplayPlayer, frame: number): boolean {
    return player.x[frame] !== null && player.y[frame] !== null && isInPlay(player, frame);
  }
}

const movedBetween = (player: IReplayPlayer, a: number, b: number): boolean =>
  Math.hypot((player.x[b] as number) - (player.x[a] as number), (player.y[b] as number) - (player.y[a] as number)) > MOVED_UNITS;

/** Gives every run of equal marks shorter than `hold` frames the mark before it (the first one, the mark after it) */
export const steady = (track: Int8Array, from: number, to: number, hold: number) => {
  let start = from;
  let held: number | null = null;
  while (start < to) {
    let end = start + 1;
    while (end < to && track[end] === track[start]) end++;
    if (end - start >= hold) {
      if (held === null) track.fill(track[start], from, start);
      held = track[start];
    } else if (held !== null) {
      track.fill(held, start, end);
    }
    start = end;
  }
};
