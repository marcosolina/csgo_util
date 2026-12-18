import { IFloorSpread } from "../../floor/spread";
import { planeNoise } from "./noise";

/**
 * What the look needs of a smoke's or fire's shape, worked out once per shape (IX-074): each cell's depth
 * from the shape's edge (lighter and later to thin when deep), its distance for the growth made uneven
 * (the front rolls out in lobes), and its wisp (strands that outlast the thinning around them: a ridged
 * noise, high along winding lines).
 */
export interface IShapeFeatures {
  /** Each cell's depth from the shape's edge, in cells: 0 on the edge, about the distance inside elsewhere */
  depth: Float32Array;
  /** Each cell's distance for the growth: its walking distance moved by the front's noise, never below 0 */
  front: Float32Array;
  /** The largest front: the growth goes from 0 to this */
  frontReach: number;
  /** Each cell's extra depth for the thinning, from 0 to the look's wispCells */
  wisp: Float32Array;
  /** The level at which the last cell has thinned away */
  thinReach: number;
}

export interface IFeatureParams {
  /** The front moves each cell's walking distance by up to this share of the reach */
  front: number;
  frontScale: number;
  wispCells: number;
  wispScale: number;
  seed: number;
}

/** Chamfer weights of a step across and a step diagonally: about 1 and the square root of 2, in thirds */
const STRAIGHT = 3;
const DIAGONAL = 4;

export function shapeFeatures(spread: IFloorSpread, params: IFeatureParams): IShapeFeatures {
  const { count, cell } = spread;
  const depth = edgeDepth(spread);

  const reach = Math.max(spread.reach, cell);
  const front = new Float32Array(count);
  const wisp = new Float32Array(count);
  let frontReach = 0;
  for (let i = 0; i < count; i++) {
    const lobe = (planeNoise(spread.x[i], spread.y[i], params.frontScale, params.seed) - 0.5) * 2;
    front[i] = Math.max(0, spread.distance[i] + lobe * params.front * reach);
    frontReach = Math.max(frontReach, front[i]);
    // Ridged noise: high along winding lines, so what outlasts the thinning is strands, not a blob
    const ridge = 1 - Math.abs(2 * planeNoise(spread.x[i], spread.y[i], params.wispScale, params.seed + 17) - 1);
    wisp[i] = ridge * ridge * params.wispCells;
  }
  let thinReach = 0;
  for (let i = 0; i < count; i++) thinReach = Math.max(thinReach, depth[i] + wisp[i]);
  return { depth, front, frontReach, wisp, thinReach: thinReach + 0.001 };
}

/**
 * Each cell's depth from the edge: the chamfer distance, in cells, to the nearest grid point the shape
 * does not hold (a cell of another floor at the same place counts as held). Cells on the edge are 0.
 */
export function edgeDepth(spread: IFloorSpread): Float32Array {
  const { count, cell } = spread;
  const depth = new Float32Array(count);
  if (count === 0) return depth;
  const ix = new Int32Array(count);
  const iy = new Int32Array(count);
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < count; i++) {
    ix[i] = Math.round(spread.x[i] / cell);
    iy[i] = Math.round(spread.y[i] / cell);
    minX = Math.min(minX, ix[i]);
    minY = Math.min(minY, iy[i]);
    maxX = Math.max(maxX, ix[i]);
    maxY = Math.max(maxY, iy[i]);
  }
  // A grid one point larger on every side, so that the shape's outside is around it
  const w = maxX - minX + 3;
  const h = maxY - minY + 3;
  const far = 1e9;
  const grid = new Float64Array(w * h);
  const held = new Uint8Array(w * h);
  for (let i = 0; i < count; i++) held[(iy[i] - minY + 1) * w + (ix[i] - minX + 1)] = 1;
  for (let k = 0; k < w * h; k++) grid[k] = held[k] ? far : 0;
  const relax = (k: number, from: number, step: number) => {
    if (grid[from] + step < grid[k]) grid[k] = grid[from] + step;
  };
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const k = y * w + x;
      if (!held[k]) continue;
      relax(k, k - 1, STRAIGHT);
      relax(k, k - w, STRAIGHT);
      relax(k, k - w - 1, DIAGONAL);
      relax(k, k - w + 1, DIAGONAL);
    }
  }
  for (let y = h - 2; y >= 1; y--) {
    for (let x = w - 2; x >= 1; x--) {
      const k = y * w + x;
      if (!held[k]) continue;
      relax(k, k + 1, STRAIGHT);
      relax(k, k + w, STRAIGHT);
      relax(k, k + w + 1, DIAGONAL);
      relax(k, k + w - 1, DIAGONAL);
    }
  }
  // The distance to the outside point, less one step: the cells beside the outside are 0
  for (let i = 0; i < count; i++) depth[i] = Math.max(0, grid[(iy[i] - minY + 1) * w + (ix[i] - minX + 1)] / STRAIGHT - 1);
  return depth;
}

/** True when the cell is drawn: grown to it (its front within `frontLimit`) and not yet thinned (its depth and wisp reach `thinLevel`) */
export const isShown = (features: IShapeFeatures, i: number, frontLimit: number, thinLevel: number): boolean =>
  features.front[i] <= frontLimit && features.depth[i] + features.wisp[i] >= thinLevel;

/** How many cells are drawn at a front limit and a thinning level */
export function shownCount(features: IShapeFeatures, frontLimit: number, thinLevel: number): number {
  let n = 0;
  for (let i = 0; i < features.front.length; i++) if (isShown(features, i, frontLimit, thinLevel)) n++;
  return n;
}
