import { hash01, noiseTile, planeNoise } from "./noise";

describe("noise", () => {
  it("hashes a lattice point to the same value from 0 to 1 every time", () => {
    const values = [hash01(0, 0, 1), hash01(5, -3, 1), hash01(5, -3, 2), hash01(123456, 654321, 9)];
    values.forEach((v) => {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    });
    expect(hash01(5, -3, 1)).toBe(values[1]);
    expect(values[1]).not.toBe(values[2]);
  });

  it("makes a tile from 0 to 1 that is the same for the same seed and another for another", () => {
    const a = noiseTile(32, 4, 3, 7);
    const b = noiseTile(32, 4, 3, 7);
    const c = noiseTile(32, 4, 3, 8);
    expect(Array.from(a)).toEqual(Array.from(b));
    expect(Array.from(a)).not.toEqual(Array.from(c));
    expect(Math.min(...Array.from(a))).toBeCloseTo(0, 6);
    expect(Math.max(...Array.from(a))).toBeCloseTo(1, 6);
  });

  it("makes a tile that repeats without a seam: each edge continues into the opposite one", () => {
    const size = 64;
    const tile = noiseTile(size, 4, 3, 3);
    const at = (x: number, y: number) => tile[((y + size) % size) * size + ((x + size) % size)];
    // Across the seam the values change no more than between two neighbours inside the tile
    let inside = 0;
    for (let y = 0; y < size; y++) for (let x = 1; x < size - 1; x++) inside = Math.max(inside, Math.abs(at(x + 1, y) - at(x, y)));
    for (let y = 0; y < size; y++) expect(Math.abs(at(0, y) - at(size - 1, y))).toBeLessThanOrEqual(inside + 1e-6);
    for (let x = 0; x < size; x++) expect(Math.abs(at(x, 0) - at(x, size - 1))).toBeLessThanOrEqual(inside + 1e-6);
  });

  it("gives a smooth plane noise: close points have close values, far ones vary", () => {
    const a = planeNoise(100, 200, 64, 1);
    expect(planeNoise(100, 200, 64, 1)).toBe(a);
    expect(Math.abs(planeNoise(101, 200, 64, 1) - a)).toBeLessThan(0.05);
    const far = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => planeNoise(100 + k * 200, 200, 64, 1));
    expect(Math.max(...far) - Math.min(...far)).toBeGreaterThan(0.2);
    far.forEach((v) => {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    });
  });
});
