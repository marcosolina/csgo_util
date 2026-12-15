import { INCENDIARY_SPREAD, MOLOTOV_SPREAD, SMOKE_SPREAD } from "./floorConstants";
import { buildNavMesh, INavMesh, INavMeshFile } from "./navMesh";
import { cellsWithin, growthShare, IFloorSpread, spreadOverFloor, touchesCells } from "./spread";

/** A floor rectangle from (x0, y0) to (x1, y1) at height z */
interface IRect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  z: number;
}

/** A mesh file of rectangles; `links` are one way, [from, to] */
const meshFile = (rects: IRect[], links: Array<[number, number]> = []): INavMeshFile => {
  const vertices: number[] = [];
  const areas = rects.map(({ x0, y0, x1, y1, z }) => {
    const first = vertices.length / 3;
    vertices.push(x0, y0, z, x1, y0, z, x1, y1, z, x0, y1, z);
    return [first, first + 1, first + 2, first + 3];
  });
  return { format: 1, map: "test", vertices, areas, links: rects.map((_, i) => links.filter(([from]) => from === i).map(([, to]) => to)) };
};

const mesh = (rects: IRect[], links: Array<[number, number]> = []): INavMesh => {
  const built = buildNavMesh(meshFile(rects, links));
  if (!built) throw new Error("the test mesh was refused");
  return built;
};

const spread = (m: INavMesh, x: number, y: number, z: number, params = SMOKE_SPREAD): IFloorSpread => {
  const result = spreadOverFloor(m, x, y, z, params);
  if (!result) throw new Error("no spread");
  return result;
};

const cells = (s: IFloorSpread) => Array.from({ length: s.count }, (_, i) => ({ x: s.x[i], y: s.y[i], z: s.z[i], d: s.distance[i], area: s.area[i] }));

/** The most a last cell can add beyond the budget: a lone cell and its four margin strips */
const ONE_CELL = 8 * 8 + 4 * 16 * 8;
const circle = (radius: number) => Math.PI * radius * radius;

