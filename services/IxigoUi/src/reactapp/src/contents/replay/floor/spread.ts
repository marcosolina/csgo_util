import { ISpreadParams } from "./floorConstants";
import { areasNear, INavArea, INavMesh, NAV_GRID_SIZE } from "./navMesh";

/**
 * A smoke or a fire spread over the walkable floor from its burst point, by walking distance (ADR-005;
 * the rules of tracking/research/IX-037-nav-mesh-smokes.md section 4, ported from its prototype):
 *
 * 1. The floor under the burst point: the area whose outline holds the point and whose floor is at most
 *    `floorAbove` over it, the highest if several; when that floor is more than 40 units below the point
 *    (it lies over a gap the mesh leaves in its own floor, as in Lake's houses) an area at about the
 *    point's height within 64 units wins; with no area under the point, the nearest within `floorSearch`.
 *    No floor: null, and the viewer draws the circle.
 * 2. Candidate areas: through the links from that area, those within `maxWalk` (by bounding box) and in
 *    the height window (`down` below to `up` above the start floor).
 * 3. Cells: those areas cut into `cell`-unit cells (centre inside the polygon, height from the polygon).
 * 4. Walking distance: Dijkstra over the cells with 16 neighbours (the 8 around plus knight moves, within
 *    3% of the straight distance in the open). Two neighbouring cells join if they are on one area, on
 *    linked areas, or within 18 units of height (slivers too thin to hold a cell centre; walls leave 32
 *    units or more between two meshes, wider than any move, so this never crosses a wall). A move climbs
 *    at most `climb`; it drops further only along a link (the mesh's drop-downs).
 * 5. The budget: cells taken nearest first until the drawn area (each cell plus a `margin` strip along
 *    each free side, since the drawing extends the shape back to the walls) equals the circle of `radius`,
 *    never beyond `maxWalk`.
 * 6. Islands: if that fills less than `islandShare` of the budget (a box top or a ledge with no link
 *    down), the rest spills onto the nearest floor below within `spillSearch`.
 *
 * How the drawing uses the result (all from the cells and their walking distances, nothing to recompute):
 * - Growth: t seconds after the burst, draw the first cellsWithin(spread, spread.reach * growthShare(t, grow))
 *   cells (they are sorted by walking distance), so the cloud pours along corridors.
 * - Fade: the same with a reach shrinking by SMOKE_TIMING.fadeShrink while the opacity goes to 0.
 * - Each cell is the square of side `cell` centred on (x, y), drawn grown by `margin` (and softened): the
 *   mesh keeps a player's radius from the walls, the drawing gives it back.
 * - An HE hole: when touchesCells(spread, x, y, z, HE_HOLE.touch + cell / 2 + margin, HE_HOLE.height)
 *   holds for an hegrenade_detonate while the cloud is up (it went off within HE_HOLE.touch of the drawn
 *   cloud), the drawing takes a soft disc of HE_HOLE.radius around the explosion out of the cloud (cell
 *   positions are game coordinates, like the explosion's).
 */
export interface IFloorSpread {
  /** Side of a cell, in game units */
  cell: number;
  /** How far the drawing extends the shape beyond its cells, in game units */
  margin: number;
  /** Number of cells; the arrays below have this length */
  count: number;
  /** Cell centres (game units) and the floor height there, sorted by walking distance, nearest first */
  x: Float32Array;
  y: Float32Array;
  z: Float32Array;
  /** Walking distance from the burst point to the cell (from the spill point for spilled cells) */
  distance: Float32Array;
  /** The mesh area each cell lies on (for tests and debugging) */
  area: Int32Array;
  /** Walking distance of the farthest cell: the growth goes from 0 to this */
  reach: number;
  /** The floor height under the burst point */
  floorZ: number;
  /** The drawn area, in square units: the budget unless capped */
  drawnArea: number;
  /** True when `maxWalk` stopped the shape before it reached its area (a narrow corridor, a small room) */
  capped: boolean;
  /** True when it landed on an island and spilled onto the floor below */
  spilled: boolean;
}

