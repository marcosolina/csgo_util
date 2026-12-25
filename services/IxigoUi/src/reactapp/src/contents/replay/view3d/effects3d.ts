import { EffectPictures, fireAt, IFirePicture, smokeAt } from "../canvas/drawEffects";
import { PICTURE_UNITS } from "../canvas/effects/effectLook";
import { hash01 } from "../canvas/effects/noise";
import { IPuff, IPuffPlace } from "../canvas/effects/smokePuffs";
import { FloorShapes, IShape } from "../canvas/floorShapes";
import { IEffect } from "../playback/grenadeMoment";
import { cornerHeight, IHeights } from "./ground";
import { Levels } from "./levels";
import { IDecal, IFlame, IPuff3d } from "./Scene";

/** What the smokes and the fires of the 3D view are made from: the flat view's shapes and pictures, and the floors they stand on */
export interface IEffectSources {
  tickRate: number;
  shapes: FloorShapes;
  pictures: EffectPictures;
  levels: Levels;
  grids: IHeights[];
  /** How far the floors are pulled apart, from 0 to 1 */
  apart: number;
  /** How high a smoke rises, in game units: as low as one likes to see over it from above, unless said */
  smokeHeight?: number;
  /** The moment: what a grenade leaves moves with it to the floor it landed on */
  tick: number;
}

/** How high a smoke rises over its floor in its middle, in game units */
const SMOKE_HEIGHT = 125;
/** A puff's middle over what it stands on, and over the puff under it, in radii */
const PUFF_FOOT = 0.7;
const PUFF_STEP = 0.9;
/** How light a smoke is at its foot, against 1 at its top */
const SMOKE_FOOT_LIGHT = 0.8;

/**
 * The balls one of the flat view's puffs is piled up from, at a moment; `i` is its place among the smoke's. They are as
 * many whatever its size at the moment: the pile grows and shrinks as a whole, while it comes up, thins or is blown away.
 */
export const pileOf = (puff: Pick<IPuff, "z" | "deep" | "radius">, { x, y, r }: IPuffPlace, i: number, lift: number, opacity: number, height = SMOKE_HEIGHT): IPuff3d[] => {
  const balls: IPuff3d[] = [];
  // Smaller than a unit, it is not there yet or no more
  if (r < 1) return balls;
  const top = height * Math.sqrt(1 - (1 - puff.deep) ** 2);
  const grown = r / puff.radius;
  for (let k = 0, z = puff.radius * PUFF_FOOT; k === 0 || z + puff.radius / 2 < top; k++, z += puff.radius * PUFF_STEP) {
    const aside = 14 * k * grown;
    balls.push({
      at: [x + aside * (hash01(i, k, 3) - 0.5), y + aside * (hash01(i, k, 4) - 0.5), puff.z + z * grown + lift],
      radius: r * (1 - 0.05 * k),
      light: SMOKE_FOOT_LIGHT + (1 - SMOKE_FOOT_LIGHT) * Math.min(1, z / height),
      opacity,
    });
  }
  return balls;
};

/** A smoke: the flat view's puffs (ADR-008) as balls standing on its floor, piled up towards its middle */
export const puffsOf = (effect: IEffect, { tickRate, shapes, pictures, levels, apart, tick, smokeHeight }: IEffectSources): IPuff3d[] => {
  const smoke = smokeAt(effect, tickRate, shapes, pictures);
  if (!smoke) return [];
  const lift = levels.grenadeLift(effect.grenade, tick) * apart;
  return smoke.puffs.flatMap((puff, i) => pileOf(puff, smoke.places[i], i, lift, smoke.opacity, smokeHeight));
};

/** One cell of a fire's floor in so many has a flame standing on it */
const CELLS_A_FLAME = 14;
/** A flame's size, in game units: up to so much more for some, and taller towards the fire's middle */
const FLAME = { width: 38, wider: 22, height: 34, tallerInside: 44, taller: 26 };
/** A flame is up once the fire's front has passed it by this many units */
const FLAME_COMES = 24;

/** The cells of a fire's floor that have a flame, always the same for the same fire */
const flameCells = new WeakMap<IShape, number[]>();
const cellsWithFlames = (shape: IShape): number[] => {
  const known = flameCells.get(shape);
  if (known) return known;
  const cells = Array.from({ length: shape.spread.count }, (_, i) => i).filter((i) => hash01(i, 7, shape.spread.count) < 1 / CELLS_A_FLAME);
  flameCells.set(shape, cells);
  return cells;
};

