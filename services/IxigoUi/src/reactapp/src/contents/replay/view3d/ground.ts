import { IRadar } from "../../../services/radars";
import { INavArea } from "../floor/navMesh";
import { floorIndexAt, IMapFloor } from "../floors/mapFloors";

/** The ground is cut into squares of this side, in game units, or larger ones on a map too wide for MOST_SQUARES of them */
const SQUARE = 8;
const MOST_SQUARES = 640;
/** The mesh stops a player's radius short of the walls: the ground is drawn this much wider, in game units */
const TO_THE_WALLS = 48;
/** Squares no farther apart in height than this are one slope; more is a step or a wall */
const STEP = 24;
/** A wall goes down to the ground beside it, however deep: short of it, what stands there would float over a gap. At the map's edge it is this high */
const EDGE = 60;
/** How light the ground and its walls are, by the side they face: north, east, south, west */
const LIGHTS = { ground: 255, north: 128, east: 107, south: 140, west: 97 };

/** A floor's ground, square by square from the north west: its height, the highest of it, up to the walls; NaN without ground */
export interface IHeights {
  left: number;
  top: number;
  square: number;
  columns: number;
  rows: number;
  heights: Float32Array;
  /**
   * The lowest ground of the floor there, only where the mesh itself has it: a floor can have a storey over another too
   * (Nuke's rafters), of which `heights` has the upper one, and at its edge `heights` is widened over what is no ground
   */
  lowest: Float32Array;
}

/** A floor's ground ready for the graphics card: x, y, z of every corner, how light it is, and its triangles as corners */
export interface ISurface {
  positions: Float32Array;
  lights: Uint8Array;
  triangles: Uint32Array;
}

type RadarPlace = Pick<IRadar, "pos_x" | "pos_y" | "scale" | "width" | "height" | "floors_within">;

/** The index of the floor a point of the mesh belongs to: by its height, but the main one outside the building the floors are of (Lake's house) */
export const floorOfPoint = (radar: RadarPlace, floors: IMapFloor[], x: number, y: number, z: number): number => {
  if (floors.length === 0) return 0;
  if (radar.floors_within) {
    const [west, north, east, south] = radar.floors_within;
    const px = (x - radar.pos_x) / radar.scale;
    const py = (radar.pos_y - y) / radar.scale;
    if (px < west || px > east || py < north || py > south) return Math.max(0, floors.findIndex((f) => f.number === 0));
  }
  return floorIndexAt(floors, z);
};

/** Nothing between two heights this far apart: they are two places, not two storeys of one; in game units */
const APART = 2000;

/**
 * Whether a map has places far over each other that the game's players go between without a way: Pool Day has its pool
 * house twice, 8,192 units apart, and starts players in both. There is no showing that as one map from the side.
 */
export const isInPieces = (areas: Pick<INavArea, "minZ" | "maxZ">[]): boolean => {
  const sorted = [...areas].sort((a, b) => a.minZ - b.minZ);
  let top = sorted[0]?.maxZ ?? 0;
  return sorted.some((area) => {
    const isApart = area.minZ - top > APART;
    top = Math.max(top, area.maxZ);
    return isApart;
  });
};

/** The heights of each floor's ground, from the lowest floor up, by the mesh's areas on the radar's picture; none when there are none */
export const groundHeights = (areas: INavArea[], radar: RadarPlace, floors: IMapFloor[]): IHeights[] => {
  const [minX, maxX] = [radar.pos_x, radar.pos_x + radar.width * radar.scale];
  const [minY, maxY] = [radar.pos_y - radar.height * radar.scale, radar.pos_y];
  const kept = areas.filter((a) => a.maxX > minX && a.minX < maxX && a.maxY > minY && a.minY < maxY);
  if (kept.length === 0) return [];
  const west = Math.max(minX, kept.reduce((v, a) => Math.min(v, a.minX), Infinity) - TO_THE_WALLS);
  const east = Math.min(maxX, kept.reduce((v, a) => Math.max(v, a.maxX), -Infinity) + TO_THE_WALLS);
  const south = Math.max(minY, kept.reduce((v, a) => Math.min(v, a.minY), Infinity) - TO_THE_WALLS);
  const north = Math.min(maxY, kept.reduce((v, a) => Math.max(v, a.maxY), -Infinity) + TO_THE_WALLS);
  const square = Math.max(SQUARE, Math.max(east - west, north - south) / MOST_SQUARES);
  const columns = Math.ceil((east - west) / square);
  const rows = Math.ceil((north - south) / square);
  const none = () => new Float32Array(columns * rows).fill(NaN);
  const grids = (floors.length ? floors : [null]).map((): IHeights => ({ left: west, top: north, square, columns, rows, heights: none(), lowest: none() }));
  for (const area of kept) {
    const middle = [(area.minX + area.maxX) / 2, (area.minY + area.maxY) / 2];
    fillArea(area, grids[floorOfPoint(radar, floors, middle[0], middle[1], (area.minZ + area.maxZ) / 2 + 1)]);
  }
  const reach = Math.max(1, Math.round(TO_THE_WALLS / square));
  for (const grid of grids) toTheWalls(grid.heights, columns, rows, reach);
  return grids;
};

