import { INavArea } from "../floor/navMesh";
import { IMapFloor } from "../floors/mapFloors";
import { cornerHeight, groundHeights, isInPieces, heightAt, lowestAt, onPicture, surfaceOf } from "./ground";

// A picture of 1,000 by 1,000 pixels, a unit each, its top left corner at (0, 0)
const radar = { pos_x: 0, pos_y: 0, scale: 1, width: 1000, height: 1000 };
const floor = (number: number, from: number, to: number): IMapFloor => ({ number, image: "", from, to });

/** A rectangle of ground, its heights at the west and at the east */
const area = (minX: number, maxX: number, minY: number, maxY: number, west: number, east = west): INavArea => ({
  xs: [minX, maxX, maxX, minX],
  ys: [minY, minY, maxY, maxY],
  zs: [west, east, east, west],
  minX,
  maxX,
  minY,
  maxY,
  minZ: Math.min(west, east),
  maxZ: Math.max(west, east),
  neighbours: [],
  neighbourSet: new Set(),
});

describe("the ground of the 3D view", () => {
  it("has the mesh's heights, 48 units more on every side, and nothing farther", () => {
    const [grid] = groundHeights([area(300, 500, -500, -300, 64)], radar, []);
    expect(heightAt(grid, 400, -400)).toBe(64);
    expect(heightAt(grid, 262, -400)).toBe(64);
    expect(heightAt(grid, 538, -262)).toBeNaN();
    expect(heightAt(grid, 200, -400)).toBeNaN();
    expect(heightAt(grid, 5000, 5000)).toBeNaN();
    // What was widened is known from the mesh's own
    expect([lowestAt(grid, 400, -400), lowestAt(grid, 262, -400)]).toEqual([64, NaN]);
  });

  it("follows a slope, and takes the highest ground of a floor", () => {
    const [slope] = groundHeights([area(300, 500, -500, -300, 0, 100)], radar, []);
    expect(heightAt(slope, 400, -400)).toBeCloseTo(50, -1);
    expect(Math.abs(heightAt(slope, 480, -400) - 90)).toBeLessThan(5);
    const [both] = groundHeights([area(300, 500, -500, -300, 0), area(350, 450, -450, -350, 128)], radar, []);
    expect(heightAt(both, 400, -400)).toBe(128);
    expect(heightAt(both, 310, -490)).toBe(0);
    // The ground under it is not lost
    expect(lowestAt(both, 400, -400)).toBe(0);
  });

  it("keeps an area narrower than a square", () => {
    const [grid] = groundHeights([area(300, 500, -500, -300, 0), area(400, 402, -480, -320, 60)], radar, []);
    expect(heightAt(grid, 401, -400)).toBe(60);
  });

  it("puts each area on its floor, and outside the building the floors are of on the main one", () => {
    const floors = [floor(-1, -Infinity, 0), floor(0, 0, 100), floor(1, 100, Infinity)];
    const areas = [area(300, 500, -500, -300, -80), area(300, 500, -500, -300, 10), area(300, 500, -500, -300, 150), area(700, 800, -800, -700, 150)];
    expect(groundHeights(areas, radar, floors).map((grid) => [heightAt(grid, 400, -400), heightAt(grid, 750, -750)])).toEqual([
      [-80, NaN],
      [10, NaN],
      [150, 150],
    ]);
    const house = { ...radar, floors_within: [280, 280, 520, 520] };
    expect(groundHeights(areas, house, floors).map((grid) => heightAt(grid, 750, -750))).toEqual([NaN, 150, NaN]);
  });

  it("is none without a mesh on the picture", () => {
    expect(groundHeights([area(3000, 3100, -500, -300, 64)], radar, [])).toEqual([]);
  });

  it("cuts a wide map into larger squares, never more than 640 a side", () => {
    const [grid] = groundHeights([area(0, 20000, -20000, 0, 0)].flatMap((a) => [a]), { ...radar, scale: 20 }, []);
    expect(Math.max(grid.columns, grid.rows)).toBeLessThanOrEqual(641);
    expect(grid.columns * grid.square).toBeGreaterThanOrEqual(20000);
  });

  it("leaves out what the picture does not show, but not what is near it", () => {
    const [grid] = groundHeights([area(100, 900, -300, -100, 0)], radar, []);
    // Lit in its western half only
    const pixels = new Uint8ClampedArray(grid.columns * grid.rows * 4);
    for (let i = 0; i < pixels.length / 4; i++) pixels.set(grid.left + ((i % grid.columns) + 0.5) * grid.square < 500 ? [90, 60, 40, 255] : [18, 18, 18, 255], i * 4);
    onPicture(grid, pixels);
    expect(heightAt(grid, 200, -200)).toBe(0);
    expect(heightAt(grid, 535, -200)).toBe(0);
    expect(heightAt(grid, 570, -200)).toBeNaN();
    expect(heightAt(grid, 800, -200)).toBeNaN();
  });
});

