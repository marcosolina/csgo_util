import { IReplay } from "../../../services/dem-manager";
import { IRadar } from "../../../services/radars";
import { forgetWhenLost } from "./lostCanvases";
import { ICanvasSize, IInsets, IProjection, isInPlay, IWorldBounds, NO_INSETS, radarRect } from "./projection";

/** The page's background, under every map */
export const BACKGROUND = "#121212";
export const BACKGROUND_RGB: [number, number, number] = [18, 18, 18];

/** A radar's picture as its file gives it, or the picture of the floor chosen on a map with several */
export type RadarImage = HTMLImageElement | HTMLCanvasElement;

/** Each radar picture less its outermost ring of pixels, made once: see drawRadar */
let innerPictures = new WeakMap<RadarImage, HTMLCanvasElement>();
forgetWhenLost(() => (innerPictures = new WeakMap()));

const innerPicture = (image: RadarImage, width: number, height: number): HTMLCanvasElement | null => {
  const made = innerPictures.get(image);
  if (made) return made;
  const inner = document.createElement("canvas");
  inner.width = Math.max(width - 2, 1);
  inner.height = Math.max(height - 2, 1);
  const ctx = inner.getContext("2d");
  if (!ctx) return null;
  // At its own size: a copy of the pixels, no smoothing
  ctx.drawImage(image, 1, 1, inner.width, inner.height, 0, 0, inner.width, inner.height);
  innerPictures.set(image, inner);
  return inner;
};

/**
 * The radar picture, with the view (the area of play) as large as fits and centred; the canvas clips the rest.
 * Drawn without the picture's outermost ring of pixels: some radars have a faint frame there (Nuke's, at a
 * fifth of full opacity), which shows as a grey line across the map area once the picture is larger than the
 * canvas. The ring is cut off into a picture of its own first: drawn larger with smoothing, a source rectangle
 * that only leaves the ring out still lets the browser read it at the edges.
 */
export const drawRadar = (
  ctx: CanvasRenderingContext2D,
  image: RadarImage,
  radar: IRadar,
  canvas: ICanvasSize,
  view?: IWorldBounds | null,
  insets: IInsets = NO_INSETS,
  players: IWorldBounds | null = null
) => {
  ctx.fillStyle = BACKGROUND;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const [left, top, width, height] = radarRect(radar, canvas, view, insets, players);
  const imageWidth = (image instanceof HTMLImageElement ? image.naturalWidth : image.width) || radar.width;
  const imageHeight = (image instanceof HTMLImageElement ? image.naturalHeight : image.height) || radar.height;
  const kx = width / imageWidth;
  const ky = height / imageHeight;
  const inner = innerPicture(image, imageWidth, imageHeight);
  if (inner) ctx.drawImage(inner, left + kx, top + ky, width - 2 * kx, height - 2 * ky);
  else ctx.drawImage(image, 1, 1, imageWidth - 2, imageHeight - 2, left + kx, top + ky, width - 2 * kx, height - 2 * ky);
};

/**
 * For a map without a radar: every position a living player on CT or T stood on, drawn faintly, so the
 * places people walk light up into a floor plan.
 */
export const drawWalkedArea = (ctx: CanvasRenderingContext2D, replay: IReplay, projection: IProjection, canvas: ICanvasSize) => {
  ctx.fillStyle = BACKGROUND;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  // About a player's width (32 units), at least a pixel
  const dot = Math.max(1, 32 * projection.pixelsPerUnit);
  ctx.fillStyle = "rgba(255, 255, 255, 0.06)";
  for (const player of replay.players) {
    for (let i = 0; i < replay.frameCount; i++) {
      const x = player.x[i];
      const y = player.y[i];
      if (x === null || y === null || !isInPlay(player, i)) continue;
      const [cx, cy] = projection.toCanvas(x, y);
      ctx.fillRect(cx - dot / 2, cy - dot / 2, dot, dot);
    }
  }
};
