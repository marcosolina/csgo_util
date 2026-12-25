// The map's surfaces, gathered by material from the glTF: what the browser draws. In the game's own units and axes.

import { determinant, type Gltf, type IVmat } from "./gltf.ts";
import type { IRecipe } from "./materials.ts";
import { type Colour, type Tints, WHITE } from "./pieces3d.ts";

/** Numbers of a vertex, one after another */
export const VERTEX = {
  position: 0,
  normal: 3,
  uv: 6,
  light: 8,
  tint: 10,
  /** What its colour is multiplied by, 0 to 2, and how much of an overlay is seen */
  paint: 13,
  /** How much of the second layer, of the third, of water, and how soft their seams are */
  blend: 17,
  /** The height at which the cut from above takes the vertex: its own, or its whole object's foot */
  cut: 21,
  /** The second coordinates, for the materials with a picture laid by them */
  uvShared: 22,
  size: 24,
} as const;

/** A vertex with no place on the light picture */
export const UNLIT = -1;
const UNIT = 0.0254;

export interface ISurface {
  material: number;
  vmat: IVmat;
  recipe: IRecipe;
  vertices: Float32Array;
  indices: Uint32Array;
  /** Fewer triangles on the same vertices, for what is far away */
  far: Uint32Array;
  /** Where each of the pieces it is made of begins, in vertices */
  pieces: number[];
}

export interface IBox {
  min: [number, number, number];
  max: [number, number, number];
}

export interface IWorldOptions {
  tints: Tints;
  lightLayouts: Map<string, Set<number>>;
  /** How a material is drawn; null for one that is not */
  recipe: (material: number) => IRecipe | null;
  /** Only what is near where one can walk: the rest is scenery far away */
  within: (min: number[], max: number[]) => boolean;
  /** Fewer triangles for a piece that is denser than it needs to be */
  simplify: (vertices: Float32Array, indices: Uint32Array) => { vertices: Float32Array; indices: Uint32Array; far: Uint32Array };
}

/** The sky, lights' cones and glows, and what only the game's own shaders make sense of */
const NOT_DRAWN = /skybox|sky_|fog|godray|light_?cone|_glow|lightglow|flare|dust_?mote|heat_?haze/i;
const NOT_DRAWN_SHADERS = /sky|effects|spritecard|refract|tools|cables_?occl|depth_only|black_unlit_occluder|moondome|fog/i;

export function gatherSurfaces(gltf: Gltf, options: IWorldOptions): ISurface[] {
  const growing = new Map<number, { vmat: IVmat; recipe: IRecipe; vertices: Growing<Float32Array>; indices: Growing<Uint32Array>; far: Growing<Uint32Array>; pieces: number[] }>();
  for (const piece of gltf.pieces()) {
    const { attributes, indices, material } = piece.primitive;
    if (material === undefined || indices === undefined || attributes.POSITION === undefined || attributes.TEXCOORD_0 === undefined) continue;
    const vmat = gltf.json.materials?.[material].extras?.vmat;
    const name = piece.names.at(-1) ?? "";
    if (!vmat || NOT_DRAWN_SHADERS.test(vmat.ShaderName) || piece.names.some((n) => NOT_DRAWN.test(n))) continue;
    const recipe = options.recipe(material);
    if (!recipe) continue;
    const made = pieceVertices(gltf, piece, recipe, options);
    if (!made) continue;
    const simple = options.simplify(made.vertices, made.indices);
    markCuts(simple.vertices, simple.indices, isTall(vmat, name), isRock(`${vmat.Name} ${name}`) ? ROCK : WHOLE);
    let surface = growing.get(material);
    if (!surface) growing.set(material, (surface = { vmat, recipe, vertices: new Growing(Float32Array), indices: new Growing(Uint32Array), far: new Growing(Uint32Array), pieces: [] }));
    const base = surface.vertices.length / VERTEX.size;
    surface.pieces.push(base);
    surface.vertices.add(simple.vertices);
    surface.indices.add(simple.indices.map((i) => i + base));
    surface.far.add(simple.far.map((i) => i + base));
  }
  return [...growing]
    .sort(([a], [b]) => a - b)
    .map(([material, { vmat, recipe, vertices, indices, far, pieces }]) => ({ material, vmat, recipe, vertices: vertices.done(), indices: indices.done(), far: far.done(), pieces }));
}

