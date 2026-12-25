/**
 * A map's real walls, textures and light as parsers/MapBuilderCS2 writes them (its FORMAT.md): change the two together.
 */
export const REAL_MAP_FORMAT = 2;

export type RealMaterialKind = "solid" | "cutout" | "overlay" | "water" | "glass";

export interface IRealBorder {
  spread: number;
  softness: number;
  offset: number;
  tint: number[];
  /** How much of it on the layer below, and on this one */
  amount: number[];
  /** 0 multiplies, 1 replaces, 2 multiplies by twice, 3 colours */
  mode: number;
  /** Only where the tint is taken */
  masked: boolean;
}

export interface IRealLayer {
  /** Its pictures, by their place in the list: colour, with where the tint is taken or how much is seen */
  colour: number;
  /** The relief's two slopes, the roughness, the occlusion */
  relief: number;
  /** Height, metal, light of its own */
  matter?: number;
  /** How the pictures lie: u' = a u + b v + c, v' = d u + e v + f; as they are without */
  uv?: number[];
  /** Laid on the world itself instead, so often every 64 game units */
  planar?: number[];
  zero?: number;
  scale?: number;
  soft?: number;
  isTinted?: boolean;
  /** The vertices' paint: 0 where the tint is taken, 1 everywhere, 2 not at all */
  paint?: number;
  border?: IRealBorder;
}

export interface IRealMaterial {
  kind: RealMaterialKind;
  /** Its triangles: the first of the list's numbers, and how many */
  first: number;
  count: number;
  /** How many numbers after those there are of its triangles as they are seen from afar, fewer; none for a small material */
  far?: number;
  /** The same by the square of the map they are in: how many numbers, the box they are in (least and most of x, y and z), and how many from afar */
  squares: number[][];
  /** One to three, the lowest first */
  layers: IRealLayer[];
  /** How the upper ones show: by the heights unless said */
  blend?: "mask" | "paint";
  /** A large picture over the whole surface: how much it lightens and darkens, on which layer (0 all), masked by which one's tint mask (0 each its own, 4 none) */
  shared?: { picture: number; bright: number; dark: number; layer: number; mask: number; uv?: number[] };
  twoSided?: boolean;
  leafy?: boolean;
  cutoff?: number;
  opacity?: number;
  tintAmount?: number;
  tintKeeps?: boolean;
  metal?: number;
  glow?: number[];
  over?: "twice" | "hard" | "whole";
  order?: number;
  name: string;
}

export interface IRealPicture {
  width: number;
  height: number;
  at: number;
  size: number;
}

export interface IRealMapHead {
  format: number;
  map: string;
  workshop?: string;
  stamp: string;
  sun: { direction: number[]; colour: number[] };
  sky: number[];
  /** How light the map is, the sun included: the mean over its surfaces, and what one in twenty is over */
  brightness: { mean: number; high: number };
  /** The pictures of the light, and what their numbers stand for: 2 to the (low + share of range), less 2 to the low */
  light?: { light: number; from: number; sun: number | null; low: number; range: number };
  /** The sky all round, from the top down, in the light's numbers */
  skyPicture?: number;
  box: { min: number[]; max: number[] };
  step: number;
  uvStep: number;
  vertices: number;
  indices: number;
  /** `packed`: how many bytes of the shape's file it takes, one column after another */
  columns: { name: string; bytes: number; packed: number }[];
  /** The pieces of the list of the triangles' corners, after the columns */
  list: { count: number; packed: number }[];
  materials: IRealMaterial[];
  pictures: IRealPicture[];
}

/** The numbers of the vertices as the graphics card takes them */
export interface IRealNumbers {
  /** x, y, z and the height of the cut, in steps from the box's least corner */
  places: Uint16Array;
  /** The normal, and one number unused: the graphics card likes fours */
  normals: Int8Array;
  uv: Float32Array;
  light: Uint16Array;
  /** The light of what is on no light picture; and one unused */
  objects: Uint8Array;
  tints: Uint8Array;
  /** What the colour is multiplied by (0 to 2, as a square), and how much of an overlay is seen */
  paints: Uint8Array;
  /** How much of the second layer, of the third, of water, and how soft their seams are */
  blends: Uint8Array;
  uvShared: Float32Array;
}

/** The shape while it is unpacked: each array as soon as it is there */
export type IRealShape = { [K in keyof IRealNumbers]: Promise<IRealNumbers[K]> } & {
  /** The triangles' corners, in the pieces they are packed in */
  indices: Promise<Uint32Array>[];
};

export interface IRealMap {
  head: IRealMapHead;
  shape: IRealShape;
  /** A picture's file by its number, as soon as it has come */
  picture: (index: number) => Promise<Uint8Array>;
  /** Nobody waits for the rest of it any more */
  stop: () => void;
}
