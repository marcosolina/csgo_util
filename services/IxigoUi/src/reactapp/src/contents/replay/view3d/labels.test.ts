import { IPlacedLabel, pushedUp } from "./labels";

const label = (x: number, y: number, width = 80): IPlacedLabel => ({ x, y, width, height: 30 });

/** The labels lying over each other once moved, as pairs */
const covered = (labels: IPlacedLabel[], ups: number[]) => {
  const pairs: string[] = [];
  labels.forEach((a, i) =>
    labels.slice(i + 1).forEach((b, k) => {
      const j = i + 1 + k;
      const [footA, footB] = [a.y - ups[i], b.y - ups[j]];
      if (Math.abs(a.x - b.x) < (a.width + b.width) / 2 && footA - a.height < footB && footB - b.height < footA) pairs.push(`${i}-${j}`);
    })
  );
  return pairs;
};

describe("the names of the 3D view", () => {
  it("stay where they are when they are apart", () => {
    expect(pushedUp([label(100, 100), label(200, 100), label(100, 140)])).toEqual([0, 0, 0]);
    expect(pushedUp([])).toEqual([]);
  });

  it("keep the nearest player's, the lowest, in its place, and move the other up past it", () => {
    expect(pushedUp([label(100, 90), label(110, 100)])).toEqual([23, 0]);
  });

  it("come down together where they would leave the canvas", () => {
    const labels = [label(100, 20), label(110, 40), label(105, 60)];
    const ups = pushedUp(labels);
    expect(covered(labels, ups)).toEqual([]);
    // The first at the very top, the others under it in the same order
    expect(labels.map((l, i) => l.y - ups[i])).toEqual([30, 63, 96]);
  });

  it("never lie over each other nor leave the canvas, ten of them in a crowd", () => {
    let seed = 7;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let crowd = 0; crowd < 300; crowd++) {
      const spread = 20 + random() * 300;
      const labels = Array.from({ length: 10 }, () => label(500 + random() * spread, 10 + random() * spread, 40 + random() * 90));
      const ups = pushedUp(labels);
      expect(covered(labels, ups)).toEqual([]);
      labels.forEach((l, i) => expect(l.y - ups[i]).toBeGreaterThanOrEqual(l.height));
    }
  });
});
