// What the builder makes of it: materials, thinner shapes, the cut from above, the files

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import zlib from "node:zlib";
import type { IVmat } from "../src/gltf.ts";
import { brightnessOf, onPicture } from "../src/light.ts";
import { placeOf, recipeOf } from "../src/materials.ts";
import { forAfar, NEAR, simplify } from "../src/simplify.ts";
import type { GameFiles } from "../src/files.ts";
import { type ISurface, markCuts, UNLIT, VERTEX, withoutLost } from "../src/surfaces.ts";
import { clampSide, inOrder, makeTextures, sideFor } from "../src/textures.ts";
import sharp from "sharp";
import { bySquare, packShape, PIECE, UV_STEP, writeMap } from "../src/write.ts";

const S = VERTEX.size;
const vertex = (x: number, y: number, z: number, more: Partial<Record<Exclude<keyof typeof VERTEX, "size" | "position">, number[]>> = {}) => {
  const v = new Array<number>(S).fill(0);
  v.splice(0, 3, x, y, z);
  const all = { normal: [0, 0, 1], uv: [x / 64, y / 64], light: [UNLIT, UNLIT], tint: [1, 1, 1], paint: [1, 1, 1, 1], blend: [0, 0, 0, 1], cut: [z], ...more };
  for (const [name, values] of Object.entries(all)) v.splice(VERTEX[name as "normal"], values.length, ...values);
  return v;
};
/** A flat floor of so many squares a side, 10 units each */
const floor = (side: number, x0 = 0, y0 = 0, z = 0) => {
  const vertices: number[] = [];
  const indices: number[] = [];
  for (let y = 0; y <= side; y++) for (let x = 0; x <= side; x++) vertices.push(...vertex(x0 + x * 10, y0 + y * 10, z));
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      const a = y * (side + 1) + x;
      indices.push(a, a + 1, a + side + 2, a, a + side + 2, a + side + 1);
    }
  }
  return { vertices: Float32Array.from(vertices), indices: Uint32Array.from(indices) };
};
const areaOf = (vertices: Float32Array, indices: Uint32Array) => {
  let area = 0;
  for (let i = 0; i < indices.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => indices[i + k] * S);
    area += ((vertices[b] - vertices[a]) * (vertices[c + 1] - vertices[a + 1]) - (vertices[c] - vertices[a]) * (vertices[b + 1] - vertices[a + 1])) / 2;
  }
  return area;
};
const surface = (made: { vertices: Float32Array; indices: Uint32Array }, more: Partial<ISurface> = {}): ISurface => ({ material: 0, vmat: { Name: "materials/a.vmat", ShaderName: "csgo_complex.vfx" }, recipe: recipeOf({ Name: "materials/a.vmat", ShaderName: "csgo_complex.vfx", TextureParams: { g_tColor: "a.vtex" } })!, far: made.indices, pieces: [0], ...made, ...more });

test("a flat floor becomes a few triangles over the same ground", () => {
  const { vertices, indices } = floor(20);
  const made = simplify(vertices, indices, { ...NEAR, distance: 0.2 });
  assert.ok(made.indices.length / 3 < 120, `${made.indices.length / 3} of ${indices.length / 3} triangles left`);
  assert.ok(Math.abs(areaOf(made.vertices, made.indices) - 200 * 200) < 1);
  const xs = Array.from({ length: made.vertices.length / S }, (_, i) => made.vertices[i * S]);
  assert.deepEqual([Math.min(...xs), Math.max(...xs)], [0, 200]);
});

