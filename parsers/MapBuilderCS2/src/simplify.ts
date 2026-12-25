// Fewer triangles for a piece denser than anybody can see: edges collapsed onto one of their ends while the surface
// stays within a distance (Garland and Heckbert's quadrics). A corner's place can have several vertices, one for each
// side of a texture's seam or of a hard edge: they go together, each along its own side, or not at all.

import { VERTEX } from "./surfaces.ts";

const S = VERTEX.size;
/** How far the surface may move; how much a triangle may turn when a corner goes, and the vertices' own normals differ (their cosines), or the light would change */
export interface IThinning {
  distance: number;
  turn: number;
  bend: number;
}
export const NEAR = { turn: 0.85, bend: 0.75 };
/** For what is so far away that this much is no more than a pixel; and what is smaller than so many units is left out there */
export const FAR: IThinning = { distance: 1.8, turn: 0.5, bend: 0.2 };
const SPECK = 5;
const PASSES = 16;
/** Vertices this near are at one place, in game units */
const SAME = 32;

/** The piece with fewer triangles, and only the vertices they use */
export const simplify = (vertices: Float32Array, indices: Uint32Array, how: IThinning) => compact(vertices, thinned(vertices, indices, how));

/** Another list of triangles on the same vertices, for the piece seen from far away */
export const forAfar = (vertices: Float32Array, indices: Uint32Array) => thinned(vertices, withoutSpecks(vertices, indices), FAR);

