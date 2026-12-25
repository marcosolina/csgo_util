import { IWorld, Vector } from "./camera";
import { heightAt, IHeights } from "./ground";

/** The ground is boxed in blocks of so many squares a side: the map's outline is no farther out than one of them */
const BLOCK = 8;
/** The outline is looked for in so many directions around, and from straight below to straight above every so many degrees */
const AROUND = 60;
const TILT_STEP = 9;

const radians = (degrees: number) => (degrees * Math.PI) / 180;

/** Evenly over all the directions there are: whichever way a map is held, an edge of the canvas is near one of them */
const DIRECTIONS: Vector[] = [[0, 0, -1], [0, 0, 1]];
for (let tilt = TILT_STEP - 90; tilt < 90; tilt += TILT_STEP) {
  for (let i = 0; i < AROUND; i++) {
    const turn = radians((i * 360) / AROUND);
    const flat = Math.cos(radians(tilt));
    DIRECTIONS.push([Math.cos(turn) * flat, Math.sin(turn) * flat, Math.sin(radians(tilt))]);
  }
}

/** West, east, south, north, low and high of the ground in every block that has some, one after the other */
const blocksOf = ({ left, top, square, columns, rows, heights }: IHeights, feet: Float32Array, lift: number): number[] => {
  const blocks: number[] = [];
  // Over every square of the map, as the 3D view is first shown: nothing is made for each
  for (let row = 0; row < rows; row += BLOCK) {
    const toRow = Math.min(rows, row + BLOCK);
    for (let column = 0; column < columns; column += BLOCK) {
      const toColumn = Math.min(columns, column + BLOCK);
      let first = columns;
      let last = -1;
      let from = rows;
      let to = -1;
      let low = Infinity;
      let high = -Infinity;
      for (let r = row; r < toRow; r++) {
        for (let c = column; c < toColumn; c++) {
          const h = heights[r * columns + c];
          if (Number.isNaN(h)) continue;
          if (c < first) first = c;
          if (c > last) last = c;
          if (r < from) from = r;
          to = r;
          if (feet[r * columns + c] < low) low = feet[r * columns + c];
          if (h > high) high = h;
        }
      }
      if (last >= 0) blocks.push(left + first * square, left + (last + 1) * square, top - (to + 1) * square, top - from * square, low + lift, high + lift);
    }
  }
  return blocks;
};

/** Where the block begins whose corner (its sides i, j and k) is the farthest in a direction */
const farthestOf = (blocks: Float64Array, dx: number, dy: number, dz: number, i: number, j: number, k: number): number => {
  let farthest = -1;
  let most = -Infinity;
  for (let at = 0; at < blocks.length; at += 6) {
    const along = blocks[at + i] * dx + blocks[at + j] * dy + blocks[at + k] * dz;
    if (along > most) {
      most = along;
      farthest = at;
    }
  }
  return farthest;
};

/** The middle one of a floor's heights: every so many squares are enough to tell */
const SAMPLED = 37;
const usualHeight = ({ heights }: IHeights): number => {
  const some: number[] = [];
  for (let i = 0; i < heights.length; i += SAMPLED) if (!Number.isNaN(heights[i])) some.push(heights[i]);
  return Float32Array.from(some).sort()[some.length >> 1] ?? 0;
};

/** A map on its way from its floors together to its floors apart, both as worldOf makes them, `share` from 0 to 1 */
export const worldBetween = (together: IWorld, apart: IWorld, share: number): IWorld => ({
  ...together,
  // Always as far away: the picture is only enlarged, never seen from elsewhere
  reach: apart.reach,
  towards: { points: apart.points, share },
  floors: share > 0.5 ? apart.floors : together.floors,
});

/**
 * The map as the camera needs it: `feet` is how low each floor goes (feetOf), `lifts` how far each is moved, `main` the
 * one that stays. Its points are the farthest ones of the ground in every direction, for the camera to look at a few hundred of them at every frame.
 */
export const worldOf = (grids: IHeights[], feet: Float32Array[], lifts: number[], main: number): IWorld => {
  const blocks = Float64Array.from(grids.flatMap((grid, floor) => blocksOf(grid, feet[floor], lifts[floor])));
  let [west, east, south, north] = [Infinity, -Infinity, Infinity, -Infinity];
  for (let at = 0; at < blocks.length; at += 6) {
    west = Math.min(west, blocks[at]);
    east = Math.max(east, blocks[at + 1]);
    south = Math.min(south, blocks[at + 2]);
    north = Math.max(north, blocks[at + 3]);
  }
  const outline = new Map<number, Vector>();
  for (const [dx, dy, dz] of DIRECTIONS) {
    const [i, j, k] = [dx > 0 ? 1 : 0, dy > 0 ? 3 : 2, dz > 0 ? 5 : 4];
    const farthest = farthestOf(blocks, dx, dy, dz, i, j, k);
    if (farthest >= 0) outline.set(farthest * 8 + i * 4 + (j - 2) * 2 + (k - 4), [blocks[farthest + i], blocks[farthest + j], blocks[farthest + k]]);
  }
  const points = Array.from(outline.values());
  const [x, y, z] = [(west + east) / 2, (south + north) / 2, usualHeight(grids[main])];
  return {
    x,
    y,
    z,
    halfWidth: (east - west) / 2,
    halfHeight: (north - south) / 2,
    reach: points.reduce((most, point) => Math.max(most, Math.hypot(point[0] - x, point[1] - y, point[2] - z)), 0),
    points: Float32Array.from(points.flat()),
    floors: grids
      .map((grid, floor) => ({ z: usualHeight(grid) + lifts[floor], hasGround: (px: number, py: number) => !Number.isNaN(heightAt(grid, px, py)) }))
      .sort((a, b) => b.z - a.z),
  };
};