describe("spreadOverFloor", () => {
  const flat = mesh([{ x0: -1000, y0: -1000, x1: 1000, y1: 1000, z: 0 }]);

  it("on a flat floor keeps the area of the circle, as a disc around the burst point", () => {
    const s = spread(flat, 3, -2, 1);
    expect(s.drawnArea).toBeGreaterThanOrEqual(circle(144));
    expect(s.drawnArea).toBeLessThan(circle(144) + ONE_CELL);
    expect(s.capped).toBe(false);
    expect(s.spilled).toBe(false);
    expect(s.floorZ).toBe(0);
    // A disc: the cells reach about 144 minus the 16-unit margin in every direction
    const all = cells(s);
    const extent = (f: (c: { x: number; y: number }) => number) => Math.max(...all.map(f));
    for (const reach of [extent(c => c.x - 3), extent(c => 3 - c.x), extent(c => c.y + 2), extent(c => -2 - c.y)]) {
      expect(reach).toBeGreaterThan(115);
      expect(reach).toBeLessThan(140);
    }
    for (const c of all) expect(Math.hypot(c.x - 3, c.y + 2)).toBeLessThan(144);
  });

  it("sorts the cells by walking distance, so the growth takes a prefix", () => {
    const s = spread(flat, 0, 0, 0);
    for (let i = 1; i < s.count; i++) expect(s.distance[i]).toBeGreaterThanOrEqual(s.distance[i - 1]);
    expect(s.reach).toBe(s.distance[s.count - 1]);
    expect(cellsWithin(s, s.reach)).toBe(s.count);
    expect(cellsWithin(s, -1)).toBe(0);
    const half = cellsWithin(s, s.reach / 2);
    expect(half).toBeGreaterThan(0);
    expect(half).toBeLessThan(s.count);
    expect(s.distance[half - 1]).toBeLessThanOrEqual(s.reach / 2);
    expect(s.distance[half]).toBeGreaterThan(s.reach / 2);
  });

  it("in a corridor makes a longer shape of the same area, never beyond the walking cap", () => {
    // 128 units between the walls: the mesh is 96 wide (16 kept from each wall)
    const corridor = mesh([{ x0: -1000, y0: -48, x1: 1000, y1: 48, z: 0 }]);
    const s = spread(corridor, 0, 0, 0);
    const all = cells(s);
    const along = Math.max(...all.map(c => Math.abs(c.x)));
    const across = Math.max(...all.map(c => Math.abs(c.y)));
    expect(along).toBeGreaterThan(200);
    expect(along).toBeLessThanOrEqual(SMOKE_SPREAD.maxWalk);
    expect(across).toBeLessThanOrEqual(48);
    expect(s.reach).toBeGreaterThan(spread(flat, 0, 0, 0).reach + 50);
    expect(s.reach).toBeLessThanOrEqual(SMOKE_SPREAD.maxWalk);
    // A narrower one (96 between the walls) would need more than the cap: it stops short of its area
    const narrow = spread(mesh([{ x0: -1000, y0: -32, x1: 1000, y1: 32, z: 0 }]), 0, 0, 0);
    expect(narrow.capped).toBe(true);
    expect(narrow.drawnArea).toBeLessThan(circle(144));
    expect(narrow.reach).toBeLessThanOrEqual(SMOKE_SPREAD.maxWalk);
    expect(narrow.reach).toBeGreaterThan(SMOKE_SPREAD.maxWalk - 8);
  });

  it("never crosses a wall: the floor beyond it stays clear even within reach", () => {
    // A wall 32 units thick between two floors at the same height, the narrowest gap the meshes leave
    const rooms = mesh([
      { x0: -600, y0: -600, x1: 0, y1: 600, z: 0 },
      { x0: 32, y0: -600, x1: 600, y1: 600, z: 0 },
    ]);
    const s = spread(rooms, -40, 0, 0);
    expect(s.count).toBeGreaterThan(0);
    for (const c of cells(s)) {
      expect(c.area).toBe(0);
      expect(c.x).toBeLessThanOrEqual(0);
    }
    // Through a doorway (a linked area across the wall) it does flow into the next room
    const door = mesh(
      [
        { x0: -600, y0: -600, x1: 0, y1: 600, z: 0 },
        { x0: 32, y0: -600, x1: 600, y1: 600, z: 0 },
        { x0: 0, y0: -24, x1: 32, y1: 24, z: 0 },
      ],
      [[0, 2], [2, 0], [2, 1], [1, 2]]
    );
    const through = cells(spread(door, -40, 0, 0));
    const beyond = through.filter(c => c.area === 1);
    expect(beyond.length).toBeGreaterThan(0);
    // and what it reaches there it reaches by walking through the door: never less than the shortest path
    // crossing the doorway's middle line (x = 16, |y| <= 24)
    const viaDoor = (x: number, y: number) => {
      let best = Infinity;
      for (let py = -24; py <= 24; py += 0.5) best = Math.min(best, Math.hypot(16 + 40, py) + Math.hypot(x - 16, y - py));
      return best;
    };
    for (const c of beyond) expect(c.d).toBeGreaterThanOrEqual(viaDoor(c.x, c.y) - 1);
  });

  it("does not fill a floor above, even one inside the height window and linked", () => {
    const rects = [
      { x0: -600, y0: -600, x1: 600, y1: 600, z: 0 },
      // A balcony 60 units up over the burst point
      { x0: -100, y0: -100, x1: 100, y1: 100, z: 60 },
    ];
    for (const links of [[], [[0, 1], [1, 0]]] as Array<Array<[number, number]>>) {
      const s = spread(mesh(rects, links), 10, 10, 2);
      expect(s.floorZ).toBe(0);
      for (const c of cells(s)) {
        expect(c.area).toBe(0);
        expect(c.z).toBe(0);
      }
    }
  });

  it("drops off a ledge only along a link, and never climbs it", () => {
    const rects = [
      { x0: -600, y0: -600, x1: 0, y1: 600, z: 60 },
      { x0: 0, y0: -600, x1: 600, y1: 600, z: 0 },
    ];
    const dropDown = mesh(rects, [[0, 1]]);
    const fromTop = cells(spread(dropDown, -40, 0, 60));
    expect(fromTop.some(c => c.area === 1)).toBe(true);
    const fromBottom = cells(spread(dropDown, 40, 0, 0));
    expect(fromBottom.every(c => c.area === 1)).toBe(true);
    const noLink = cells(spread(mesh(rects), -40, 0, 60));
    expect(noLink.every(c => c.area === 0)).toBe(true);
  });

  it("spills from a box top with no way down onto the floor below", () => {
    const box = mesh([
      { x0: -600, y0: -600, x1: 600, y1: 600, z: 0 },
      { x0: -24, y0: -24, x1: 24, y1: 24, z: 50 },
    ]);
    const s = spread(box, 0, 0, 52);
    expect(s.spilled).toBe(true);
    expect(s.floorZ).toBe(50);
    const all = cells(s);
    expect(all.some(c => c.area === 1)).toBe(true);
    expect(all.some(c => c.area === 0)).toBe(true);
    expect(s.drawnArea).toBeGreaterThanOrEqual(circle(144));
  });

  it("gives null with no floor under or near the burst point", () => {
    expect(spreadOverFloor(flat, 5000, 5000, 0, SMOKE_SPREAD)).toBeNull();
    // Off the edge of the floor: the nearest floor within 160 units, else none
    const room = mesh([{ x0: -100, y0: -100, x1: 100, y1: 100, z: 0 }]);
    expect(spreadOverFloor(room, 250, 0, 0, SMOKE_SPREAD)).not.toBeNull();
    expect(spreadOverFloor(room, 270, 0, 0, SMOKE_SPREAD)).toBeNull();
    expect(spreadOverFloor(flat, NaN, 0, 0, SMOKE_SPREAD)).toBeNull();
  });

  it("sizes fires by type: a molotov larger than an incendiary", () => {
    const molotov = spread(flat, 0, 0, 0, MOLOTOV_SPREAD);
    const incendiary = spread(flat, 0, 0, 0, INCENDIARY_SPREAD);
    expect(molotov.drawnArea).toBeGreaterThanOrEqual(circle(MOLOTOV_SPREAD.radius));
    expect(molotov.drawnArea).toBeLessThan(circle(MOLOTOV_SPREAD.radius) + ONE_CELL);
    expect(incendiary.drawnArea).toBeGreaterThanOrEqual(circle(INCENDIARY_SPREAD.radius));
    expect(incendiary.drawnArea).toBeLessThan(circle(INCENDIARY_SPREAD.radius) + ONE_CELL);
    // In a corridor each stops at its walking cap
    const corridor = mesh([{ x0: -1000, y0: -16, x1: 1000, y1: 16, z: 0 }]);
    expect(spread(corridor, 0, 0, 0, MOLOTOV_SPREAD).reach).toBeLessThanOrEqual(MOLOTOV_SPREAD.maxWalk);
    expect(spread(corridor, 0, 0, 0, INCENDIARY_SPREAD).reach).toBeLessThanOrEqual(INCENDIARY_SPREAD.maxWalk);
    expect(spread(corridor, 0, 0, 0, INCENDIARY_SPREAD).reach).toBeGreaterThan(INCENDIARY_SPREAD.maxWalk - 16);
  });

  it("finds an HE explosion inside the cloud, not one beside it or a floor above", () => {
    const s = spread(flat, 0, 0, 0);
    expect(touchesCells(s, 50, 50, 10, 24, 120)).toBe(true);
    expect(touchesCells(s, 400, 0, 10, 24, 120)).toBe(false);
    expect(touchesCells(s, 50, 50, 300, 24, 120)).toBe(false);
  });
});