/** The shape's share grown t seconds after the burst: 1 - (1 - t / grow)^3, from 0 to 1 */
export const growthShare = (seconds: number, growSeconds: number): number => {
  if (!(growSeconds > 0) || seconds >= growSeconds) return 1;
  if (!(seconds > 0)) return 0;
  const left = 1 - seconds / growSeconds;
  return 1 - left * left * left;
};

/** How many cells, from the first, lie within `walk` units of walking distance */
export const cellsWithin = (spread: IFloorSpread, walk: number): number => {
  let lo = 0;
  let hi = spread.count;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (spread.distance[mid] <= walk) lo = mid + 1;
    else hi = mid;
  }
  return lo;
};

/** True when (x, y, z) lies within `near` units (flat) of a cell and at most `height` above or below it */
export const touchesCells = (spread: IFloorSpread, x: number, y: number, z: number, near: number, height: number): boolean => {
  const near2 = near * near;
  for (let i = 0; i < spread.count; i++) {
    const dx = spread.x[i] - x;
    const dy = spread.y[i] - y;
    if (dx * dx + dy * dy <= near2 && Math.abs(spread.z[i] - z) <= height) return true;
  }
  return false;
};

/** A spread from the burst point (x, y, z) with the parameters of a smoke or a fire; null with no floor there */
export const spreadOverFloor = (mesh: INavMesh, x: number, y: number, z: number, params: ISpreadParams): IFloorSpread | null => {
  if (![x, y, z].every(Number.isFinite) || !(params.cell >= 1) || !(params.maxWalk > 0) || params.maxWalk / params.cell > MAX_WINDOW / 2) return null;
  const first = spreadOnce(mesh, x, y, z, params, params.radius, null, params.floorSearch, params.floorAbove);
  if (!first) return null;
  let parts = [first];
  let drawn = first.drawnArea;
  let capped = first.capped;
  const budget = Math.PI * params.radius * params.radius;
  if (first.drawnArea < params.islandShare * budget) {
    // Landed on an island: the rest of the area spills onto the nearest floor below
    const island = new Uint8Array(mesh.areas.length);
    for (let i = 0; i < first.area.length; i++) island[first.area[i]] = 1;
    const rest = Math.sqrt((budget - first.drawnArea) / Math.PI);
    const below = spreadOnce(mesh, x, y, first.floorZ - SPILL_START_BELOW, params, rest, island, params.spillSearch, 0);
    if (below && below.area.length && below.floorZ < first.floorZ - SPILL_MIN_DROP) {
      parts = [first, below];
      drawn += below.drawnArea;
      capped = below.capped;
    }
  }
  return toResult(parts, params, first.floorZ, drawn, capped);
};

// ---------------------------------------------------------------------------------------------------
// The rules' fixed numbers (not sizes to tune: IX-037 found them on the meshes)

/** A floor this far below the burst point loses to an area at about the point's height close by */
const FLOOR_FAR_BELOW = 40;
/** That area: within this flat distance and this height of the point */
const LEVEL_SEARCH = 64;
const LEVEL_HEIGHT = 40;
/** Neighbouring cells on areas that are not linked still join within this height (slivers) */
const JOIN_HEIGHT = 18;
/** The first cells: within this many cells of the burst point (plus its distance to the floor's area) */
const SEED_CELLS = 1.5;
/** A start area too thin to hold a cell centre: the nearest cell at about its height within this */
const SLIVER_SEED = 96;
/** The spill looks for a floor this far below the island, and takes it only if it is lower by more than SPILL_MIN_DROP */
const SPILL_START_BELOW = 9;
const SPILL_MIN_DROP = 8;

