// Reads a glTF that Source 2 Viewer wrote: its numbers piece by piece, never the whole file in memory

import fs from "node:fs";
import path from "node:path";

export type Matrix = number[];

export interface IGltfMaterial {
  name?: string;
  alphaMode?: string;
  extras?: { vmat?: IVmat };
}

/** A material as the game has it: its shader, its switches, numbers, colours, and the names of its textures */
export interface IVmat {
  Name: string;
  ShaderName: string;
  IntParams?: Record<string, number>;
  FloatParams?: Record<string, number>;
  VectorParams?: Record<string, number[]>;
  TextureParams?: Record<string, string>;
}

interface IPrimitive {
  attributes: Record<string, number>;
  indices?: number;
  material?: number;
}

interface INode {
  name?: string;
  mesh?: number;
  children?: number[];
  matrix?: Matrix;
  translation?: number[];
  rotation?: number[];
  scale?: number[];
  extras?: Record<string, unknown>;
}

interface IGltf {
  scene?: number;
  scenes: { nodes: number[] }[];
  nodes: INode[];
  meshes: { name?: string; primitives: IPrimitive[] }[];
  materials?: IGltfMaterial[];
  accessors: { bufferView: number; byteOffset?: number; componentType: number; count: number; type: string; normalized?: boolean }[];
  bufferViews: { buffer: number; byteOffset?: number; byteStride?: number }[];
  buffers: { uri: string }[];
}

type Numbers = Float32Array | Uint32Array | Uint16Array | Uint8Array | Int16Array | Int8Array;
const KINDS: Record<number, [number, new (buffer: ArrayBufferLike, offset: number, length: number) => Numbers, number]> = {
  5126: [4, Float32Array, 1],
  5125: [4, Uint32Array, 1],
  5123: [2, Uint16Array, 65535],
  5122: [2, Int16Array, 32767],
  5121: [1, Uint8Array, 255],
  5120: [1, Int8Array, 127],
};
const SIZES: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
/** Pieces share their numbers with their neighbours: so many are kept at hand */
const KEPT = 48;

export interface IPiece {
  /** The names of the piece and of those it is part of, the outermost first */
  names: string[];
  primitive: IPrimitive;
  matrix: Matrix;
  extras?: Record<string, unknown>;
}

export class Gltf {
  readonly json: IGltf;
  private readonly files: number[];
  private readonly kept = new Map<number, { numbers: Float32Array | Uint32Array; size: number }>();

  constructor(file: string) {
    this.json = JSON.parse(fs.readFileSync(file, "utf8")) as IGltf;
    this.files = this.json.buffers.map((b) => fs.openSync(path.join(path.dirname(file), decodeURIComponent(b.uri)), "r"));
  }

  close(): void {
    this.files.forEach((f) => fs.closeSync(f));
  }

  /** The numbers of an accessor, side by side; whole ones made shares of one when they stand for that */
  numbers(index: number): { numbers: Float32Array | Uint32Array; size: number } {
    const known = this.kept.get(index);
    if (known) return known;
    const a = this.json.accessors[index];
    const view = this.json.bufferViews[a.bufferView];
    const [bytes, Kind, whole] = KINDS[a.componentType];
    const size = SIZES[a.type];
    const stride = view.byteStride ?? bytes * size;
    const raw = Buffer.alloc(stride * a.count);
    const at = (view.byteOffset ?? 0) + (a.byteOffset ?? 0);
    fs.readSync(this.files[view.buffer], raw, 0, stride * (a.count - 1) + bytes * size, at);
    const integers = a.componentType !== 5126 && !a.normalized;
    const numbers = integers ? new Uint32Array(a.count * size) : new Float32Array(a.count * size);
    const all = new Kind(raw.buffer, raw.byteOffset, Math.floor(raw.length / bytes));
    const step = stride / bytes;
    const share = a.normalized ? 1 / whole : 1;
    for (let i = 0; i < a.count; i++) for (let k = 0; k < size; k++) numbers[i * size + k] = all[i * step + k] * share;
    if (this.kept.size >= KEPT) this.kept.delete(this.kept.keys().next().value!);
    const made = { numbers, size };
    this.kept.set(index, made);
    return made;
  }

  *pieces(): Generator<IPiece> {
    const { nodes, scenes, scene } = this.json;
    const walk = function* (gltf: Gltf, index: number, above: Matrix, names: string[]): Generator<IPiece> {
      const node = nodes[index];
      const matrix = multiply(above, matrixOf(node));
      const here = node.name ? [...names, node.name] : names;
      if (node.mesh !== undefined) for (const primitive of gltf.json.meshes[node.mesh].primitives) yield { names: here, primitive, matrix, extras: node.extras };
      for (const child of node.children ?? []) yield* walk(gltf, child, matrix, here);
    };
    for (const root of scenes[scene ?? 0].nodes) yield* walk(this, root, IDENTITY, []);
  }
}

const IDENTITY: Matrix = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

export function multiply(a: Matrix, b: Matrix): Matrix {
  const r = new Array<number>(16).fill(0);
  for (let c = 0; c < 4; c++) for (let l = 0; l < 4; l++) for (let k = 0; k < 4; k++) r[c * 4 + l] += a[k * 4 + l] * b[c * 4 + k];
  return r;
}

function matrixOf(node: INode): Matrix {
  if (node.matrix) return node.matrix;
  const [x, y, z, w] = node.rotation ?? [0, 0, 0, 1];
  const s = node.scale ?? [1, 1, 1];
  const t = node.translation ?? [0, 0, 0];
  return [
    (1 - 2 * (y * y + z * z)) * s[0], 2 * (x * y + z * w) * s[0], 2 * (x * z - y * w) * s[0], 0,
    2 * (x * y - z * w) * s[1], (1 - 2 * (x * x + z * z)) * s[1], 2 * (y * z + x * w) * s[1], 0,
    2 * (x * z + y * w) * s[2], 2 * (y * z - x * w) * s[2], (1 - 2 * (x * x + y * y)) * s[2], 0,
    t[0], t[1], t[2], 1,
  ];
}

/** Below nothing for a mirrored piece: its triangles then face the other way */
export const determinant = (m: Matrix) => m[0] * (m[5] * m[10] - m[6] * m[9]) - m[4] * (m[1] * m[10] - m[2] * m[9]) + m[8] * (m[1] * m[6] - m[2] * m[5]);
