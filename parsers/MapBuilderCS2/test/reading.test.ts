// What the builder reads of the game: names, lists, pictures of light

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import zlib from "node:zlib";
import { readExr } from "../src/exr.ts";
import { isMapName, mapAmong, namesIn, stampOf } from "../src/gameFiles.ts";
import { listAt, objectAt, parseKv3 } from "../src/kv3.ts";
import { LOW, RANGE, readSun, toByte } from "../src/light.ts";
import { OutOfReach, readPieces } from "../src/pieces.ts";
import { readLightLayouts, readTints } from "../src/pieces3d.ts";
import { readReferences } from "../src/s2v.ts";
import { sideAt } from "../src/sky.ts";
import { checkNames, packedNames } from "../src/vpk.ts";

const temporary = (t: { after(done: () => void): void }) => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "map-builder-test-"));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  return folder;
};

test("KeyValues3 as Source 2 Viewer prints it", () => {
  const read = parseKv3('<!-- kv3 encoding:text -->\n{ a = 1.5\n b = [ 1, -2, "x\\"y" ]\n c = { d = true e = null }\n f = resource:"m/a.vmat" }');
  assert.deepEqual(listAt(read, "b"), [1, -2, 'x"y']);
  assert.deepEqual(objectAt(read, "c"), { d: true, e: null });
  assert.equal((read as { f: string }).f, "m/a.vmat");
  assert.throws(() => parseKv3("{ a 1 }"), /no = after a/);
});

test("a file's references, of one file and of many", () => {
  const text = "[1/2] materials/a.vmat_c\n\t0EE5DE0561F55852  materials/x.vtex   \n[2/2] materials/b.vmat_c\n\t1EE5DE0561F55852  models/y.vmdl\n not one\n";
  assert.deepEqual([...readReferences(text)], [["", []], ["materials/a.vmat_c", ["materials/x.vtex_c"]], ["materials/b.vmat_c", ["models/y.vmdl_c"]]]);
});

test("map names, and the package of an item that is its map", () => {
  assert.ok(isMapName("de_lake"));
  for (const bad of ["", "../de_lake", "de lake", "de_lake/x", "-x"]) assert.ok(!isMapName(bad), bad);
  assert.equal(mapAmong("de_lake", ["de_lake_skybox", "de_lake"]), "de_lake");
  assert.equal(mapAmong("cs_rush_d_prefab", ["cs_rush_d", "cs_rush_d_skybox"]), "cs_rush_d");
  assert.equal(mapAmong("de_inferno", ["gd_rialto", "gd_rialto_skybox"]), undefined);
});

test("the models and the sky that a map's list of things names", () => {
  const found = namesIn('model = "models/props/pan_1.vmdl"\nskyname = resource:"materials/skybox/sky_a.vmat"\nmodel = "models/props/pan_1.vmdl" x.vmdl_c');
  assert.deepEqual([...found], ["models/props/pan_1.vmdl_c", "materials/skybox/sky_a.vmat_c"]);
});

test("a map's stamp changes with its files, not with parts of a second", () => {
  const one = [{ size: 10, modified: 5000.4 }];
  assert.equal(stampOf(one), stampOf([{ size: 10, modified: 5999 }]));
  assert.notEqual(stampOf(one), stampOf([{ size: 11, modified: 5000 }]));
  assert.notEqual(stampOf(one), stampOf([{ size: 10, modified: 6000 }]));
  assert.match(stampOf([...one, { size: 2, modified: 1000 }]), /^[\d_-]+$/);
});

test("server-helper's many files in one stream, however it is cut, and an end that is missing", async (t) => {
  const folder = temporary(t);
  const piece = (name: string, bytes: string) => {
    const head = Buffer.alloc(4);
    head.writeUInt32BE(name.length);
    const size = Buffer.alloc(8);
    size.writeBigUInt64BE(BigInt(bytes.length));
    return Buffer.concat([head, Buffer.from(name), size, Buffer.from(bytes)]);
  };
  const all = Buffer.concat([piece("materials/a.vmat_c", "first"), piece("b.vtex_c", ""), Buffer.alloc(4)]);
  const cut = async function* (bytes: Buffer, by: number) {
    for (let i = 0; i < bytes.length; i += by) yield new Uint8Array(bytes.subarray(i, i + by));
  };
  for (const by of [1, 7, 1000]) assert.deepEqual(await readPieces(cut(all, by), folder), ["materials/a.vmat_c", "b.vtex_c"]);
  assert.equal(fs.readFileSync(path.join(folder, "materials", "a.vmat_c"), "utf8"), "first");
  await assert.rejects(readPieces(cut(all.subarray(0, -4), 7), folder), /half way/);
  for (const bad of ["../out.txt", "/etc/x", "a/../../x"]) await assert.rejects(readPieces(cut(Buffer.concat([piece(bad, "x"), Buffer.alloc(4)]), 9), folder), /not a file of the game/);
});