function thinned(vertices: Float32Array, indices: Uint32Array, { distance, turn, bend }: IThinning): Uint32Array {
  const count = vertices.length / S;
  const index = Uint32Array.from(indices);
  let triangles = index.length / 3;
  const place = placesOf(vertices);
  const quadrics = new Float64Array(count * 10);
  const n = [0, 0, 0];
  const normalOf = (a: number, b: number, c: number) => {
    const [i, j, k] = [a * S, b * S, c * S];
    const ex = vertices[j] - vertices[i];
    const ey = vertices[j + 1] - vertices[i + 1];
    const ez = vertices[j + 2] - vertices[i + 2];
    const hx = vertices[k] - vertices[i];
    const hy = vertices[k + 1] - vertices[i + 1];
    const hz = vertices[k + 2] - vertices[i + 2];
    n[0] = ey * hz - ez * hy;
    n[1] = ez * hx - ex * hz;
    n[2] = ex * hy - ey * hx;
    const length = Math.hypot(n[0], n[1], n[2]);
    if (length > 0) for (let q = 0; q < 3; q++) n[q] /= length;
    return length;
  };
  const addPlane = (v: number, x: number, y: number, z: number, at: number) => {
    const d = -(x * vertices[at * S] + y * vertices[at * S + 1] + z * vertices[at * S + 2]);
    const o = v * 10;
    quadrics[o] += x * x;
    quadrics[o + 1] += x * y;
    quadrics[o + 2] += x * z;
    quadrics[o + 3] += x * d;
    quadrics[o + 4] += y * y;
    quadrics[o + 5] += y * z;
    quadrics[o + 6] += y * d;
    quadrics[o + 7] += z * z;
    quadrics[o + 8] += z * d;
    quadrics[o + 9] += d * d;
  };
  const { border, isLocked } = bordersOf(index, place, count);
  for (let t = 0; t < triangles; t++) {
    const corners = [index[t * 3], index[t * 3 + 1], index[t * 3 + 2]];
    if (normalOf(corners[0], corners[1], corners[2]) === 0) continue;
    const [x, y, z] = n;
    for (const v of corners) addPlane(place[v], x, y, z, corners[0]);
    // A border and a seam stay where they are: a plane upright on each keeps them there
    for (let k = 0; k < 3; k++) {
      const a = corners[k];
      const b = corners[(k + 1) % 3];
      if (!border.has(keyOf(place[a], place[b], count)) && !border.has(-keyOf(a, b, count) - 1)) continue;
      const e = [0, 1, 2].map((q) => vertices[b * S + q] - vertices[a * S + q]);
      const u = [e[1] * z - e[2] * y, e[2] * x - e[0] * z, e[0] * y - e[1] * x];
      const length = Math.hypot(...u);
      if (length === 0) continue;
      for (const v of [a, b]) addPlane(place[v], u[0] / length, u[1] / length, u[2] / length, a);
    }
  }
  const cost = (a: number, b: number) => {
    const x = vertices[b * S];
    const y = vertices[b * S + 1];
    const z = vertices[b * S + 2];
    const o = place[a] * 10;
    const p = place[b] * 10;
    const q = quadrics;
    return Math.abs((q[o] + q[p]) * x * x + 2 * (q[o + 1] + q[p + 1]) * x * y + 2 * (q[o + 2] + q[p + 2]) * x * z + 2 * (q[o + 3] + q[p + 3]) * x + (q[o + 4] + q[p + 4]) * y * y + 2 * (q[o + 5] + q[p + 5]) * y * z + 2 * (q[o + 6] + q[p + 6]) * y + (q[o + 7] + q[p + 7]) * z * z + 2 * (q[o + 8] + q[p + 8]) * z + q[o + 9] + q[p + 9]);
  };

  const start = new Uint32Array(count + 1);
  const touched = new Uint8Array(count);
  const from: number[] = [];
  const to: number[] = [];
  for (let pass = 0; pass < PASSES; pass++) {
    const limit = (distance * Math.min(1, (pass + 2) / (PASSES - 2))) ** 2;
    // The triangles round each place
    start.fill(0);
    for (let i = 0; i < triangles * 3; i++) start[place[index[i]] + 1]++;
    for (let i = 0; i < count; i++) start[i + 1] += start[i];
    const next = start.slice();
    const around = new Uint32Array(triangles * 3);
    for (let i = 0; i < triangles * 3; i++) around[next[place[index[i]]]++] = (i / 3) | 0;
    const dead = new Uint8Array(triangles);
    touched.fill(0);
    let gone = 0;

    /** Which vertex of b's place each vertex of a's goes to: the one it has an edge with. False when one has none, or the light would change */
    const paired = (a: number, b: number): boolean => {
      from.length = to.length = 0;
      for (let r = start[a]; r < start[a + 1]; r++) {
        const u = around[r] * 3;
        if (dead[around[r]]) continue;
        let mine = -1;
        let its = -1;
        for (let k = 0; k < 3; k++) {
          if (place[index[u + k]] === a) mine = index[u + k];
          else if (place[index[u + k]] === b) its = index[u + k];
        }
        const known = from.indexOf(mine);
        if (known < 0) {
          from.push(mine);
          to.push(its);
        } else if (its >= 0) {
          if (to[known] >= 0 && to[known] !== its) return false;
          to[known] = its;
        }
      }
      for (let i = 0; i < from.length; i++) {
        if (to[i] < 0) return false;
        const [v, w] = [from[i] * S + VERTEX.normal, to[i] * S + VERTEX.normal];
        if (vertices[v] * vertices[w] + vertices[v + 1] * vertices[w + 1] + vertices[v + 2] * vertices[w + 2] < bend) return false;
      }
      return from.length > 0;
    };
    const turns = (a: number, b: number, end: number): boolean => {
      for (let r = start[a]; r < start[a + 1]; r++) {
        const u = around[r] * 3;
        if (dead[around[r]]) continue;
        const [x, y, z] = [index[u], index[u + 1], index[u + 2]];
        if (place[x] === b || place[y] === b || place[z] === b) continue;
        if (normalOf(x, y, z) === 0) continue;
        const [nx, ny, nz] = n;
        const area = normalOf(place[x] === a ? end : x, place[y] === a ? end : y, place[z] === a ? end : z);
        if (area < 1e-3 || nx * n[0] + ny * n[1] + nz * n[2] < turn) return true;
      }
      return false;
    };

    for (let t = 0; t < triangles; t++) {
      for (let k = 0; k < 6 && !dead[t]; k++) {
        // a goes to b's place: each edge both ways
        const v = index[t * 3 + (k % 3)];
        const w = index[t * 3 + ((k + 1) % 3)];
        const [one, two] = k < 3 ? [v, w] : [w, v];
        const a = place[one];
        const b = place[two];
        if (a === b || touched[a] || touched[b] || isLocked[a] === 2) continue;
        // What is on the border stays on it
        if (isLocked[a] === 1 && !border.has(keyOf(a, b, count))) continue;
        if (cost(one, two) > limit || !paired(a, b) || turns(a, b, two)) continue;
        for (let r = start[a]; r < start[a + 1]; r++) {
          const u = around[r];
          if (dead[u]) continue;
          for (let j = 0; j < 3; j++) {
            const c = index[u * 3 + j];
            touched[place[c]] = 1;
            const which = from.indexOf(c);
            if (which >= 0) index[u * 3 + j] = to[which];
          }
          const [x, y, z] = [place[index[u * 3]], place[index[u * 3 + 1]], place[index[u * 3 + 2]]];
          if (x === y || y === z || x === z) {
            dead[u] = 1;
            gone++;
          } else if (isLocked[a] === 1) {
            // The border goes on from b to whatever was beside a on it
            for (const c of [x, y, z]) if (c !== b && border.has(keyOf(a, c, count))) border.add(keyOf(b, c, count));
          }
        }
        touched[a] = touched[b] = 1;
        for (let j = 0; j < 10; j++) quadrics[b * 10 + j] += quadrics[a * 10 + j];
      }
    }
    if (gone > 0) {
      let kept = 0;
      for (let t = 0; t < triangles; t++) if (!dead[t]) index.copyWithin(kept++ * 3, t * 3, t * 3 + 3);
      triangles = kept;
    } else if (pass > PASSES / 2) break;
  }
  return index.slice(0, triangles * 3);
}

