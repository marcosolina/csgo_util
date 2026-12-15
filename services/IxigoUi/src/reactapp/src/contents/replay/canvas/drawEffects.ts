import { IReplayGrenade } from "../../../services/dem-manager/replayInterfaces";
import { FIRE_TIMING, FLOOR_CELL, HE_HOLE, SMOKE_TIMING } from "../floor/floorConstants";
import { cellsWithin, growthShare } from "../floor/spread";
import { IEffect, IGrenadeMoment } from "../playback/grenadeMoment";
import { FloorShapes, IShape } from "./floorShapes";
import { IProjection } from "./projection";

/** Game units per pixel of the small picture each shape is painted into: one pixel per floor cell */
const LAYER_UNITS = FLOOR_CELL;
/** Empty pixels around a shape in its picture, so that the smoothing fades its edge out */
const LAYER_PAD = 2;
/** While a shape grows or fades its picture is painted again in at most this many steps */
const PAINT_STEPS = 48;
/** How opaque a smoke and a fire are at their fullest */
const SMOKE_ALPHA = 0.92;
const FIRE_ALPHA = 0.8;

/** How far a smoke or fire has grown (0 to 1, a share of its walking reach) and how opaque it is (0 to 1) at its age */
export function effectLook(effect: IEffect, tickRate: number, smoke: boolean): { grown: number; opacity: number } {
  const seconds = effect.elapsed / tickRate;
  const total = effect.duration / tickRate;
  const fadeIn = Math.min(1, seconds / SMOKE_TIMING.fadeInSeconds);
  if (smoke) {
    const grown = growthShare(seconds, SMOKE_TIMING.growSeconds);
    if (seconds <= SMOKE_TIMING.fullSeconds) return { grown, opacity: fadeIn };
    // Fading from 18.5 s to its end, its reach shrinking a little meanwhile
    const fade = Math.min(1, (seconds - SMOKE_TIMING.fullSeconds) / Math.max(0.01, total - SMOKE_TIMING.fullSeconds));
    return { grown: grown * (1 - SMOKE_TIMING.fadeShrink * fade), opacity: fadeIn * (1 - fade) };
  }
  const left = total - seconds;
  return { grown: growthShare(seconds, FIRE_TIMING.growSeconds), opacity: fadeIn * Math.min(1, Math.max(0, left / FIRE_TIMING.fadeSeconds)) };
}

/** How open an HE's hole in a smoke is at the tick: 1 fully open, then closing evenly to 0 */
export function holeOpening(he: IReplayGrenade, tick: number, tickRate: number): number {
  if (he.detonateTick === null) return 0;
  const seconds = (tick - he.detonateTick) / tickRate;
  if (seconds < 0 || seconds >= HE_HOLE.openSeconds + HE_HOLE.closeSeconds) return 0;
  return seconds < HE_HOLE.openSeconds ? 1 : 1 - (seconds - HE_HOLE.openSeconds) / HE_HOLE.closeSeconds;
}

/** A shape's small picture: game point (originX, originY) is its top left corner */
interface ILayer {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  originX: number;
  originY: number;
  /** How many cells are painted in it, -1 for none yet */
  painted: number;
}

/**
 * The pictures of the smokes and fires on screen, painted again only while they grow or fade, and let go
 * when they leave the screen.
 */
export class EffectLayers {
  private readonly layers = new Map<IShape, ILayer>();
  private used = new Set<IShape>();
  private scratch: ILayer | null = null;

  /** The shape's picture with its first `cells` cells painted; null where the browser gives no canvas */
  layerOf(shape: IShape, cells: number, smoke: boolean): ILayer | null {
    this.used.add(shape);
    let layer = this.layers.get(shape) ?? null;
    if (!layer) {
      layer = createLayer(shape);
      if (!layer) return null;
      this.layers.set(shape, layer);
    }
    if (layer.painted !== cells) paint(layer, shape, cells, smoke);
    return layer;
  }

