import { IProjection } from "../canvas/projection";
import { cameraFor, FIRST_HOLD, heldMoved, heldTurned, IHold, IWorld, Vector } from "./camera";

// A map of 4,000 by 3,000 units around (500, -200), its main floor at 64, with ground from 0 to 300, and a smaller floor 700 over it
const isUpstairs = (x: number, y: number) => Math.abs(x) < 800 && Math.abs(y) < 800;
const world: IWorld = {
  x: 500,
  y: -200,
  z: 64,
  halfWidth: 2000,
  halfHeight: 1500,
  reach: 2700,
  points: Float32Array.from([-1, 1].flatMap((i) => [-1, 1].flatMap((j) => [0, 300].flatMap((z) => [500 + i * 2000, -200 + j * 1500, z]))).concat([-800, -800, 764, 800, -800, 764, 800, 800, 764, -800, 800, 764])),
  floors: [
    { z: 764, hasGround: isUpstairs },
    { z: 64, hasGround: (x, y) => Math.abs(x - 500) < 2000 && Math.abs(y + 200) < 1500 },
  ],
};
const CANVASES = [
  { width: 1200, height: 700 },
  { width: 374, height: 420 },
  { width: 620, height: 374 },
];
const TILTS = [0.1, 0.9, 1.35];
const TURNS = [0, 0.5, 1.7, 3.1, -2.2];

describe("the camera of the 3D view", () => {
  it("shows the whole map at any angle, on every canvas, with room above it for the names", () => {
    for (const canvas of CANVASES) {
      for (const tilt of TILTS) {
        for (const turn of TURNS) {
          const camera = cameraFor(world, canvas, { ...FIRST_HOLD, turn, tilt });
          const places = Array.from({ length: world.points.length / 3 }, (_, i) => camera.toScreen(world.points[i * 3], world.points[i * 3 + 1], world.points[i * 3 + 2]));
          const [xs, ys] = [places.map((p) => p[0]), places.map((p) => p[1])];
          expect(Math.min(...xs)).toBeGreaterThanOrEqual(13.9);
          expect(Math.max(...xs)).toBeLessThanOrEqual(canvas.width - 13.9);
          expect(Math.min(...ys)).toBeGreaterThanOrEqual(65.9);
          expect(Math.max(...ys)).toBeLessThanOrEqual(canvas.height - 13.9);
          // As large as it can be: it reaches both edges one way or the other
          const [spanX, spanY] = [Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)];
          expect(Math.min(Math.abs(spanX - (canvas.width - 28)), Math.abs(spanY - (canvas.height - 80)))).toBeLessThan(0.5);
        }
      }
    }
  });

  it("starts from the flat map: the main floor exactly where it draws it", () => {
    const flat: IProjection = { toCanvas: (x, y) => [310 + (x + 1500) * 0.17, 45 + (1300 - y) * 0.17], pixelsPerUnit: 0.17 };
    const camera = cameraFor(world, CANVASES[0], FIRST_HOLD, 0, flat);
    for (const [x, y] of [[-1500, 1300], [2500, -1700], [500, -200], [0, 900]]) {
      const [px, py, distance] = camera.toScreen(x, y, world.z);
      const [fx, fy] = flat.toCanvas(x, y);
      expect(px).toBeCloseTo(fx, 2);
      expect(py).toBeCloseTo(fy, 2);
      expect(camera.pixelsPerUnit(distance)).toBeCloseTo(0.17, 4);
    }
  });

  it("goes from the flat map to the held one without a jump", () => {
    const flat: IProjection = { toCanvas: (x, y) => [310 + (x + 1500) * 0.17, 45 + (1300 - y) * 0.17], pixelsPerUnit: 0.17 };
    let before = cameraFor(world, CANVASES[0], FIRST_HOLD, 0, flat).toScreen(2500, 1300, 64);
    for (let change = 0.02; change <= 1.0001; change += 0.02) {
      const now = cameraFor(world, CANVASES[0], FIRST_HOLD, Math.min(1, change), flat).toScreen(2500, 1300, 64);
      expect(Math.hypot(now[0] - before[0], now[1] - before[1])).toBeLessThan(25);
      before = now;
    }
  });

  it("stands far enough away that nothing of a high map is beside or behind it", () => {
    const tower: IWorld = { ...world, reach: 9000, points: Float32Array.from([...Array.from(world.points), 500, -200, 9000]) };
    for (const tilt of TILTS) {
      const camera = cameraFor(tower, CANVASES[0], { ...FIRST_HOLD, tilt });
      const [x, y, away] = camera.toScreen(500, -200, 9000);
      expect(away).toBeGreaterThan(0);
      expect([x >= 13.9, y >= 65.9, x <= 1200, y <= 700]).toEqual([true, true, true, true]);
    }
  });

  it("shows a unit as many pixels as it is long there", () => {
    const camera = cameraFor(world, CANVASES[0], FIRST_HOLD);
    const [x, y, distance] = camera.toScreen(800, 100, 64);
    // Along the canvas's own direction nothing is shortened
    const [r0, r1, r2] = camera.right;
    const [x1, y1] = camera.toScreen(800 + r0 * 50, 100 + r1 * 50, 64 + r2 * 50);
    expect(Math.hypot(x1 - x, y1 - y) / 50).toBeCloseTo(camera.pixelsPerUnit(distance), 4);
  });
});