function pieceVertices(gltf: Gltf, piece: { names: string[]; primitive: { attributes: Record<string, number>; indices?: number }; matrix: number[] }, recipe: IRecipe, { tints, lightLayouts, within }: IWorldOptions) {
  const { attributes } = piece.primitive;
  const m = piece.matrix;
  const positions = gltf.numbers(attributes.POSITION).numbers;
  const index = gltf.numbers(piece.primitive.indices!).numbers;
  const place = (i: number): [number, number, number] => {
    const x = positions[i * 3];
    const y = positions[i * 3 + 1];
    const z = positions[i * 3 + 2];
    // The glTF has metres and the height as its second number
    return [(m[2] * x + m[6] * y + m[10] * z + m[14]) / UNIT, (m[0] * x + m[4] * y + m[8] * z + m[12]) / UNIT, (m[1] * x + m[5] * y + m[9] * z + m[13]) / UNIT];
  };
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const i of new Set(index.length > 3000 ? every(index, Math.ceil(index.length / 1000)) : index)) {
    const p = place(i);
    for (let k = 0; k < 3; k++) {
      min[k] = Math.min(min[k], p[k]);
      max[k] = Math.max(max[k], p[k]);
    }
  }
  if (!within(min, max)) return null;

  const node = piece.names.at(-1) ?? "";
  const isPart = /_fragment\d+$/.test(node);
  const model = isPart ? node.replace(/_fragment\d+$/, "") : node.replace(/\..*$/, "");
  const tint: Colour = tints.get(node) ?? tints.get(model) ?? WHITE;
  const coordinates = Object.keys(attributes).filter((a) => /^TEXCOORD_\d+$/.test(a)).length;
  const isLit = lightLayouts.get(model)?.has(coordinates - 1) ?? false;
  const uv = gltf.numbers(attributes.TEXCOORD_0).numbers;
  const light = isLit ? gltf.numbers(attributes[`TEXCOORD_${coordinates - 1}`]).numbers : null;
  // The second coordinates are the ones between the first and the light's, where there are three
  const hasSecond = attributes.TEXCOORD_1 !== undefined && coordinates - (isLit ? 1 : 0) > 1;
  const second = hasSecond && recipe.shared ? gltf.numbers(attributes.TEXCOORD_1).numbers : null;
  const normals = attributes.NORMAL === undefined ? null : gltf.numbers(attributes.NORMAL).numbers;
  const painted = attributes._TEXCOORD_4 ?? attributes.TEXCOORD_4;
  const blend = painted === undefined ? null : gltf.numbers(painted);
  const colour = attributes.COLOR_0 ?? attributes._COLOR_0;
  const paint = paintOf(recipe, colour === undefined ? null : gltf.numbers(colour));

  const known = new Map<number, number>();
  const vertices = new Growing(Float32Array);
  const indices = new Uint32Array(index.length);
  const v = new Float32Array(VERTEX.size);
  const flip = determinant(m) < 0;
  const lost = new Set<number>();
  for (let i = 0; i < index.length; i++) {
    const from = index[i];
    let at = known.get(from);
    if (at === undefined) {
      at = known.size;
      known.set(from, at);
      v.set(place(from), VERTEX.position);
      const [nx, ny, nz] = normals ? [normals[from * 3], normals[from * 3 + 1], normals[from * 3 + 2]] : [0, 1, 0];
      const n = [m[2] * nx + m[6] * ny + m[10] * nz, m[0] * nx + m[4] * ny + m[8] * nz, m[1] * nx + m[5] * ny + m[9] * nz];
      const length = Math.hypot(...n) || 1;
      for (let k = 0; k < 3; k++) v[VERTEX.normal + k] = n[k] / length;
      v[VERTEX.uv] = uv[from * 2];
      v[VERTEX.uv + 1] = uv[from * 2 + 1];
      v[VERTEX.light] = light ? light[from * 2] : UNLIT;
      v[VERTEX.light + 1] = light ? light[from * 2 + 1] : UNLIT;
      v.set(tint, VERTEX.tint);
      paint(from, v, VERTEX.paint);
      for (let k = 0; k < 4; k++) v[VERTEX.blend + k] = blend && k < blend.size ? blend.numbers[from * blend.size + k] : k === 3 ? 1 : 0;
      v[VERTEX.cut] = v[VERTEX.position + 2];
      v[VERTEX.uvShared] = second ? second[from * 2] : 0;
      v[VERTEX.uvShared + 1] = second ? second[from * 2 + 1] : 0;
      // A broken model must not spoil the map: every number of it is written as so many steps of the map's size
      if (!v.subarray(VERTEX.position, VERTEX.position + 3).every((n) => Math.abs(n) < FARTHEST)) lost.add(at);
      for (let k = 0; k < v.length; k++) if (!Number.isFinite(v[k])) v[k] = 0;
      vertices.add(v);
    }
    indices[i] = at;
  }
  if (flip) for (let i = 0; i < indices.length; i += 3) [indices[i + 1], indices[i + 2]] = [indices[i + 2], indices[i + 1]];
  if (lost.size === 0) return { vertices: vertices.done(), indices };
  const all = vertices.done();
  for (const at of lost) all.fill(0, at * VERTEX.size, at * VERTEX.size + 3);
  return { vertices: all, indices: withoutLost(indices, lost) };
}