/** The 16 moves: [dx, dy, length in cells, then for a knight move the two cells it passes between] */
const S5 = Math.sqrt(5);
const MOVES: number[][] = [
  [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
  [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2],
  [1, 2, S5, 1, 1, 0, 1], [2, 1, S5, 1, 0, 1, 1], [-1, 2, S5, -1, 1, 0, 1], [-2, 1, S5, -1, 0, -1, 1],
  [1, -2, S5, 1, -1, 0, -1], [2, -1, S5, 1, 0, 1, -1], [-1, -2, S5, -1, -1, 0, -1], [-2, -1, S5, -1, 0, -1, -1],
];

/** Cells of room around the window of cells, more than the longest move (2 cells) */
const WINDOW_PAD = 3;
/** A window wider than this many cells means parameters no smoke or fire has: no spread */
const MAX_WINDOW = 2048;

// ---------------------------------------------------------------------------------------------------
// Geometry

/** True when (x, y) is inside the area's outline */
const inside = (a: INavArea, x: number, y: number): boolean => {
  let c = false;
  const n = a.xs.length;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    if ((a.ys[i] > y) !== (a.ys[j] > y) && x < ((a.xs[j] - a.xs[i]) * (y - a.ys[i])) / (a.ys[j] - a.ys[i]) + a.xs[i]) c = !c;
  }
  return c;
};

/** The area's floor height at (x, y): a fan of triangles from corner 0 */
const floorHeight = (a: INavArea, x: number, y: number): number => {
  const n = a.xs.length;
  for (let k = 1; k < n - 1; k++) {
    const x0 = a.xs[0];
    const y0 = a.ys[0];
    const x1 = a.xs[k];
    const y1 = a.ys[k];
    const x2 = a.xs[k + 1];
    const y2 = a.ys[k + 1];
    const d = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2);
    if (Math.abs(d) < 1e-6) continue;
    const l0 = ((y1 - y2) * (x - x2) + (x2 - x1) * (y - y2)) / d;
    const l1 = ((y2 - y0) * (x - x2) + (x0 - x2) * (y - y2)) / d;
    const l2 = 1 - l0 - l1;
    if ((l0 >= -0.01 && l1 >= -0.01 && l2 >= -0.01) || k === n - 2) return l0 * a.zs[0] + l1 * a.zs[k] + l2 * a.zs[k + 1];
  }
  let sum = 0;
  for (let k = 0; k < n; k++) sum += a.zs[k];
  return sum / n;
};

/** Flat distance from (x, y) to the area's outline, 0 inside */
const distanceToArea = (a: INavArea, x: number, y: number): number => {
  if (inside(a, x, y)) return 0;
  let best = Infinity;
  const n = a.xs.length;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const ax = a.xs[j];
    const ay = a.ys[j];
    const dx = a.xs[i] - ax;
    const dy = a.ys[i] - ay;
    const length2 = dx * dx + dy * dy;
    let t = length2 ? ((x - ax) * dx + (y - ay) * dy) / length2 : 0;
    t = Math.max(0, Math.min(1, t));
    best = Math.min(best, Math.hypot(x - ax - t * dx, y - ay - t * dy));
  }
  return best;
};

interface IFloor {
  area: number;
  z: number;
  /** Flat distance from the point to the area, 0 when the point is over it */
  offset: number;
  score: number;
}

