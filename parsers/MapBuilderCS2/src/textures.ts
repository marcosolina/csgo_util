// The materials' pictures as the browser takes them, up to three for each layer: its colour, corrected and with a mask
// in the alpha; its relief, roughness and occlusion; its height, metal and light of its own where it has them. As
// large as the surface needs them to be sharp from a player's eyes.

import sharp from "sharp";
import type { GameFiles } from "./files.ts";
import { type IBorder, type IFrom, type ILayer, type IRecipe, toLight } from "./materials.ts";
import type { ISurface } from "./surfaces.ts";
import { VERTEX } from "./surfaces.ts";

sharp.cache(false);

/** A picture of the game's: they go to 16384 pixels a side, over what sharp takes by itself */
const opened = (file: string) => sharp(file, { limitInputPixels: 2 ** 29 });

/** Pixels of a picture for each game unit of the surface it is on */
const PIXELS = 9;
const SIDES = { least: 32, most: 2048 };
/** Relief needs less than colour */
const RELIEF = 0.5;

export interface IPicture {
  width: number;
  height: number;
  /** WebP */
  data: Buffer;
}

export interface IDrawnLayer {
  colour: number;
  relief: number;
  /** Height, metal, light of its own */
  matter?: number;
  uv?: number[];
  planar?: number[];
  zero?: number;
  scale?: number;
  soft?: number;
  isTinted?: boolean;
  paint?: number;
  border?: IBorder;
}

export interface IDrawnMaterial {
  kind: IRecipe["kind"];
  layers: IDrawnLayer[];
  blend?: IRecipe["blend"];
  shared?: { picture: number; bright: number; dark: number; layer: number; mask: number; uv?: number[] };
  twoSided?: boolean;
  leafy?: boolean;
  cutoff?: number;
  opacity?: number;
  tintAmount?: number;
  tintKeeps?: boolean;
  metal?: number;
  glow?: number[];
  over?: IRecipe["over"];
  order?: number;
  /** The game's name of it, for whoever looks into a map */
  name: string;
}

const SAME = "1,0,0,0,1,0";
type Mask = "tint" | "opacity";
type Opener = (name?: string) => string | undefined;