test("what stands out is kept from near, and a texture's seam stays where it is", () => {
  const { vertices, indices } = floor(20);
  // A bump in the middle, and another picture from x = 100 on: its vertices there are double
  vertices[(10 * 21 + 5) * S + 2] = 6;
  const list = [...vertices];
  for (let i = 0; i < vertices.length / S; i++) if (i % 21 > 10) list[i * S + VERTEX.uv] += 5;
  const other = new Map<number, number>();
  const made = Uint32Array.from(indices, (i, at) => {
    const corners = [0, 1, 2].map((k) => indices[Math.floor(at / 3) * 3 + k]);
    if (!corners.some((c) => c % 21 > 10)) return i;
    if (i % 21 !== 10) return i;
    let twin = other.get(i);
    if (twin === undefined) {
      other.set(i, (twin = list.length / S));
      list.push(...list.slice(i * S, i * S + S));
      list[twin * S + VERTEX.uv] += 5;
    }
    return twin;
  });
  const thin = simplify(Float32Array.from(list), made, { ...NEAR, distance: 0.2 });
  assert.ok(thin.indices.length < indices.length / 2);
  const heights = Array.from({ length: thin.vertices.length / S }, (_, i) => thin.vertices[i * S + 2]);
  assert.equal(Math.max(...heights), 6);
  // No triangle takes one picture on both sides of the seam
  for (let i = 0; i < thin.indices.length; i += 3) {
    const corners = [0, 1, 2].map((k) => thin.indices[i + k] * S);
    const isRight = corners.some((c) => thin.vertices[c] > 100);
    for (const c of corners) assert.ok(Math.abs(thin.vertices[c + VERTEX.uv] - thin.vertices[c] / 64 - (isRight ? 5 : 0)) < 1e-4);
  }
});

test("from afar there is less, on the same vertices, and what is too small is left out", () => {
  const { vertices, indices } = floor(20);
  for (let i = 0; i < vertices.length; i += S) vertices[i + 2] = Math.sin(i) * 0.8;
  const speck = vertices.length / S;
  const all = Float32Array.from([...vertices, ...vertex(50, 50, 3), ...vertex(52, 50, 3), ...vertex(50, 52, 3)]);
  const far = forAfar(all, Uint32Array.from([...indices, speck, speck + 1, speck + 2]));
  assert.ok(far.length < indices.length / 3, `${far.length / 3} triangles from afar`);
  assert.ok(far.every((i) => i < speck));
});

test("small things are cut whole, by their foot; walls where the cut is", () => {
  const crate = (size: number, height: number) => Float32Array.from([...vertex(0, 0, 0), ...vertex(size, 0, 0), ...vertex(0, 0, height)]);
  const cutOf = (vertices: Float32Array, always = false) => {
    markCuts(vertices, Uint32Array.of(0, 1, 2), always);
    return [0, 1, 2].map((i) => vertices[i * S + VERTEX.cut]);
  };
  assert.deepEqual(cutOf(crate(60, 60)), [0, 0, 0]);
  assert.deepEqual(cutOf(crate(900, 60)), [0, 0, 60]);
  assert.deepEqual(cutOf(crate(60, 400)), [0, 0, 400]);
  assert.deepEqual(cutOf(crate(60, 60), true), [0, 0, 60]);
});

test("the light picture: coordinates that lead to nothing are taken away, and which scale is the map's", () => {
  const side = 8;
  const taken = new Uint8Array(side * side);
  taken[0] = 1;
  const lit = (u: number, v: number) => vertex(0, 0, 0, { light: [u, v] });
  const vertices = Float32Array.from([...lit(0.05, 0.05), ...lit(0.02, 0.02), ...lit(0.9, 0.9), ...lit(0.8, 0.9)]);
  const s = surface({ vertices, indices: Uint32Array.of(0, 1, 0, 2, 3, 2) }, { pieces: [0, 2] });
  assert.equal(onPicture([s], { taken, side }, [1, 1], false), 0.5);
  assert.equal(onPicture([s], { taken, side }, [0.1, 0.1], false), 1);
  onPicture([s], { taken, side }, [1, 1], true);
  assert.deepEqual([0, 1, 2, 3].map((i) => vertices[i * S + VERTEX.light] === UNLIT), [false, false, true, true]);
});

test("how light a map is, the sun included where it reaches", () => {
  const vertices = Float32Array.from(Array.from({ length: 40 }, () => vertex(0, 0, 0, { light: [0.5, 0.5] })).flat());
  const s = surface({ vertices, indices: Uint32Array.of(0, 1, 2) });
  const values = new Float32Array(4 * 3).fill(0.25);
  const sun = { direction: [0, 0, 1] as [number, number, number], colour: [2, 2, 2] as [number, number, number], channel: 0 };
  const dark = brightnessOf([s], { values, side: 2, reach: null }, [1, 1], sun);
  assert.ok(Math.abs(dark.mean - 0.25) < 1e-6);
  const sunny = brightnessOf([s], { values, side: 2, reach: new Uint8Array(2048 * 2048).fill(255) }, [1, 1], sun);
  assert.ok(Math.abs(sunny.mean - 2.25) < 1e-6 && Math.abs(sunny.high - 2.25) < 1e-6);
});

