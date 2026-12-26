import assert from "node:assert/strict";
import { test } from "node:test";
import { drawBesideRadar, drawStorey, groundMask, heightsOf, keepApart, pictureOf } from "./draw-floors.ts";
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

// Two storeys on a radar of value 80: the street over pixels 2 to 9 of each line, the balcony over 6 to 13
const strip = (from: number, to: number) => Uint8Array.from({ length: 400 }, (_, i) => (i % 20 >= from && i % 20 <= to ? 1 : 0));
const [street, balcony] = [strip(2, 9), strip(6, 13)];
const opaque = (value: number): Picture => {
  const pic = picture(value);
  return { ...pic, data: pic.data.map((v, i) => (i % 4 === 3 ? 255 : v)) };
};
const line = (pic: Picture) => Array.from({ length: 20 }, (_, x) => at(pic, x, 10));
const alphas = (pic: Picture) => Array.from({ length: 20 }, (_, x) => pic.data[(10 * 20 + x) * 4 + 3]);

test("beside what the radar shows, the highest storey keeps its picture and the one under it is drawn", () => {
  const base = opaque(80);
  const lower = drawBesideRadar(base, [street, balcony], () => true, 0);
  // Outside, the street where only it is, the street under the balcony up to its edge, the balcony alone, outside
  assert.deepEqual(line(lower), [80, 80, 80, 80, 80, 80, 112, 112, 112, 205, 0, 0, 0, 0, 80, 80, 80, 80, 80, 80]);
  assert.deepEqual(alphas(lower).slice(10, 14), [0, 0, 0, 0], "nothing of it where only the balcony is");
  const upper = drawBesideRadar(base, [street, balcony], () => true, 1);
  assert.deepEqual(line(upper), [80, 80, 0, 0, 0, 0, 80, 80, 80, 80, 80, 80, 80, 80, 80, 80, 80, 80, 80, 80]);
  assert.equal(at(base, 7, 10), 80, "the map's own picture is not touched");
});

test("a storey the radar does not show is drawn, and the one under it keeps the radar's picture", () => {
  const roof = strip(6, 13);
  const lower = drawBesideRadar(opaque(80), [street, roof], (k) => k === 0, 0);
  assert.deepEqual(line(lower), [80, 80, 80, 80, 80, 80, 80, 80, 80, 80, 0, 0, 0, 0, 80, 80, 80, 80, 80, 80]);
  const upper = drawBesideRadar(opaque(80), [street, roof], (k) => k === 0, 1);
  assert.deepEqual(line(upper), [80, 80, 0, 0, 0, 0, 205, 112, 112, 112, 112, 112, 112, 205, 80, 80, 80, 80, 80, 80]);
});

test("a storey's ground the radar draws nearly black is a little lighter, and nothing else is", () => {
  const dark = opaque(20);
  const upper = drawBesideRadar(dark, [street, balcony], () => true, 1);
  assert.deepEqual(line(upper).slice(4, 16), [0, 0, 56, 56, 56, 56, 56, 56, 56, 56, 20, 20]);
  const shades = [0, 40, 69, 70].map((v) => at(drawBesideRadar(opaque(v), [street, balcony], () => true, 1), 7, 10));
  assert.deepEqual(shades, [50, 61, 70, 70], "darker stays darker");
  // Inside walls it is written over the radar's, which stays where it is light enough
  assert.deepEqual(alphas(drawBesideRadar(dark, [street, balcony], () => true, 1, [4, 1, 12, 19])).slice(4, 14), [255, 255, 255, 255, 255, 255, 255, 255, 0, 0]);
});

test("inside walls the picture lies over the radar's: only what differs from it is in it", () => {
  const lower = drawBesideRadar(opaque(80), [street, balcony], () => true, 0, [4, 1, 12, 19]);
  // Nothing outside the walls, nor where the radar shows the street; the viewer's background where only the balcony is
  assert.deepEqual(alphas(lower), [0, 0, 0, 0, 0, 0, 255, 255, 255, 255, 255, 255, 0, 0, 0, 0, 0, 0, 0, 0]);
  assert.deepEqual(line(lower).slice(6, 12), [112, 112, 112, 205, 18, 18]);
  assert.equal(lower.data[7 * 4 + 3], 0, "above the walls");
  // The street goes on beyond the walls: they are no edge of it
  assert.equal(at(drawBesideRadar(opaque(80), [street, balcony], () => true, 0, [7, 1, 12, 19]), 7, 10), 112);
});

test("a map says how its storeys are drawn, and one drawn whole needs walls", () => {
  const storeys = [{ name: "default", from: 0, to: 100 }, { name: "higher1", from: 100, to: 200, notOnRadar: true }];
  const beside = pictureOf({ map: "x", radarShowsHighest: true, storeys, reason: "" }, 1, opaque(80), [street, balcony]);
  assert.equal(at(beside, 7, 10), 112, "the storey that is not on the radar");
  // The radar shows the balcony, but the street in one place (pixels 8 and 9)
  const drawn = { map: "x", radarShowsHighest: true, radarShows: [{ within: [8, 0, 20, 20] as const, storey: "default" }], storeys: [storeys[0], { ...storeys[1], notOnRadar: false }], reason: "" };
  assert.deepEqual(line(pictureOf(drawn, 0, opaque(80), [street, balcony])).slice(6, 12), [112, 112, 80, 80, 0, 0], "the street");
  assert.deepEqual(line(pictureOf(drawn, 1, opaque(80), [street, balcony])).slice(6, 12), [80, 80, 112, 112, 112, 112], "the balcony");
  const whole = pictureOf({ map: "x", walls: [1, 1, 19, 19], storeys, reason: "" }, 1, opaque(80), [street, balcony]);
  assert.equal(at(whole, 3, 10), 24, "the radar darker around it");
  assert.throws(() => pictureOf({ map: "x", storeys, reason: "" }, 0, opaque(80), [street, balcony]), /radarShowsHighest/);
});