test("which texture coordinates are the light's, in newer maps and in older ones", () => {
  const field = (name: string, index: number) => `  SemanticName = ${name}\n  SemanticIndex = ${index}\n`;
  const text = [
    "[1/2] maps/m/worldnodes/new.vmdl_c\nm_vertexBuffers = \n",
    field('"POSITION"', 0) + field('"TEXCOORD"', 0) + field('"TEXCOORD"', 1) + field('"TEXCOORD"', 3),
    "[2/2] maps/m/worldnodes/plain.vmdl_c\nm_vertexBuffers = \n",
    field('"TEXCOORD"', 0),
  ].join("");
  assert.deepEqual([...readLightLayouts(text)], [["new", new Set([2])]]);
});

test("tints, of single objects and of those put together; black is none", () => {
  const text = `{ m_aggregateSceneObjects = [ { m_renderableModel = "maps/m/many.vmdl" m_aggregateMeshes = [ { m_vTintColor = [ 255, 128, 0 ] }, { m_vTintColor = [ 0, 0, 0 ] } ] } ]
    m_sceneObjects = [ { m_renderableModel = "models/door.vmdl" m_vTintColor = [ 0.5, 0.5, 0.5, 1.0 ] } ] }`;
  const tints = readTints(text);
  assert.deepEqual([...tints.keys()].sort(), ["door", "many_fragment1"]);
  assert.deepEqual(tints.get("door"), [0.5, 0.5, 0.5]);
});

test("the sun, the sky's colour and its picture's name", () => {
  const list = `[1/1] maps/m/entities/default.vents_c\n<!-- kv3 encoding:text -->\n{ m_entityKeyValues = [ { keyValues3Data = { values = { classname = "light_environment" angles = [ 90.0, 0.0, 0.0 ] color = [ 255, 255, 255, 255 ] brightness = 2.0 bakedshadowindex = 1 skycolor = [ 255, 0, 0 ] } } }, { keyValues3Data = { values = { classname = "env_sky" skyname = "materials/skybox/a.vmat" } } } ] }`;
  const { sun, sky, skyName } = readSun(list);
  assert.ok(Math.abs(sun.direction[2] - 1) < 1e-9, "straight above");
  assert.deepEqual([sun.colour, sun.channel, sky, skyName], [[2, 2, 2], 1, [1, 0, 0], "materials/skybox/a.vmat"]);
  const fog = `{ keyValues3Data = { values = { classname = "env_cubemap_fog" cubemapfogskymaterial = "materials/b.vmat" } } }`;
  assert.equal(readSun(list.replace("m_entityKeyValues = [", `m_entityKeyValues = [ ${fog},`)).skyName, "materials/skybox/a.vmat");
  assert.equal(readSun(list.replace(`classname = "env_sky" skyname = "materials/skybox/a.vmat"`, `classname = "env_cubemap_fog" cubemapfogskymaterial = "materials/b.vmat"`)).skyName, "materials/b.vmat");
});

test("light as a picture's number and back", () => {
  assert.equal(toByte(0), 0);
  for (const light of [0.01, 0.2, 1, 6]) {
    const back = 2 ** ((toByte(light) / 255) * RANGE + LOW) - 2 ** LOW;
    assert.ok(Math.abs(back / light - 1) < 0.03, `${light} came back as ${back}`);
  }
});

