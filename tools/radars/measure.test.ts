// What check-radars.ts and fit-radar.ts measure with. Run with npm test in tools/ (Node's own runner).

import assert from "node:assert/strict";
import { test } from "node:test";
import { countShares, drawnMask, entryKeys, floorImage, grow, mainImage, type Mesh, MeshFit, type Picture, rasterMesh, toPixel } from "./measure.ts";

/** A picture filled with one colour, with a rectangle of another */
function picture(width: number, height: number, fill: number[], block: { x0: number; y0: number; x1: number; y1: number; rgba: number[] }): Picture {
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const inside = x >= block.x0 && x < block.x1 && y >= block.y0 && y < block.y1;
      data.set(inside ? block.rgba : fill, (y * width + x) * 4);
    }
  return { width, height, data };
}
const count = (mask: Uint8Array) => mask.reduce((n, v) => n + v, 0);

test("a transparent pixel is never floor; in a transparent picture, every other pixel is", () => {
  const pic = picture(8, 8, [0, 0, 0, 0], { x0: 2, y0: 2, x1: 5, y1: 4, rgba: [10, 10, 10, 255] });
  const mask = drawnMask(pic);
  assert.equal(count(mask), 6);
  assert.equal(mask[2 * 8 + 2], 1);
  assert.equal(mask[0], 0);
});

test("in a picture with an opaque border, its colour and colours close to it are background", () => {
  const dark = picture(10, 10, [20, 20, 20, 255], { x0: 3, y0: 3, x1: 7, y1: 7, rgba: [120, 130, 140, 255] });
  assert.equal(count(drawnMask(dark)), 16);
  // A floor only a few steps from the background is taken for it: why dark floors score low
  const close = picture(10, 10, [20, 20, 20, 255], { x0: 3, y0: 3, x1: 7, y1: 7, rgba: [30, 30, 30, 255] });
  assert.equal(count(drawnMask(close)), 0);
});

test("a mostly transparent picture has no background colour: a faint frame or stray edge pixels are not one", () => {
  // A transparent picture with a grey floor and a faint grey frame of the same colour on three sides, its top
  // row transparent, as Nuke's (a quarter of its border transparent)
  const pic = picture(10, 10, [0, 0, 0, 0], { x0: 3, y0: 3, x1: 7, y1: 7, rgba: [60, 60, 60, 255] });
  for (let i = 0; i < 10; i++) pic.data.set([60, 60, 60, 67], (9 * 10 + i) * 4);
  for (let y = 1; y < 9; y++) for (const x of [0, 9]) pic.data.set([60, 60, 60, 67], (y * 10 + x) * 4);
  const mask = drawnMask(pic);
  // The floor counts in full; the frame is drawn too, at the very edge, which no game reaches
  assert.equal(mask[5 * 10 + 5], 1);
  assert.equal(count(mask), 16 + 26);
  // The same picture with every border pixel painted (a Workshop radar) takes the frame's colour as its background
  for (let i = 0; i < 10; i++) pic.data.set([60, 60, 60, 200], i * 4);
  assert.equal(count(drawnMask(pic)), 0);
});

test("grow marks every pixel within the radius of a marked one", () => {
  const mask = new Uint8Array(25);
  mask[12] = 1; // the centre of 5 by 5
  assert.equal(count(grow(mask, 5, 5, 1)), 9);
  assert.equal(count(grow(mask, 5, 5, 2)), 25);
});

test("a game position lands on the pixel the viewer draws it on; a two-floor map picks the floor by height", () => {
  const r = { image: "de_nuke.png", pos_x: -3453, pos_y: 2887, scale: 7, floors: [{ name: "default", image: "de_nuke.png", altitude_min: -495, altitude_max: 10000 }, { name: "lower", image: "de_nuke_lower.png", altitude_min: -10000, altitude_max: -495 }] };
  assert.deepEqual(toPixel(r, -3453, 2887), [0, 0]);
  assert.deepEqual(toPixel(r, -3453 + 7 * 100.5, 2887 - 7 * 10), [100, 10]);
  assert.equal(floorImage(r, 0), "de_nuke.png");
  assert.equal(floorImage(r, -600), "de_nuke_lower.png");
  assert.equal(floorImage({ ...r, floors_within: [0, 0, 9, 9] }, -600), "de_nuke.png", "floors of one building: the map's own picture");
  assert.equal(floorImage({ ...r, floors: undefined }, -600), "de_nuke.png");
  // The picture the positions of its main floor are drawn on: ours on a map whose storeys are drawn all over it
  const drawn = { ...r, floors: r.floors.map((f) => ({ ...f, image: f.name === "default" ? "de_nuke_main.png" : f.image })) };
  assert.deepEqual([r, drawn, { ...drawn, floors_within: [0, 0, 9, 9] }, { ...r, floors: undefined }].map(mainImage), ["de_nuke.png", "de_nuke_main.png", "de_nuke.png", "de_nuke.png"]);
  assert.equal(mainImage(drawn), floorImage(drawn, 0));
});

