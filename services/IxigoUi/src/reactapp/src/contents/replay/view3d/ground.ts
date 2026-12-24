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
/** The map's edge goes down to where nothing lower is seen under it, and this much more, in game units */
const EDGE = 60;
/** How much the eye goes down for each unit it goes on, with the map held as level as it can be (camera.ts, TILTS) and seen in the middle of the canvas */
const SIGHT = 0.2;
/** Corners of two squares no farther apart than this are one, in game units */
const ALIKE = 0.5;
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
  /** From `edge` on they are the sides of the map's edge, which are plain: the picture is black there on many maps */
  triangles: Uint32Array;
  edge: number;
}

type RadarPlace = Pick<IRadar, "pos_x" | "pos_y" | "scale" | "width" | "height" | "floors_within">;

/**
 * Whether a point is outside the building the map's floors are of (Lake's house, the bank), where there is one ground, the
 * main floor's; by more than `beyond`, in game units
 */
export const isOutside = (radar: RadarPlace, x: number, y: number, beyond = 0): boolean => {
  if (!radar.floors_within) return false;
  const [west, north, east, south] = radar.floors_within;
  const px = (x - radar.pos_x) / radar.scale;
  const py = (radar.pos_y - y) / radar.scale;
  const away = beyond / radar.scale;
  return px < west - away || px > east + away || py < north - away || py > south + away;
};

/** The index of the floor a point of the mesh belongs to: by its height, but the main one outside the building the floors are of */
export const floorOfPoint = (radar: RadarPlace, floors: IMapFloor[], x: number, y: number, z: number): number => {
  if (floors.length === 0) return 0;
  return isOutside(radar, x, y) ? Math.max(0, floors.findIndex((f) => f.number === 0)) : floorIndexAt(floors, z);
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
  const extentOf = (some: INavArea[]) => ({
    west: Math.max(minX, some.reduce((v, a) => Math.min(v, a.minX), Infinity) - TO_THE_WALLS),
    east: Math.min(maxX, some.reduce((v, a) => Math.max(v, a.maxX), -Infinity) + TO_THE_WALLS),
    south: Math.max(minY, some.reduce((v, a) => Math.min(v, a.minY), Infinity) - TO_THE_WALLS),
    north: Math.min(maxY, some.reduce((v, a) => Math.max(v, a.maxY), -Infinity) + TO_THE_WALLS),
  });
  const whole = extentOf(kept);
  const square = Math.max(SQUARE, Math.max(whole.east - whole.west, whole.north - whole.south) / MOST_SQUARES);
  const reach = Math.max(1, Math.round(TO_THE_WALLS / square));
  const areasOf = (floors.length ? floors : [null]).map((): INavArea[] => []);
  for (const area of kept) areasOf[floorOfPoint(radar, floors, (area.minX + area.maxX) / 2, (area.minY + area.maxY) / 2, (area.minZ + area.maxZ) / 2 + 1)].push(area);
  return areasOf.map((own): IHeights => {
    // As much of the whole map's squares as this floor needs: Lake's upstairs is one house
    const { west, east, south, north } = own.length ? extentOf(own) : { ...whole, east: whole.west + square, south: whole.north - square };
    const [first, from] = [Math.floor((west - whole.west) / square), Math.floor((whole.north - north) / square)];
    const columns = Math.ceil((east - whole.west) / square) - first;
    const rows = Math.ceil((whole.north - south) / square) - from;
    const none = () => new Float32Array(columns * rows).fill(NaN);
    const grid = { left: whole.west + first * square, top: whole.north - from * square, square, columns, rows, heights: none(), lowest: none() };
    for (const area of own) fillArea(area, grid);
    toTheWalls(grid.heights, columns, rows, reach);
    return grid;
  });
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

/**
 * How low what is drawn at every square goes: the ground itself, and at the map's edge, where there is nothing beside it,
 * its side. That goes down until no lower ground is seen under it from outside, however the map is held: what is farther
 * in can be lower, by as much as the eye goes down on its way there.
 */
export const feetOf = ({ square, columns, rows, heights }: IHeights): Float32Array => {
  // With a square of nothing all around: no neighbour has to be asked for
  const wide = columns + 2;
  const low = new Float32Array(wide * (rows + 2)).fill(Infinity);
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const h = heights[row * columns + column];
      if (!Number.isNaN(h)) low[(row + 1) * wide + column + 1] = h;
    }
  }
  const beside = SIGHT * square;
  const across = beside * Math.SQRT2;
  // The lowest of every square's own and its neighbours', a little higher for each step away: once from the north west down, once back
  for (const way of [1, -1]) {
    for (let r = 1; r <= rows; r++) {
      const row = way === 1 ? r : rows + 1 - r;
      for (let c = 1; c <= columns; c++) {
        const i = row * wide + (way === 1 ? c : columns + 1 - c);
        const before = i - way * wide;
        const straight = Math.min(low[i - way], low[before]) + beside;
        const slanting = Math.min(low[before - 1], low[before + 1]) + across;
        if (straight < low[i]) low[i] = straight;
        if (slanting < low[i]) low[i] = slanting;
      }
    }
  }
  const isNone = (row: number, column: number) => row < 0 || column < 0 || row >= rows || column >= columns || Number.isNaN(heights[row * columns + column]);
  const feet = Float32Array.from(heights);
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      if (isNone(row, column)) continue;
      const isEdge = isNone(row - 1, column) || isNone(row + 1, column) || isNone(row, column - 1) || isNone(row, column + 1);
      if (isEdge) feet[row * columns + column] = low[(row + 1) * wide + column + 1] - EDGE;
    }
  }
  return feet;
};