/** Rule 1: the floor under (x, y, z), skipping the areas marked in `exclude` (the spill search) */
const floorUnder = (mesh: INavMesh, x: number, y: number, z: number, above: number, search: number, exclude: Uint8Array | null): IFloor | null => {
  let contained: IFloor | null = null;
  const own = areasNear(mesh, x, y);
  for (let k = 0; k < own.length; k++) {
    const i = own[k];
    if (exclude && exclude[i]) continue;
    const a = mesh.areas[i];
    if (x < a.minX || x > a.maxX || y < a.minY || y > a.maxY || !inside(a, x, y)) continue;
    const fz = floorHeight(a, x, y);
    if (fz > z + above) continue;
    if (!contained || fz > contained.z) contained = { area: i, z: fz, offset: 0, score: 0 };
  }
  if (contained && (exclude || contained.z >= z - FLOOR_FAR_BELOW)) return contained;
  let best: IFloor | null = null;
  let level: IFloor | null = null;
  const seen = new Set<number>();
  for (let gx = -1; gx <= 1; gx++) {
    for (let gy = -1; gy <= 1; gy++) {
      const list = areasNear(mesh, x + gx * NAV_GRID_SIZE, y + gy * NAV_GRID_SIZE);
      for (let k = 0; k < list.length; k++) {
        const i = list[k];
        if (seen.has(i) || (exclude && exclude[i])) continue;
        seen.add(i);
        const a = mesh.areas[i];
        const offset = distanceToArea(a, x, y);
        if (offset > search) continue;
        const fz = floorHeight(a, Math.max(a.minX, Math.min(a.maxX, x)), Math.max(a.minY, Math.min(a.maxY, y)));
        // The spill search only takes floors below
        if (exclude && fz > z) continue;
        const score = offset + Math.max(0, fz - z - above) * 2 + Math.max(0, z - fz - 100) * 0.5;
        if (!best || score < best.score) best = { area: i, z: fz, offset, score };
        if (Math.abs(fz - z) <= LEVEL_HEIGHT && offset <= LEVEL_SEARCH && (!level || offset < level.offset)) level = { area: i, z: fz, offset, score };
      }
    }
  }
  if (contained) return level || contained;
  return best;
};

// ---------------------------------------------------------------------------------------------------
// The spread

/** A binary heap of (distance, cell) pairs, smallest distance first */
class Heap {
  private readonly d: number[] = [];
  private readonly v: number[] = [];

  get size(): number {
    return this.d.length;
  }

  push(d: number, v: number): void {
    const D = this.d;
    const V = this.v;
    let i = D.length;
    D.push(d);
    V.push(v);
    while (i) {
      const p = (i - 1) >> 1;
      if (D[p] <= d) break;
      D[i] = D[p];
      V[i] = V[p];
      i = p;
    }
    D[i] = d;
    V[i] = v;
  }

  /** Removes the smallest pair; returns its cell, its distance is in `lastDistance` */
  pop(): number {
    const D = this.d;
    const V = this.v;
    const top = V[0];
    this.lastDistance = D[0];
    const ld = D.pop() as number;
    const lv = V.pop() as number;
    const n = D.length;
    if (n) {
      let i = 0;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= n) break;
        if (c + 1 < n && D[c + 1] < D[c]) c++;
        if (D[c] >= ld) break;
        D[i] = D[c];
        V[i] = V[c];
        i = c;
      }
      D[i] = ld;
      V[i] = lv;
    }
    return top;
  }

  lastDistance = 0;
}

interface IPart {
  x: number[];
  y: number[];
  z: number[];
  distance: number[];
  area: number[];
  floorZ: number;
  drawnArea: number;
  capped: boolean;
}