export async function makeTextures(surfaces: ISurface[], files: GameFiles, budget: number, say: (text: string) => void): Promise<{ drawn: IDrawnMaterial[]; pictures: IPicture[] }> {
  const paths = await fullNames([...new Set(surfaces.map((s) => s.vmat.Name))], files);
  const place = (material: string, name?: string) => (name ? paths.get(material)?.get(name) : undefined);
  const wanted = new Set<string>();
  for (const { vmat, recipe } of surfaces) {
    const names = [recipe.shared?.picture, ...recipe.layers.flatMap((l) => [l.colour, l.normal, ...[l.occlusion, l.height, l.tintMask, l.metal, l.emissive].map((f) => f?.picture)])];
    for (const file of names.map((name) => place(vmat.Name, name))) if (file && !isDefault(file)) wanted.add(file);
  }
  const decoded = new Map([...(await files.decode([...wanted]))].filter(([, file]) => file.endsWith(".png")));
  say(`${decoded.size} of ${wanted.size} textures decoded`);

  // How large each should be; when all together are more than the graphics card should hold, all somewhat smaller
  const sides = surfaces.map((surface) => surface.recipe.layers.map((l) => sideFor(surface, l.uv, l.planar)));
  const sizes = new Map<string, [number, number]>();
  await Promise.all(
    [...decoded].map(async ([name, file]) => {
      const size = await opened(file).metadata().then(({ width = 4, height = 4 }): [number, number] => [width, height], () => null);
      // One that cannot be read is as one that is missing
      if (size) sizes.set(name, size);
      else decoded.delete(name);
    }),
  );
  const known = new Map<string, number>();
  const bytes = (scale: number) => {
    known.clear();
    surfaces.forEach((s, i) =>
      s.recipe.layers.forEach((l, k) => {
        const add = (name: string | undefined, how: unknown, side: number) => {
          const file = place(s.vmat.Name, name);
          const size = file && sizes.get(file);
          if (!size) return;
          const share = Math.min(1, side / Math.max(...size));
          known.set(JSON.stringify([file, how, side]), size[0] * size[1] * share ** 2 * 4 * 1.33);
        };
        const side = sides[i][k] * scale;
        add(l.colour, l.correct, clampSide(side));
        add(l.normal, "relief", clampSide(side * RELIEF));
        add(l.height?.picture ?? l.metal?.picture, "matter", clampSide(side * RELIEF));
      }),
    );
    return [...known.values()].reduce((sum, size) => sum + size, 0);
  };
  let scale = 1;
  while (bytes(scale) > budget && scale > 0.1) scale *= 0.92;
  say(`pictures of ${Math.round(bytes(scale) / 1e6)} MB on the graphics card at most, ${Math.round(scale * PIXELS * 10) / 10} pixels a unit`);

  const pictures: IPicture[] = [];
  const made = new Map<string, Promise<number>>();
  let broken = 0;
  const keep = (key: string, make: () => Promise<IPicture>): Promise<number> => {
    let index = made.get(key);
    if (!index) {
      const picture = make().catch(() => {
        broken++;
        return webp(Buffer.alloc(4 * 4 * 4, 128), 4, 4, 90);
      });
      made.set(key, (index = picture.then((picture) => pictures.push(picture) - 1)));
    }
    return index;
  };
  const drawn: IDrawnMaterial[] = new Array(surfaces.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: 8 }, async () => {
      while (next < surfaces.length) {
        const i = next++;
        const { vmat, recipe } = surfaces[i];
        const open: Opener = (name) => {
          const file = place(vmat.Name, name);
          return file ? decoded.get(file) : undefined;
        };
        const layers = await Promise.all(recipe.layers.map((l, k) => layerPictures(l, sides[i][k] * scale, recipe, recipe.layers.length > 1, open, keep)));
        const over = open(recipe.shared?.picture);
        const shared = over ? { ...recipe.shared!, picture: await keep(JSON.stringify(["shared", over]), () => plainPicture(over, 1024)), uv: unlessSame(recipe.shared!.uv) } : undefined;
        drawn[i] = {
          kind: recipe.kind,
          layers,
          blend: layers.length > 1 && recipe.blend !== "heights" ? recipe.blend : undefined,
          shared,
          twoSided: recipe.twoSided || undefined,
          leafy: recipe.leafy || undefined,
          cutoff: recipe.kind === "cutout" || recipe.over === "hard" ? recipe.cutoff : undefined,
          opacity: recipe.opacity === 1 ? undefined : recipe.opacity,
          tintAmount: recipe.tintAmount === 1 ? undefined : recipe.tintAmount,
          tintKeeps: recipe.tintKeeps || undefined,
          metal: recipe.metal || undefined,
          glow: recipe.glow.some((c) => c > 0) ? recipe.glow : undefined,
          over: recipe.over,
          order: recipe.order || undefined,
          name: vmat.Name.replace(/^materials\//, "").replace(/\.vmat$/, ""),
        };
      }
    }),
  );
  if (broken > 0) say(`${broken} pictures that could not be made, left grey`);
  return inOrder(drawn, pictures);
}

/** The pictures in the order the materials name them, not in the one they were finished in: the same map gives the same files */
export function inOrder(drawn: IDrawnMaterial[], pictures: IPicture[]): { drawn: IDrawnMaterial[]; pictures: IPicture[] } {
  const numbers = new Map<number, number>();
  const numberOf = (index: number) => {
    if (!numbers.has(index)) numbers.set(index, numbers.size);
    return numbers.get(index)!;
  };
  const renamed = drawn.map((m) => ({
    ...m,
    layers: m.layers.map((l) => ({ ...l, colour: numberOf(l.colour), relief: numberOf(l.relief), matter: l.matter === undefined ? undefined : numberOf(l.matter) })),
    shared: m.shared && { ...m.shared, picture: numberOf(m.shared.picture) },
  }));
  return { drawn: renamed, pictures: [...numbers.keys()].map((index) => pictures[index]) };
}

const unlessSame = (uv?: number[]) => (uv && uv.join() !== SAME ? uv : undefined);

