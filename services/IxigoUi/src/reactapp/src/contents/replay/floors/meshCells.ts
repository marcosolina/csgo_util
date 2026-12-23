import { IRadar } from "../../../services/radars";
import { INavArea } from "../floor/navMesh";
import { cellGrid, FLOOR_CELL_PIXELS, ICellGrid } from "./floorPicture";
import { floorIndexAt, IMapFloor } from "./mapFloors";

/** The mesh stops a player's radius short of the walls: its floor is taken this much wider, in game units */
const TO_THE_WALLS = 48;
/** Two floors this far apart in height, in game units, are one storey over another: a room has at least this under its ceiling */
const STOREY = 90;

/** Where the navigation mesh has ground of a floor, square by square, and between which heights (NaN without) */
export interface IFloorGround extends ICellGrid {
  lowest: Float32Array;
  highest: Float32Array;
}

type RadarPlace = Pick<IRadar, "pos_x" | "pos_y" | "scale" | "width" | "height" | "floors_within">;

/** The ground of each floor: the squares of the radar's picture where the navigation mesh has floor at its heights, and those up to the walls */
export const meshCells = (areas: INavArea[], radar: RadarPlace, floors: IMapFloor[]): IFloorGround[] => {
  const unitsPerCell = radar.scale * FLOOR_CELL_PIXELS;
  const grounds = floors.map(() => {
    const grid = cellGrid(radar.width, radar.height);
    return { ...grid, lowest: new Float32Array(grid.cells.length).fill(Infinity), highest: new Float32Array(grid.cells.length).fill(-Infinity) };
  });
  // With floors of one building only, the rest of the mesh has nothing to tell
  const [west, north, east, south] = radar.floors_within ?? [-Infinity, -Infinity, Infinity, Infinity];
  for (const area of areas) {
    if ((area.maxX - radar.pos_x) / radar.scale < west || (area.minX - radar.pos_x) / radar.scale > east) continue;
    if ((radar.pos_y - area.minY) / radar.scale < north || (radar.pos_y - area.maxY) / radar.scale > south) continue;
    const { columns, rows, lowest, highest } = grounds[floorIndexAt(floors, (area.minZ + area.maxZ) / 2)];
    const left = Math.max(0, Math.floor((area.minX - radar.pos_x) / unitsPerCell));
    const right = Math.min(columns - 1, Math.floor((area.maxX - radar.pos_x) / unitsPerCell));
    const top = Math.max(0, Math.floor((radar.pos_y - area.maxY) / unitsPerCell));
    const bottom = Math.min(rows - 1, Math.floor((radar.pos_y - area.minY) / unitsPerCell));
    for (let row = top; row <= bottom; row++) {
      const y = radar.pos_y - (row + 0.5) * unitsPerCell;
      for (let column = left; column <= right; column++) {
        const cell = row * columns + column;
        if (lowest[cell] <= area.minZ && highest[cell] >= area.maxZ) continue;
        // An area narrower than a square may hold no square's middle: just under half a square more on every side
        if (!isNear(area, radar.pos_x + (column + 0.5) * unitsPerCell, y, unitsPerCell * 0.49)) continue;
        lowest[cell] = Math.min(lowest[cell], area.minZ);
        highest[cell] = Math.max(highest[cell], area.maxZ);
      }
    }
  }
  for (const ground of grounds) toTheWalls(ground, Math.round(TO_THE_WALLS / unitsPerCell));
  return grounds;
};

/**
 * Gives the squares without ground, up to `reach` away along the lines and then the columns, the heights of the ground
 * beside them, and marks a floor's squares. A square with ground of its own keeps its own heights: with those of the
 * stairs beside it, a room of Militia passed for the same ground as the one under it.
 */
const toTheWalls = ({ columns, rows, cells, lowest, highest }: IFloorGround, reach: number) => {
  for (let cell = 0; cell < cells.length; cell++) if (lowest[cell] !== Infinity) cells[cell] = 1;
  const own = cells.slice();
  const widen = (step: number, at: (cell: number) => number, length: number) => {
    const [low, high] = [lowest.slice(), highest.slice()];
    for (let cell = 0; cell < cells.length; cell++) {
      if (low[cell] === Infinity) continue;
      const place = at(cell);
      const last = Math.min(reach, length - 1 - place);
      for (let k = -Math.min(reach, place); k <= last; k++) {
        const near = cell + k * step;
        if (own[near] === 1) continue;
        if (low[cell] < lowest[near]) lowest[near] = low[cell];
        if (high[cell] > highest[near]) highest[near] = high[cell];
      }
    }
  };
  widen(1, (cell) => cell % columns, columns);
  widen(columns, (cell) => Math.floor(cell / columns), rows);
  for (let cell = 0; cell < cells.length; cell++) {
    if (lowest[cell] === Infinity) lowest[cell] = highest[cell] = NaN;
    else cells[cell] = 1;
  }
};

/**
 * Where a player of one floor counts as on another one: where the two are drawn alike (`alike`, floorPicture.ts)
 * because they are the same ground, not two rooms of one colour over each other. Palais's floors are painted in
 * the same greens: by the colours alone, two players in three of its top floor passed for being on the lowest.
 * On a map whose floors are of one building (`within`, its walls in pixels), all the rest is one ground, whatever
 * its heights.
 */
export const sameGround = (alike: Uint8Array[][], grounds: IFloorGround[] | null, columns = 0, within?: number[]): Uint8Array[][] => {
  const same = alike.map((row) => row.slice());
  // The floors go from the lowest up: b is over a
  for (let a = 0; a < alike.length; a++) {
    for (let b = a + 1; b < alike.length; b++) {
      const cells = alike[a][b].slice();
      if (grounds) {
        const [under, over] = [grounds[a].highest, grounds[b].lowest];
        // NaN, where one of the two has no ground, is never a storey apart
        for (let cell = 0; cell < cells.length; cell++) if (over[cell] - under[cell] >= STOREY) cells[cell] = 0;
      }
      if (within) markOutside(cells, columns, within);
      same[a][b] = same[b][a] = cells;
    }
  }
  return same;
};

/** Marks the squares wholly outside the walls, in pixels of the picture */
const markOutside = (cells: Uint8Array, columns: number, within: number[]) => {
  const [left, top, right, bottom] = within.map((pixels) => pixels / FLOOR_CELL_PIXELS);
  for (let cell = 0; cell < cells.length; cell++) {
    const column = cell % columns;
    const line = Math.floor(cell / columns);
    if (column + 1 <= left || column >= right || line + 1 <= top || line >= bottom) cells[cell] = 1;
  }
};

/** Whether a point is inside an area (a convex polygon), or no farther than `margin` outside each of its sides */
const isNear = ({ xs, ys }: INavArea, x: number, y: number, margin: number): boolean => {
  let inside = true;
  let outside = true;
  for (let i = 0; i < xs.length && (inside || outside); i++) {
    const j = i + 1 === xs.length ? 0 : i + 1;
    const dx = xs[j] - xs[i];
    const dy = ys[j] - ys[i];
    const side = dx * (y - ys[i]) - dy * (x - xs[i]);
    const slack = margin * Math.hypot(dx, dy);
    // The corners go round one way or the other: all to the left of the sides, or all to the right
    if (side < -slack) inside = false;
    if (side > slack) outside = false;
  }
  return inside || outside;
};