/** Rules 1 to 5 from one start: the cells taken, in order of walking distance */
const spreadOnce = (
  mesh: INavMesh,
  x: number,
  y: number,
  z: number,
  params: ISpreadParams,
  radius: number,
  exclude: Uint8Array | null,
  search: number,
  above: number
): IPart | null => {
  const { cell, maxWalk, up, down, climb, margin } = params;
  const start = floorUnder(mesh, x, y, z, above, search, exclude);
  if (!start) return null;
  const z0 = start.z;
  const areas = mesh.areas;

  // Rule 2: the areas reachable through the links, near enough and in the height window
  const kept = new Uint8Array(areas.length);
  const keep = [start.area];
  kept[start.area] = 1;
  const queue = [start.area];
  while (queue.length) {
    const a = areas[queue.pop() as number];
    for (let k = 0; k < a.neighbours.length; k++) {
      const b = a.neighbours[k];
      if (kept[b]) continue;
      const B = areas[b];
      const dx = Math.max(B.minX - x, 0, x - B.maxX);
      const dy = Math.max(B.minY - y, 0, y - B.maxY);
      if (Math.hypot(dx, dy) > maxWalk) continue;
      if (B.maxZ < z0 - down || B.minZ > z0 + up) continue;
      kept[b] = 1;
      keep.push(b);
      queue.push(b);
    }
  }

  // Rule 3: those areas cut into cells, within maxWalk of the start in a straight line. The cells are found
  // by their slot in a square window around the burst point, wide enough for every cell within maxWalk
  // and the longest move beyond it; cells stacked on one slot (floors above each other) form a chain in
  // the order they were made
  const ox = Math.floor((x - maxWalk) / cell) - WINDOW_PAD;
  const oy = Math.floor((y - maxWalk) / cell) - WINDOW_PAD;
  const side = Math.ceil((2 * maxWalk) / cell) + 2 * WINDOW_PAD + 1;
  const firstInSlot = new Int32Array(side * side).fill(-1);
  const lastInSlot = new Int32Array(side * side);
  const nextInSlot: number[] = [];
  const cx: number[] = [];
  const cy: number[] = [];
  const cz: number[] = [];
  const ca: number[] = [];
  const cs: number[] = [];
  const maxWalk2 = maxWalk * maxWalk;
  for (let k = 0; k < keep.length; k++) {
    const i = keep[k];
    const a = areas[i];
    // Only the part of the area within maxWalk of the burst point: a huge area costs no more than a small one
    const lastX = Math.min(a.maxX, x + maxWalk);
    const lastY = Math.min(a.maxY, y + maxWalk);
    for (let ix = Math.ceil((Math.max(a.minX, x - maxWalk) - cell / 2) / cell); ix * cell <= lastX; ix++) {
      for (let iy = Math.ceil((Math.max(a.minY, y - maxWalk) - cell / 2) / cell); iy * cell <= lastY; iy++) {
        const px = ix * cell;
        const py = iy * cell;
        if ((px - x) ** 2 + (py - y) ** 2 > maxWalk2 || !inside(a, px, py)) continue;
        const pz = floorHeight(a, px, py);
        if (pz < z0 - down || pz > z0 + up) continue;
        const id = cx.length;
        const s = (ix - ox) * side + (iy - oy);
        cx.push(ix);
        cy.push(iy);
        cz.push(pz);
        ca.push(i);
        cs.push(s);
        nextInSlot.push(-1);
        if (firstInSlot[s] < 0) firstInSlot[s] = id;
        else nextInSlot[lastInSlot[s]] = id;
        lastInSlot[s] = id;
      }
    }
  }

  // Rule 4: walking distance over the cells
  const n = cx.length;
  const dist = new Float64Array(n).fill(Infinity);
  const heap = new Heap();
  for (let id = 0; id < n; id++) {
    if (ca[id] !== start.area) continue;
    const d = Math.hypot(cx[id] * cell - x, cy[id] * cell - y);
    if (d < start.offset + cell * SEED_CELLS) {
      dist[id] = d;
      heap.push(d, id);
    }
  }
  if (!heap.size) {
    // The start area has no cell centre close to the point: its nearest cell, or for a sliver too thin to
    // hold one, the nearest cell at about its height
    let bi = -1;
    let bd = Infinity;
    for (let id = 0; id < n; id++) {
      if (ca[id] !== start.area) continue;
      const d = Math.hypot(cx[id] * cell - x, cy[id] * cell - y);
      if (d < bd) {
        bd = d;
        bi = id;
      }
    }
    if (bi < 0) {
      for (let id = 0; id < n; id++) {
        if (Math.abs(cz[id] - z0) > climb) continue;
        const d = Math.hypot(cx[id] * cell - x, cy[id] * cell - y);
        if (d < bd && d < SLIVER_SEED) {
          bd = d;
          bi = id;
        }
      }
    }
    if (bi >= 0) {
      dist[bi] = bd;
      heap.push(bd, bi);
    }
  }
  // Each move as slot offsets: the target, then for a knight move the two cells it passes between
  const target = new Int32Array(MOVES.length);
  const between1 = new Int32Array(MOVES.length);
  const between2 = new Int32Array(MOVES.length);
  for (let m = 0; m < MOVES.length; m++) {
    const move = MOVES[m];
    target[m] = move[0] * side + move[1];
    if (move.length > 3) {
      between1[m] = move[3] * side + move[4];
      between2[m] = move[5] * side + move[6];
    }
  }
  while (heap.size) {
    const id = heap.pop();
    const d = heap.lastDistance;
    if (d > dist[id]) continue;
    if (d > maxWalk) break;
    const fromArea = areas[ca[id]];
    const from = cs[id];
    for (let m = 0; m < MOVES.length; m++) {
      const move = MOVES[m];
      // A knight move needs both cells it passes between to be floor
      if (move.length > 3 && !(firstInSlot[from + between1[m]] >= 0 && firstInSlot[from + between2[m]] >= 0)) continue;
      for (let j = firstInSlot[from + target[m]]; j >= 0; j = nextInSlot[j]) {
        const linked = ca[j] === ca[id] || fromArea.neighbourSet.has(ca[j]);
        if (!linked && Math.abs(cz[j] - cz[id]) > JOIN_HEIGHT) continue;
        // Up by at most `climb`; down off a ledge only along a link (a drop-down), any height in the window
        if (cz[j] - cz[id] > climb) continue;
        if (cz[id] - cz[j] > climb && (ca[j] === ca[id] || !linked)) continue;
        const nd = d + move[2] * cell;
        if (nd < dist[j]) {
          dist[j] = nd;
          heap.push(nd, j);
        }
      }
    }
  }

  // Rule 5: the nearest cells until their drawn area equals the circle of `radius`, never beyond maxWalk
  const reached: number[] = [];
  for (let id = 0; id < n; id++) if (dist[id] <= maxWalk) reached.push(id);
  reached.sort((p, q) => dist[p] - dist[q]);
  const budget = Math.PI * radius * radius;
  const takenAt = new Uint8Array(side * side);
  const sides = [side, -side, 1, -1];
  const part: IPart = { x: [], y: [], z: [], distance: [], area: [], floorZ: z0, drawnArea: 0, capped: false };
  let drawn = 0;
  for (let k = 0; k < reached.length; k++) {
    if (drawn >= budget) break;
    const id = reached[k];
    const s = cs[id];
    let near = 0;
    for (let e = 0; e < sides.length; e++) if (takenAt[s + sides[e]]) near++;
    if (!takenAt[s]) {
      drawn += cell * cell + margin * cell * (4 - 2 * near);
      takenAt[s] = 1;
    }
    part.x.push(cx[id] * cell);
    part.y.push(cy[id] * cell);
    part.z.push(cz[id]);
    part.distance.push(dist[id]);
    part.area.push(ca[id]);
  }
  part.drawnArea = drawn;
  part.capped = drawn < budget;
  return part;
};