test("a demo asks for the entry of its Workshop item first, then the map name (ADR-006)", () => {
  assert.deepEqual(entryKeys("de_lake", "3070563536"), ["de_lake@3070563536", "de_lake"]);
  assert.deepEqual(entryKeys("de_rooftop", "de_rooftop"), ["de_rooftop"]);
  assert.deepEqual(entryKeys("de_inferno", null), ["de_inferno"]);
});

test("positions are counted on the floor, off it, or outside the picture", () => {
  const near = new Uint8Array(16);
  near[5] = 1;
  const at = (px: number, py: number) => ({ px, py, near, width: 4, height: 4 });
  assert.deepEqual(countShares([at(1, 1), at(2, 1), at(-1, 0), at(4, 0)]), { positions: 4, onFloor: 1, offFloor: 1, outside: 2 });
});

test("the fit finds the numbers that put a square mesh on a square drawn floor", () => {
  // The floor: a square mesh from (0, 0) to (1024, 1024) in game units
  const mesh: Mesh = { vertices: [0, 0, 0, 1024, 0, 0, 1024, 1024, 0, 0, 1024, 0], areas: [[0, 1, 2, 3]] };
  // The radar: a 128 pixel picture with the floor drawn from pixel 32 to 96, so 16 units a pixel
  const pic = picture(128, 128, [0, 0, 0, 0], { x0: 32, y0: 32, x1: 96, y1: 96, rgba: [200, 200, 200, 255] });
  const right = { pos_x: -512, pos_y: 1536, scale: 16 };
  const fit = new MeshFit(pic, rasterMesh(mesh));
  const given = fit.score(right);
  assert.ok(given.meshOnFloor > 0.99 && given.floorCovered > 0.99, JSON.stringify(given));
  // A scale twice too big puts the mesh in a quarter of the floor: it scores low one way
  assert.ok(fit.score({ ...right, scale: 32 }).floorCovered < 0.5);
  // Both sides are grown on purpose (2 pixels, 2 cells), so on a floor only 64 pixels wide every scale from
  // 1024 / 68 to 1088 / 64 scores full marks; on a real radar, 500 pixels or more, that range is under 1%
  const best = fit.fit();
  assert.ok(best.meshOnFloor > 0.99 && best.floorCovered > 0.99, JSON.stringify(best));
  assert.ok(best.scale >= 1024 / 68 - 0.01 && best.scale <= 1088 / 64 + 0.01, `scale ${best.scale}`);
  assert.ok(Math.abs(best.pos_x - right.pos_x) < 4 * 16 && Math.abs(best.pos_y - right.pos_y) < 4 * 16, `${best.pos_x} ${best.pos_y}`);
});

test("given a start, the fit never reports worse than it, even when drawn water the mesh lacks pulls the extents apart", () => {
  const mesh: Mesh = { vertices: [0, 0, 0, 1024, 0, 0, 1024, 1024, 0, 0, 1024, 0], areas: [[0, 1, 2, 3]] };
  const right = { pos_x: -512, pos_y: 1536, scale: 16 };
  // The floor drawn from pixel 32 to 96, plus a strip of water the mesh does not cover, narrow then wide
  for (const water of [6, 28]) {
    const pic = picture(128, 128, [0, 0, 0, 0], { x0: 32, y0: 32, x1: 96 + water, y1: 96, rgba: [200, 200, 200, 255] });
    const fit = new MeshFit(pic, rasterMesh(mesh));
    const given = fit.score(right);
    const best = fit.fit(right);
    assert.ok(best.f1 >= given.f1, `water ${water}: fit ${best.f1} given ${given.f1}`);
    // The mesh stays on the drawn floor: the fit does not move it onto the water
    assert.ok(given.meshOnFloor > 0.99, JSON.stringify(given));
  }
});
