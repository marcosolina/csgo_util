import { IRealMaterial } from "../../../../services/real-maps";

/** The runs of a material's list of triangles to draw: where each begins, in bytes, and how many numbers it has */
export interface IRuns {
  starts: Int32Array;
  counts: Int32Array;
  length: number;
}

/** The six sides of what a camera sees, each a x + b y + c z + d >= 0 within, from its matrix (by columns) */
export const sidesOf = (m: ArrayLike<number>): number[][] =>
  [0, 1, 2].flatMap((row) => [1, -1].map((sign) => [0, 1, 2, 3].map((column) => m[column * 4 + 3] + sign * m[column * 4 + row])));

/** Whether any of a box can be in sight; `lift` as much higher as it is drawn */
export const isInSight = (sides: number[][], [, x0, y0, z0, x1, y1, z1]: number[], lift = 0): boolean =>
  sides.every(([a, b, c, d]) => a * (a > 0 ? x1 : x0) + b * (b > 0 ? y1 : y0) + c * ((c > 0 ? z1 : z0) + lift) + d >= 0);

/** From where a map is seen: the sides of what is in sight, the eye, and how far away what is seen from afar begins */
export interface ISight {
  sides: number[][];
  eye: number[];
  far: number;
  /** Only what is in this box, when only a part of the map is drawn: least x, y, z, then most */
  within?: number[];
}

/** How far the surfaces seen from afar are off, in game units: no more than a pixel */
const OFF = 1.8;

/** `width` of the picture in pixels */
export const sightOf = (matrix: ArrayLike<number>, eye: number[], width: number): ISight => ({
  sides: sidesOf(matrix),
  eye,
  far: (Math.hypot(matrix[0], matrix[4], matrix[8]) * width * OFF) / 2,
});

/** The squares of a material that are in sight, near or as from afar, those beside each other in the list as one run */
export const runsOf = ({ first, count, far, squares }: Pick<IRealMaterial, "first" | "count" | "far" | "squares">, sight: ISight, into: IRuns, lift = 0): IRuns => {
  let near = first;
  let away = first + count;
  let end = -1;
  into.length = 0;
  squares.forEach((square) => {
    const afar = far === undefined ? 0 : square[7];
    if (isInSight(sight.sides, square, lift) && (!sight.within || touches(square, sight.within))) {
      const isAway = far !== undefined && distanceTo(square, sight.eye, lift) > sight.far;
      const at = isAway ? away : near;
      const length = isAway ? afar : square[0];
      if (length > 0) {
        if (end === at) into.counts[into.length - 1] += length;
        else {
          into.starts[into.length] = at * Uint32Array.BYTES_PER_ELEMENT;
          into.counts[into.length++] = length;
        }
        end = at + length;
      }
    }
    near += square[0];
    away += afar;
  });
  return into;
};

const touches = ([, x0, y0, z0, x1, y1, z1]: number[], [a0, b0, c0, a1, b1, c1]: number[]): boolean => x0 <= a1 && x1 >= a0 && y0 <= b1 && y1 >= b0 && z0 <= c1 && z1 >= c0;

const distanceTo = ([, x0, y0, z0, x1, y1, z1]: number[], [x, y, z]: number[], lift: number): number =>
  Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(y0 - y, 0, y - y1), Math.max(z0 + lift - z, 0, z - z1 - lift));
