import { IRealMaterial } from "../../../../services/real-maps";

export const KINDS = { solid: 0, cutout: 1, overlay: 2, water: 3, glass: 4 } as const;
const BLENDS = { heights: 0, mask: 1, paint: 2 } as const;
const OVERS = { alpha: 0, twice: 1, hard: 2, whole: 3 } as const;
const SAME = [1, 0, 0, 0, 1, 0];
/** Numbers of one material's constants: 13 names, seven of them for each of the three layers, in fours */
const NUMBERS = (6 * 3 + 7) * 4;

/** Bytes from one material's constants to the next: the graphics card wants each to begin at a multiple of its own */
export const blockStride = (alignment: number) => Math.ceil((NUMBERS * 4) / alignment) * alignment;
export const BLOCK_BYTES = NUMBERS * 4;

/** Every material's constants, as the shader's block "Material" has them: the order of the names is the same */
export const materialBlocks = (materials: IRealMaterial[], stride: number): Float32Array => {
  const all = new Float32Array((stride / 4) * materials.length);
  materials.forEach((m, index) => all.set(numbersOf(m), (index * stride) / 4));
  return all;
};

const numbersOf = (m: IRealMaterial): number[] => {
  const three = (of: (layer: IRealMaterial["layers"][number]) => number[]) => [0, 1, 2].flatMap((i) => (m.layers[i] ? of(m.layers[i]) : [0, 0, 0, 0]));
  const shared = m.shared?.uv ?? SAME;
  return [
    ...three(({ planar, uv = SAME }) => (planar ? [planar[0], planar[1], 0, 1] : [uv[0], uv[1], uv[2], 0])),
    ...three(({ uv = SAME }) => [uv[3], uv[4], uv[5], 0]),
    ...three(({ zero = 0.5, scale = 1, soft = 0.01, matter }) => [zero, scale, soft, matter === undefined ? 0 : 1]),
    ...three(({ border: b }) => (b ? [b.spread, b.softness, b.offset, b.mode] : [0, 0, 0, -1])),
    ...three(({ border: b }) => (b ? [b.tint[0], b.tint[1], b.tint[2], b.masked ? 1 : 0] : [1, 1, 1, 0])),
    ...three(({ border: b, paint = 0, isTinted = true }) => [b?.amount[0] ?? 0, b?.amount[1] ?? 0, paint, isTinted ? 1 : 0]),
    ...[shared[0], shared[1], shared[2], m.shared?.bright ?? 1],
    ...[shared[3], shared[4], shared[5], m.shared?.dark ?? 1],
    ...[m.shared?.layer ?? 0, m.shared?.mask ?? 0, m.shared ? 1 : 0, 0],
    ...[m.tintAmount ?? 1, m.cutoff ?? 0.5, m.opacity ?? 1, m.metal ?? 0],
    ...[...(m.glow ?? [0, 0, 0]), m.leafy ? 1 : 0],
    ...[KINDS[m.kind], m.layers.length, BLENDS[m.blend ?? "heights"], m.tintKeeps ? 1 : 0],
    ...[OVERS[m.over ?? "alpha"], 0, 0, 0],
  ];
};
