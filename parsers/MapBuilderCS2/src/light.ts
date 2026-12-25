// The light the map's makers worked out, as the browser takes it: how much falls on every surface, from where, and
// where the sun reaches; and for the objects that are not on those pictures, the light of the surfaces around them.

import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { readExr } from "./exr.ts";
import { listAt, objectAt, parseKv3, type Kv } from "./kv3.ts";
import type { S2v } from "./s2v.ts";
import type { IPicture } from "./textures.ts";
import { type ISurface, UNLIT, VERTEX } from "./surfaces.ts";

/** Light goes from a cellar's to the sun's: its logarithm fits a picture, from 2 to the LOW up over RANGE doublings */
export const LOW = -8;
export const RANGE = 12;
export const toByte = (light: number) => Math.max(0, Math.min(255, Math.round(((Math.log2(light + 2 ** LOW) - LOW) / RANGE) * 255)));

const REACH = 2048;
const SIDE = { light: 4096, from: 2048, sun: 8192 };

export interface ISun {
  /** Towards the sun */
  direction: [number, number, number];
  colour: [number, number, number];
  /** Which channel of the shadows' picture is the sun's */
  channel: number;
}

export interface ILight {
  /** Light's logarithm by surface, in red, green and blue */
  light: IPicture;
  /** Where most of it comes from, on the surface's own axes, and how much of it does */
  from: IPicture;
  /** Where the sun reaches */
  sun: IPicture | null;
  /** The light picture again, in numbers, for what is not on it */
  side: number;
  values: Float32Array;
  /** 1 where a surface has its place on it */
  taken: Uint8Array;
  /** Where the sun reaches again, REACH numbers a side */
  reach: Uint8Array | null;
}

export async function readLight(s2v: S2v, vpk: string, map: string, work: string, channelOfSun: number): Promise<ILight | null> {
  const folder = `maps/${map}/lightmaps`;
  const to = path.join(work, "light");
  await s2v.call(["-i", vpk, "-f", ["irradiance", "directional_irradiance", "direct_light_shadows"].map((n) => `${folder}/${n}.vtex_c`).join(","), "-d", "-q", "-o", to + path.sep]);
  const file = (name: string) => path.join(to, ...folder.split("/"), name);
  if (!fs.existsSync(file("irradiance.exr"))) return null;

  let side = 0;
  let sums = new Float32Array(0);
  let counts = new Uint16Array(0);
  let step = 1;
  let full = 0;
  readExr(file("irradiance.exr"), (y, lines, rgb) => {
    if (side === 0) {
      full = rgb.length / 3 / 16;
      step = Math.max(1, Math.round(full / SIDE.light));
      side = full / step;
      sums = new Float32Array(side * side * 3);
      counts = new Uint16Array(side * side);
    }
    for (let l = 0; l < lines; l++) {
      const row = Math.floor((y + l) / step);
      for (let x = 0; x < full; x++) {
        const i = (l * full + x) * 3;
        // Nothing at all is no surface's place, not a dark one
        if (rgb[i] + rgb[i + 1] + rgb[i + 2] <= 0) continue;
        const at = row * side + Math.floor(x / step);
        sums[at * 3] += rgb[i];
        sums[at * 3 + 1] += rgb[i + 1];
        sums[at * 3 + 2] += rgb[i + 2];
        counts[at]++;
      }
    }
  });
  for (let i = 0; i < counts.length; i++) if (counts[i] > 1) for (let k = 0; k < 3; k++) sums[i * 3 + k] /= counts[i];
  const taken = Uint8Array.from(counts, (n) => (n > 0 ? 1 : 0));
  spread(sums, counts, side, 3);
  const bytes = Buffer.alloc(side * side * 3);
  for (let i = 0; i < bytes.length; i++) bytes[i] = toByte(sums[i]);
  const light: IPicture = { width: side, height: side, data: await sharp(bytes, { raw: { width: side, height: side, channels: 3 }, limitInputPixels: false }).webp({ quality: 90, smartSubsample: true }).toBuffer() };

  const from: IPicture = { width: SIDE.from, height: SIDE.from, data: await sharp(file("directional_irradiance.png"), { limitInputPixels: false }).removeAlpha().resize(SIDE.from, SIDE.from).webp({ quality: 90, smartSubsample: true }).toBuffer() };

  let sun: IPicture | null = null;
  let reach: Uint8Array | null = null;
  if (fs.existsSync(file("direct_light_shadows.png"))) {
    const { width = 0 } = await sharp(file("direct_light_shadows.png"), { limitInputPixels: false }).metadata();
    const s = Math.min(SIDE.sun, width);
    sun = { width: s, height: s, data: await sharp(file("direct_light_shadows.png"), { limitInputPixels: false }).extractChannel(channelOfSun as 0 | 1 | 2).resize(s, s).toColourspace("b-w").webp({ quality: 88 }).toBuffer() };
    const { data, info } = await sharp(sun.data).resize(REACH, REACH).raw().toBuffer({ resolveWithObject: true });
    reach = Uint8Array.from({ length: REACH * REACH }, (_, i) => data[i * info.channels]);
  }
  return { light, from, sun, side, values: sums, taken, reach };
}