/** A picture this bright at a place (its brightest channel, of 255) shows something there; the page's background is 18 */
const SHOWN = 30;

/**
 * Takes away the ground the map's picture does not show: some meshes go on far beyond it (Mutiny's and Museum's by more
 * than a third), which would lie around the map as black slabs. `pixels`: the grid's part of the picture, RGBA, a pixel
 * a square.
 */
export const onPicture = ({ columns, rows, square, heights }: IHeights, pixels: ArrayLike<number>) => {
  const far = Math.max(1, Math.round(TO_THE_WALLS / square));
  // How many squares away the nearest one shown is, along the lines and the columns
  const away = new Uint16Array(columns * rows);
  for (let i = 0; i < away.length; i++) away[i] = Math.max(pixels[i * 4], pixels[i * 4 + 1], pixels[i * 4 + 2]) * (pixels[i * 4 + 3] / 255) >= SHOWN ? 0 : far + 1;
  for (let i = 0; i < away.length; i++) {
    if (i % columns > 0) away[i] = Math.min(away[i], away[i - 1] + 1);
    if (i >= columns) away[i] = Math.min(away[i], away[i - columns] + 1);
  }
  for (let i = away.length - 1; i >= 0; i--) {
    if (i % columns < columns - 1) away[i] = Math.min(away[i], away[i + 1] + 1);
    if (i < away.length - columns) away[i] = Math.min(away[i], away[i + columns] + 1);
    if (away[i] > far) heights[i] = NaN;
  }
};

/** Writes the height of an area (a convex polygon) into the squares whose middle it holds, or nearly */
const fillArea = ({ xs, ys, zs, minX, maxX, minY, maxY }: INavArea, { left: west, top: north, square, columns, rows, heights, lowest }: IHeights) => {
  for (let t = 1; t < xs.length - 1; t++) {
    const [ax, ay, bx, by, cx, cy] = [xs[0], ys[0], xs[t], ys[t], xs[t + 1], ys[t + 1]];
    const area = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
    if (area === 0) continue;
    // Half a square beyond each side, so that a narrow area is not lost between two squares' middles
    const slack = (dx: number, dy: number) => (-0.5 * square * Math.hypot(dx, dy)) / Math.abs(area);
    const [sa, sb, sc] = [slack(bx - cx, by - cy), slack(cx - ax, cy - ay), slack(ax - bx, ay - by)];
    const first = Math.max(0, Math.floor((Math.min(ax, bx, cx) - west) / square - 0.5));
    const last = Math.min(columns - 1, Math.ceil((Math.max(ax, bx, cx) - west) / square));
    const from = Math.max(0, Math.floor((north - Math.max(ay, by, cy)) / square - 0.5));
    const to = Math.min(rows - 1, Math.ceil((north - Math.min(ay, by, cy)) / square));
    for (let row = from; row <= to; row++) {
      const y = north - (row + 0.5) * square;
      if (y < minY - square || y > maxY + square) continue;
      for (let column = first; column <= last; column++) {
        const x = west + (column + 0.5) * square;
        if (x < minX - square || x > maxX + square) continue;
        const a = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / area;
        const b = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / area;
        const c = 1 - a - b;
        if (a < sa || b < sb || c < sc) continue;
        const z = Math.min(Math.max(a * zs[0] + b * zs[t] + c * zs[t + 1], Math.min(zs[0], zs[t], zs[t + 1])), Math.max(zs[0], zs[t], zs[t + 1]));
        const i = row * columns + column;
        if (!(heights[i] >= z)) heights[i] = z;
        if (!(lowest[i] <= z)) lowest[i] = z;
      }
    }
  }
};

/** Gives the squares around the ground the height beside them, `reach` squares far */
const toTheWalls = (heights: Float32Array, columns: number, rows: number, reach: number) => {
  let edge: number[] = [];
  for (let i = 0; i < heights.length; i++) if (!Number.isNaN(heights[i])) edge.push(i);
  for (let step = 0; step < reach; step++) {
    const next: number[] = [];
    for (const i of edge) {
      const column = i % columns;
      const near = (j: number) => {
        if (!Number.isNaN(heights[j])) return;
        heights[j] = heights[i];
        next.push(j);
      };
      if (column > 0) near(i - 1);
      if (column < columns - 1) near(i + 1);
      if (i >= columns) near(i - columns);
      if (i < columns * (rows - 1)) near(i + columns);
    }
    edge = next;
  }
};

/** The height of a square's corner: the mean of the squares around it that are one slope with it */
export const cornerHeight = ({ columns, rows, heights }: IHeights, column: number, row: number, h: number): number => {
  let sum = 0;
  let count = 0;
  for (let r = Math.max(0, row - 1); r <= Math.min(rows - 1, row); r++) {
    for (let c = Math.max(0, column - 1); c <= Math.min(columns - 1, column); c++) {
      const n = heights[r * columns + c];
      if (Math.abs(n - h) <= STEP) {
        sum += n;
        count++;
      }
    }
  }
  return count ? sum / count : h;
};