  /** A picture as large as the layer, to cut holes into without touching the layer */
  scratchFor(layer: ILayer): ILayer | null {
    const { width, height } = layer.canvas;
    if (!this.scratch) {
      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d");
      if (!ctx) return null;
      this.scratch = { canvas, ctx, originX: 0, originY: 0, painted: -1 };
    }
    const scratch = this.scratch;
    if (scratch.canvas.width !== width || scratch.canvas.height !== height) {
      scratch.canvas.width = width;
      scratch.canvas.height = height;
    } else {
      scratch.ctx.clearRect(0, 0, width, height);
    }
    scratch.originX = layer.originX;
    scratch.originY = layer.originY;
    return scratch;
  }

  /** Lets go of the pictures not used since the last call */
  sweep() {
    this.layers.forEach((_, shape) => {
      if (!this.used.has(shape)) this.layers.delete(shape);
    });
    this.used = new Set();
  }
}

/**
 * Every smoke and fire of the moment, fires under smokes: spread over the floor where the map has a mesh,
 * a disc elsewhere, growing from where it burst, fading at its end, an HE opening a hole in a smoke.
 */
export const drawEffects = (ctx: CanvasRenderingContext2D, moment: IGrenadeMoment, projection: IProjection, tickRate: number, shapes: FloorShapes, layers: EffectLayers) => {
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  try {
    for (const effect of moment.fires) drawEffect(ctx, effect, false, projection, tickRate, shapes, layers);
    for (const effect of moment.smokes) drawEffect(ctx, effect, true, projection, tickRate, shapes, layers);
  } finally {
    ctx.restore();
    layers.sweep();
  }
};

function drawEffect(ctx: CanvasRenderingContext2D, effect: IEffect, smoke: boolean, projection: IProjection, tickRate: number, shapes: FloorShapes, layers: EffectLayers) {
  const { grown, opacity } = effectLook(effect, tickRate, smoke);
  if (opacity <= 0) return;
  const shape = shapes.shapeOf(effect.grenade);
  if (!shape) return;
  const { spread } = shape;
  // In steps while it grows or fades, so that its picture is not painted again on every frame
  const within = cellsWithin(spread, spread.reach * grown);
  const step = Math.max(1, Math.ceil(spread.count / PAINT_STEPS));
  const cells = within >= spread.count ? spread.count : Math.max(1, Math.round(within / step) * step);
  const layer = layers.layerOf(shape, cells, smoke);
  if (!layer) return;

  let source = layer;
  const burst = effect.grenade.detonateTick;
  if (smoke && burst !== null) {
    const tick = burst + effect.elapsed;
    const open = shapes.holesOf(effect.grenade, shape, burst + effect.duration).filter((he) => holeOpening(he, tick, tickRate) > 0);
    if (open.length > 0) source = cutHoles(layers, layer, open, tick, tickRate) ?? layer;
  }

  // A fire flickers a little, each at its own pace
  const flicker = smoke ? 1 : 0.9 + 0.1 * Math.sin(effect.elapsed * 0.35 + effect.grenade.throwTick) * Math.sin(effect.elapsed * 0.13);
  ctx.globalAlpha = (smoke ? SMOKE_ALPHA : FIRE_ALPHA) * opacity * flicker;
  const [x, y] = projection.toCanvas(source.originX, source.originY);
  const scale = projection.pixelsPerUnit * LAYER_UNITS;
  ctx.drawImage(source.canvas, x, y, source.canvas.width * scale, source.canvas.height * scale);
}

/** The layer with a soft disc taken out around each HE that is going off inside it */
function cutHoles(layers: EffectLayers, layer: ILayer, open: IReplayGrenade[], tick: number, tickRate: number): ILayer | null {
  const scratch = layers.scratchFor(layer);
  if (!scratch) return null;
  const g = scratch.ctx;
  g.globalCompositeOperation = "source-over";
  g.drawImage(layer.canvas, 0, 0);
  g.globalCompositeOperation = "destination-out";
  for (const he of open) {
    if (he.x === null || he.y === null) continue;
    const radius = (HE_HOLE.radius * holeOpening(he, tick, tickRate)) / LAYER_UNITS;
    if (radius <= 0.5) continue;
    const cx = (he.x - layer.originX) / LAYER_UNITS;
    const cy = (layer.originY - he.y) / LAYER_UNITS;
    const hole = g.createRadialGradient(cx, cy, 0, cx, cy, radius);
    hole.addColorStop(0, "rgba(0, 0, 0, 1)");
    hole.addColorStop(0.6, "rgba(0, 0, 0, 0.9)");
    hole.addColorStop(1, "rgba(0, 0, 0, 0)");
    g.fillStyle = hole;
    g.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
  }
  g.globalCompositeOperation = "source-over";
  return scratch;
}

