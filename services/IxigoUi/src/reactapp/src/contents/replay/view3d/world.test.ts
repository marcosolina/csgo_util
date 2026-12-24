import { feetOf, IHeights } from "./ground";
import { worldOf } from "./world";

/** A floor of squares of 8 units from the north west (0, 0): `heightOf` gives each one's height, NaN for none */
const floor = (columns: number, rows: number, heightOf: (column: number, row: number) => number): IHeights => {
  const heights = Float32Array.from({ length: columns * rows }, (_, i) => heightOf(i % columns, Math.floor(i / columns)));
  return { left: 0, top: 0, square: 8, columns, rows, heights, lowest: heights };
};

describe("the map as the camera needs it", () => {
  // Round, 1,200 units across, sloping up to the east from 0 to 150, with a tower of one square in it, 500 high
  const round = floor(150, 150, (c, r) => (c === 40 && r === 90 ? 500 : Math.hypot(c - 74.5, r - 74.5) <= 75 ? c : NaN));
  const small = floor(150, 150, (c, r) => (c > 100 && r < 40 ? 200 : NaN));

  it("has its middle, its sides and its main floor's usual height", () => {
    const world = worldOf([round], [feetOf(round)], [0], 0);
    expect([world.x, world.y, world.halfWidth, world.halfHeight]).toEqual([600, -600, 600, 600]);
    expect(Math.abs(world.z - 75)).toBeLessThan(10);
  });

  it("has every corner of its ground inside its points, whichever way they are looked at, and few of them", () => {
    const world = worldOf([small, round], [small, round].map(feetOf), [-700, 0], 1);
    const points = Array.from({ length: world.points.length / 3 }, (_, i) => Array.from(world.points.slice(i * 3, i * 3 + 3)));
    expect(points.length).toBeLessThan(400);
    const corners = [small, round].flatMap(({ heights, columns }, f) => Array.from(heights).flatMap((h, i) => (Number.isNaN(h) ? [] : [[(i % columns) * 8 + 4, -Math.floor(i / columns) * 8 - 4, h - (f ? 0 : 700)]])));
    for (let i = 0; i < 40; i++) {
      const [turn, tilt] = [i * 0.71, ((i * 0.37) % 3) - 1.5];
      const way = [Math.cos(turn) * Math.cos(tilt), Math.sin(turn) * Math.cos(tilt), Math.sin(tilt)];
      const farthest = (all: number[][]) => all.reduce((most, p) => Math.max(most, p[0] * way[0] + p[1] * way[1] + p[2] * way[2]), -Infinity);
      const over = farthest(points) - farthest(corners);
      // No nearer than the ground, but for the way between two of the directions looked in; no farther than a block of it
      expect(over).toBeGreaterThan(-5);
      expect(over).toBeLessThan(100);
    }
    expect(Math.max(...points.map((p) => Math.hypot(p[0] - world.x, p[1] - world.y, p[2] - world.z)))).toBeCloseTo(world.reach, 2);
  });

  it("has its floors from the highest drawn down, each where it has ground", () => {
    const { floors } = worldOf([small, round], [small, round].map(feetOf), [-700, 0], 1);
    expect(floors.map(({ z }) => z > -100)).toEqual([true, false]);
    expect(floors[1].z).toBe(-500);
    expect([floors[0].hasGround(600, -600), floors[0].hasGround(4, -4), floors[1].hasGround(1000, -100), floors[1].hasGround(100, -100)]).toEqual([true, false, true, false]);
  });
});