test("materials: layers mixed by their heights, their tints and borders", () => {
  const vmat: IVmat = {
    Name: "materials/wall.vmat",
    ShaderName: "csgo_environment_blend.vfx",
    IntParams: { F_BLEND_EFFECTS_2: 1, F_BORDER_BLEND_MODE_2: 3, g_bModelTint1: 0, g_bMetalness2: 0, g_nColorCorrectionMode1: 1, F_ENABLE_LAYER_3: 0, F_SHARED_COLOR_OVERLAY: 1, g_nColorOverlayTintMask: 4 },
    FloatParams: { g_flHeightMapScale1: 4, g_flBlendSoftness2: 0.05, g_fTextureColorContrast1: 0.7, g_flBorderSpread2: 0.2 },
    VectorParams: { g_vTextureColorTint1: [0.5, 0.25, 0.1, 0], g_vBorderTint2: [1, 0, 0, 0], g_vBorderLayerAmount2: [1, 0.5, 0, 0], g_vColorTint: [1, 1, 1, 0] },
    TextureParams: { g_tColor1: "c1.vtex", g_tColor2: "c2.vtex", g_tColor3: "c3.vtex", g_tHeight1: "h1.vtex", g_tHeight2: "h2.vtex", g_tNormal1: "n1.vtex", g_tSharedColorOverlay: "o.vtex" },
  };
  const recipe = recipeOf(vmat)!;
  assert.deepEqual([recipe.kind, recipe.blend, recipe.layers.length, recipe.tintKeeps], ["solid", "heights", 2, true]);
  const [first, second] = recipe.layers;
  assert.deepEqual([first.occlusion, first.height, first.tintMask, first.metal], [{ picture: "c1.vtex", channel: 3 }, { picture: "h1.vtex", channel: 0 }, { picture: "h1.vtex", channel: 1 }, { picture: "h1.vtex", channel: 3 }]);
  // A layer's own tint is light already; the border's is as a screen has it
  assert.deepEqual([first.correct.tint, first.correct.contrast, first.correct.elsewhere, first.isTinted, first.scale], [[0.5, 0.25, 0.1], 0.7, "corrected", false, 4]);
  assert.deepEqual([second.metal, second.soft, second.border?.mode, second.border?.tint, second.border?.amount], [undefined, 0.05, 3, [1, 0, 0], [1, 0.5]]);
  assert.deepEqual([recipe.shared?.layer, recipe.shared?.mask], [0, 4]);
  assert.equal(recipeOf({ ...vmat, IntParams: { ...vmat.IntParams, F_ENABLE_LAYER_3: 1 } })!.layers.length, 3);
});

test("materials: holes, overlays, water, glass, and what has no picture", () => {
  const of = (ShaderName: string, IntParams: Record<string, number> = {}, alpha?: string) => recipeOf({ Name: "m", ShaderName, IntParams, TextureParams: { g_tColor: "c.vtex", g_tColor1: "c.vtex", g_tHeight1: "h.vtex" } }, alpha);
  assert.deepEqual([of("csgo_complex.vfx")?.kind, of("csgo_complex.vfx", { F_ALPHA_TEST: 1 })?.kind, of("csgo_complex.vfx", {}, "BLEND")?.kind], ["solid", "cutout", "overlay"]);
  assert.deepEqual([1, 2, 3, 0].map((mode) => of("csgo_static_overlay.vfx", { F_BLEND_MODE: mode })?.over), [undefined, "hard", "twice", "whole"]);
  assert.deepEqual([of("csgo_water_fancy.vfx")?.kind, of("csgo_glass.vfx")?.kind], ["water", "glass"]);
  assert.equal(of("csgo_foliage.vfx", { F_ALPHA_TEST: 1 })?.leafy, true);
  // With holes the colour's alpha is what is seen: the occlusion is beside the height then
  assert.deepEqual(of("csgo_environment.vfx", { F_ALPHA_TEST: 1 })?.layers[0].occlusion, { picture: "h.vtex", channel: 2 });
  assert.equal(recipeOf({ Name: "m", ShaderName: "csgo_complex.vfx" }), null);
});

