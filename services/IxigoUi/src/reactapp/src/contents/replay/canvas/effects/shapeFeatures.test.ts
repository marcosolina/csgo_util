import { circleSpread } from "../floorShapes";
import { IFloorSpread } from "../../floor/spread";
import { edgeDepth, isShown, shapeFeatures, shownCount } from "./shapeFeatures";

const PARAMS = { front: 0.15, frontScale: 96, wispCells: 3, wispScale: 40, seed: 5 };

/** A band of cells `w` by `h` cells, nearest first from its left end */
function band(w: number, h: number): IFloorSpread {
  const base = circleSpread(0, 0, 0, 0);
  const cells: { x: number; y: number }[] = [];
  for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) cells.push({ x: x * 8, y: y * 8 });
  const count = cells.length;
  const spread: IFloorSpread = { ...base, count, x: new Float32Array(count), y: new Float32Array(count), z: new Float32Array(count), distance: new Float32Array(count), area: new Int32Array(count), reach: (w - 1) * 8 };
  cells.forEach((c, i) => {
    spread.x[i] = c.x;
    spread.y[i] = c.y;
    spread.distance[i] = c.x;
  });
  return spread;
}

describe("shape features", () => {
  it("gives the edge cells depth 0 and the middle of a band its half width", () => {
    const spread = band(30, 9);
    const depth = edgeDepth(spread);
    const at = (x: number, y: number) => depth[x * 9 + y];
    expect(at(0, 0)).toBe(0);
    expect(at(10, 0)).toBe(0);
    expect(at(10, 8)).toBe(0);
    expect(at(10, 1)).toBe(1);
    expect(at(10, 4)).toBe(4);
    expect(at(15, 4)).toBe(4);
  });

  it("gives a disc's heart the largest depth, about its radius in cells", () => {
    const disc = circleSpread(0, 0, 0, 144);
    const depth = edgeDepth(disc);
    // The disc's first cell is its centre
    const centre = depth[0];
    expect(Math.max(...Array.from(depth))).toBe(centre);
    expect(centre).toBeGreaterThan(144 / 8 - 2.5);
    expect(centre).toBeLessThan(144 / 8 + 1);
  });

  it("rolls a disc out with an uneven front: halfway, some cells farther than the plain half are in and some nearer are out", () => {
    const disc = circleSpread(0, 0, 0, 144);
    const features = shapeFeatures(disc, PARAMS);
    const half = features.frontReach / 2;
    let farIn = 0;
    let nearOut = 0;
    for (let i = 0; i < disc.count; i++) {
      const shown = isShown(features, i, half, 0);
      if (shown && disc.distance[i] > half) farIn++;
      if (!shown && disc.distance[i] < half) nearOut++;
    }
    expect(farIn).toBeGreaterThan(0);
    expect(nearOut).toBeGreaterThan(0);
    expect(shownCount(features, features.frontReach, 0)).toBe(disc.count);
    expect(shownCount(features, -1, 0)).toBe(0);
  });

  it("thins a disc from its edge inward, its heart last, and leaves nothing at the end", () => {
    const disc = circleSpread(0, 0, 0, 144);
    const features = shapeFeatures(disc, PARAMS);
    const all = features.frontReach;
    const counts = [0.25, 0.5, 0.75].map((s) => shownCount(features, all, s * features.thinReach));
    expect(counts[0]).toBeLessThan(disc.count);
    expect(counts[1]).toBeLessThan(counts[0]);
    expect(counts[2]).toBeLessThan(counts[1]);
    // The heart is still there when most has gone
    expect(isShown(features, 0, all, 0.75 * features.thinReach)).toBe(true);
    expect(shownCount(features, all, features.thinReach)).toBe(0);
  });

  it("works the same for the same shape and seed", () => {
    const disc = circleSpread(16, 24, 0, 100);
    expect(Array.from(shapeFeatures(disc, PARAMS).front)).toEqual(Array.from(shapeFeatures(disc, PARAMS).front));
  });
});