/** A fire: the flat view's picture of it laid on the ground, with flames standing on it; `ended`, its scorch mark alone. Null with nothing left */
export const fireOf = (effect: IEffect, ended: boolean, { tickRate, shapes, pictures, levels, grids, apart, tick }: IEffectSources): { decal: IDecal; flames: IFlame[] } | null => {
  const fire = fireAt(effect, ended, tickRate, shapes, pictures);
  if (!fire) return null;
  const floor = levels.grenadeFloor(effect.grenade, Infinity);
  const lift = levels.grenadeLift(effect.grenade, tick) * apart;
  const decal = { key: fire.shape, picture: fire.picture, version: fire.version, opacity: fire.alpha, lift, squares: () => squaresUnder(grids[floor], fire) };
  if (ended) return { decal, flames: [] };
  const { spread } = fire.shape;
  const flames = cellsWithFlames(fire.shape).flatMap((i): IFlame[] => {
    const passed = fire.frontLimit - fire.fronts[i];
    if (passed <= 0) return [];
    const phase = hash01(i, 11, 5);
    const inside = 1 - Math.min(1, spread.distance[i] / Math.max(1, spread.reach));
    const height = (FLAME.height + FLAME.tallerInside * inside + FLAME.taller * hash01(i, 12, 5)) * Math.min(1, passed / FLAME_COMES);
    return [{ at: [spread.x[i], spread.y[i], spread.z[i] + lift], width: FLAME.width + FLAME.wider * phase, height, phase, opacity: fire.flames }];
  });
  return { decal, flames };
};

/** How far under and over the floor a fire burns on the ground takes its picture, in game units: the spread's own reach (floorConstants.ts), a step more */
const DECAL_DOWN = 140;
const DECAL_UP = 40;

/** The squares of the ground under a fire's picture, a little over it: x, y, z and the place on the picture of each corner of their triangles */
export const squaresUnder = (grid: IHeights, fire: Pick<IFirePicture, "shape" | "originX" | "originY" | "w" | "h">): Float32Array => {
  const { floorZ } = fire.shape.spread;
  const isNear = (h: number) => h >= floorZ - DECAL_DOWN && h <= floorZ + DECAL_UP;
  const [width, height] = [fire.w * PICTURE_UNITS, fire.h * PICTURE_UNITS];
  const first = Math.max(0, Math.floor((fire.originX - grid.left) / grid.square));
  const last = Math.min(grid.columns - 1, Math.floor((fire.originX + width - grid.left) / grid.square));
  const from = Math.max(0, Math.floor((grid.top - fire.originY) / grid.square));
  const to = Math.min(grid.rows - 1, Math.floor((grid.top - fire.originY + height) / grid.square));
  // As a fire starts to burn, in the frame it is first drawn: no list for each corner
  const data = new Float32Array(Math.max(1, last - first + 1) * Math.max(1, to - from + 1) * 30);
  let used = 0;
  const corner = (x: number, y: number, z: number) => {
    data[used] = x;
    data[used + 1] = y;
    data[used + 2] = z + 1.5;
    data[used + 3] = (x - fire.originX) / width;
    data[used + 4] = (fire.originY - y) / height;
    used += 5;
  };
  const square = (west: number, north: number, east: number, south: number, nw: number, ne: number, se: number, sw: number) => {
    corner(west, north, nw);
    corner(east, north, ne);
    corner(east, south, se);
    corner(west, north, nw);
    corner(east, south, se);
    corner(west, south, sw);
  };
  for (let row = from; row <= to; row++) {
    const north = grid.top - row * grid.square;
    for (let column = first; column <= last; column++) {
      const i = row * grid.columns + column;
      // Under a storey of the same floor it burns on the lowest ground there
      const h = isNear(grid.heights[i]) ? grid.heights[i] : grid.lowest[i];
      if (!isNear(h)) continue;
      const west = grid.left + column * grid.square;
      const z = (east: number, south: number) => cornerHeight(grid, column + east, row + south, h);
      square(west, north, west + grid.square, north - grid.square, z(0, 0), z(1, 0), z(1, 1), z(0, 1));
    }
  }
  // No ground there (a fire on a roof the mesh does not know): flat, at the height it burns
  if (used === 0) square(fire.originX, fire.originY, fire.originX + width, fire.originY - height, floorZ, floorZ, floorZ, floorZ);
  return data.slice(0, used);
};