/** By how much two pictures differ as the viewer compares them: the mean of every second pixel of the square at (x, y), over a background of 18 */
const between = (one: Picture, two: Picture, x: number, y: number) => {
  const light = (pic: Picture, i: number) => 18 + ((pic.data[i] - 18) * pic.data[i + 3]) / 255;
  return [0, 2].flatMap((dy) => [0, 2].map((dx) => ((y + dy) * 20 + x + dx) * 4)).reduce((sum, i) => sum + light(one, i) - light(two, i), 0) / 4;
};
/** Pictures of one value a pixel of a line, 0 for nothing; every line the same */
const lines = (...values: number[]): Picture => ({ width: 20, height: 20, data: Uint8Array.from({ length: 1600 }, (_, i) => (i % 4 === 3 ? (values[(i >> 2) % 20] ? 255 : 0) : values[(i >> 2) % 20] ?? 0)) });

test("where a street and the roof beside it even out, the one that needs the least of it is made lighter", () => {
  // In the square from pixel 8 on, the street up to pixel 9 and the roof from 10: 65 and nothing, nothing and 84
  const [ground, roof] = [strip(2, 9), strip(10, 17)];
  const all = Array.from({ length: 20 }, (_, x) => x);
  const pictures = [lines(...all.map((x) => (x >= 2 && x <= 9 ? 65 : 0))), lines(...all.map((x) => (x >= 10 && x <= 17 ? 84 : 0)))];
  assert.ok(Math.abs(between(pictures[0], pictures[1], 8, 8)) <= 25, "taken for the same before");
  keepApart(opaque(80), pictures, [ground, roof]);
  assert.ok(between(pictures[1], pictures[0], 8, 8) > 25);
  assert.deepEqual(line(pictures[0]).slice(4, 12), [65, 65, 65, 65, 65, 65, 0, 0], "the street as it was");
  assert.deepEqual(line(pictures[0]).slice(0, 4), [0, 0, 72, 72], "but at its other end, half a square of it, where it passed for nothing");
  assert.deepEqual(line(pictures[1]).slice(8, 17), [0, 0, 119, 119, 84, 84, 84, 84, 84], "the roof lighter in that square alone");
  const before = pictures.map((pic) => pic.data.slice());
  keepApart(opaque(80), pictures, [ground, roof]);
  assert.deepEqual(pictures.map((pic) => pic.data), before, "apart already, nothing changes");
});

test("ground the viewer looks at no pixel of has its square to itself", () => {
  // The street's last pixel, 8, is in the square from pixel 5 on 4: here the square from 8 on has it at 9 alone, an odd one
  const [edge, nothing] = [Uint8Array.from({ length: 400 }, (_, i) => (i % 20 === 9 ? 1 : 0)), new Uint8Array(400)];
  // The radar's wall beside it goes from the picture of the storey that has no ground there
  const wall = [opaque(120), opaque(120)];
  keepApart(opaque(120), wall, [edge, nothing]);
  assert.deepEqual([line(wall[0]).slice(7, 13), line(wall[1]).slice(7, 13)], [[120, 120, 120, 120, 120, 120], [120, 18, 18, 18, 18, 120]]);
  // With nothing there on either, the ground is widened to its square
  const empty = Array.from({ length: 20 }, () => 0);
  const bare = [lines(...empty.map((_, x) => (x === 9 ? 112 : 0))), lines(...empty)];
  keepApart(opaque(80), bare, [edge, nothing]);
  assert.deepEqual(line(bare[0]).slice(7, 13), [0, 112, 112, 112, 112, 0]);
});

test("over the radar's own picture only the squares that need it are drawn, inside the walls alone", () => {
  // Black on the radar, the street passes for nothing: from pixel 4 on, where the walls begin
  const blank: Picture = { ...picture(0) };
  const upper = drawStorey(opaque(16), new Uint8Array(400), [4, 4, 16, 16]);
  keepApart(opaque(16), [blank, upper], [strip(0, 9), new Uint8Array(400)], [4, 4, 16, 16]);
  assert.deepEqual(alphas(blank), Array.from({ length: 20 }, (_, x) => (x >= 4 && x <= 9 ? 255 : 0)));
  const light = line(blank);
  assert.ok(light[4] > 16 + 10 && light[8] > light[4], `${light[4]}, and ${light[8]} where the street is half the square`);
  // Both on the same ground, they stay alike
  const both = [opaque(80), opaque(80)];
  keepApart(opaque(80), both, [street, street]);
  assert.deepEqual(both.map(line), [line(opaque(80)), line(opaque(80))]);
});

test("the lowest and the highest storey take every height below and above", () => {
  assert.deepEqual(heightsOf([{ name: "lower", from: -400, to: -150 }, { name: "default", from: -150, to: 20 }, { name: "higher1", from: 20, to: 150 }]), [[-16384, -150], [-150, 20], [20, 16384]]);
});