describe("its surface", () => {
  const triangles = (surface: ReturnType<typeof surfaceOf>) =>
    Array.from({ length: surface.triangles.length / 3 }, (_, t) => [0, 1, 2].map((k) => Array.from(surface.positions.slice(surface.triangles[t * 3 + k] * 3, surface.triangles[t * 3 + k] * 3 + 3))));

  it("is two triangles a square, sharing their corners, and a wall around it", () => {
    const [grid] = groundHeights([area(300, 500, -500, -300, 64)], radar, []);
    const squares = grid.heights.filter((h) => !Number.isNaN(h)).length;
    const surface = surfaceOf(grid);
    const flat = triangles(surface).filter((t) => t.every(([, , z]) => z === 64));
    expect(flat).toHaveLength(squares * 2);
    // The ground's corners are shared: about one a square, and four for each wall
    const walls = surface.triangles.length / 6 - squares;
    expect(surface.positions.length / 3 - walls * 4).toBeLessThan(squares * 1.2);
    expect(Math.min(...Array.from(surface.positions).filter((_, i) => i % 3 === 2))).toBe(4);
    expect(surface.lights).toHaveLength(surface.positions.length / 3);
  });

  it("joins a slope and stands a wall at a drop", () => {
    const [slope] = groundHeights([area(300, 500, -500, -300, 0, 100)], radar, []);
    // No wall inside a slope: every upright triangle is on the edge
    const inside = triangles(surfaceOf(slope)).filter((t) => t.every(([x, y]) => x > 320 && x < 480 && y > -480 && y < -320));
    expect(inside.filter((t) => new Set(t.map(([x, y]) => `${x},${y}`)).size < 3)).toEqual([]);
    // As deep as it is: Nuke's silo, 370 over the yard, stands on it
    for (const height of [100, 400]) {
      const [drop] = groundHeights([area(300, 400, -500, -300, height), area(400, 500, -500, -300, 0)], radar, []);
      const walls = triangles(surfaceOf(drop)).filter((t) => new Set(t.map(([x]) => x)).size === 1 && t.every(([x, y]) => x > 380 && x < 420 && y > -480 && y < -320));
      expect(walls.length).toBeGreaterThan(20);
      for (const wall of walls) for (const [, , z] of wall) expect([0, height]).toContain(z);
    }
  });

  it("gives a corner the mean of the squares that are one slope with it", () => {
    const grid = { left: 0, top: 0, square: 8, columns: 2, rows: 2, heights: Float32Array.from([10, 20, 30, 200]), lowest: new Float32Array(4) };
    expect(cornerHeight(grid, 1, 1, 20)).toBeCloseTo(20);
    expect(cornerHeight(grid, 1, 1, 200)).toBe(200);
    expect(cornerHeight(grid, 0, 0, 10)).toBe(10);
  });
});

describe("a map in pieces", () => {
  const area = (minZ: number, maxZ = minZ + 10) => ({ minZ, maxZ });

  it("has ground far over the rest with nothing between: Pool Day's two pool houses", () => {
    expect(isInPieces([area(0), area(8192), area(300), area(8300)])).toBe(true);
  });

  it("is none with a tower, however high, whose storeys are over each other, nor without any ground", () => {
    expect(isInPieces([area(-500), area(1200), area(2900), area(4500)])).toBe(false);
    // A ramp all the way up
    expect(isInPieces([area(0, 5000), area(5100), area(100)])).toBe(false);
    expect(isInPieces([])).toBe(false);
  });
});
