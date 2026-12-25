// Writes a map's files (FORMAT.md): map.json, shape.bin.gz and pictures.bin

import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { type ISurface, UNLIT, VERTEX } from "./surfaces.ts";
import type { IDrawnMaterial, IPicture } from "./textures.ts";

export const FORMAT = 2;
/** A material's triangles are drawn by the square of the map they are in, so that what is out of sight is left out: its side, in game units */
const SQUARE = 900;
/** A material with fewer triangles is drawn whole */
const FEW = 1500;
/** The triangles' corners are packed so many at a time: the page unpacks the pieces side by side */
export const PIECE = 3 * 2 ** 20;
/** Texture coordinates are kept to this part of a picture */
export const UV_STEP = 1 / 4096;

export interface IMapHead {
  map: string;
  workshop?: string;
  stamp: string;
  sun: { direction: number[]; colour: number[] };
  sky: number[];
  uvScale: [number, number];
  /** How light the map is as a whole and at its lightest, for the exposure */
  brightness: { mean: number; high: number };
  light?: { light: number; from: number; sun: number | null; low: number; range: number };
  /** The sky's picture, all round and from the top down, in numbers as the light's */
  skyPicture?: number;
}

export interface IPart {
  drawn: IDrawnMaterial;
  surface: ISurface;
  /** Each vertex's light where it is on no light picture */
  light: Uint8Array;
}

export function writeMap(folder: string, head: IMapHead, parts: IPart[], pictures: IPicture[]): { vertices: number; triangles: number; shape: number; pictures: number } {
  const S = VERTEX.size;
  const vertices = parts.reduce((sum, p) => sum + p.surface.vertices.length / S, 0);
  const cut = parts.map(({ surface }) => bySquare(surface));
  const indices = cut.reduce((sum, { near, far }) => sum + near.length + far.length, 0);
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const { surface } of parts) {
    for (let i = 0; i < surface.vertices.length; i += S) {
      for (let k = 0; k < 3; k++) {
        min[k] = Math.min(min[k], surface.vertices[i + k]);
        max[k] = Math.max(max[k], surface.vertices[i + k]);
      }
    }
  }
  const step = Math.max(...[0, 1, 2].map((k) => (max[k] - min[k]) / 65535)) || 1;

  // One number of every vertex after another: neighbours are alike, so it packs well
  const columns: { name: string; bytes: 1 | 2 | 4; of: (v: Float32Array, at: number, part: IPart, index: number) => number }[] = [
    ...[0, 1, 2].map((k) => ({ name: "position", bytes: 2 as const, of: (v: Float32Array, at: number) => Math.round((v[at + k] - min[k]) / step) })),
    { name: "cut", bytes: 2, of: (v, at) => Math.round((v[at + VERTEX.cut] - min[2]) / step) },
    ...[0, 1, 2].map((k) => ({ name: "normal", bytes: 1 as const, of: (v: Float32Array, at: number) => Math.round(v[at + VERTEX.normal + k] * 127) })),
    ...[0, 1].map((k) => ({ name: "uv", bytes: 4 as const, of: (v: Float32Array, at: number) => Math.round(v[at + VERTEX.uv + k] / UV_STEP) })),
    // 65535 in the first: no place on the light picture
    ...[0, 1].map((k) => ({ name: "light", bytes: 2 as const, of: (v: Float32Array, at: number) => (v[at + VERTEX.light] === UNLIT ? 65535 : Math.min(65534, Math.max(0, Math.round(v[at + VERTEX.light + k] * head.uvScale[k] * 65534)))) })),
    ...[0, 1, 2].map((k) => ({ name: "objectLight", bytes: 1 as const, of: (_v: Float32Array, _at: number, part: IPart, index: number) => part.light[index * 3 + k] })),
    ...[0, 1, 2].map((k) => ({ name: "tint", bytes: 1 as const, of: (v: Float32Array, at: number) => Math.min(255, Math.max(0, Math.round(v[at + VERTEX.tint + k] * 255))) })),
    // Of light, 0 to 2, the dark ones finer; then how much is seen
    ...[0, 1, 2].map((k) => ({ name: "paint", bytes: 1 as const, of: (v: Float32Array, at: number) => Math.round(Math.sqrt(Math.min(2, Math.max(0, v[at + VERTEX.paint + k])) / 2) * 255) })),
    { name: "paint", bytes: 1, of: (v, at) => share(v[at + VERTEX.paint + 3]) },
    ...[0, 1, 2, 3].map((k) => ({ name: "blend", bytes: 1 as const, of: (v: Float32Array, at: number) => share(v[at + VERTEX.blend + k]) })),
    ...[0, 1].map((k) => ({ name: "uvShared", bytes: 4 as const, of: (v: Float32Array, at: number) => Math.round(v[at + VERTEX.uvShared + k] / UV_STEP) })),
  ];
  const packed: Buffer[] = [];
  for (const { bytes, of } of columns) {
    const column = Buffer.alloc(vertices * bytes);
    let n = 0;
    let before = 0;
    for (const part of parts) {
      const v = part.surface.vertices;
      for (let i = 0; i * S < v.length; i++) {
        const value = of(v, i * S, part, i);
        writeBytes(column, vertices, n++, value - before, bytes);
        before = value;
      }
    }
    packed.push(column);
  }
  const list = new Uint32Array(indices);
  let n = 0;
  let base = 0;
  let first = 0;
  const materials = parts.map(({ drawn, surface }, m) => {
    const { near, far, squares } = cut[m];
    for (const some of [near, far]) {
      for (const i of some) list[n++] = i + base;
    }
    const range = { first, count: near.length, ...(far.length > 0 ? { far: far.length } : {}), squares };
    first += near.length + far.length;
    base += surface.vertices.length / S;
    return { ...drawn, ...range };
  });
  const shape = packShape(packed, list);

  let at = 0;
  const places = pictures.map(({ width, height, data }) => {
    const place = { width, height, at, size: data.length };
    at += data.length;
    return place;
  });
  const json = {
    format: FORMAT,
    ...head,
    box: { min, max },
    step,
    uvStep: UV_STEP,
    vertices,
    indices,
    columns: columns.map(({ name, bytes }, i) => ({ name, bytes, packed: shape.columns[i] })),
    list: shape.list,
    materials,
    pictures: places,
  };
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(path.join(folder, "shape.bin.gz"), shape.data);
  fs.writeFileSync(path.join(folder, "pictures.bin"), Buffer.concat(pictures.map((p) => p.data)));
  fs.writeFileSync(path.join(folder, "map.json"), JSON.stringify(json));
  return { vertices, triangles: cut.reduce((sum, { near }) => sum + near.length, 0) / 3, shape: shape.data.length, pictures: at };
}

