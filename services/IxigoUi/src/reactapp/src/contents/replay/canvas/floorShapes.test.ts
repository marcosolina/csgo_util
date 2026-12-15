import { IReplayGrenade } from "../../../services/dem-manager/replayInterfaces";
import { buildNavMesh } from "../floor/navMesh";
import { IEffect } from "../playback/grenadeMoment";
import { effectLook, holeOpening } from "./drawEffects";
import { circleSpread, FloorShapes } from "./floorShapes";

const grenade = (extra: Partial<IReplayGrenade>): IReplayGrenade => ({
  type: "smoke",
  thrower: 0,
  throwTick: 1000,
  landTick: 1100,
  detonateTick: 1100,
  endTick: 2500,
  x: 0,
  y: 0,
  z: 0,
  path: [0, 0, 0],
  ...extra,
});

/** A flat square room of floor, 1000 units wide, centred on the origin */
const room = () =>
  buildNavMesh({ format: 1, map: "room", vertices: [-500, -500, 0, 500, -500, 0, 500, 500, 0, -500, 500, 0], areas: [[0, 1, 2, 3]], links: [[]] });

describe("floorShapes", () => {
  it("a disc of floor cells, nearest first, on the 8-unit grid, within its radius", () => {
    const disc = circleSpread(3, -5, 10, 144);
    expect(disc.count).toBeGreaterThan(1000);
    expect(disc.count).toBeLessThan(1100);
    for (let i = 1; i < disc.count; i++) expect(disc.distance[i]).toBeGreaterThanOrEqual(disc.distance[i - 1]);
    expect(disc.reach).toBeLessThanOrEqual(144);
    expect(disc.x[0] % 8).toBe(0);
    expect(disc.floorZ).toBe(10);
  });

  it("a shape over the floor where the map has a mesh, a disc without one or with no floor under the burst", () => {
    const smoke = grenade({});
    const withMesh = new FloorShapes(room(), [smoke]);
    expect(withMesh.shapeOf(smoke)?.onFloor).toBe(true);
    expect(new FloorShapes(null, [smoke]).shapeOf(smoke)?.onFloor).toBe(false);
    const far = grenade({ x: 5000, y: 5000 });
    const farShape = new FloorShapes(room(), [far]).shapeOf(far);
    expect(farShape?.onFloor).toBe(false);
    expect(farShape?.spread.count).toBeGreaterThan(0);
    expect(withMesh.shapeOf(grenade({ x: null, y: null }))).toBeNull();
  });

  it("each shape is worked out once", () => {
    const smoke = grenade({});
    const shapes = new FloorShapes(room(), [smoke]);
    expect(shapes.shapeOf(smoke)).toBe(shapes.shapeOf(smoke));
  });

  it("the HE grenades going off inside a smoke while it is up open a hole, not those outside it or after it", () => {
    const smoke = grenade({});
    const inside = grenade({ type: "he", detonateTick: 1500, endTick: 1500, x: 40, y: 0 });
    const outside = grenade({ type: "he", detonateTick: 1500, endTick: 1500, x: 400, y: 0 });
    const later = grenade({ type: "he", detonateTick: 3000, endTick: 3000, x: 0, y: 0 });
    const shapes = new FloorShapes(room(), [smoke, inside, outside, later]);
    const shape = shapes.shapeOf(smoke);
    expect(shape && shapes.holesOf(smoke, shape, 2500)).toEqual([inside]);
  });

  it("an HE going off just outside a cloud's cells but within 24 units of its drawn edge opens a hole in it too", () => {
    // without a mesh: a disc whose outermost cell is at x 144, drawn half a cell (4 units) beyond it
    const smoke = grenade({});
    const nearEdge = grenade({ type: "he", detonateTick: 1500, endTick: 1500, x: 170, y: 0 });
    const beyond = grenade({ type: "he", detonateTick: 1500, endTick: 1500, x: 180, y: 0 });
    const shapes = new FloorShapes(null, [smoke, nearEdge, beyond]);
    const shape = shapes.shapeOf(smoke);
    expect(shape && shapes.holesOf(smoke, shape, 2500)).toEqual([nearEdge]);
  });

  it("a hole is open for a second, then closes evenly over two", () => {
    const he = grenade({ type: "he", detonateTick: 1000 });
    expect(holeOpening(he, 999, 64)).toBe(0);
    expect(holeOpening(he, 1032, 64)).toBe(1);
    expect(holeOpening(he, 1128, 64)).toBeCloseTo(0.5);
    expect(holeOpening(he, 1192, 64)).toBe(0);
  });

  it("a smoke grows over a second, stays, fades from 18.5 s to its end shrinking a little; a fire fades in its last half second", () => {
    const smoke = (elapsed: number): IEffect => ({ grenade: grenade({}), at: { x: 0, y: 0 }, elapsed, duration: 22 * 64 });
    expect(effectLook(smoke(0), 64, true)).toEqual({ grown: 0, opacity: 0 });
    expect(effectLook(smoke(32), 64, true).grown).toBeCloseTo(0.875);
    expect(effectLook(smoke(640), 64, true)).toEqual({ grown: 1, opacity: 1 });
    const fading = effectLook(smoke(Math.round(20.25 * 64)), 64, true);
    expect(fading.opacity).toBeCloseTo(0.5);
    expect(fading.grown).toBeCloseTo(0.94);
    const fire = (elapsed: number): IEffect => ({ grenade: grenade({ type: "molotov" }), at: { x: 0, y: 0 }, elapsed, duration: 448 });
    expect(effectLook(fire(300), 64, false)).toEqual({ grown: 1, opacity: 1 });
    expect(effectLook(fire(432), 64, false).opacity).toBeCloseTo(0.5);
  });
});
