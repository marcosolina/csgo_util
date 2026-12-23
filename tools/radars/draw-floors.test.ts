import assert from "node:assert/strict";
import { test } from "node:test";
import { drawStorey, groundMask, heightsOf } from "./draw-floors.ts";
import type { Mesh, Picture } from "./measure.ts";

// Ten units a pixel, from (0, 200) down: a room at height 0 over x 50 to 100, y 50 to 100, and one above it at 150
const numbers = { pos_x: 0, pos_y: 200, scale: 10 };
const square = (x: number, y: number, side: number, z: number) => [x, y, z, x + side, y, z, x + side, y + side, z, x, y + side, z];
const mesh: Mesh = { vertices: [...square(50, 50, 50, 0), ...square(50, 100, 50, 150)], areas: [[0, 1, 2, 3], [4, 5, 6, 7]] };
const picture = (value: number): Picture => ({ width: 20, height: 20, data: new Uint8Array(20 * 20 * 4).fill(value) });
const at = (pic: Picture, x: number, y: number) => pic.data[(y * pic.width + x) * 4];

test("a storey's ground is the mesh between its heights, up to a player's radius around it", () => {
  const ground = groundMask(mesh, numbers, 20, 20, -50, 50);
  // x 50 to 100 is pixels 5 to 9; the middle of pixel 4 is 5 units away, of pixel 3 it is 15, of pixel 2 it is 25
  assert.deepEqual([2, 3, 4, 9, 10, 11, 12].map((x) => ground[12 * 20 + x]), [0, 1, 1, 1, 1, 1, 0]);
  // The room above is not in it: its middle, y 125, is pixel 7
  assert.equal(ground[7 * 20 + 7], 0);
  assert.equal(groundMask(mesh, numbers, 20, 20, 100, 200)[7 * 20 + 7], 1);
});

test("inside the walls only the storey's ground is drawn, and nothing outside them", () => {
  const base = picture(80);
  const drawn = drawStorey(base, groundMask(mesh, numbers, 20, 20, -50, 50), [1, 1, 19, 19]);
  assert.deepEqual([...drawn.data.slice(12 * 20 * 4, 12 * 20 * 4 + 4)], [0, 0, 0, 0], "outside the walls");
  assert.equal(at(drawn, 15, 12), 24, "inside them, no ground");
  assert.equal(at(drawn, 7, 12), 112, "the ground");
  assert.equal(at(drawn, 3, 12), 205, "its edge");
  assert.equal(at(base, 7, 12), 80, "the map's own picture is not touched");
});

test("the main storey keeps the radar's bomb site and its lines", () => {
  const base = picture(80);
  base.data.fill(190, (12 * 20 + 9) * 4, (12 * 20 + 10) * 4);
  const ground = groundMask(mesh, numbers, 20, 20, -50, 50);
  const drawn = drawStorey(base, ground, [1, 1, 19, 19], { site: [6, 11, 9, 14] });
  assert.equal(at(drawn, 7, 12), 80, "the site");
  assert.equal(at(drawn, 9, 12), 190, "a line");
  assert.equal(at(drawn, 10, 12), 112, "the ground beside them");
  assert.equal(at(drawStorey(base, ground, [1, 1, 19, 19]), 9, 12), 112, "another storey has no lines of the radar");
});

test("the lowest and the highest storey take every height below and above", () => {
  assert.deepEqual(heightsOf([{ name: "lower", from: -400, to: -150 }, { name: "default", from: -150, to: 20 }, { name: "higher1", from: 20, to: 150 }]), [[-16384, -150], [-150, 20], [20, 16384]]);
});