async function layerPictures(l: ILayer, side: number, recipe: IRecipe, isMixed: boolean, open: Opener, keep: (key: string, make: () => Promise<IPicture>) => Promise<number>): Promise<IDrawnLayer> {
  const file = (from?: IFrom) => {
    const at = open(from?.picture);
    return at ? { file: at, channel: from!.channel } : undefined;
  };
  const a = clampSide(side);
  const b = Math.max(SIDES.least, clampSide(side * RELIEF));
  const mask: Mask = recipe.kind === "solid" ? "tint" : "opacity";
  const paint = { colour: open(l.colour), tint: file(l.tintMask), correct: l.correct, mask: l.mask };
  const relief = { normal: open(l.normal), occlusion: file(l.occlusion), rough: l.rough, bump: l.bump, levels: l.levels };
  const matter = { height: isMixed ? file(l.height) : undefined, metal: file(l.metal), glow: file(l.emissive) };
  const isGlowing = recipe.glow.some((c) => c > 0) && recipe.kind !== "water";
  const [colour, bumps, third] = await Promise.all([
    keep(JSON.stringify(["colour", paint, a, mask]), () => colourPicture(paint, a, mask)),
    keep(JSON.stringify(["relief", relief, b]), () => reliefPicture(relief, b)),
    matter.height || matter.glow || isGlowing || (matter.metal && (await hasAny(matter.metal))) ? keep(JSON.stringify(["matter", matter, b]), () => matterPicture(matter, b)) : undefined,
  ]);
  return {
    colour,
    relief: bumps,
    matter: third,
    uv: unlessSame(l.uv),
    planar: l.planar,
    ...(isMixed ? { zero: l.zero, scale: l.scale, soft: l.soft, border: l.border } : {}),
    isTinted: l.isTinted ? undefined : false,
    paint: l.paint || undefined,
  };
}

/** Pictures the game puts where a material has none: nothing in them */
const isDefault = (file: string) => /(^|\/)default(_[a-z]+)*_(tga|psd|png)_[0-9a-f]+\.vtex_c$/.test(file) || /materials\/default\//.test(file);

/** A material names its textures by their last part; the whole path is in the list of what it needs */
async function fullNames(materials: string[], files: GameFiles): Promise<Map<string, Map<string, string>>> {
  const references = await files.references(materials.map((m) => `${m}_c`));
  return new Map(materials.map((m) => [m, new Map((references.get(`${m}_c`) ?? []).map((file) => [file.slice(file.lastIndexOf("/") + 1).replace(/_c$/, ""), file]))]));
}

/** Pixels a side: the surface's size for one repeat of the picture, times how sharp it should be */
export function sideFor({ vertices, indices }: Pick<ISurface, "vertices" | "indices">, uv: number[], planar?: number[]): number {
  if (planar) return (64 / Math.max(0.01, Math.abs(planar[0]))) * PIXELS;
  let area = 0;
  let laid = 0;
  const S = VERTEX.size;
  const step = Math.max(3, Math.floor(indices.length / 60000) * 3);
  for (let i = 0; i + 2 < indices.length; i += step) {
    const [a, b, c] = [indices[i] * S, indices[i + 1] * S, indices[i + 2] * S];
    const e = [0, 1, 2].map((k) => vertices[b + k] - vertices[a + k]);
    const h = [0, 1, 2].map((k) => vertices[c + k] - vertices[a + k]);
    area += Math.hypot(e[1] * h[2] - e[2] * h[1], e[2] * h[0] - e[0] * h[2], e[0] * h[1] - e[1] * h[0]);
    const [u, v] = [VERTEX.uv, VERTEX.uv + 1];
    laid += Math.abs((vertices[b + u] - vertices[a + u]) * (vertices[c + v] - vertices[a + v]) - (vertices[c + u] - vertices[a + u]) * (vertices[b + v] - vertices[a + v]));
  }
  laid *= Math.abs(uv[0] * uv[4] - uv[1] * uv[3]) || 1;
  return laid > 0 ? Math.sqrt(area / laid) * PIXELS : 256;
}

/** The nearest power of two within the limits */
export const clampSide = (side: number) => Math.min(SIDES.most, Math.max(SIDES.least, 2 ** Math.round(Math.log2(Math.max(1, side)))));

/**
 * A picture's four channels, one after another, made smaller each by itself: resized together, an alpha of 0 would
 * blacken the colours under it.
 */