test("how a picture lies: scaled and turned round its centre", () => {
  const at = (m: number[], u: number, v: number) => [m[0] * u + m[1] * v + m[2], m[3] * u + m[4] * v + m[5]].map((x) => Math.round(x * 1000) / 1000);
  assert.deepEqual(placeOf(), [1, 0, 0, 0, 1, 0]);
  assert.deepEqual(at(placeOf([1, 1], [0, 0], [0.5, 0.5], 90), 1, 0.5), [0.5, 1]);
  assert.deepEqual(at(placeOf([2, 2], [0.1, 0], [0, 0], 0), 1, 1), [2.1, 2]);
});

test("pictures as large as their surface needs, a power of two", () => {
  assert.deepEqual([5, 100, 600, 99999].map(clampSide), [32, 128, 512, 2048]);
  // One repeat every 64 units
  const side = sideFor(floor(4), [1, 0, 0, 0, 1, 0]);
  assert.ok(Math.abs(sideFor(floor(4), [2, 0, 0, 0, 2, 0]) - side / 2) < 0.01);
});

test("a large material is drawn by the squares of the map it is in", () => {
  const made = floor(200);
  const { near, far, squares } = bySquare({ ...made, far: made.indices.slice(0, 3) });
  assert.equal(squares.length, 9);
  assert.equal(near.length, made.indices.length);
  assert.equal(far.length, 3);
  assert.equal(squares.reduce((sum, s) => sum + s[0], 0), near.length);
  assert.equal(squares.reduce((sum, s) => sum + s[7], 0), 3);
  let at = 0;
  for (const [count, x0, y0, , x1, y1] of squares) {
    for (const v of near.subarray(at, at + count)) assert.ok(made.vertices[v * S] >= x0 && made.vertices[v * S] <= x1 && made.vertices[v * S + 1] >= y0 && made.vertices[v * S + 1] <= y1);
    at += count;
  }
  assert.equal(bySquare({ ...floor(4), far: Uint32Array.of(0, 1, 2) }).far.length, 0);
});

test("the files, read back as FORMAT.md says", (t) => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "map-builder-test-"));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  const vertices = Float32Array.from([...vertex(-100, 0, 0, { light: [0.25, 0.5], tint: [1, 0.5, 0], paint: [2, 0.5, 0, 1], blend: [0.5, 0, 0, 0.2] }), ...vertex(5000, 40, 0), ...vertex(0, 300, 12.5, { normal: [0, -1, 0] })]);
  const parts = [0, 1].map(() => ({ drawn: { kind: "solid" as const, layers: [{ colour: 0, relief: 0 }], name: "a" }, surface: surface({ vertices, indices: Uint32Array.of(0, 1, 2) }), light: Uint8Array.of(1, 2, 3, 4, 5, 6, 7, 8, 9) }));
  const head = { map: "m", stamp: "s", sun: { direction: [0, 0, 1], colour: [1, 1, 1] }, sky: [0, 0, 1], uvScale: [1, 0.5] as [number, number], brightness: { mean: 1, high: 2 } };
  writeMap(path.join(folder, "out"), head, parts, [{ width: 1, height: 1, data: Buffer.from("one") }, { width: 1, height: 1, data: Buffer.from("two!") }]);
  const json = JSON.parse(fs.readFileSync(path.join(folder, "out", "map.json"), "utf8"));
  const packed = fs.readFileSync(path.join(folder, "out", "shape.bin.gz"));
  assert.deepEqual([json.vertices, json.indices, json.pictures.map((p: { at: number; size: number }) => [p.at, p.size])], [6, 6, [[0, 3], [3, 4]]]);
  let at = 0;
  const column = (count: number, width: number, size: number) => {
    // Each by itself, where the head says it is
    const bytes = zlib.gunzipSync(packed.subarray(at, at + size));
    assert.equal(bytes.length, count * width);
    let value = 0;
    const values = Array.from({ length: count }, (_, i) => {
      let by = 0;
      for (let b = 0; b < width; b++) by |= bytes[b * count + i] << (8 * b);
      value = (value + by) | 0;
      return width === 4 ? value : value & (width === 2 ? 65535 : 255);
    });
    at += size;
    return values;
  };
  const read: Record<string, number[][]> = {};
  for (const { name, bytes: width, packed: size } of json.columns) (read[name] ??= []).push(column(json.vertices, width, size));
  assert.deepEqual(json.list.map((piece: { count: number; packed: number }) => column(piece.count, 4, piece.packed)), [[0, 1, 2, 3, 4, 5]]);
  assert.equal(at, packed.length);
  const x = read.position[0].map((v) => json.box.min[0] + v * json.step);
  assert.ok(Math.abs(x[1] - 5000) < json.step && Math.abs(x[3] + 100) < json.step);
  assert.deepEqual(read.light.map((c) => c[0]), [Math.round(0.25 * 65534), Math.round(0.25 * 65534)]);
  assert.equal(read.light[0][1], 65535);
  assert.deepEqual(read.uv[0].slice(0, 2).map((v) => v * UV_STEP), [-100 / 64, 5000 / 64]);
  assert.deepEqual(read.tint.map((c) => c[0]), [255, 128, 0]);
  assert.deepEqual(read.paint.map((c) => c[0]), [255, 128, 0, 255]);
  assert.deepEqual(read.blend.map((c) => c[0]), [128, 0, 0, 51]);
  assert.deepEqual(read.objectLight.map((c) => c[4]), [4, 5, 6]);
  assert.equal(read.normal[1][2], 256 - 127);
});