/** The parts as one result, every cell sorted by walking distance */
const toResult = (parts: IPart[], params: ISpreadParams, floorZ: number, drawnArea: number, capped: boolean): IFloorSpread => {
  const all: Array<[number, number]> = [];
  parts.forEach((p, pi) => {
    for (let i = 0; i < p.distance.length; i++) all.push([pi, i]);
  });
  // Stable: equal distances keep the order the spread took them in
  all.sort((a, b) => parts[a[0]].distance[a[1]] - parts[b[0]].distance[b[1]]);
  const count = all.length;
  const result: IFloorSpread = {
    cell: params.cell,
    margin: params.margin,
    count,
    x: new Float32Array(count),
    y: new Float32Array(count),
    z: new Float32Array(count),
    distance: new Float32Array(count),
    area: new Int32Array(count),
    reach: 0,
    floorZ,
    drawnArea,
    capped,
    spilled: parts.length > 1,
  };
  for (let k = 0; k < count; k++) {
    const p = parts[all[k][0]];
    const i = all[k][1];
    result.x[k] = p.x[i];
    result.y[k] = p.y[i];
    result.z[k] = p.z[i];
    result.distance[k] = p.distance[i];
    result.area[k] = p.area[i];
  }
  // The farthest cell's distance as stored, so that cellsWithin(result, result.reach) is every cell
  result.reach = count ? result.distance[count - 1] : 0;
  return result;
};