/** Gives the empty places beside a surface's its light, so that no dark line shows at its edge */
function spread(values: Float32Array, counts: Uint16Array, side: number, times: number): void {
  for (let t = 0; t < times; t++) {
    const added: number[] = [];
    for (let y = 0; y < side; y++) {
      for (let x = 0; x < side; x++) {
        const i = y * side + x;
        if (counts[i] > 0) continue;
        let n = 0;
        let r = 0;
        let g = 0;
        let b = 0;
        for (const j of [x > 0 ? i - 1 : -1, x < side - 1 ? i + 1 : -1, y > 0 ? i - side : -1, y < side - 1 ? i + side : -1]) {
          if (j < 0 || counts[j] === 0) continue;
          n++;
          r += values[j * 3];
          g += values[j * 3 + 1];
          b += values[j * 3 + 2];
        }
        if (n > 0) added.push(i, r / n, g / n, b / n);
      }
    }
    for (let k = 0; k < added.length; k += 4) {
      values.set([added[k + 1], added[k + 2], added[k + 3]], added[k] * 3);
      counts[added[k]] = 1;
    }
  }
}

const linear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);

/** The sun, of the map's list of things; and the colour of its sky */
export function readSun(entities: string): { sun: ISun; sky: [number, number, number]; skyName: string | null } {
  const found: { sun: ISun; sky: [number, number, number]; skyName: string | null } = {
    sun: { direction: [0.42, 0.33, 0.84], colour: [2.4, 2.1, 1.7], channel: 0 },
    sky: [0.25, 0.42, 0.7],
    skyName: null,
  };
  let foggy: string | null = null;
  for (const part of entities.split(/(?=^\[\d+\/\d+\] )/m)) {
    if (!part.includes("kv3 encoding")) continue;
    for (const entity of listAt(parseKv3(part.slice(part.indexOf("<!-- kv3"))), "m_entityKeyValues")) {
      const values = objectAt(objectAt(entity, "keyValues3Data"), "values");
      const all = Object.keys(values).length > 0 ? values : (entity as { [key: string]: Kv });
      if (all.classname === "light_environment") {
        const [pitch, yaw] = (Array.isArray(all.angles) ? all.angles : [45, 45]).map((a) => (Number(a) * Math.PI) / 180);
        found.sun = {
          direction: [-Math.cos(pitch) * Math.cos(yaw), -Math.cos(pitch) * Math.sin(yaw), Math.sin(pitch)],
          colour: colourOf(all.color).map((c) => c * (Number(all.brightness ?? 1) || 1) * (Number(all.brightnessscale ?? 1) || 1)) as [number, number, number],
          channel: Math.max(0, Math.min(2, Number(all.bakedshadowindex ?? 0) || 0)),
        };
        found.sky = colourOf(all.skycolor).map((c) => c * (Number(all.skyintensity ?? 1) || 1)) as [number, number, number];
      } else if (all.classname === "env_sky") {
        found.skyName = vmatIn(all.skyname) ?? found.skyName;
      }
      foggy = vmatIn(all.cubemapfogskymaterial) ?? foggy;
    }
  }
  // Some maps say it only for their fog to have the sky's colours
  found.skyName ??= foggy;
  return found;
}