describe("the hand on the map", () => {
  const canvas = CANVASES[0];

  it("turns all the way round, and tilts from nearly above to nearly level", () => {
    expect(heldTurned(FIRST_HOLD, 7, 0).turn).toBeCloseTo(FIRST_HOLD.turn + 7);
    expect(heldTurned(FIRST_HOLD, 0, 9).tilt).toBe(1.35);
    expect(heldTurned(FIRST_HOLD, 0, -9).tilt).toBe(0.1);
  });

  const placeOf = (hold: IHold, point: Vector): [number, number] => {
    const [x, y] = cameraFor(world, canvas, hold).toScreen(...point);
    return [x, y];
  };
  const apart = (a: [number, number], b: [number, number]) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  // On the main floor in its middle and at its corner, on the floor over it, and on a wall
  const POINTS: Vector[] = [[700, 100, 64], [2490, 1290, 64], [-700, 600, 764], [790, -790, 764], [500, -200, 300]];

  it("keeps any point under the pointer while the wheel zooms in and out, whatever its floor", () => {
    for (const point of POINTS) {
      for (const tilt of TILTS) {
        let hold: IHold = { ...FIRST_HOLD, tilt };
        const place = placeOf(hold, point);
        for (const times of [...Array(8).fill(1.15), ...Array(6).fill(1 / 1.15)]) {
          hold = heldMoved(world, canvas, hold, place, place, times);
          expect(apart(placeOf(hold, point), place)).toBeLessThan(0.1);
        }
        expect(hold.zoom).toBeCloseTo(1.15 ** 2);
      }
    }
  });

  it("moves the map with two fingers, as far as they go", () => {
    const zoomed = heldMoved(world, canvas, FIRST_HOLD, [600, 350], [600, 350], 3);
    for (const point of POINTS.slice(0, 1).concat(POINTS.slice(2))) {
      const [x, y] = placeOf(zoomed, point);
      const moved = heldMoved(world, canvas, zoomed, [600, 350], [660, 380], 1);
      expect(apart(placeOf(moved, point), [x + 60, y + 30])).toBeLessThan(0.1);
    }
  });

  it("turns around the ground in the middle of the canvas, on the floor seen there", () => {
    const [x, y] = placeOf(FIRST_HOLD, [-700, 600, 764]);
    // Upstairs to the middle, then turned: it is still there
    const hold = heldMoved(world, canvas, FIRST_HOLD, [x, y], [600, 350], 4);
    expect(hold.target?.[2]).toBeCloseTo(764, 0);
    expect(apart(placeOf(heldTurned(hold, 1.3, 0.2), [-700, 600, 764]), [600, 350])).toBeLessThan(1);
  });

  it("zooms at the most six times and never leaves the map", () => {
    let hold: IHold = FIRST_HOLD;
    for (let step = 0; step < 40; step++) hold = heldMoved(world, canvas, hold, [1190, 10], [1190, 10], 1.2);
    for (let step = 0; step < 40; step++) hold = heldMoved(world, canvas, hold, [100, 600], [1100, 100], 1);
    expect(hold.zoom).toBe(6);
    // Some of its outline is still beside or on both sides of the middle
    const places = Array.from({ length: world.points.length / 3 }, (_, i) => placeOf(hold, [world.points[i * 3], world.points[i * 3 + 1], world.points[i * 3 + 2]]));
    expect(Math.min(...places.map(([x]) => x))).toBeLessThanOrEqual(600.1);
    expect(Math.max(...places.map(([, y]) => y))).toBeGreaterThanOrEqual(349.9);
  });

  it("has the whole map again zoomed out, and comes to it without a jump, from wherever it was", () => {
    let hold = heldMoved(world, canvas, FIRST_HOLD, [1100, 600], [100, 100], 5);
    const whole = placeOf(FIRST_HOLD, POINTS[0]);
    let before = placeOf(hold, POINTS[0]);
    while (hold.zoom > 1) {
      hold = heldMoved(world, canvas, hold, [100, 100], [100, 100], 0.97);
      const now = placeOf(hold, POINTS[0]);
      // Three hundredths of a canvas around it, and what the map still has to come back
      expect(apart(now, before)).toBeLessThan(130);
      before = now;
    }
    expect(hold).toEqual({ ...FIRST_HOLD, zoom: 1, target: null });
    expect(apart(before, whole)).toBeLessThan(0.1);
  });
});
