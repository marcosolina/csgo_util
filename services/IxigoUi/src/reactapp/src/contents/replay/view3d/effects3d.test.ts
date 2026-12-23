import { circleSpread } from "../canvas/floorShapes";
import { pileOf, squaresUnder } from "./effects3d";
import { IHeights } from "./ground";

// Ground 40 squares of 8 units a side from (0, 0): flat at 64, with a slope of 8 units a square from the 20th column on
const grid: IHeights = {
  left: 0,
  top: 0,
  square: 8,
  columns: 40,
  rows: 40,
  heights: Float32Array.from({ length: 1600 }, (_, i) => 64 + Math.max(0, (i % 40) - 20) * 8),
  lowest: new Float32Array(1600).fill(NaN),
};
/** A fire at a point, its picture 30 by 20 pixels of 4 units around it */
const fireAt = (x: number, y: number, z: number) => ({ shape: { spread: circleSpread(x, y, z, 40), onFloor: true, holes: null }, originX: x - 60, originY: y + 40, w: 30, h: 20 });
const cornersOf = (squares: Float32Array) => Array.from({ length: squares.length / 5 }, (_, i) => Array.from(squares.slice(i * 5, i * 5 + 5)));

describe("a puff of a smoke", () => {
  const puff = { z: 64, deep: 1, radius: 34 };
  const at = (r: number) => pileOf(puff, { x: 100, y: -100, r }, 3, 700, 0.9);

  it("is a pile of balls on its floor, up to a smoke's height in its middle", () => {
    const balls = at(34);
    expect(balls.length).toBeGreaterThan(2);
    expect(balls[0].at).toEqual([100, -100, 64 + 34 * 0.7 + 700]);
    expect(Math.max(...balls.map((ball) => ball.at[2] + ball.radius)) - 764).toBeGreaterThan(100);
    expect(pileOf({ ...puff, deep: 0 }, { x: 100, y: -100, r: 34 }, 3, 0, 0.9)).toHaveLength(1);
  });

  it("grows and shrinks as a whole: as many balls, none beside it, none turned inside out", () => {
    const whole = at(34);
    for (const r of [1, 2, 5, 12, 25, 36]) {
      const balls = at(r);
      expect(balls).toHaveLength(whole.length);
      balls.forEach((ball, k) => {
        expect(ball.radius).toBeCloseTo((whole[k].radius * r) / 34);
        expect(Math.hypot(ball.at[0] - 100, ball.at[1] + 100)).toBeLessThanOrEqual(ball.radius * 2);
        expect(ball.at[2] - 764).toBeCloseTo(((whole[k].at[2] - 764) * r) / 34);
      });
    }
    expect(at(0.5)).toEqual([]);
  });
});

describe("the ground under a fire", () => {
  it("is every square its picture covers, a little over the ground, each corner with its place on the picture", () => {
    const corners = cornersOf(squaresUnder(grid, fireAt(90, -100, 64)));
    // 120 by 80 units from (30, -60): 16 by 11 squares touched, six corners each
    expect(corners).toHaveLength(16 * 11 * 6);
    for (const [x, y, z, u, v] of corners) {
      expect(z).toBeCloseTo(65.5);
      expect(u).toBeCloseTo((x - 30) / 120);
      expect(v).toBeCloseTo((-60 - y) / 80);
    }
  });

  it("follows a slope without steps", () => {
    const corners = cornersOf(squaresUnder(grid, fireAt(220, -100, 64)));
    const at = new Map<string, Set<number>>();
    for (const [x, y, z] of corners) at.set(`${x},${y}`, (at.get(`${x},${y}`) ?? new Set()).add(Math.round(z * 10)));
    expect(Math.max(...Array.from(at.values(), (heights) => heights.size))).toBe(1);
    expect(Math.max(...corners.map(([, , z]) => z))).toBeGreaterThan(100);
  });

  it("leaves out the ground far above and far below it", () => {
    const stairs = { ...grid, heights: grid.heights.map((h, i) => (i % 40 < 10 ? h + 200 : h)) };
    const corners = cornersOf(squaresUnder(stairs, fireAt(100, -100, 64)));
    expect(Math.min(...corners.map(([x]) => x))).toBe(80);
  });

  it("is the ground under a storey, when it burns there", () => {
    const under = { ...grid, heights: grid.heights.map(() => 300), lowest: grid.heights };
    const corners = cornersOf(squaresUnder(under, fireAt(90, -100, 64)));
    expect(corners).toHaveLength(16 * 11 * 6);
    for (const [, , z] of corners) expect(z).toBeCloseTo(65.5);
  });

  it("is flat at the fire's height where there is no ground", () => {
    const corners = cornersOf(squaresUnder({ ...grid, heights: grid.heights.map(() => NaN) }, fireAt(100, -100, 300)));
    expect(corners.map(([x, y, z]) => [x, y, z])).toEqual([[40, -60, 301.5], [160, -60, 301.5], [160, -140, 301.5], [40, -60, 301.5], [160, -140, 301.5], [40, -140, 301.5]]);
  });
});
