// What the browser needs to know of a material, out of what the game says of it: which pictures, how they are
// laid, and how it is drawn. The game's shaders have hundreds of switches; these are the ones that show. How each
// number counts follows the shaders of ValveResourceFormat (MIT), which follow the game's.

import type { IVmat } from "./gltf.ts";

/** How a material is drawn: solid; with holes; laid over another surface; seen through; as water */
export type Kind = "solid" | "cutout" | "overlay" | "glass" | "water";

/** One channel of a picture: 0 red to 3 alpha */
export interface IFrom {
  picture: string;
  channel: 0 | 1 | 2 | 3;
}

/** One of the up to three layers of a material: its pictures, and what is done to them once, when the map is made */
export interface ILayer {
  colour?: string;
  /** Relief in red and green, roughness in alpha */
  normal?: string;
  tintMask?: IFrom;
  occlusion?: IFrom;
  height?: IFrom;
  metal?: IFrom;
  emissive?: IFrom;
  correct: IColours;
  /** Contrast, then brightness */
  mask: [number, number];
  rough: [number, number];
  bump: number;
  /** The occlusion's black, middle and white */
  levels: number[];
  /** The picture's place on the surface: u' = a u + b v + c, v' = d u + e v + f; or how often it repeats on the world itself */
  uv: number[];
  planar?: number[];
  /** The height that counts as none, how much it counts, and how soft the seam with the layer below is */
  zero: number;
  scale: number;
  soft: number;
  /** Whether it takes its object's tint, and the paint of the vertices: 0 where the tint is taken, 1 everywhere, 2 not at all */
  isTinted: boolean;
  paint: number;
  border?: IBorder;
}

/** The edge along the seam with the layer below */
export interface IBorder {
  spread: number;
  softness: number;
  offset: number;
  tint: number[];
  /** How much of it on the layer below, and on this one */
  amount: number[];
  /** 0 multiplies, 1 replaces, 2 multiplies by twice, 3 colours */
  mode: number;
  masked: boolean;
}

export interface IColours {
  /** Of light, not of a picture's numbers */
  tint: number[];
  brightness: number;
  contrast: number;
  saturation: number;
  /** Where the tint is not taken: the colours as they are, or corrected without the tint; or no such place */
  elsewhere: "plain" | "corrected" | "none";
}

export interface IRecipe {
  kind: Kind;
  layers: ILayer[];
  /** How the layers above the first show: by which is higher, or by a picture against the paint, or by the paint alone */
  blend: "heights" | "mask" | "paint";
  /** A large picture laid over the whole surface by its second coordinates: lighter and darker by so much, on which layer, and masked by which layer's tint mask */
  shared?: { picture: string; bright: number; dark: number; layer: number; mask: number; uv: number[] };
  twoSided: boolean;
  /** Leaves: light comes through */
  leafy: boolean;
  /** Under this opacity there is a hole */
  cutoff: number;
  opacity: number;
  /** How much of the object's own tint it takes, and how: as a colour that keeps the brightness, or as a factor */
  tintAmount: number;
  tintKeeps: boolean;
  metal: number;
  /** Light of its own, and its colour */
  glow: number[];
  /** Above others laid on the same surface */
  order: number;
  /** An overlay that lightens and darkens what is under it, or that has a hard edge */
  over?: "twice" | "hard" | "whole";
  /** What the vertices' colours are: paint, how a plant's light goes, or nothing */
  vertices: "paint" | "plant" | "none";
  /** A colour of the whole material, over the paint of its vertices */
  own: number[];
  plant?: { occlusion: number; occlusionPower: number; gradient: number; gradientPower: number };
}

const PLAIN: IColours = { tint: [1, 1, 1], brightness: 1, contrast: 1, saturation: 1, elsewhere: "none" };
const LAYER = { mask: [1, 1] as [number, number], rough: [1, 1] as [number, number], bump: 1, levels: [0, 0.5, 1], zero: 0.5, scale: 1, soft: 0.01, isTinted: true, paint: 1 };

