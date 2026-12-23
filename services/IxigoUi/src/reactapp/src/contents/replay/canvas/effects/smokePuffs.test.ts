import { circleSpread } from "../floorShapes";
import { HE_HOLE } from "../../floor/floorConstants";
import { SMOKE_LOOK } from "./effectLook";
import { shapeFeatures } from "./shapeFeatures";
import { layPuffs, puffAt, thinLevelAt, thinOrder } from "./smokePuffs";

const SEED = 11;
const disc = circleSpread(0, 0, 0, 144);
const features = shapeFeatures(disc, { front: SMOKE_LOOK.front, frontScale: SMOKE_LOOK.frontScale, wispCells: SMOKE_LOOK.wispCells, wispScale: SMOKE_LOOK.wispScale, seed: SEED });
const puffs = layPuffs(disc, features, SEED);
const BAND = SMOKE_LOOK.growBand * features.frontReach;
const FULL = features.frontReach + BAND;
const ORDER = thinOrder(puffs);
const NONE = -Infinity;

describe("a smoke's puffs", () => {
  it("lie one in a block of cells about puffSpacing wide, none a speck, the same for the same seed", () => {
    const block = Math.round(SMOKE_LOOK.puffSpacing / disc.cell);
    const blocks = new Set<string>();
    for (let i = 0; i < disc.count; i++) blocks.add(`${Math.floor(Math.round(disc.x[i] / disc.cell) / block)},${Math.floor(Math.round(disc.y[i] / disc.cell) / block)}`);
    // A block whose cells leave its puff too little room has none (on the rim)
    expect(puffs.length).toBeLessThanOrEqual(blocks.size);
    expect(puffs.length).toBeGreaterThan(0.6 * blocks.size);
    expect(Math.min(...puffs.map((p) => p.radius))).toBeGreaterThanOrEqual(SMOKE_LOOK.puffLeast * SMOKE_LOOK.puffUnits * 0.75);
    expect(layPuffs(disc, features, SEED)).toEqual(puffs);
  });

  it("know their floor's height and how deep inside they are, for the 3D view", () => {
    const high = layPuffs({ ...disc, z: disc.z.map(() => 64) }, features, SEED);
    expect(new Set(high.map((p) => p.z))).toEqual(new Set([64]));
    expect(Math.min(...puffs.map((p) => p.deep))).toBeGreaterThanOrEqual(0);
    expect(Math.max(...puffs.map((p) => p.deep))).toBeLessThanOrEqual(1);
    // The nearer to the middle, the deeper
    const [middle] = [...puffs].sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y));
    expect(middle.deep).toBeGreaterThan(0.8);
  });

  it("reach the shape's drawn edge at rest and no further", () => {
    // The disc's drawn edge: its farthest cell's centre, half a cell and the margin (a cell's leeway: depths are chamfer distances)
    let farthest = 0;
    for (let i = 0; i < disc.count; i++) farthest = Math.max(farthest, Math.hypot(disc.x[i], disc.y[i]));
    const edge = farthest + disc.cell / 2 + disc.margin;
    for (const p of puffs) expect(Math.hypot(p.x, p.y) + p.radius).toBeLessThanOrEqual(edge + disc.cell);
    // The rim's puffs reach it, give or take a cell
    const reach = Math.max(...puffs.map((p) => Math.hypot(p.x, p.y) + p.radius));
    expect(reach).toBeGreaterThan(edge - disc.cell);
  });

  it("are larger deep inside than at the rim, and drawn from the top of the screen down", () => {
    const rim = puffs.filter((p) => p.shade === 0);
    const heart = puffs.filter((p) => p.shade === 2);
    const mean = (list: typeof puffs) => list.reduce((s, p) => s + p.radius, 0) / list.length;
    expect(heart.length).toBeGreaterThan(0);
    expect(mean(heart)).toBeGreaterThan(mean(rim) * 1.3);
    for (let k = 1; k < puffs.length; k++) expect(puffs[k].y).toBeLessThanOrEqual(puffs[k - 1].y);
  });

  it("grow once the front has passed them, and are the same at the same moment", () => {
    const p = puffs[Math.floor(puffs.length / 2)];
    expect(puffAt(p, 1, p.front - 1, BAND, NONE, 0, []).r).toBe(0);
    const grown = puffAt(p, 3, FULL, BAND, NONE, 0, []);
    expect(grown.r).toBeGreaterThanOrEqual(p.radius * (1 - SMOKE_LOOK.swell) - 1e-9);
    expect(grown.r).toBeLessThanOrEqual(p.radius * (1 + SMOKE_LOOK.swell) + 1e-9);
    expect(puffAt(p, 3, FULL, BAND, NONE, 0, [])).toEqual(grown);
    expect(puffAt(p, 4.2, FULL, BAND, NONE, 0, [])).not.toEqual(grown);
  });

  it("thin away at an even pace from the edge inward: whole at its start, the rim's gone before the heart's, none at its end", () => {
    const shown = (share: number, list = puffs) => list.filter((p) => puffAt(p, 3, FULL, BAND, thinLevelAt(ORDER, share), share, []).r > 0).length / list.length;
    const whole = puffs.every((p) => puffAt(p, 3, FULL, BAND, thinLevelAt(ORDER, 0), 0, []).r === puffAt(p, 3, FULL, BAND, NONE, 0, []).r);
    expect(whole).toBe(true);
    // Half way, about half are gone; some of those left are still shrinking
    expect(shown(0.5)).toBeGreaterThan(0.35);
    expect(shown(0.5)).toBeLessThan(0.8);
    expect(shown(0.25)).toBeGreaterThan(shown(0.5));
    expect(shown(0.75)).toBeLessThan(shown(0.5));
    expect(shown(0.5, puffs.filter((p) => p.shade === 0))).toBeLessThan(shown(0.5, puffs.filter((p) => p.shade === 2)));
    expect(shown(1)).toBe(0);
    // What is left grows smaller as it thins
    const p = puffs[0];
    expect(puffAt(p, 3, FULL, BAND, NONE, 0.8, []).r).toBeCloseTo(puffAt(p, 3, FULL, BAND, NONE, 0, []).r * (1 - SMOKE_LOOK.thinShrink * 0.8));
  });

  it("are blown away by an HE going off among them, as open as its hole is", () => {
    const blast = { x: 0, y: 0, opening: 1 };
    const near = puffs.filter((p) => Math.hypot(p.x, p.y) < SMOKE_LOOK.blowCore * HE_HOLE.radius);
    expect(near.length).toBeGreaterThan(0);
    for (const p of near) expect(puffAt(p, 3, FULL, BAND, NONE, 0, [blast]).r).toBe(0);
    const p = puffs.find((q) => {
      const apart = Math.hypot(q.x, q.y);
      return apart > 0.7 * HE_HOLE.radius && apart < 0.9 * HE_HOLE.radius;
    })!;
    const still = puffAt(p, 3, FULL, BAND, NONE, 0, []);
    const blown = puffAt(p, 3, FULL, BAND, NONE, 0, [blast]);
    expect(Math.hypot(blown.x, blown.y)).toBeGreaterThan(Math.hypot(still.x, still.y));
    expect(puffAt(p, 3, FULL, BAND, NONE, 0, [{ ...blast, opening: 0 }])).toEqual(still);
  });
});