/** A picture holding every cell of the shape with its margin, one pixel per cell, cells on pixel centres */
function createLayer(shape: IShape): ILayer | null {
  const { spread } = shape;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < spread.count; i++) {
    minX = Math.min(minX, spread.x[i]);
    maxX = Math.max(maxX, spread.x[i]);
    minY = Math.min(minY, spread.y[i]);
    maxY = Math.max(maxY, spread.y[i]);
  }
  if (!Number.isFinite(minX)) return null;
  const border = Math.ceil(spread.margin / LAYER_UNITS) + LAYER_PAD;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round((maxX - minX) / LAYER_UNITS) + 1 + 2 * border;
  canvas.height = Math.round((maxY - minY) / LAYER_UNITS) + 1 + 2 * border;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  return {
    canvas,
    ctx,
    originX: minX - LAYER_UNITS / 2 - border * LAYER_UNITS,
    originY: maxY + LAYER_UNITS / 2 + border * LAYER_UNITS,
    painted: -1,
  };
}

/**
 * Paints the first `cells` cells: first each with its margin (the mesh stops a player's radius short of
 * the walls; the drawing gives it back), then each cell's own pixel in its own colour on top.
 */
function paint(layer: ILayer, shape: IShape, cells: number, smoke: boolean) {
  const { spread } = shape;
  if (!shape.colours) shape.colours = cellColours(shape, smoke);
  const colours = shape.colours;
  const g = layer.ctx;
  g.clearRect(0, 0, layer.canvas.width, layer.canvas.height);
  const margin = Math.round(spread.margin / LAYER_UNITS);
  const count = Math.min(cells, spread.count);
  const column = (i: number) => Math.round((spread.x[i] - layer.originX) / LAYER_UNITS - 0.5);
  const row = (i: number) => Math.round((layer.originY - spread.y[i]) / LAYER_UNITS - 0.5);
  if (margin > 0) {
    const side = 1 + 2 * margin;
    for (let i = 0; i < count; i++) {
      g.fillStyle = colours[i];
      g.fillRect(column(i) - margin, row(i) - margin, side, side);
    }
  }
  for (let i = 0; i < count; i++) {
    g.fillStyle = colours[i];
    g.fillRect(column(i), row(i), 1, 1);
  }
  layer.painted = cells;
}

/** A steady value from 0 to 1 for a cell, so that the cloud's grain does not crawl from frame to frame */
function grain(x: number, y: number): number {
  let h = (Math.round(x / LAYER_UNITS) * 374761393 + Math.round(y / LAYER_UNITS) * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const FIRE_CORE = [255, 222, 110];
const FIRE_MIDDLE = [255, 140, 30];
const FIRE_EDGE = [205, 55, 15];

/** Each cell's colour: a smoke light grey with a faint grain, a fire yellow at its heart and deep orange at its edge */
function cellColours(shape: IShape, smoke: boolean): string[] {
  const { spread } = shape;
  const reach = Math.max(spread.reach, 1);
  const colours: string[] = new Array(spread.count);
  for (let i = 0; i < spread.count; i++) {
    const share = Math.min(1, spread.distance[i] / reach);
    const noise = grain(spread.x[i], spread.y[i]) - 0.5;
    if (smoke) {
      const v = Math.round(204 + 16 * (1 - share) + 20 * noise);
      colours[i] = `rgb(${v}, ${Math.min(255, v + 3)}, ${Math.min(255, v + 7)})`;
    } else {
      const inner = share < 0.5;
      const from = inner ? FIRE_CORE : FIRE_MIDDLE;
      const to = inner ? FIRE_MIDDLE : FIRE_EDGE;
      const t = inner ? share * 2 : share * 2 - 1;
      const light = 1 + 0.25 * noise;
      const channel = (k: number) => Math.max(0, Math.min(255, Math.round((from[k] + (to[k] - from[k]) * t) * light)));
      colours[i] = `rgb(${channel(0)}, ${channel(1)}, ${channel(2)})`;
    }
  }
  return colours;
}
