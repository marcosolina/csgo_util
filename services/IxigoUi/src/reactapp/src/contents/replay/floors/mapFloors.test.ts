import { IRadarFloor } from "../../../services/radars";
import { floorIndexAt, floorLabel, mapFloors } from "./mapFloors";

const floor = (name: string, altitude_min: number, altitude_max: number): IRadarFloor => ({ name, image: `${name}.png`, altitude_min, altitude_max });
const numbersOf = (...floors: IRadarFloor[]) => mapFloors({ floors }).map((f) => f.number);

describe("the floors of a map", () => {
  it("are numbered from the main one, by their heights", () => {
    expect(numbersOf(floor("default", -495, 10000), floor("lower", -10000, -495))).toEqual([-1, 0]);
    expect(numbersOf(floor("default", -16384, 48), floor("higher1", 48, 214), floor("higher2", 214, 16384))).toEqual([0, 1, 2]);
    // Boulder calls its lower floor "higher1"
    expect(mapFloors({ floors: [floor("default", 62.8, 16384), floor("higher1", -16384, 62.8)] }).map((f) => [f.number, f.image])).toEqual([[-1, "higher1.png"], [0, "default.png"]]);
  });

  it("are none on a map with one floor, without floors or without a main one", () => {
    expect(mapFloors(null)).toEqual([]);
    expect(mapFloors({})).toEqual([]);
    expect(numbersOf(floor("default", -16384, 16384))).toEqual([]);
    expect(numbersOf(floor("a", 0, 1), floor("b", 1, 2))).toEqual([]);
  });

  it("take a height from their lowest up to the next floor, and the ends take the rest", () => {
    const palais = mapFloors({ floors: [floor("default", -100, 48), floor("higher1", 48, 214), floor("higher2", 214, 300)] });
    expect([-500, -100, 47.9, 48, 213, 214, 900].map((z) => floorIndexAt(palais, z))).toEqual([0, 0, 0, 1, 1, 2, 2]);
  });

  it("are written with a true minus sign", () => {
    expect([-1, 0, 2].map(floorLabel)).toEqual(["\u22121", "0", "2"]);
  });
});