/**
 * The ground's surface: every square with its corners joined to its neighbours' on a slope, and a wall down wherever it
 * ends (as far as `feet`, feetOf) or drops, or where two neighbours have the corners they share at two heights: one of
 * them is on a slope with a square the other is not
 */
export const surfaceOf = (grid: IHeights, feet = feetOf(grid)): ISurface => {
  const { left, top, square, columns, rows, heights } = grid;
  // With a square without ground all around, so that nothing has to ask whether it is on the map: this goes over every square
  const wide = columns + 2;
  const padded = new Float32Array(wide * (rows + 2)).fill(NaN);
  for (let row = 0; row < rows; row++) padded.set(heights.subarray(row * columns, (row + 1) * columns), (row + 1) * wide + 1);
  /** The height of the corner at the north west of the padded square i, for a square around it this high (cornerHeight) */
  const cornerAt = (i: number, h: number) => {
    let sum = 0;
    let count = 0;
    for (let k = 0; k < 4; k++) {
      const n = padded[i - (k & 1) - (k >> 1) * wide];
      if (n - h <= STEP && h - n <= STEP) {
        sum += n;
        count++;
      }
    }
    return Math.fround(sum / count);
  };
  /** Whether the ground of a square ends or drops on a side, across which it is lower: `a` and `b` are its corners there, `beside` the height across it */
  const hasWall = (a: number, b: number, h: number, beside: number) =>
    !(beside >= h - STEP) || (cornerAt(a, h) - cornerAt(a, beside) > ALIKE || cornerAt(b, h) - cornerAt(b, beside) > ALIKE);
  let squares = 0;
  let walls = 0;
  let sides = 0;
  // The sides of every square with a wall: a bit for the north, the east, the south and the west
  const walled = new Uint8Array(padded.length);
  // What is across each side of the square i, and the padded squares its corners there are at the north west of
  const acrossOf = [-wide, 1, wide, -1];
  const [fromOf, toOf] = [[0, 1, 1 + wide, wide], [1, 1 + wide, wide, 0]];
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const i = (row + 1) * wide + column + 1;
      const h = padded[i];
      if (Number.isNaN(h)) continue;
      squares++;
      for (let side = 0; side < 4; side++) {
        const beside = padded[i + acrossOf[side]];
        if (beside >= h || !hasWall(i + fromOf[side], i + toOf[side], h, beside)) continue;
        walled[i] |= 1 << side;
        walls++;
        if (Number.isNaN(beside)) sides++;
      }
    }
  }
  const positions = new Float32Array((squares + walls) * 12);
  const lights = new Uint8Array((squares + walls) * 4);
  const triangles = new Uint32Array((squares + walls) * 6);
  const edge = (squares + walls - sides) * 6;
  let corners = 0;
  let used = 0;
  let usedOfEdge = edge;
  const corner = (x: number, y: number, z: number, light: number) => {
    const at = corners * 3;
    positions[at] = x;
    positions[at + 1] = y;
    positions[at + 2] = z;
    lights[corners] = light;
    return corners++;
  };
  const quad = (at: number, a: number, b: number, c: number, d: number) => {
    triangles[at] = triangles[at + 3] = a;
    triangles[at + 1] = b;
    triangles[at + 2] = triangles[at + 4] = c;
    triangles[at + 5] = d;
  };
  // Corners shared by the squares around them: up to four at one place, at different heights
  const shared = new Int32Array((columns + 1) * (rows + 1) * 4).fill(-1);
  /** The corner at the north west of the padded square i */
  const groundCorner = (i: number, column: number, row: number, h: number) => {
    const z = cornerAt(i, h);
    const place = (row * (columns + 1) + column) * 4;
    for (let k = place; k < place + 4; k++) {
      const known = shared[k];
      if (known === -1) return (shared[k] = corner(left + column * square, top - row * square, z, LIGHTS.ground));
      if (positions[known * 3 + 2] === z) return known;
    }
    return corner(left + column * square, top - row * square, z, LIGHTS.ground);
  };
  /** A wall under the corners `from` and `to` of a square, which are at the north west of the padded squares a and b */
  const wall = (from: number, to: number, a: number, b: number, h: number, beside: number, light: number, foot: number) => {
    const isEdge = Number.isNaN(beside);
    const isDrop = isEdge || beside < h - STEP;
    // Down to the ground beside it as it is drawn, and never short of it
    const lowFrom = isEdge ? foot : isDrop ? Math.min(beside, cornerAt(a, beside)) : cornerAt(a, beside);
    const lowTo = isEdge ? foot : isDrop ? Math.min(beside, cornerAt(b, beside)) : cornerAt(b, beside);
    // Between two squares of nearly one height it is part of the ground, and as light
    const shade = isDrop ? light : LIGHTS.ground;
    const first = corner(positions[from * 3], positions[from * 3 + 1], positions[from * 3 + 2], shade);
    corner(positions[to * 3], positions[to * 3 + 1], positions[to * 3 + 2], shade);
    corner(positions[to * 3], positions[to * 3 + 1], lowTo, shade);
    corner(positions[from * 3], positions[from * 3 + 1], lowFrom, shade);
    quad(isEdge ? usedOfEdge : used, first, first + 1, first + 2, first + 3);
    if (isEdge) usedOfEdge += 6;
    else used += 6;
  };
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const i = (row + 1) * wide + column + 1;
      const h = padded[i];
      if (Number.isNaN(h)) continue;
      const foot = feet[row * columns + column];
      const a = groundCorner(i, column, row, h);
      const b = groundCorner(i + 1, column + 1, row, h);
      const c = groundCorner(i + 1 + wide, column + 1, row + 1, h);
      const d = groundCorner(i + wide, column, row + 1, h);
      quad(used, a, b, c, d);
      used += 6;
      if (walled[i] & 1) wall(a, b, i, i + 1, h, padded[i - wide], LIGHTS.north, foot);
      if (walled[i] & 2) wall(b, c, i + 1, i + 1 + wide, h, padded[i + 1], LIGHTS.east, foot);
      if (walled[i] & 4) wall(c, d, i + 1 + wide, i + wide, h, padded[i + wide], LIGHTS.south, foot);
      if (walled[i] & 8) wall(d, a, i + wide, i, h, padded[i - 1], LIGHTS.west, foot);
    }
  }
  return { positions: positions.slice(0, corners * 3), lights: lights.slice(0, corners), triangles, edge };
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