/** Leaves out the separate things that are too small to be seen from afar */
function withoutSpecks(vertices: Float32Array, indices: Uint32Array): Uint32Array {
  const place = placesOf(vertices);
  const root = place.slice();
  const find = (i: number) => {
    while (root[i] !== i) i = root[i] = root[root[i]];
    return i;
  };
  for (let i = 0; i < indices.length; i += 3) {
    const a = find(place[indices[i]]);
    root[find(place[indices[i + 1]])] = a;
    root[find(place[indices[i + 2]])] = a;
  }
  const boxes = new Map<number, number[]>();
  for (const v of indices) {
    const r = find(place[v]);
    let box = boxes.get(r);
    if (!box) boxes.set(r, (box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]));
    for (let k = 0; k < 3; k++) {
      box[k] = Math.min(box[k], vertices[v * S + k]);
      box[k + 3] = Math.max(box[k + 3], vertices[v * S + k]);
    }
  }
  const isSpeck = new Map([...boxes].map(([r, b]) => [r, Math.max(b[3] - b[0], b[4] - b[1], b[5] - b[2]) < SPECK]));
  const kept: number[] = [];
  for (let i = 0; i < indices.length; i += 3) if (!isSpeck.get(find(place[indices[i]]))) kept.push(indices[i], indices[i + 1], indices[i + 2]);
  return Uint32Array.from(kept);
}

const keyOf = (a: number, b: number, count: number) => (a < b ? a * count + b : b * count + a);

/** For each vertex the first one that is at its place */
function placesOf(vertices: Float32Array): Uint32Array {
  const count = vertices.length / S;
  const known = new Map<number, number[]>();
  return Uint32Array.from({ length: count }, (_, i) => {
    const [x, y, z] = [0, 1, 2].map((k) => Math.round(vertices[i * S + k] * SAME));
    const key = ((x * 73856093) ^ (y * 19349663) ^ (z * 83492791)) >>> 0;
    const here = known.get(key);
    const same = here?.find((j) => Math.round(vertices[j * S] * SAME) === x && Math.round(vertices[j * S + 1] * SAME) === y && Math.round(vertices[j * S + 2] * SAME) === z);
    if (same !== undefined) return same;
    if (here) here.push(i);
    else known.set(key, [i]);
    return i;
  });
}

/**
 * The edges that are a border of the piece, by their places' key, and those that are a seam, by their vertices' (below
 * nothing); and each place's: 1 on a border, 2 where borders meet or more than two triangles share an edge.
 */
function bordersOf(index: Uint32Array, place: Uint32Array, count: number): { border: Set<number>; isLocked: Uint8Array } {
  const edges = new Map<number, number>();
  const sides = new Map<number, number>();
  for (let i = 0; i < index.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      const [a, b] = [index[i + k], index[i + ((k + 1) % 3)]];
      const key = keyOf(place[a], place[b], count);
      edges.set(key, (edges.get(key) ?? 0) + 1);
      const side = keyOf(a, b, count);
      sides.set(side, (sides.get(side) ?? 0) + 1);
    }
  }
  const border = new Set<number>();
  const isLocked = new Uint8Array(count);
  const ends = new Uint8Array(count);
  for (const [key, times] of edges) {
    if (times === 2) continue;
    const both = [Math.floor(key / count), key % count];
    if (times === 1) {
      border.add(key);
      for (const p of both) {
        ends[p]++;
        isLocked[p] = Math.max(isLocked[p], ends[p] > 2 ? 2 : 1);
      }
    } else for (const p of both) isLocked[p] = 2;
  }
  for (const [key, times] of sides) if (times === 1) border.add(-key - 1);
  return { border, isLocked };
}

function compact(vertices: Float32Array, index: Uint32Array): { vertices: Float32Array; indices: Uint32Array } {
  const to = new Int32Array(vertices.length / S).fill(-1);
  let next = 0;
  const indices = new Uint32Array(index.length);
  for (let i = 0; i < index.length; i++) {
    if (to[index[i]] < 0) to[index[i]] = next++;
    indices[i] = to[index[i]];
  }
  const kept = new Float32Array(next * S);
  for (let i = 0; i < to.length; i++) if (to[i] >= 0) kept.set(vertices.subarray(i * S, i * S + S), to[i] * S);
  return { vertices: kept, indices };
}