test("OpenEXR pictures of halves and of whole floats, packed and not", (t) => {
  const folder = temporary(t);
  const header = (type: number) => {
    const text = (s: string) => Buffer.from(`${s}\0`, "latin1");
    const int = (...n: number[]) => Buffer.from(Int32Array.from(n).buffer);
    const field = (name: string, kind: string, value: Buffer) => Buffer.concat([text(name), text(kind), int(value.length), value]);
    const channel = (name: string) => Buffer.concat([text(name), int(type, 0, 1, 1)]);
    return Buffer.concat([int(20000630, 2), field("channels", "chlist", Buffer.concat([channel("B"), channel("G"), channel("R"), Buffer.alloc(1)])), field("compression", "compression", Buffer.from([3])), field("dataWindow", "box2i", int(0, 0, 1, 16)), Buffer.alloc(1)]);
  };
  // 2 by 17 pixels: red is the line, green the column, blue 0.5; the last line is a block of its own
  const lines = (from: number, to: number, type: number) => {
    const number = (v: number) => (type === 2 ? Buffer.from(Float32Array.of(v).buffer) : Buffer.from(Uint16Array.of(v === 0 ? 0 : ((Math.floor(Math.log2(v)) + 15) << 10) | Math.round((v / 2 ** Math.floor(Math.log2(v)) - 1) * 1024)).buffer));
    return Buffer.concat(Array.from({ length: to - from }, (_, i) => Buffer.concat([number(0.5), number(0.5), number(0), number(1), number(from + i), number(from + i)])));
  };
  const packed = (raw: Buffer) => {
    const halves = Buffer.concat([Buffer.from(raw.filter((_, i) => i % 2 === 0)), Buffer.from(raw.filter((_, i) => i % 2 === 1))]);
    for (let i = halves.length - 1; i > 0; i--) halves[i] = (halves[i] - halves[i - 1] + 128) & 255;
    const small = zlib.deflateSync(halves);
    return small.length < raw.length ? small : raw;
  };
  for (const type of [1, 2]) {
    const head = header(type);
    const blocks = [packed(lines(0, 16, type)), packed(lines(16, 17, type))];
    const start = head.length + 16;
    const table = Buffer.from(BigUint64Array.of(BigInt(start), BigInt(start + 8 + blocks[0].length)).buffer);
    const file = path.join(folder, `${type}.exr`);
    fs.writeFileSync(file, Buffer.concat([head, table, ...blocks.flatMap((b, i) => [Buffer.from(Int32Array.of(i * 16, b.length).buffer), b])]));
    const seen: number[][] = [];
    assert.deepEqual(readExr(file, (y, count, rgb) => { for (let l = 0; l < count; l++) for (let x = 0; x < 2; x++) seen[(y + l) * 2 + x] = [...rgb.subarray((l * 2 + x) * 3, (l * 2 + x) * 3 + 3)]; }), { width: 2, height: 17 });
    assert.equal(seen.length, 34);
    seen.forEach((pixel, i) => assert.deepEqual(pixel, [Math.floor(i / 2), i % 2, 0.5]));
  }
});

test("a sky of six sides: which one is where", () => {
  assert.equal(sideAt([1, 0.1, 0.1]).side, "rt");
  assert.equal(sideAt([-1, 0, 0]).side, "lf");
  assert.equal(sideAt([0, 1, 0]).side, "bk");
  assert.equal(sideAt([0, -1, 0]).side, "ft");
  // The sky is at the left of the right side, and at the top of the front one
  assert.ok(sideAt([1, 0, 0.9]).u < 0.1);
  assert.ok(sideAt([0, -1, 0.9]).v < 0.1);
  assert.equal(sideAt([0, 0, 1]).side, "up");
});

/** A package with empty files of these names, as the game's are */
const packageOf = (names: string[]) => {
  const text = (s: string) => Buffer.from(`${s}\0`);
  const entry = Buffer.alloc(18);
  entry.writeUInt16LE(3, 4);
  entry.writeUInt16LE(0xffff, 16);
  const list = Buffer.concat([
    ...names.flatMap((name) => {
      const [, folder, file, extension] = /^(?:(.*)\/)?([^/]*?)(?:\.([^./]*))?$/.exec(name)!;
      return [text(extension || " "), text(folder ?? " "), text(file), entry, Buffer.from("abc"), text(""), text("")];
    }),
    text(""),
  ]);
  const head = Buffer.alloc(28);
  [0x55aa1234, 2, list.length].forEach((n, i) => head.writeUInt32LE(n, i * 4));
  return Buffer.concat([head, list]);
};

test("a stranger's package: a file that would be written outside its folder is refused", (t) => {
  const file = path.join(temporary(t), "item.vpk");
  const good = ["materials/a/b (1).vtex_c", "maps/de_lake.vpk", "addoninfo.txt", "models/x..y.vmdl_c"];
  fs.writeFileSync(file, packageOf(good));
  assert.deepEqual(packedNames(file), good);
  checkNames(file);
  for (const bad of ["materials/../../../escaped/a.txt", "/etc/a.txt", "materials/..\\..\\a.vtex_c", "C:/a.vtex_c", "materials/.. /a.vtex_c", "materials//a.vtex_c", ".."]) {
    fs.writeFileSync(file, packageOf([...good, bad]));
    assert.throws(() => checkNames(file), /refused/, bad);
  }
  fs.writeFileSync(file, packageOf(good).subarray(0, 60));
  assert.throws(() => checkNames(file), /not a package/);
});

test("server-helper gone half way is told from a file that is refused", async (t) => {
  const folder = temporary(t);
  async function* cut(): AsyncGenerator<Uint8Array> {
    yield Uint8Array.of(0, 0, 0);
    throw new TypeError("terminated");
  }
  await assert.rejects(readPieces(cut(), folder), OutOfReach);
});
