import { INavArea } from "../floor/navMesh";
import { IMapFloor } from "./mapFloors";
import { meshCells, sameGround } from "./meshCells";

const FLOORS: IMapFloor[] = [
  { number: -1, image: "lower.png", from: -1000, to: 0 },
  { number: 0, image: "main.png", from: 0, to: 1000 },
];

const square = (x: number, y: number, side: number, z: number): INavArea => {
  const xs = [x, x + side, x + side, x];
  const ys = [y, y, y + side, y + side];
  return { xs, ys, zs: xs.map(() => z), minX: x, maxX: x + side, minY: y, maxY: y + side, minZ: z, maxZ: z, neighbours: [], neighbourSet: new Set() };
};

it("marks the squares of each floor's own areas, up to the walls 48 units away", () => {
  // Squares of 40 units, ten by ten, from (0, 400) down
  const [lower, main] = meshCells([square(160, 160, 80, -50), square(0, 360, 40, 50)], { pos_x: 0, pos_y: 400, scale: 10, width: 40, height: 40 }, FLOORS);
  const marked = (cells: Uint8Array) => Array.from(cells).flatMap((cell, i) => (cell ? [[i % 10, Math.floor(i / 10)]] : []));
  // The area's own four squares, and one more each way
  expect(marked(lower.cells)).toHaveLength(16);
  expect(marked(lower.cells)[0]).toEqual([3, 3]);
  expect(marked(lower.cells)[15]).toEqual([6, 6]);
  // Cut at the picture's corner
  expect(marked(main.cells)).toEqual([[0, 0], [1, 0], [0, 1], [1, 1]]);
});

it("keeps the heights of each square's ground, from its lowest area to its highest", () => {
  const [lower] = meshCells([square(0, 0, 400, -300), square(160, 160, 80, -50)], { pos_x: 0, pos_y: 400, scale: 10, width: 40, height: 40 }, FLOORS);
  expect([lower.lowest[0], lower.highest[0]]).toEqual([-300, -300]);
  expect([lower.lowest[44], lower.highest[44]]).toEqual([-300, -50]);
});

it("keeps a room's own heights beside the stairs, and gives those only to the squares without ground", () => {
  // Stairs up to 100 beside a room at 0, on one floor
  const [ground] = meshCells([square(0, 0, 200, 0), square(200, 0, 80, 100)], { pos_x: 0, pos_y: 400, scale: 10, width: 40, height: 40 }, [{ number: 0, image: "main.png", from: -1000, to: 1000 }]);
  const at = (column: number, row: number) => [ground.lowest[row * 10 + column], ground.highest[row * 10 + column]];
  expect(at(4, 8)).toEqual([0, 0]);
  expect(at(5, 8)).toEqual([100, 100]);
  // Without ground, beside the room and over the stairs: the heights of both
  expect(at(5, 7)).toEqual([0, 100]);
  expect(at(7, 8)).toEqual([100, 100]);
  expect(at(9, 8)).toEqual([NaN, NaN]);
});

it("does not take two rooms of one colour over each other for the same ground", () => {
  const alike = [
    [Uint8Array.of(1, 1, 1, 1), Uint8Array.of(1, 1, 1, 0)],
    [Uint8Array.of(1, 1, 1, 0), Uint8Array.of(1, 1, 1, 1)],
  ];
  const ground = (lowest: number[], highest: number[]) => ({ columns: 4, rows: 1, cells: Uint8Array.of(1, 1, 1, 1), lowest: Float32Array.from(lowest), highest: Float32Array.from(highest) });
  // A storey over the other; stairs between the two; no lower ground at all; drawn differently
  const same = sameGround(alike, [ground([-100, -100, NaN, -10], [-100, -20, NaN, -10]), ground([50, 10, 50, 10], [50, 60, 50, 10])]);
  expect(Array.from(same[0][1])).toEqual([0, 1, 1, 0]);
  expect(Array.from(same[1][0])).toEqual([0, 1, 1, 0]);
  expect(Array.from(same[0][0])).toEqual([1, 1, 1, 1]);
  expect(sameGround(alike, null)).toEqual(alike);
});

it("takes everything outside the building the floors are of for one ground", () => {
  // Eight squares in a row, 32 pixels: the building from pixel 8 to 16 is squares 2 and 3
  const none = [new Uint8Array(8).fill(1), new Uint8Array(8)];
  const same = sameGround([none, [...none].reverse()], null, 8, [8, 0, 16, 4]);
  expect(Array.from(same[0][1])).toEqual([1, 1, 0, 0, 1, 1, 1, 1]);
  expect(Array.from(same[1][0])).toEqual([1, 1, 0, 0, 1, 1, 1, 1]);
});