test("a long list of corners is in pieces, each to be read without the one before", () => {
  const corners = Uint32Array.from({ length: PIECE + 3 }, (_, i) => (i * 7) % 1000);
  const { data, columns, list } = packShape([Buffer.from("column")], corners);
  assert.deepEqual(list.map((p) => p.count), [PIECE, 3]);
  assert.equal(columns[0] + list[0].packed + list[1].packed, data.length);
  const last = zlib.gunzipSync(data.subarray(data.length - list[1].packed));
  assert.equal(last[0] | (last[3] << 8), (PIECE * 7) % 1000);
});

test("triangles with a lost corner go, the others stay", () => {
  assert.deepEqual([...withoutLost(Uint32Array.of(0, 1, 2, 2, 1, 3, 4, 5, 6), new Set([3]))], [0, 1, 2, 4, 5, 6]);
});

test("the pictures' numbers follow the materials, whichever was finished first; one that cannot be read is no end", async (t) => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "map-builder-test-"));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  const names = Array.from({ length: 12 }, (_, i) => `materials/${i}.vtex_c`);
  const decoded = new Map(names.map((name, i) => [name, path.join(folder, `${i}.png`)]));
  // Of many sizes, so that they are not finished in their order
  await Promise.all([...decoded.values()].map((file, i) => sharp({ create: { width: 8 << (11 - i) % 7, height: 8 << (11 - i) % 7, channels: 4, background: { r: i * 20, g: 0, b: 0, alpha: 1 } } }).png().toFile(file)));
  fs.writeFileSync(decoded.get(names[3])!, "no picture");
  const files = { references: async (all: string[]) => new Map(all.map((m, i) => [m, [names[i]]])), decode: async () => new Map(decoded) } as unknown as GameFiles;
  const surfaces = names.map((_, i) => {
    const vmat = { Name: `materials/m${i}.vmat`, ShaderName: "csgo_complex.vfx", TextureParams: { g_tColor: `${i}.vtex` } };
    return surface(floor(4), { vmat, recipe: recipeOf(vmat)! });
  });
  const make = () => makeTextures(surfaces, files, 1e9, () => undefined);
  const [one, two] = [await make(), await make()];
  assert.deepEqual(one.drawn, two.drawn);
  assert.ok(one.pictures.every((p, i) => p.data.equals(two.pictures[i].data)));
  const numbers = one.drawn.flatMap((d) => d.layers.map((l) => l.colour));
  assert.deepEqual(numbers, [...numbers].sort((a, b) => a - b));
  const reds = await Promise.all(numbers.map(async (n) => (await sharp(one.pictures[n].data).raw().toBuffer())[0]));
  reds.forEach((red, i) => assert.ok(i === 3 || Math.abs(red - i * 20) < 6, `${i}: ${red}`));
  // A picture nothing names is left out
  assert.equal(inOrder(one.drawn, [...one.pictures, one.pictures[0]]).pictures.length, one.pictures.length);
});