/** The triangles none of whose corners is lost */
export const withoutLost = (indices: Uint32Array, lost: Set<number>): Uint32Array =>
  indices.filter((_, i) => {
    const first = i - (i % 3);
    return !lost.has(indices[first]) && !lost.has(indices[first + 1]) && !lost.has(indices[first + 2]);
  });

/** What a vertex's colour does: paint over the material's, or how light a plant is there, which its kind of material keeps in it */
function paintOf(recipe: IRecipe, colour: { numbers: ArrayLike<number>; size: number } | null): (from: number, to: Float32Array, at: number) => void {
  const { own, plant, kind } = recipe;
  const share = (v: number) => Math.min(1, Math.max(0.001, v));
  return (from, to, at) => {
    const c = [0, 1, 2, 3].map((k) => (colour && k < colour.size ? colour.numbers[from * colour.size + k] : 1));
    to[at + 3] = 1;
    if (recipe.vertices === "plant") {
      const factor = colour && plant ? (1 + (share(c[3]) ** plant.occlusionPower - 1) * plant.occlusion) * (1 + plant.gradient * share(c[0]) ** plant.gradientPower) : 1;
      for (let k = 0; k < 3; k++) to[at + k] = factor;
    } else if (kind === "overlay" || kind === "glass") {
      for (let k = 0; k < 3; k++) to[at + k] = c[k] * own[k];
      to[at + 3] = c[3];
    } else for (let k = 0; k < 3; k++) to[at + k] = (1 + (c[k] - 1) * c[3]) * own[k];
  };
}

/** Nothing of a map is so far from its middle, in game units */
const FARTHEST = 1e5;

const every = (list: ArrayLike<number>, step: number) => Array.from({ length: Math.ceil(list.length / step) }, (_, i) => list[i * step]);

/** Leaves and what hangs high are cut where the cut is, however small */
const isTall = (vmat: IVmat, name: string) => /foliage/i.test(vmat.ShaderName) || /leaf|leaves|branch|cable|wire|ceiling|roof/i.test(name);

/** An object no larger than this, in game units, is left whole by the cut from above if its foot is under it: a crate, a car, a table; and a boulder, which is empty inside */
const WHOLE = { across: 420, high: 220 };
const ROCK = { across: 1400, high: 700 };
const isRock = (name: string) => /boulder|cliff|rock(?!et)/i.test(name);

/** Finds the separate objects of a piece and gives the small ones the height of their foot, so that the cut takes them whole or not at all */
export function markCuts(vertices: Float32Array, indices: Uint32Array, always: boolean, whole = WHOLE): void {
  if (always) return;
  const count = vertices.length / VERTEX.size;
  const root = Int32Array.from({ length: count }, (_, i) => i);
  const find = (i: number) => {
    while (root[i] !== i) {
      root[i] = root[root[i]];
      i = root[i];
    }
    return i;
  };
  // Vertices apart only by their texture's seam are one place
  const places = new Map<string, number>();
  for (let i = 0; i < count; i++) {
    const at = i * VERTEX.size;
    const key = `${Math.round(vertices[at] * 4)},${Math.round(vertices[at + 1] * 4)},${Math.round(vertices[at + 2] * 4)}`;
    const other = places.get(key);
    if (other === undefined) places.set(key, i);
    else root[find(i)] = find(other);
  }
  for (let i = 0; i < indices.length; i += 3) {
    root[find(indices[i])] = find(indices[i + 1]);
    root[find(indices[i + 1])] = find(indices[i + 2]);
  }
  const boxes = new Map<number, number[]>();
  for (let i = 0; i < count; i++) {
    const r = find(i);
    let box = boxes.get(r);
    if (!box) boxes.set(r, (box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]));
    for (let k = 0; k < 3; k++) {
      const p = vertices[i * VERTEX.size + k];
      box[k] = Math.min(box[k], p);
      box[k + 3] = Math.max(box[k + 3], p);
    }
  }
  for (let i = 0; i < count; i++) {
    const b = boxes.get(find(i))!;
    if (Math.max(b[3] - b[0], b[4] - b[1]) <= whole.across && b[5] - b[2] <= whole.high) vertices[i * VERTEX.size + VERTEX.cut] = b[2];
  }
}

/** A typed array that grows as it is written */
export class Growing<T extends Float32Array | Uint32Array> {
  length = 0;
  private all: T;
  private readonly Kind: new (length: number) => T;

  constructor(Kind: new (length: number) => T, room = 1024) {
    this.Kind = Kind;
    this.all = new Kind(room);
  }

  add(values: ArrayLike<number>): void {
    if (this.length + values.length > this.all.length) {
      const larger = new this.Kind(Math.max(this.all.length * 2, this.length + values.length));
      larger.set(this.all.subarray(0, this.length));
      this.all = larger;
    }
    this.all.set(values, this.length);
    this.length += values.length;
  }

  done(): T {
    return this.all.slice(0, this.length) as T;
  }
}