async function channels(file: string, width: number, height: number): Promise<Buffer[]> {
  const { data, info } = await opened(file).ensureAlpha().toColourspace("srgb").raw().toBuffer({ resolveWithObject: true });
  const pixels = info.width * info.height;
  const colours = Buffer.allocUnsafe(pixels * 3);
  const alpha = Buffer.allocUnsafe(pixels);
  for (let i = 0; i < pixels; i++) {
    colours[i * 3] = data[i * 4];
    colours[i * 3 + 1] = data[i * 4 + 1];
    colours[i * 3 + 2] = data[i * 4 + 2];
    alpha[i] = data[i * 4 + 3];
  }
  const small = async (raw: Buffer, count: 1 | 3) =>
    info.width === width && info.height === height
      ? raw
      : (await sharp(raw, { raw: { width: info.width, height: info.height, channels: count } }).resize(width, height, { fit: "fill", kernel: "lanczos3" }).raw().toBuffer({ resolveWithObject: true })).data;
  const [c, a] = await Promise.all([small(colours, 3), small(alpha, 1)]);
  const count = width * height;
  const each = [0, 1, 2].map((k) => {
    const one = Buffer.allocUnsafe(count);
    for (let i = 0; i < count; i++) one[i] = c[i * 3 + k];
    return one;
  });
  // A channel resized alone can come back as three alike
  const step = a.length / count;
  if (step === 1) return [...each, a];
  const one = Buffer.allocUnsafe(count);
  for (let i = 0; i < count; i++) one[i] = a[i * step];
  return [...each, one];
}

/** No larger than the picture is, and of its shape */
async function sizeOf(file: string, side: number): Promise<[number, number]> {
  const { width = side, height = side } = await opened(file).metadata();
  const share = Math.min(1, side / Math.max(width, height));
  return [Math.max(4, Math.round(width * share)), Math.max(4, Math.round(height * share))];
}

interface IOpened {
  file: string;
  channel: number;
}
const one = (from: IOpened | undefined, width: number, height: number) => (from ? channels(from.file, width, height).then((all) => all[from.channel]) : Promise.resolve(undefined));

const anyOf = new Map<string, Promise<boolean>>();
/** Whether a channel has anything in it: most have no metal */
function hasAny({ file, channel }: IOpened): Promise<boolean> {
  const key = `${file} ${channel}`;
  let known = anyOf.get(key);
  if (!known) anyOf.set(key, (known = channels(file, 64, 64).then((all) => all[channel].some((v) => v > 12))));
  return known;
}

const contrasted = (v: number, [contrast, brightness]: number[]) => Math.min(1, Math.max(0, ((v - 0.5) * contrast + 0.5) * brightness));
const LIGHTS = Float32Array.from({ length: 256 }, (_, i) => toLight(i / 255));
const toNumber = (light: number) => (light <= 0 ? 0 : light >= 1 ? 255 : Math.round((light <= 0.0031308 ? light * 12.92 : 1.055 * light ** (1 / 2.4) - 0.055) * 255));

/** Corrects a layer's colours as the game does: contrast round the picture's mean, saturation, brightness, then the tint */
async function colourPicture({ colour: file, tint, correct, mask }: { colour?: string; tint?: IOpened; correct: ILayer["correct"]; mask: [number, number] }, side: number, alpha: Mask): Promise<IPicture> {
  const [width, height] = file ? await sizeOf(file, side) : tint ? await sizeOf(tint.file, Math.min(side, 256)) : [4, 4];
  const [colour, taken] = await Promise.all([file ? channels(file, width, height) : null, one(tint, width, height)]);
  const count = width * height;
  const out = Buffer.alloc(count * 4);
  const isPlain = correct.brightness === 1 && correct.contrast === 1 && correct.saturation === 1 && correct.tint.every((t) => t === 1);
  const mean = [0, 1, 2].map((k) => (colour ? colour[k].reduce((sum, v) => sum + LIGHTS[v], 0) / count : 0.5));
  const c = [0, 0, 0];
  const fixed = [0, 0, 0];
  for (let i = 0; i < count; i++) {
    const share = taken ? contrasted(taken[i] / 255, mask) : 1;
    if (isPlain) for (let k = 0; k < 3; k++) out[i * 4 + k] = colour ? colour[k][i] : 255;
    else {
      for (let k = 0; k < 3; k++) c[k] = colour ? LIGHTS[colour[k][i]] : 1;
      for (let k = 0; k < 3; k++) fixed[k] = (c[k] - mean[k]) * correct.contrast + mean[k];
      const grey = 0.2125 * fixed[0] + 0.7154 * fixed[1] + 0.0721 * fixed[2];
      for (let k = 0; k < 3; k++) {
        fixed[k] = Math.max(0, (grey + (fixed[k] - grey) * correct.saturation) * correct.brightness);
        const tinted = fixed[k] * correct.tint[k];
        const other = correct.elsewhere === "none" ? tinted : correct.elsewhere === "corrected" ? fixed[k] : c[k];
        out[i * 4 + k] = toNumber(other + (tinted - other) * share);
      }
    }
    out[i * 4 + 3] = alpha === "opacity" ? (colour ? colour[3][i] : 255) : Math.round(share * 255);
  }
  return webp(out, width, height, 90);
}

