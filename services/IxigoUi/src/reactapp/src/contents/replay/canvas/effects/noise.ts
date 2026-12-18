/**
 * Smooth noise for the smokes' and fires' look (IX-074): seamless tiles made once and moved with the
 * replay's time, and a noise over game positions that makes a shape's front and thinning uneven. Pure
 * functions: the same seed always gives the same values.
 */

/** A well-mixed 32 bit hash of a lattice point and a seed, as a value from 0 to 1 */
export function hash01(ix: number, iy: number, seed: number): number {
  let h = Math.imul(ix | 0, 374761393) ^ Math.imul(iy | 0, 668265263) ^ Math.imul(seed | 0, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** 6t^5 - 15t^4 + 10t^3: an ease from 0 to 1 whose slope is 0 at both ends, so lattice lines do not show */
const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);

/** Value noise from 0 to 1 at (x, y), lattice points `period` apart in both directions repeating every `period` points */
function valueAt(x: number, y: number, period: number, seed: number): number {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const tx = fade(x - x0);
  const ty = fade(y - y0);
  const wrap = (i: number) => ((i % period) + period) % period;
  const a = hash01(wrap(x0), wrap(y0), seed);
  const b = hash01(wrap(x0 + 1), wrap(y0), seed);
  const c = hash01(wrap(x0), wrap(y0 + 1), seed);
  const d = hash01(wrap(x0 + 1), wrap(y0 + 1), seed);
  const top = a + (b - a) * tx;
  const bottom = c + (d - c) * tx;
  return top + (bottom - top) * ty;
}

/**
 * A square tile of `size` by `size` values from 0 to 1 (row by row) that repeats seamlessly: fractal
 * value noise with `cells` lattice cells across at its coarsest octave and each next octave twice as
 * fine and half as strong, stretched so that its lowest value is 0 and its highest 1.
 */
export function noiseTile(size: number, cells: number, octaves: number, seed: number): Float32Array {
  const values = new Float32Array(size * size);
  let min = Infinity;
  let max = -Infinity;
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let sum = 0;
      let amplitude = 1;
      let period = cells;
      for (let o = 0; o < octaves; o++) {
        sum += amplitude * valueAt((px / size) * period, (py / size) * period, period, seed + o * 7919);
        amplitude *= 0.5;
        period *= 2;
      }
      values[py * size + px] = sum;
      min = Math.min(min, sum);
      max = Math.max(max, sum);
    }
  }
  const span = max - min || 1;
  for (let i = 0; i < values.length; i++) values[i] = (values[i] - min) / span;
  return values;
}

/** Smooth noise from 0 to 1 over the plane, with features about `scale` units wide (two octaves), never repeating in practice */
export function planeNoise(x: number, y: number, scale: number, seed: number): number {
  const big = 1 << 20;
  const first = valueAt(x / scale, y / scale, big, seed);
  const second = valueAt((2 * x) / scale, (2 * y) / scale, big, seed + 101);
  return (first + 0.5 * second) / 1.5;
}
