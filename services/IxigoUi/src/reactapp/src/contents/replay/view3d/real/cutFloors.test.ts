import { INavArea } from "../../floor/navMesh";
import { IMapFloor } from "../../floors/mapFloors";
import { cutFloors, EDGE, placesBeen } from "./cutFloors";

const area = (x: number, y: number, z: number, size = 64): INavArea => ({ minX: x, maxX: x + size, minY: y, maxY: y + size, minZ: z, maxZ: z }) as INavArea;
/** 1024 units a side, its north west corner at 0, 0 */
const radar = { pos_x: 0, pos_y: 0, scale: 1, width: 1024, height: 1024 };
const within = { min: [-5000, -5000, 0], max: [5000, 5000, 0] };
const floor = (number: number, from: number, to: number): IMapFloor => ({ number, from, to, image: "" });
const NOBODY = new Set<string>();

/** The height of the ground a floor is cut by at a place; null where all is taken away */
const heightAt = (floors: ReturnType<typeof cutFloors>, index: number, x: number, y: number) => {
  const [west, south, width, height] = floors.area;
  const column = Math.floor(((x - west) / width) * floors.across);
  const row = Math.floor(((y - south) / height) * floors.along);
  const z = floors.grids[index][row * floors.across + column];
  return z < -1e5 || z - Math.floor(z) > EDGE ? null : Math.floor(z);
};

describe("the heights a real map is cut by", () => {
  it("go on around the ground, not over the whole world", () => {
    const cut = cutFloors([area(400, -400, 10)], radar, [], NOBODY, within);
    expect([cut.grids.length, cut.main]).toEqual([1, 0]);
    expect(heightAt(cut, 0, 430, -370)).toBe(10);
    expect(heightAt(cut, 0, 700, -370)).toBe(10);
    expect(heightAt(cut, 0, 1200, -370)).toBeNull();
    // As far to every side: 560 units from the ground's corner, along the diagonal too
    expect([heightAt(cut, 0, 464 + 370, -400 - 370), heightAt(cut, 0, 464 + 420, -400 - 420)]).toEqual([10, null]);
    // No more than a margin around the radar's picture
    expect(cut.area[0]).toBe(-256);
    expect(cut.area[2]).toBeLessThan(1600);
  });

  it("take the higher of a step and the ground beside it", () => {
    const cut = cutFloors([area(400, -400, 10), area(430, -400, 40)], radar, [], NOBODY, within);
    expect(heightAt(cut, 0, 440, -370)).toBe(40);
  });

  it("take a roof only when somebody was on it", () => {
    const areas = [area(400, -400, 10), area(400, -400, 200)];
    expect(heightAt(cutFloors(areas, radar, [], NOBODY, within), 0, 430, -370)).toBe(10);
    const walked = (z: number) => placesBeen([{ x: [430], y: [-370], z: [z], alive: [1], team: [2] }] as never, 1);
    expect(heightAt(cutFloors(areas, radar, [], walked(200), within), 0, 430, -370)).toBe(200);
    expect(heightAt(cutFloors(areas, radar, [], walked(10), within), 0, 430, -370)).toBe(10);
  });

  it("are each floor's own, an upper one's only a little beyond the building it is in", () => {
    const floors = [floor(0, -1e9, 100), floor(1, 100, 1e9)];
    const areas = [area(400, -400, 10), area(400, -400, 200)];
    const cut = cutFloors(areas, { ...radar, floors_within: [350, 300, 500, 450] } as never, floors, NOBODY, within);
    expect([heightAt(cut, 0, 430, -370), heightAt(cut, 1, 430, -370)]).toEqual([10, 200]);
    expect([heightAt(cut, 0, 700, -370), heightAt(cut, 1, 700, -370)]).toEqual([10, null]);
    expect(cut.box).toEqual([350, -450, 500, -300]);
    expect(cut.heights).toEqual([[-1e5, 100], [100, 1e5]]);
  });
});