const vmatIn = (value: Kv | undefined) => /([^"\]]+\.vmat)/.exec(String(value ?? ""))?.[1] ?? null;

const colourOf = (value: Kv | undefined): [number, number, number] => (Array.isArray(value) ? (value.slice(0, 3).map((c) => linear(Number(c) / 255)) as [number, number, number]) : [1, 1, 1]);

/**
 * Which share of a map's light coordinates lead to a surface's place on the picture, scaled so; and, `apply` set, the
 * pieces whose own mostly do not are taken off it: they have the coordinates' room in their vertices and nothing in it.
 */
export function onPicture(surfaces: ISurface[], { taken, side }: Pick<ILight, "taken" | "side">, scale: [number, number], apply: boolean): number {
  let all = 0;
  let good = 0;
  for (const { vertices, pieces } of surfaces) {
    pieces.forEach((from, p) => {
      const to = pieces[p + 1] ?? vertices.length / VERTEX.size;
      if (vertices[from * VERTEX.size + VERTEX.light] === UNLIT) return;
      const step = Math.max(1, Math.floor((to - from) / 200));
      let n = 0;
      let here = 0;
      for (let i = from; i < to; i += step) {
        const x = Math.floor(vertices[i * VERTEX.size + VERTEX.light] * scale[0] * side);
        const y = Math.floor(vertices[i * VERTEX.size + VERTEX.light + 1] * scale[1] * side);
        n++;
        // A corner is at the edge of its place: one beside it does
        for (let k = 0; k < 9; k++) {
          const cx = x + (k % 3) - 1;
          const cy = y + Math.floor(k / 3) - 1;
          if (cx >= 0 && cy >= 0 && cx < side && cy < side && taken[cy * side + cx]) {
            here++;
            break;
          }
        }
      }
      all += n;
      good += here;
      if (apply && here < n * 0.6) for (let i = from; i < to; i++) vertices[i * VERTEX.size + VERTEX.light] = vertices[i * VERTEX.size + VERTEX.light + 1] = UNLIT;
    });
  }
  return all > 0 ? good / all : 0;
}

/** How light the map is, the sun where it reaches included: the logarithmic mean over its surfaces, and what only one surface in twenty is over */
export function brightnessOf(surfaces: ISurface[], { values, side, reach }: Pick<ILight, "values" | "side" | "reach">, scale: [number, number], sun: ISun): { mean: number; high: number } {
  const S = VERTEX.size;
  const strength = greyOf(sun.colour);
  const all: number[] = [];
  for (const { vertices } of surfaces) {
    for (let i = 0; i < vertices.length; i += S * 17) {
      if (vertices[i + VERTEX.light] === UNLIT) continue;
      const u = Math.min(0.99999, Math.max(0, vertices[i + VERTEX.light] * scale[0]));
      const v = Math.min(0.99999, Math.max(0, vertices[i + VERTEX.light + 1] * scale[1]));
      const at = (Math.floor(v * side) * side + Math.floor(u * side)) * 3;
      const turned = sun.direction.reduce((sum, d, k) => sum + d * vertices[i + VERTEX.normal + k], 0);
      const lit = reach && turned > 0 ? (turned * reach[Math.floor(v * REACH) * REACH + Math.floor(u * REACH)]) / 255 : 0;
      all.push(greyOf([values[at], values[at + 1], values[at + 2]]) + strength * lit);
    }
  }
  if (all.length === 0) return { mean: 0.4, high: 2 };
  all.sort((a, b) => a - b);
  return { mean: 2 ** (all.reduce((sum, l) => sum + Math.log2(Math.max(1e-4, l)), 0) / all.length), high: all[Math.floor(all.length * 0.95)] };
}

const greyOf = ([r, g, b]: number[]) => 0.2125 * r + 0.7154 * g + 0.0721 * b;

/** Cells a side, in game units, the smallest first: where the near one has no surface, a larger one has */
const CELLS = [64, 160, 480, 1600];

/**
 * Light for the vertices that are on no light picture: that of the lit surfaces around them which face the same way.
 * Gives the bytes of each vertex's light, as the picture's, red green blue; nothing for a vertex that is on it.
 */
export function lightOfObjects(surfaces: ISurface[], { values, side }: Pick<ILight, "values" | "side">, uvScale: [number, number]): Uint8Array[] {
  const S = VERTEX.size;
  // Six sums for each cell: of the surfaces that face each way, their light and how many
  const grids = CELLS.map(() => new Map<number, Float32Array>());
  const cellOf = (size: number, x: number, y: number, z: number) => (Math.floor(x / size) + 1024) * 4194304 + (Math.floor(y / size) + 1024) * 2048 + Math.floor(z / size) + 1024;
  for (const { vertices, indices } of surfaces) {
    for (let t = 0; t + 2 < indices.length; t += 3) {
      const corners = [indices[t] * S, indices[t + 1] * S, indices[t + 2] * S];
      if (vertices[corners[0] + VERTEX.light] < 0) continue;
      const [a, b, c] = corners;
      const area = Math.hypot(...cross(minus(vertices, b, a), minus(vertices, c, a))) / 2;
      const times = Math.min(64, Math.max(1, Math.round(area / 1600)));
      for (let n = 0; n < times; n++) {
        // Points spread over the triangle, always the same
        let u = (0.5 + n * 0.754877666) % 1;
        let v = (0.5 + n * 0.569840296) % 1;
        if (u + v > 1) [u, v] = [1 - u, 1 - v];
        const at = (k: number) => vertices[a + k] + (vertices[b + k] - vertices[a + k]) * u + (vertices[c + k] - vertices[a + k]) * v;
        const px = Math.min(side - 1, Math.max(0, Math.floor(at(VERTEX.light) * uvScale[0] * side)));
        const py = Math.min(side - 1, Math.max(0, Math.floor(at(VERTEX.light + 1) * uvScale[1] * side)));
        const from = (py * side + px) * 3;
        const light = [values[from], values[from + 1], values[from + 2]];
        if (light[0] + light[1] + light[2] <= 0) continue;
        const weight = Math.min(area, 4000) / times;
        const normal = [at(VERTEX.normal), at(VERTEX.normal + 1), at(VERTEX.normal + 2)];
        grids.forEach((grid, g) => {
          const key = cellOf(CELLS[g], at(0), at(1), at(2));
          let cell = grid.get(key);
          if (!cell) grid.set(key, (cell = new Float32Array(24)));
          for (let k = 0; k < 3; k++) {
            const w = normal[k] ** 2 * weight;
            const way = (k * 2 + (normal[k] < 0 ? 1 : 0)) * 4;
            for (let j = 0; j < 3; j++) cell[way + j] += light[j] * w;
            cell[way + 3] += w;
          }
        });
      }
    }
  }
  const found = new Float32Array(4);
  const lit = (x: number, y: number, z: number, normal: number[]) => {
    found.fill(0);
    let missing = 1;
    for (let g = 0; g < CELLS.length && missing > 0.02; g++) {
      const size = CELLS[g];
      const here = [0, 0, 0, 0];
      // The eight cells around, nearer ones more
      const fx = x / size - 0.5;
      const fy = y / size - 0.5;
      const fz = z / size - 0.5;
      for (let n = 0; n < 8; n++) {
        const ix = Math.floor(fx) + (n & 1);
        const iy = Math.floor(fy) + ((n >> 1) & 1);
        const iz = Math.floor(fz) + (n >> 2);
        const near = (1 - Math.abs(fx - ix)) * (1 - Math.abs(fy - iy)) * (1 - Math.abs(fz - iz));
        const cell = near > 0.001 ? grids[g].get((ix + 1024) * 4194304 + (iy + 1024) * 2048 + iz + 1024) : undefined;
        if (!cell) continue;
        for (let k = 0; k < 3; k++) {
          const way = (k * 2 + (normal[k] < 0 ? 1 : 0)) * 4;
          const w = (normal[k] ** 2 * near) / (cell[way + 3] || 1);
          if (cell[way + 3] === 0) continue;
          for (let j = 0; j < 3; j++) here[j] += cell[way + j] * w;
          here[3] += normal[k] ** 2 * near;
        }
      }
      if (here[3] < 0.05) continue;
      const share = Math.min(missing, here[3]);
      for (let j = 0; j < 3; j++) found[j] += (here[j] / here[3]) * share;
      missing -= share;
    }
    return missing > 0.98 ? null : [0, 1, 2].map((j) => found[j] / (1 - missing));
  };
  return surfaces.map(({ vertices }) => {
    const count = vertices.length / S;
    const bytes = new Uint8Array(count * 3);
    for (let i = 0; i < count; i++) {
      const at = i * S;
      if (vertices[at + VERTEX.light] !== UNLIT) continue;
      const normal = [vertices[at + 3], vertices[at + 4], vertices[at + 5]];
      // Eight units off the surface: what lies on a floor takes the light over it, not under
      const light = lit(vertices[at] + normal[0] * 8, vertices[at + 1] + normal[1] * 8, vertices[at + 2] + normal[2] * 8, normal) ?? [0.3, 0.3, 0.32];
      for (let k = 0; k < 3; k++) bytes[i * 3 + k] = toByte(light[k]);
    }
    return bytes;
  });
}

const minus = (v: Float32Array, a: number, b: number): [number, number, number] => [v[a] - v[b], v[a + 1] - v[b + 1], v[a + 2] - v[b + 2]];
const cross = (a: number[], b: number[]): [number, number, number] => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
