import { isInSight, IRuns, ISight, runsOf, sidesOf, sightOf } from "./inSight";

/** What a camera at the origin sees that looks along x, 90 degrees across, to 1000 units away */
const LOOKING = (() => {
  // Columns: x forward becomes depth, y left becomes left, z up
  const [near, far] = [1, 1000];
  const [a, b] = [(far + near) / (far - near), (-2 * far * near) / (far - near)];
  return [0, 0, a, 1, -1, 0, 0, 0, 0, 1, 0, 0, 0, 0, b, 0];
})();

const box = (x: number, y: number, z: number, size = 10) => [30, x, y, z, x + size, y + size, z + size];
const runs = (): IRuns => ({ starts: new Int32Array(9), counts: new Int32Array(9), length: 0 });
const listed = ({ starts, counts, length }: IRuns) => Array.from({ length }, (_, i) => [starts[i] / 4, counts[i]]);

describe("what is in sight", () => {
  const sides = sidesOf(LOOKING);

  it("is in front of the eye, within its angle, and no farther than it sees", () => {
    expect(isInSight(sides, box(100, 0, 0))).toBe(true);
    expect(isInSight(sides, box(-100, 0, 0))).toBe(false);
    expect(isInSight(sides, box(100, 200, 0))).toBe(false);
    expect(isInSight(sides, box(100, 0, -200))).toBe(false);
    expect(isInSight(sides, box(2000, 0, 0))).toBe(false);
    // Half of it is enough, and a box round the eye is seen
    expect(isInSight(sides, box(100, 95, 0, 50))).toBe(true);
    expect(isInSight(sides, box(-50, -50, -50, 100))).toBe(true);
  });

  it("counts a floor where it is drawn, not where it is", () => {
    expect(isInSight(sides, box(100, 0, -500))).toBe(false);
    expect(isInSight(sides, box(100, 0, -500), 500)).toBe(true);
  });

  it("is drawn in as few runs as it can be", () => {
    const squares = [box(100, 0, 0), box(200, 0, 0), box(-100, 0, 0), box(300, 0, 0)];
    const sight: ISight = { sides, eye: [0, 0, 0], far: Infinity };
    expect(listed(runsOf({ first: 90, count: 120, squares }, sight, runs()))).toEqual([[90, 60], [180, 30]]);
  });

  it("is drawn from the list of what is far away where it is", () => {
    // Near: 30 numbers each from 0; from afar: 12, none and 6 each, after them
    const squares = [[...box(100, 0, 0), 12], [...box(600, 0, 0), 0], [...box(700, 0, 0), 6]];
    const material = { first: 0, count: 90, far: 18, squares };
    const sight: ISight = { sides, eye: [0, 0, 0], far: 500 };
    expect(listed(runsOf(material, sight, runs()))).toEqual([[0, 30], [102, 6]]);
    expect(listed(runsOf(material, { ...sight, far: 50 }, runs()))).toEqual([[90, 12], [102, 6]].map(([a, n], i) => (i === 0 ? [90, 18] : [a, n])).slice(0, 1));
    expect(listed(runsOf(material, { ...sight, far: Infinity }, runs()))).toEqual([[0, 90]]);
  });

  it("is only what is within a floor's part of the map, when that is asked", () => {
    const squares = [box(100, 0, 0), box(200, 0, 0)];
    const sight: ISight = { sides, eye: [0, 0, 0], far: Infinity, within: [150, -50, -50, 400, 50, 50] };
    expect(listed(runsOf({ first: 0, count: 60, squares }, sight, runs()))).toEqual([[30, 30]]);
  });

  it("is far away sooner on a small picture", () => {
    const [large, small] = [1920, 480].map((width) => sightOf(LOOKING, [0, 0, 0], width).far);
    expect(large).toBeCloseTo(1728);
    expect(small).toBeCloseTo(432);
  });
});
