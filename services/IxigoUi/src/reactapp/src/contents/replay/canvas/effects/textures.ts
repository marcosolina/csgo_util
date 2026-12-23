import { forgetWhenLost } from "../lostCanvases";
import { IDrift, TILE_SIZE } from "./effectLook";
import { noiseTile } from "./noise";

/**
 * The ready-made seamless textures the fires are composed with (IX-074), each a tile of
 * TILE_SIZE pixels made once from a noise tile, and moved over a picture with the replay's time.
 */
export type TextureName = "tongues" | "lick" | "hot" | "haze" | "grain";

const smooth = (from: number, to: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

interface IRecipe {
  /** The noise: lattice cells across the tile, octaves and seed */
  cells: number;
  octaves: number;
  seed: number;
  /** A noise value's colour and opacity (from 0 to 1) */
  rgb: [number, number, number];
  alpha: (v: number) => number;
}

const WHITE: [number, number, number] = [255, 255, 255];
const RECIPES: Record<TextureName, IRecipe> = {
  // The flame tongues: sharp, mostly gaps; a softer texture across them; their hot spots
  tongues: { cells: 6, octaves: 4, seed: 31, rgb: WHITE, alpha: (v) => smooth(0.32, 0.68, v) },
  lick: { cells: 3, octaves: 3, seed: 47, rgb: WHITE, alpha: (v) => 0.45 + 0.55 * v },
  hot: { cells: 6, octaves: 4, seed: 31, rgb: [255, 246, 200], alpha: (v) => smooth(0.6, 0.95, v) },
  // The thin smoke over a fire, and the scorch's grain
  haze: { cells: 4, octaves: 3, seed: 59, rgb: WHITE, alpha: (v) => smooth(0.25, 0.85, v) },
  grain: { cells: 16, octaves: 2, seed: 71, rgb: WHITE, alpha: (v) => 0.5 + 0.5 * v },
};

const tiles = new Map<TextureName, HTMLCanvasElement | null>();
let patterns = new WeakMap<CanvasRenderingContext2D, Map<TextureName, CanvasPattern | null>>();
forgetWhenLost(() => {
  tiles.clear();
  patterns = new WeakMap();
});

/** The texture's tile, made on the first call; null where the browser gives no canvas */
function tileOf(name: TextureName): HTMLCanvasElement | null {
  if (tiles.has(name)) return tiles.get(name) ?? null;
  const recipe = RECIPES[name];
  const canvas = document.createElement("canvas");
  canvas.width = TILE_SIZE;
  canvas.height = TILE_SIZE;
  const ctx = canvas.getContext("2d");
  let tile: HTMLCanvasElement | null = null;
  if (ctx) {
    const values = noiseTile(TILE_SIZE, recipe.cells, recipe.octaves, recipe.seed);
    const image = ctx.createImageData(TILE_SIZE, TILE_SIZE);
    const [r, g, b] = recipe.rgb;
    for (let i = 0; i < values.length; i++) {
      const a = recipe.alpha(values[i]);
      image.data[i * 4] = r;
      image.data[i * 4 + 1] = g;
      image.data[i * 4 + 2] = b;
      image.data[i * 4 + 3] = Math.round(255 * a);
    }
    ctx.putImageData(image, 0, 0);
    tile = canvas;
  }
  tiles.set(name, tile);
  return tile;
}

function patternOf(ctx: CanvasRenderingContext2D, name: TextureName): CanvasPattern | null {
  let mine = patterns.get(ctx);
  if (!mine) {
    mine = new Map();
    patterns.set(ctx, mine);
  }
  if (mine.has(name)) return mine.get(name) ?? null;
  const tile = tileOf(name);
  const pattern = tile ? ctx.createPattern(tile, "repeat") : null;
  mine.set(name, pattern);
  return pattern;
}

/** Makes every tile now, so that the first smoke or fire does not pay for them in a frame (the page calls it while idle) */
export function warmTextures() {
  (Object.keys(RECIPES) as TextureName[]).forEach((name) => tileOf(name));
}

const wrap = (v: number) => ((v % TILE_SIZE) + TILE_SIZE) % TILE_SIZE;

/**
 * Fills the rectangle (0, 0, w, h) with the texture moved by `drift` times `seconds`, plus `shiftX` and
 * `shiftY` pixels, with the context's composite operation and opacity. Nothing where it has no texture.
 */
export function fillTexture(ctx: CanvasRenderingContext2D, name: TextureName, drift: IDrift, seconds: number, w: number, h: number, shiftX = 0, shiftY = 0) {
  const pattern = patternOf(ctx, name);
  if (!pattern) return;
  const ox = wrap(drift.x * seconds + shiftX);
  const oy = wrap(drift.y * seconds + shiftY);
  ctx.save();
  ctx.translate(ox, oy);
  ctx.fillStyle = pattern;
  ctx.fillRect(-ox, -oy, w, h);
  ctx.restore();
}