/** The ground's surface: every square with its corners joined to its neighbours' on a slope, and a wall down wherever it ends or drops */
export const surfaceOf = (grid: IHeights): ISurface => {
  const { left, top, square, columns, rows, heights } = grid;
  // With a square without ground all around, so that nothing has to ask whether it is on the map: this goes over every square
  const wide = columns + 2;
  const padded = new Float32Array(wide * (rows + 2)).fill(NaN);
  for (let row = 0; row < rows; row++) padded.set(heights.subarray(row * columns, (row + 1) * columns), (row + 1) * wide + 1);
  const isBelow = (beside: number, h: number) => !(beside >= h - STEP);
  let squares = 0;
  let walls = 0;
  for (let i = wide; i < padded.length - wide; i++) {
    const h = padded[i];
    if (Number.isNaN(h)) continue;
    squares++;
    walls += +isBelow(padded[i - wide], h) + +isBelow(padded[i + 1], h) + +isBelow(padded[i + wide], h) + +isBelow(padded[i - 1], h);
  }
  const positions = new Float32Array((squares + walls) * 12);
  const lights = new Uint8Array((squares + walls) * 4);
  const triangles = new Uint32Array((squares + walls) * 6);
  let corners = 0;
  let used = 0;
  const corner = (x: number, y: number, z: number, light: number) => {
    const at = corners * 3;
    positions[at] = x;
    positions[at + 1] = y;
    positions[at + 2] = z;
    lights[corners] = light;
    return corners++;
  };
  const quad = (a: number, b: number, c: number, d: number) => {
    triangles[used] = triangles[used + 3] = a;
    triangles[used + 1] = b;
    triangles[used + 2] = triangles[used + 4] = c;
    triangles[used + 5] = d;
    used += 6;
  };
  // Corners shared by the squares around them: up to four at one place, at different heights
  const shared = new Int32Array((columns + 1) * (rows + 1) * 4).fill(-1);
  /** The corner at the north west of the padded square i */
  const groundCorner = (i: number, column: number, row: number, h: number) => {
    let sum = 0;
    let count = 0;
    for (let k = 0; k < 4; k++) {
      const n = padded[i - (k & 1) - (k >> 1) * wide];
      if (n - h <= STEP && h - n <= STEP) {
        sum += n;
        count++;
      }
    }
    const z = Math.fround(count ? sum / count : h);
    const place = (row * (columns + 1) + column) * 4;
    for (let k = place; k < place + 4; k++) {
      const known = shared[k];
      if (known === -1) return (shared[k] = corner(left + column * square, top - row * square, z, LIGHTS.ground));
      if (positions[known * 3 + 2] === z) return known;
    }
    return corner(left + column * square, top - row * square, z, LIGHTS.ground);
  };
  const wall = (a: number, b: number, h: number, beside: number, light: number) => {
    if (!isBelow(beside, h)) return;
    const low = Number.isNaN(beside) ? h - EDGE : beside;
    const first = corner(positions[a * 3], positions[a * 3 + 1], positions[a * 3 + 2], light);
    corner(positions[b * 3], positions[b * 3 + 1], positions[b * 3 + 2], light);
    corner(positions[b * 3], positions[b * 3 + 1], low, light);
    corner(positions[a * 3], positions[a * 3 + 1], low, light);
    quad(first, first + 1, first + 2, first + 3);
  };
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const i = (row + 1) * wide + column + 1;
      const h = padded[i];
      if (Number.isNaN(h)) continue;
      const a = groundCorner(i, column, row, h);
      const b = groundCorner(i + 1, column + 1, row, h);
      const c = groundCorner(i + 1 + wide, column + 1, row + 1, h);
      const d = groundCorner(i + wide, column, row + 1, h);
      quad(a, b, c, d);
      wall(a, b, h, padded[i - wide], LIGHTS.north);
      wall(b, c, h, padded[i + 1], LIGHTS.east);
      wall(c, d, h, padded[i + wide], LIGHTS.south);
      wall(d, a, h, padded[i - 1], LIGHTS.west);
    }
  }
  return { positions: positions.slice(0, corners * 3), lights: lights.slice(0, corners), triangles };
};

const valueAt = ({ left, top, square, columns, rows }: IHeights, values: Float32Array, x: number, y: number): number => {
  const column = Math.floor((x - left) / square);
  const row = Math.floor((top - y) / square);
  return column < 0 || row < 0 || column >= columns || row >= rows ? NaN : values[row * columns + column];
};

/** The height of a floor's ground at a point, the highest of it; NaN without ground */
export const heightAt = (grid: IHeights, x: number, y: number): number => valueAt(grid, grid.heights, x, y);
/** The lowest of it, only where the mesh itself has ground */
export const lowestAt = (grid: IHeights, x: number, y: number): number => valueAt(grid, grid.lowest, x, y);