describe("growthShare", () => {
  it("eases from 0 to 1 over the growth time, quickly at first", () => {
    expect(growthShare(0, 1)).toBe(0);
    expect(growthShare(-1, 1)).toBe(0);
    expect(growthShare(0.5, 1)).toBeCloseTo(0.875);
    expect(growthShare(1, 1)).toBe(1);
    expect(growthShare(5, 1)).toBe(1);
    expect(growthShare(0.1, 0)).toBe(1);
  });
});

describe("buildNavMesh", () => {
  const good = meshFile([{ x0: 0, y0: 0, x1: 100, y1: 100, z: 0 }, { x0: 100, y0: 0, x1: 200, y1: 100, z: 0 }], [[0, 1]]);

  it("builds a mesh with links made two way", () => {
    const m = buildNavMesh(good);
    expect(m).not.toBeNull();
    expect(m?.areas).toHaveLength(2);
    expect(m?.areas[0].neighbours).toEqual([1]);
    expect(m?.areas[1].neighbours).toEqual([0]);
    expect(m?.areas[1]).toMatchObject({ minX: 100, maxX: 200, minY: 0, maxY: 100, minZ: 0, maxZ: 0 });
  });

  it("refuses a malformed file with null, never throws", () => {
    const broken: unknown[] = [
      null,
      undefined,
      "mesh",
      42,
      [],
      {},
      { ...good, format: 2 },
      { ...good, format: undefined },
      { ...good, map: 7 },
      { ...good, areas: undefined },
      { ...good, areas: [] },
      { ...good, areas: "0,1,2" },
      { ...good, areas: [[0, 1, 2, 3], [4, 5]] },
      { ...good, areas: [[0, 1, 2, 3], [4, 5, 6, 99]] },
      { ...good, areas: [[0, 1, 2, 3], [4, 5, 6, "7"]] },
      { ...good, areas: [[0, 1, 2, 3], [4, 5, 6, 7.5]] },
      { ...good, areas: [[0, 1, 2, 3], null] },
      { ...good, vertices: undefined },
      { ...good, vertices: good.vertices.slice(1) },
      { ...good, vertices: good.vertices.map((v, i) => (i === 4 ? "100" : v)) },
      { ...good, vertices: good.vertices.map((v, i) => (i === 4 ? Infinity : v)) },
      { ...good, vertices: good.vertices.map((v, i) => (i === 4 ? 1e12 : v)) },
      { ...good, links: undefined },
      { ...good, links: [[1]] },
      { ...good, links: [[1], [5]] },
      { ...good, links: [[1], ["0"]] },
      { ...good, links: [[1], null] },
    ];
    for (const json of broken) {
      expect(() => buildNavMesh(json)).not.toThrow();
      expect(buildNavMesh(json)).toBeNull();
    }
  });
});
