import { isUnder, ITops, topAt } from "./Overhead";

describe("who is under the floor that is open", () => {
  /** Eight units a square: a slab at 200 over the left half, the street's ground at 0 on the right */
  const [columns, rows] = [40, 40];
  const heights = Float32Array.from({ length: columns * rows }, (_, i) => (i % columns < 20 ? 200 : 0));
  const tops: ITops = { left: -160, bottom: -160, step: 8, columns, rows, heights };

  it("is told by what is drawn over them, wherever nobody can walk there", () => {
    expect([isUnder(tops, -60, 0, 0), isUnder(tops, 60, 0, 0)]).toEqual([true, false]);
  });

  it("are not those who stand on it, nor those by a wall of their own floor", () => {
    expect(isUnder(tops, -60, 0, 200)).toBe(false);
    // As high over them as their own floor's walls are cut
    expect(isUnder({ ...tops, heights: heights.map((h) => h / 2 + 10) }, -60, 0, 0)).toBe(false);
  });

  it("are not hidden by a cable or a lamp, nor in the hole of the stairs, nor off the map", () => {
    const cable = heights.map((_, i) => (Math.floor(i / columns) === 20 ? 200 : 0));
    expect(isUnder({ ...tops, heights: cable }, 0, 4, 0)).toBe(false);
    const hole = heights.map((h, i) => (Math.abs((i % columns) - 8) < 5 && Math.abs(Math.floor(i / columns) - 20) < 5 ? 0 : h));
    expect(isUnder({ ...tops, heights: hole }, -92, 4, 0)).toBe(false);
    expect(isUnder(tops, 5000, 0, 0)).toBe(false);
  });

  it("is asked a place at a time, and is nothing beyond the map", () => {
    expect([topAt(tops, -60, 0), topAt(tops, 60, 0)]).toEqual([200, 0]);
    expect(topAt(tops, 0, 5000)).toBeLessThan(-1e5);
  });
});