async function reliefPicture({ normal: file, occlusion, rough, bump, levels }: { normal?: string; occlusion?: IOpened; rough: [number, number]; bump: number; levels: number[] }, side: number): Promise<IPicture> {
  const from = file ?? occlusion?.file;
  const [width, height] = from ? await sizeOf(from, side) : [4, 4];
  const [normal, shade] = await Promise.all([file ? channels(file, width, height) : null, one(occlusion, width, height)]);
  const out = Buffer.alloc(width * height * 4);
  const power = -1.4427 * Math.log(Math.max(1e-4, 1 - levels[1]));
  for (let i = 0; i < width * height; i++) {
    let x = normal ? (normal[0][i] / 127.5 - 1) * bump : 0;
    let y = normal ? (normal[1][i] / 127.5 - 1) * bump : 0;
    if (bump !== 1 && normal) {
      // As steep as the contrast makes it: the part that points up changes less
      const z = Math.max(0.05, 1 - bump + bump * Math.sqrt(Math.max(0, 1 - (x * x + y * y) / (bump * bump || 1))));
      const length = Math.hypot(x, y, z);
      x /= length;
      y /= length;
    }
    out[i * 4] = Math.round((x + 1) * 127.5);
    out[i * 4 + 1] = Math.round((y + 1) * 127.5);
    // No roughness in the picture: dull
    out[i * 4 + 2] = Math.round(contrasted(normal ? normal[3][i] / 255 : 0.82, rough) * 255);
    const open = shade ? shade[i] / 255 : 1;
    out[i * 4 + 3] = Math.round(Math.min(1, Math.max(0, -levels[0] + (2 - levels[2] + levels[0]) * open ** power)) * 255);
  }
  return webp(out, width, height, 92);
}

async function matterPicture(at: { height?: IOpened; metal?: IOpened; glow?: IOpened }, side: number): Promise<IPicture> {
  const from = at.height ?? at.metal ?? at.glow;
  const [width, height] = from ? await sizeOf(from.file, side) : [4, 4];
  const [high, metal, glow] = await Promise.all([at.height, at.metal, at.glow].map((f) => one(f, width, height)));
  const out = Buffer.alloc(width * height * 4, 255);
  for (let i = 0; i < width * height; i++) {
    out[i * 4] = high ? high[i] : 128;
    out[i * 4 + 1] = metal ? metal[i] : 0;
    out[i * 4 + 2] = glow ? glow[i] : 255;
  }
  return webp(out, width, height, 92);
}

async function plainPicture(file: string, side: number): Promise<IPicture> {
  const [width, height] = await sizeOf(file, side);
  const data = await sharp(file).removeAlpha().resize(width, height, { fit: "fill" }).webp({ quality: 88 }).toBuffer();
  return { width, height, data };
}

/** `exact`: the colours under an alpha of 0 are kept, since that alpha is not always how much is seen */
async function webp(raw: Buffer, width: number, height: number, quality: number): Promise<IPicture> {
  let isOpaque = true;
  for (let i = 3; i < raw.length && isOpaque; i += 4) isOpaque = raw[i] === 255;
  const picture = sharp(raw, { raw: { width, height, channels: 4 } });
  const data = await (isOpaque ? picture.removeAlpha() : picture).webp({ quality, alphaQuality: 92, smartSubsample: true, effort: 4, exact: true }).toBuffer();
  return { width, height, data };
}