/** Each column, and each piece of the list of the triangles' corners, packed by itself: a page can unpack them side by side. How large each has become */
export function packShape(columns: Buffer[], corners: Uint32Array): { data: Buffer; columns: number[]; list: { count: number; packed: number }[] } {
  const zip = (raw: Buffer) => zlib.gzipSync(raw, { level: 7 });
  const numbers = columns.map(zip);
  const pieces: { count: number; data: Buffer }[] = [];
  for (let from = 0; from < corners.length; from += PIECE) {
    const piece = corners.subarray(from, from + PIECE);
    const raw = Buffer.alloc(piece.length * 4);
    piece.forEach((corner, i) => writeBytes(raw, piece.length, i, corner - (i > 0 ? piece[i - 1] : 0), 4));
    pieces.push({ count: piece.length, data: zip(raw) });
  }
  return { data: Buffer.concat([...numbers, ...pieces.map((p) => p.data)]), columns: numbers.map((c) => c.length), list: pieces.map(({ count, data }) => ({ count, packed: data.length })) };
}

const share = (v: number) => Math.min(255, Math.max(0, Math.round(v * 255)));

/**
 * A surface's triangles, those of one square of the map after another, near and from afar; and for each square how many
 * numbers of the first list, the box they are in, and how many of the second. A small surface is one square, and has no
 * second list.
 */
export function bySquare({ vertices, indices, far }: Pick<ISurface, "vertices" | "indices" | "far">): { near: Uint32Array; far: Uint32Array; squares: number[][] } {
  const S = VERTEX.size;
  const isSmall = indices.length < FEW * 3;
  const found = new Map<number, { near: number[]; far: number[]; box: number[] }>();
  const sort = (list: Uint32Array, which: "near" | "far") => {
    for (let i = 0; i < list.length; i += 3) {
      const [a, b, c] = [list[i] * S, list[i + 1] * S, list[i + 2] * S];
      const key = isSmall ? 0 : Math.floor((vertices[a] + vertices[b] + vertices[c]) / 3 / SQUARE) * 65536 + Math.floor((vertices[a + 1] + vertices[b + 1] + vertices[c + 1]) / 3 / SQUARE);
      let here = found.get(key);
      if (!here) found.set(key, (here = { near: [], far: [], box: [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity] }));
      here[which].push(list[i], list[i + 1], list[i + 2]);
      for (const v of [a, b, c]) {
        for (let k = 0; k < 3; k++) {
          here.box[k] = Math.min(here.box[k], vertices[v + k]);
          here.box[k + 3] = Math.max(here.box[k + 3], vertices[v + k]);
        }
      }
    }
  };
  sort(indices, "near");
  if (!isSmall) sort(far, "far");
  const all = [...found.values()];
  const joined = (which: "near" | "far") => {
    const list = new Uint32Array(all.reduce((sum, s) => sum + s[which].length, 0));
    let at = 0;
    for (const s of all) {
      list.set(s[which], at);
      at += s[which].length;
    }
    return list;
  };
  return { near: joined("near"), far: joined("far"), squares: all.map((s) => [s.near.length, ...s.box.map((v, k) => (k < 3 ? Math.floor(v) : Math.ceil(v))), ...(isSmall ? [] : [s.far.length])]) };
}

/** The low bytes of every number first, then the next ones: the high ones are nearly all alike */
function writeBytes(to: Buffer, count: number, index: number, value: number, bytes: number): void {
  for (let b = 0; b < bytes; b++) to[count * b + index] = (value >> (8 * b)) & 255;
}