/** A picture's or a parameter's number as light */
export const toLight = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);

export function recipeOf(vmat: IVmat, alphaMode?: string): IRecipe | null {
  const { ShaderName: shader } = vmat;
  const whole = (name: string, other: number) => vmat.IntParams?.[name] ?? other;
  const flag = (name: string) => whole(name, 0) !== 0;
  const number = (name: string, other: number) => vmat.FloatParams?.[name] ?? other;
  const list = (name: string, other: number[]) => vmat.VectorParams?.[name] ?? other;
  const colour = (name: string) => list(name, [1, 1, 1]).slice(0, 3).map(toLight);
  // The colours that correct a picture are amounts of light already; the others are as a screen has them
  const light = (name: string) => list(name, [1, 1, 1]).slice(0, 3);
  const picture = (...names: string[]) => names.map((n) => vmat.TextureParams?.[n]).find((p) => p !== undefined);
  const from = (channel: IFrom["channel"], ...names: string[]): IFrom | undefined => {
    const found = picture(...names);
    return found ? { picture: found, channel } : undefined;
  };
  const laid = (suffix: string, prefix = "g_vTexCoord", turn = "g_flTexCoordRotation") =>
    placeOf(list(`${prefix}Scale${suffix}`, [1, 1]), list(`${prefix}Offset${suffix}`, [0, 0]), list(`${prefix}Center${suffix}`, [0.5, 0.5]), number(`${turn}${suffix}`, 0));

  if (/water/i.test(shader)) {
    return { ...drawn("water"), layers: [{ ...LAYER, correct: PLAIN, uv: laid("") }], glow: colour("g_vWaterFogColor").map((c) => c * (vmat.VectorParams?.g_vWaterFogColor ? 1 : 0)) };
  }
  if (/glass/i.test(shader)) {
    const tint = vmat.VectorParams?.g_vColorTint ? colour("g_vColorTint") : [1, 1, 1];
    return { ...drawn("glass"), layers: [{ ...LAYER, colour: picture("g_tGlassDust"), normal: picture("g_tNormal"), correct: { ...PLAIN, tint }, uv: laid("") }] };
  }

  // Overlays: 1 seen through by its alpha, 2 with a hard edge, 3 lightening and darkening, 0 whole; the others are paint
  const isStatic = /overlay/i.test(shader);
  const mode = isStatic ? whole("F_BLEND_MODE", 0) : 1;
  const isBlend = isStatic || alphaMode === "BLEND" || flag("F_TRANSLUCENT") || flag("F_OVERLAY");
  const isCutout = !isBlend && (alphaMode === "MASK" || flag("F_ALPHA_TEST"));
  const kind: Kind = isBlend ? "overlay" : isCutout ? "cutout" : "solid";
  const isPlant = /foliage/i.test(shader);
  const base = {
    ...drawn(kind),
    twoSided: flag("F_RENDER_BACKFACES") || isPlant,
    leafy: isPlant && isCutout,
    cutoff: number("g_flAlphaTestReference", number("g_flAlphaTestReference1", 0.5)),
    opacity: number("g_flOpacityScale", 1),
    tintAmount: flag("F_NOTINT") ? 0 : number("g_flModelTintAmount", 1),
    metal: number("g_flMetalness", 0),
    order: whole("g_nOverlayRenderOrder", 0),
    ...(mode === 3 ? { over: "twice" as const } : mode === 2 ? { over: "hard" as const } : mode === 0 ? { over: "whole" as const } : {}),
    ...(isPlant ? { vertices: "plant" as const, plant: { occlusion: number("g_flVertexAmbientOcclusionAmount", 0), occlusionPower: number("g_flVertexAmbientOcclusionPower", 1), gradient: number("g_flHeightGradientAmount", 0), gradientPower: number("g_flHeightGradientPower", 1) } } : {}),
  };

  if (/environment/i.test(shader)) {
    const layer = (n: 1 | 2 | 3): ILayer => {
      const spread = number(`g_flBorderSpread${n}`, 0.1);
      const amount = list(`g_vBorderLayerAmount${n}`, [1, 0]).slice(0, 2);
      const hasBorder = n > 1 && flag(`F_BLEND_EFFECTS_${n}`) && spread > 0 && amount.some((a) => a > 0);
      return {
        colour: picture(`g_tColor${n}`),
        normal: picture(`g_tNormal${n}`),
        // Where there are holes the colour's alpha is the opacity, and the occlusion is beside the height
        occlusion: isCutout ? from(2, `g_tHeight${n}`) : from(3, `g_tColor${n}`),
        height: from(0, `g_tHeight${n}`),
        tintMask: from(1, `g_tHeight${n}`),
        metal: whole(`g_bMetalness${n}`, 1) !== 0 ? from(3, `g_tHeight${n}`) : undefined,
        correct: {
          tint: light(`g_vTextureColorTint${n}`),
          brightness: number(`g_fTextureColorBrightness${n}`, 1),
          contrast: number(`g_fTextureColorContrast${n}`, 1),
          saturation: number(`g_fTextureColorSaturation${n}`, 1),
          elsewhere: whole(`g_nColorCorrectionMode${n}`, 0) === 1 ? "corrected" : "plain",
        },
        mask: [number(`g_fTintMaskContrast${n}`, 1), number(`g_fTintMaskBrightness${n}`, 1)],
        rough: [number(`g_fTextureRoughnessContrast${n}`, 1), number(`g_fTextureRoughnessBrightness${n}`, 1)],
        bump: number(`g_fTextureNormalContrast${n}`, 1),
        levels: list(`g_vAmbientOcclusionLevels${n}`, [0, 0.5, 1]).slice(0, 3),
        uv: laid(`${n}`),
        ...(whole(`g_nUVSet${n}`, 1) === 0 ? { planar: list(`g_vTexCoordScale${n}`, [1, 1]).slice(0, 2) } : {}),
        zero: number(`g_flHeightMapZeroPoint${n}`, 0.5),
        scale: number(`g_flHeightMapScale${n}`, 1),
        soft: number(`g_flBlendSoftness${n}`, 0.01),
        isTinted: whole(`g_bModelTint${n}`, 1) !== 0,
        paint: whole(`g_nVertexColorMode${n}`, 0),
        ...(hasBorder
          ? { border: { spread, amount, softness: number(`g_flBorderSoftness${n}`, 0.1), offset: number(`g_flBorderOffset${n}`, 0), tint: colour(`g_vBorderTint${n}`), mode: whole(`F_BORDER_BLEND_MODE_${n}`, 0), masked: flag(`g_bBorderTintMask${n}`) } }
          : {}),
      };
    };
    const isMixed = /blend/i.test(shader);
    const shared = flag("F_SHARED_COLOR_OVERLAY") ? picture("g_tSharedColorOverlay") : undefined;
    return {
      ...base,
      metal: 0,
      tintKeeps: true,
      own: colour("g_vColorTint"),
      layers: [layer(1), ...(isMixed && picture("g_tColor2") ? [layer(2)] : []), ...(isMixed && flag("F_ENABLE_LAYER_3") && picture("g_tColor3") ? [layer(3)] : [])],
      ...(shared
        ? { shared: { picture: shared, bright: number("g_flOverlayBrightnessContrast", 1), dark: number("g_flOverlayDarknessContrast", 1), layer: whole("g_nColorOverlayMode", 0), mask: whole("g_nColorOverlayTintMask", 0), uv: laid("", "g_vOverlayTexCoord", "g_flOverlayTexCoordRotation") } }
        : {}),
    };
  }

  const glow = flag("F_SELF_ILLUM") ? list("g_vSelfIllumTint", [1, 1, 1]).slice(0, 3).map((c) => toLight(c) * number("g_flSelfIllumScale", 1) * 2 ** number("g_flSelfIllumBrightness", 0)) : [0, 0, 0];
  const own = colour("g_vColorTint");
  // A material that stands for one of the environment's kind has its pictures' names
  const isReference = flag("F_MATERIAL_REFERENCE") && picture("g_tColor1") !== undefined;
  const metalFrom = picture("g_tMetalness") ? from(1, "g_tMetalness") : flag("F_METALNESS_TEXTURE") && /complex/i.test(shader) && kind === "solid" ? from(3, "g_tColor") : undefined;
  const first: ILayer = {
    ...LAYER,
    colour: picture("g_tColor", "g_tColor1", "g_tColorA"),
    normal: picture("g_tNormal", "g_tLayer1NormalRoughness", "g_tNormal1", "g_tNormalA"),
    tintMask: isReference ? from(1, "g_tHeight1") : flag("F_TINT_MASK") ? from(0, "g_tTintMask") : undefined,
    occlusion: isReference ? undefined : from(0, "g_tAmbientOcclusion", "g_tLayer1AmbientOcclusion"),
    emissive: glow.some((c) => c > 0) ? from(0, "g_tSelfIllumMask") : undefined,
    metal: metalFrom,
    correct: {
      tint: product(product(own, colour("g_vLayer1Tint")), light("g_vTextureColorCorrectionTint")),
      brightness: number("g_fTextureColorBrightness", 1),
      contrast: number("g_fTextureColorContrast", 1),
      saturation: number("g_fTextureColorSaturation", 1),
      elsewhere: "none",
    },
    rough: [number("g_fTextureRoughnessContrast", 1), number("g_fTextureRoughnessBrightness", 1)],
    bump: number("g_fTextureNormalContrast", 1),
    uv: laid(""),
    paint: isReference ? 0 : 1,
  };
  if (!first.colour) return null;
  const layers = [first];
  const fancy = whole("F_FANCY_BLENDING", 0);
  if (flag("F_LAYERS") && picture("g_tLayer2Color")) {
    layers.push({
      ...LAYER,
      colour: picture("g_tLayer2Color"),
      normal: picture("g_tLayer2NormalRoughness"),
      occlusion: from(0, "g_tLayer2AmbientOcclusion"),
      height: fancy > 0 ? from(fancy === 3 ? 3 : 1, "g_tBlendModulation") : undefined,
      correct: { ...PLAIN, tint: product(own, colour("g_vLayer2Tint")) },
      uv: laid(""),
      soft: number("g_flBlendSoftness", 0.5),
    });
  }
  return { ...base, layers, blend: layers[1]?.height ? "mask" : "paint", glow };
}

function drawn(kind: Kind): Omit<IRecipe, "layers"> {
  return { kind, blend: "heights", twoSided: kind === "glass" || kind === "water", leafy: false, cutoff: 0.5, opacity: 1, tintAmount: 1, tintKeeps: false, metal: 0, glow: [0, 0, 0], order: 0, vertices: "paint", own: [1, 1, 1] };
}

const product = (a: number[], b: number[]) => a.map((x, i) => x * (b[i] ?? 1));

/** Scale, then turned round a centre, then moved; degrees */
export function placeOf(scale: number[] = [1, 1], offset: number[] = [0, 0], centre: number[] = [0.5, 0.5], turn = 0): number[] {
  const a = (turn * Math.PI) / 180;
  const [c, s] = [Math.cos(a), Math.sin(a)];
  const [sx, sy] = scale;
  const [cx, cy] = centre;
  const m = [c * sx, -s * sy, cx + offset[0] + s * cy - c * cx, s * sx, c * sy, cy + offset[1] - (s * cx + c * cy)];
  // No minus nothing
  return m.map((v) => Math.round(v * 1e6) / 1e6 + 0);
}
