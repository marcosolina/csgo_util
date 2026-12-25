// The map's sky: one picture all round, from the top down, in the light's own numbers

import sharp from "sharp";
import { readExr } from "./exr.ts";
import { CUBE_UP, type GameFiles } from "./files.ts";
import { toByte } from "./light.ts";
import { toLight } from "./materials.ts";
import type { IPicture } from "./textures.ts";

const WIDTH = 2048;

/** A sky of six sides comes made paler and more coloured for a screen than its light is: by about this much */
const PALE = 0.7;
const COLOUR = 0.45;

/** Null when there is no such sky */
export async function readSky(files: GameFiles, name: string): Promise<IPicture | null> {
  const textures = ((await files.references([`${name}_c`])).get(`${name}_c`) ?? []).filter((file) => /\.vtex_c$/.test(file));
  const file = [...(await files.decode(textures)).values()][0];
  if (!file) return null;
  const { width, height, light } = file.endsWith(".exr") ? wholeExr(file) : file.endsWith(CUBE_UP) ? await cube(file.slice(0, -CUBE_UP.length)) : await wholePicture(file);
  if (width !== height * 2) return null;
  const step = Math.max(1, Math.floor(width / WIDTH));
  const w = Math.floor(width / step);
  const h = Math.floor(height / step);
  const bytes = Buffer.alloc(w * h * 3);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      for (let k = 0; k < 3; k++) {
        let sum = 0;
        for (let i = 0; i < step * step; i++) sum += light[((y * step + Math.floor(i / step)) * width + x * step + (i % step)) * 3 + k];
        bytes[(y * w + x) * 3 + k] = toByte(sum / step ** 2);
      }
    }
  }
  return { width: w, height: h, data: await sharp(bytes, { raw: { width: w, height: h, channels: 3 } }).webp({ quality: 92, smartSubsample: true }).toBuffer() };
}

function wholeExr(file: string): { width: number; height: number; light: Float32Array } {
  const rows: Float32Array[] = [];
  const { width, height } = readExr(file, (_y, lines, rgb) => rows.push(rgb.slice(0, (rgb.length / 16) * lines)));
  const light = new Float32Array(width * height * 3);
  let at = 0;
  for (const row of rows) {
    light.set(row, at);
    at += row.length;
  }
  return { width, height, light };
}

async function wholePicture(file: string): Promise<{ width: number; height: number; light: Float32Array }> {
  const { data, info } = await sharp(file, { limitInputPixels: 2 ** 29 }).removeAlpha().toColourspace("srgb").raw().toBuffer({ resolveWithObject: true });
  return { width: info.width, height: info.height, light: Float32Array.from(data, (v) => toLight(v / 255)) };
}

/** Six sides, the cube standing on its -z: which side one looks at, and where on it */
export function sideAt([x, y, z]: number[]): { side: string; u: number; v: number } {
  const [ax, ay, az] = [Math.abs(x), Math.abs(y), Math.abs(z)];
  const at = (side: string, u: number, v: number, by: number) => ({ side, u: (u / by + 1) / 2, v: (v / by + 1) / 2 });
  if (ax >= ay && ax >= az) return x > 0 ? at("rt", -z, -y, ax) : at("lf", z, -y, ax);
  if (ay >= az) return y > 0 ? at("bk", x, z, ay) : at("ft", x, -z, ay);
  return z > 0 ? at("up", x, -y, az) : at("dn", -x, -y, az);
}

async function cube(start: string): Promise<{ width: number; height: number; light: Float32Array }> {
  const sides = new Map(await Promise.all(["rt", "lf", "bk", "ft", "up"].map(async (side): Promise<[string, Awaited<ReturnType<typeof wholePicture>>]> => [side, await wholePicture(`${start}_${side}.png`)])));
  const width = 2048;
  const height = width / 2;
  const light = new Float32Array(width * height * 3);
  for (let y = 0; y < height; y++) {
    // Under the horizon these skies are black: it goes on as the horizon is
    const down = Math.min(Math.PI / 2 - 0.02, ((y + 0.5) / height) * Math.PI);
    for (let x = 0; x < width; x++) {
      const turn = (0.5 - (x + 0.5) / width) * 2 * Math.PI;
      const { side, u, v } = sideAt([Math.sin(down) * Math.cos(turn), Math.sin(down) * Math.sin(turn), Math.cos(down)]);
      const from = sides.get(side)!;
      const at = (Math.min(from.height - 1, Math.floor(v * from.height)) * from.width + Math.min(from.width - 1, Math.floor(u * from.width))) * 3;
      const grey = (from.light[at] + from.light[at + 1] + from.light[at + 2]) / 3;
      for (let k = 0; k < 3; k++) light[(y * width + x) * 3 + k] = (grey + (from.light[at + k] - grey) * COLOUR) * PALE;
    }
  }
  return { width, height, light };
}
