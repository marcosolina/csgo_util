import { IReplayGrenade } from "../../../services/dem-manager/replayInterfaces";
import { FLOOR_CELL, HE_HOLE, INCENDIARY_SPREAD, ISpreadParams, MOLOTOV_SPREAD, SMOKE_SPREAD } from "../floor/floorConstants";
import { INavMesh } from "../floor/navMesh";
import { IFloorSpread, spreadOverFloor, touchesCells } from "../floor/spread";

/**
 * Every smoke and fire's shape, worked out once when it first shows and kept for the whole replay: spread
 * over the map's floor when the map has a navigation mesh and there is floor under the burst (ADR-005),
 * otherwise a disc of the same cells on open ground. Both have the same form (cells sorted by walking
 * distance, IFloorSpread), so the drawing, the growth, the fade and the HE holes treat them alike.
 */
export class FloorShapes {
  private readonly shapes = new Map<IReplayGrenade, IShape>();

  constructor(private readonly mesh: INavMesh | null, private readonly grenades: IReplayGrenade[]) {}

  /** The grenade's shape, worked out on the first call; null for a grenade with no burst point */
  shapeOf(grenade: IReplayGrenade): IShape | null {
    const known = this.shapes.get(grenade);
    if (known) return known;
    if (grenade.x === null || grenade.y === null) return null;
    const params = spreadParams(grenade);
    const z = grenade.z ?? 0;
    let spread: IFloorSpread | null = null;
    if (this.mesh && grenade.z !== null) {
      try {
        spread = spreadOverFloor(this.mesh, grenade.x, grenade.y, z, params);
      } catch {
        spread = null;
      }
    }
    const shape: IShape = {
      spread: spread && spread.count > 0 ? spread : circleSpread(grenade.x, grenade.y, z, params.radius),
      onFloor: spread !== null && spread.count > 0,
      colours: null,
      holes: null,
    };
    this.shapes.set(grenade, shape);
    return shape;
  }

  /** The HE grenades that went off inside a smoke while it was up (each opens a hole), worked out once */
  holesOf(smoke: IReplayGrenade, shape: IShape, end: number): IReplayGrenade[] {
    if (shape.holes) return shape.holes;
    const holes: IReplayGrenade[] = [];
    const burst = smoke.detonateTick;
    if (burst !== null) {
      for (const he of this.grenades) {
        const at = he.detonateTick;
        if (he.type !== "he" || at === null || at < burst || at >= end || he.x === null || he.y === null) continue;
        // Within HE_HOLE.touch of the drawn cloud: a cell is drawn grown by half a cell and its margin
        const near = HE_HOLE.touch + shape.spread.cell / 2 + shape.spread.margin;
        if (touchesCells(shape.spread, he.x, he.y, he.z ?? shape.spread.floorZ, near, HE_HOLE.height)) holes.push(he);
      }
    }
    shape.holes = holes;
    return holes;
  }
}

/** A smoke's or a fire's shape and what the drawing keeps about it */
export interface IShape {
  spread: IFloorSpread;
  /** False for the disc drawn without a mesh or without floor under the burst */
  onFloor: boolean;
  /** Each cell's colour, made on the first draw */
  colours: string[] | null;
  /** The HE grenades that open a hole in it (smokes only), found on the first draw */
  holes: IReplayGrenade[] | null;
}

/** The spread rules of the grenade's type */
export const spreadParams = (grenade: IReplayGrenade): ISpreadParams =>
  grenade.type === "smoke" ? SMOKE_SPREAD : grenade.type === "incendiary" ? INCENDIARY_SPREAD : MOLOTOV_SPREAD;

/**
 * A disc of floor cells around (x, y): every cell of the floor grid within `radius`, nearest first, as a
 * shape over the floor on open ground would be. Drawn without a mesh or without floor under the burst.
 */
export const circleSpread = (x: number, y: number, z: number, radius: number): IFloorSpread => {
  const cell = FLOOR_CELL;
  const cells: { x: number; y: number; d: number }[] = [];
  for (let ix = Math.ceil((x - radius) / cell); ix * cell <= x + radius; ix++) {
    for (let iy = Math.ceil((y - radius) / cell); iy * cell <= y + radius; iy++) {
      const d = Math.hypot(ix * cell - x, iy * cell - y);
      if (d <= radius) cells.push({ x: ix * cell, y: iy * cell, d });
    }
  }
  if (cells.length === 0) cells.push({ x: Math.round(x / cell) * cell, y: Math.round(y / cell) * cell, d: 0 });
  cells.sort((a, b) => a.d - b.d);
  const count = cells.length;
  const spread: IFloorSpread = {
    cell,
    margin: 0,
    count,
    x: new Float32Array(count),
    y: new Float32Array(count),
    z: new Float32Array(count).fill(z),
    distance: new Float32Array(count),
    area: new Int32Array(count).fill(-1),
    reach: cells[count - 1].d,
    floorZ: z,
    drawnArea: count * cell * cell,
    capped: false,
    spilled: false,
  };
  cells.forEach((c, i) => {
    spread.x[i] = c.x;
    spread.y[i] = c.y;
    spread.distance[i] = c.d;
  });
  return spread;
};
