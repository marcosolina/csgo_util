import { IReplayGrenade } from "../../../services/dem-manager/replayInterfaces";
import { FIRE_TIMING, HE_HOLE } from "../floor/floorConstants";
import { IFloorMarks, ONE_FLOOR, opacityOf } from "../floors/FloorView";
import { IEffect, IGrenadeMoment } from "../playback/grenadeMoment";
import { FIRE_LOOK, FIRE_STEPS_PER_SECOND, PAINT_STEPS, PICTURE_PAD, PICTURE_UNITS, SCORCH_LOOK, SMOKE_LOOK, SMOKE_STEPS_PER_SECOND, TILE_SIZE } from "./effects/effectLook";
import { fireState, scorchAlpha, smokeState } from "./effects/effectTiming";
import { IBlast, IPuff, IPuffPlace, layPuffs, puffAt, thinLevelAt, thinOrder } from "./effects/smokePuffs";
import { hash01, planeNoise } from "./effects/noise";
import { growthShare } from "../floor/spread";
import { isShown, IShapeFeatures, shapeFeatures } from "./effects/shapeFeatures";
import { fillTexture, warmTextures } from "./effects/textures";
import { FloorShapes, IShape } from "./floorShapes";
import { forgetWhenLost } from "./lostCanvases";
import { IProjection } from "./projection";

/** How open an HE's hole in a smoke is at the tick: 1 fully open, then closing evenly to 0 */
export function holeOpening(he: IReplayGrenade, tick: number, tickRate: number): number {
  if (he.detonateTick === null) return 0;
  const seconds = (tick - he.detonateTick) / tickRate;
  if (seconds < 0 || seconds >= HE_HOLE.openSeconds + HE_HOLE.closeSeconds) return 0;
  return seconds < HE_HOLE.openSeconds ? 1 : 1 - (seconds - HE_HOLE.openSeconds) / HE_HOLE.closeSeconds;
}

interface ICanvas {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
}

/**
 * What a smoke's or fire's look needs of its shape, worked out once per shape for the whole replay: its
 * features (depth, uneven front, wisps), a smoke's puffs or a fire's cell colours, the picture's place and
 * size (PICTURE_UNITS game units per pixel, game point (originX, originY) at its top left corner,
 * PICTURE_PAD empty pixels on every side) and where the textures start on it, so that no two effects look alike.
 */
interface IShapeLook {
  features: IShapeFeatures;
  puffs: IPuff[];
  /** The puffs' thinning order (thinOrder) */
  thinning: Float64Array;
  colours: string[];
  originX: number;
  originY: number;
  w: number;
  h: number;
  phaseX: number;
  phaseY: number;
  seed: number;
}

/**
 * A smoke's or fire's picture, composed into `composed` a few times a second of the replay's time
 * (SMOKE_STEPS_PER_SECOND, FIRE_STEPS_PER_SECOND) and drawn from there on every frame. A smoke's is its
 * puffs (its `composed` is the picture's own canvas). A fire's own canvas is its floor: the cells shown at
 * a growth step, each in its colour, with a soft edge; with its scorch mark and the grey of its thin smoke.
 */
interface IPicture extends ICanvas, IShapeLook {
  /** A fire's growth step it is painted at, "" for none yet, and the front limit painted then */
  painted: string;
  frontLimit: number;
  /** A fire's scorch mark (its shape, dark and grainy) and the grey of its thin smoke (its shape shifted up) */
  scorch: ICanvas | null;
  haze: ICanvas | null;
  /** The picture composed with the textures, and what it was composed for */
  composed: ICanvas | null;
  composedFor: string;
}

function newCanvas(w: number, h: number): ICanvas | null {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  return ctx ? { canvas, ctx } : null;
}

/** Gives a canvas's memory back at once (Safari frees a canvas let go of late, and refuses new ones past its limit) */
const release = (c: ICanvas | null) => {
  if (!c) return;
  c.canvas.width = 0;
  c.canvas.height = 0;
};

/**
 * The pictures of the smokes and fires on screen, painted again only when their growth or thinning step
 * changes and let go when they leave the screen, and the scratch canvases they are composed in.
 */
export class EffectPictures {
  private readonly pictures = new Map<IShape, IPicture>();
  private readonly looks = new WeakMap<IShape, IShapeLook | null>();
  private used = new Set<IShape>();
  private readonly scratches: (ICanvas | null)[] = [];
  private warmed = false;

  /**
   * Works out the shape's look ahead of its first draw (the page calls it while idle, as it does the
   * shapes), and the textures on the first call; kept for the whole replay. Null for an empty shape.
   */
  prepare(shape: IShape, grenade: IReplayGrenade): IShapeLook | null {
    if (!this.warmed) {
      this.warmed = true;
      warmTextures();
      puffSprites();
    }
    if (this.looks.has(shape)) return this.looks.get(shape) ?? null;
    const look = shapeLook(shape, grenade, grenade.type === "smoke");
    this.looks.set(shape, look);
    return look;
  }

  /** The shape's picture, a fire's painted at the growth and thinning shares (0 to 1); null where the browser gives no canvas */
  pictureOf(shape: IShape, grenade: IReplayGrenade, smoke: boolean, grow: number, thin: number): IPicture | null {
    this.used.add(shape);
    let picture = this.pictures.get(shape) ?? null;
    if (!picture) {
      const look = this.prepare(shape, grenade);
      picture = look ? createPicture(look, smoke) : null;
      if (!picture) return null;
      this.pictures.set(shape, picture);
    }
    // A smoke is composed from its puffs alone
    if (smoke) return picture;
    const growStep = Math.round(Math.min(1, Math.max(0, grow)) * PAINT_STEPS);
    const thinStep = Math.round(Math.min(1, Math.max(0, thin)) * PAINT_STEPS);
    const key = `${growStep}|${thinStep}`;
    if (picture.painted !== key) {
      const { features } = picture;
      picture.frontLimit = (growStep / PAINT_STEPS) * features.frontReach;
      paint(picture, shape, picture.frontLimit, (thinStep / PAINT_STEPS) * features.thinReach, this);
      paintScorchAndHaze(picture);
      picture.painted = key;
      picture.composedFor = "";
    }
    return picture;
  }

  /** Scratch canvas `k`, at least w by h, its rectangle (0, 0, w, h) cleared and its state reset */
  scratch(k: number, w: number, h: number): ICanvas | null {
    let s = this.scratches[k];
    if (s === undefined) {
      s = newCanvas(w, h);
      this.scratches[k] = s;
    }
    if (!s) return null;
    if (s.canvas.width < w || s.canvas.height < h) {
      s.canvas.width = Math.max(w, s.canvas.width);
      s.canvas.height = Math.max(h, s.canvas.height);
    }
    const g = s.ctx;
    g.globalCompositeOperation = "source-over";
    g.globalAlpha = 1;
    g.imageSmoothingEnabled = true;
    g.clearRect(0, 0, w, h);
    return s;
  }

  /** Lets go of the pictures not used since the last call, and of their canvases' memory */
  sweep() {
    this.pictures.forEach((picture, shape) => {
      if (this.used.has(shape)) return;
      this.pictures.delete(shape);
      [picture, picture.scorch, picture.haze, picture.composed].forEach(release);
    });
    this.used = new Set();
  }
}

/**
 * Every smoke and fire of the moment, scorch marks under fires under smokes (IX-044): spread over the
 * floor where the map has a mesh, a disc elsewhere; each composed into one picture and drawn once.
 */
export const drawEffects = (ctx: CanvasRenderingContext2D, moment: IGrenadeMoment, projection: IProjection, tickRate: number, shapes: FloorShapes, pictures: EffectPictures, marks: IFloorMarks = ONE_FLOOR) => {
  const shown = ({ at }: IEffect) => opacityOf(marks.point(at.x, at.y, at.z));
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  try {
    for (const effect of moment.scorches) drawFire(ctx, effect, true, projection, tickRate, shapes, pictures, shown(effect));
    for (const effect of moment.fires) drawFire(ctx, effect, false, projection, tickRate, shapes, pictures, shown(effect));
    for (const effect of moment.smokes) drawSmoke(ctx, effect, projection, tickRate, shapes, pictures, shown(effect));
  } finally {
    ctx.restore();
    pictures.sweep();
  }
};

/** A smoke at a moment as its puffs, for the 3D view, which stands them on the ground, and how opaque it is; null once it is gone */
export function smokeAt(effect: IEffect, tickRate: number, shapes: FloorShapes, pictures: EffectPictures): { puffs: IPuff[]; places: IPuffPlace[]; opacity: number } | null {
  const seconds = effect.elapsed / tickRate;
  const state = smokeState(seconds, effect.duration / tickRate);
  const shape = state.opacity > 0 ? shapes.shapeOf(effect.grenade) : null;
  const look = shape && pictures.prepare(shape, effect.grenade);
  if (!shape || !look) return null;
  return { puffs: look.puffs, places: placesAt(look, state, seconds, blastsAt(effect, shape, effect.elapsed, tickRate, shapes)), opacity: SMOKE_LOOK.alpha * state.opacity };
}

/** Each puff's place at a moment of the smoke's life */
function placesAt({ puffs, features, thinning }: IShapeLook, state: { grow: number; thin: number }, time: number, blasts: IBlast[]): IPuffPlace[] {
  const growBand = SMOKE_LOOK.growBand * features.frontReach;
  const frontLimit = state.grow * (features.frontReach + growBand);
  const thinLevel = state.thin > 0 ? thinLevelAt(thinning, state.thin) : -Infinity;
  return puffs.map((puff) => puffAt(puff, time, frontLimit, growBand, thinLevel, state.thin, blasts));
}

/** The HEs that hold a smoke open `elapsed` ticks after its burst */
function blastsAt(effect: IEffect, shape: IShape, elapsed: number, tickRate: number, shapes: FloorShapes): IBlast[] {
  const burst = effect.grenade.detonateTick;
  const blasts: IBlast[] = [];
  if (burst === null) return blasts;
  for (const he of shapes.holesOf(effect.grenade, shape, burst + effect.duration)) {
    const opening = holeOpening(he, burst + elapsed, tickRate);
    if (opening > 0 && he.x !== null && he.y !== null) blasts.push({ x: he.x, y: he.y, opening });
  }
  return blasts;
}

/** The replay's time a picture is composed at: whole steps, so that the same tick always gives the same picture */
const stepped = (seconds: number, perSecond: number) => Math.floor(seconds * perSecond) / perSecond;

/** A smoke: its puffs swelling and swaying, lit from the top left, over a shadow seen only around them; an HE blows them away */
function drawSmoke(ctx: CanvasRenderingContext2D, effect: IEffect, projection: IProjection, tickRate: number, shapes: FloorShapes, pictures: EffectPictures, shown: number) {
  const seconds = effect.elapsed / tickRate;
  const total = effect.duration / tickRate;
  const state = smokeState(seconds, total);
  if (state.opacity <= 0) return;
  const shape = shapes.shapeOf(effect.grenade);
  if (!shape) return;
  const picture = pictures.pictureOf(shape, effect.grenade, true, 0, 0);
  if (!picture || !picture.composed) return;
  // Composed at whole steps of the replay's time: its growth, thinning and the HEs' holes there too
  const time = stepped(seconds, SMOKE_STEPS_PER_SECOND);
  const blasts = blastsAt(effect, shape, time * tickRate, tickRate, shapes);
  const composedFor = `${time}|${blasts.map((blast) => blast.opening.toFixed(3)).join(",")}`;
  if (picture.composedFor !== composedFor) {
    if (!composeSmoke(picture, smokeState(time, total), time, blasts, pictures)) return;
    picture.composedFor = composedFor;
  }
  put(ctx, picture.composed.canvas, picture, projection, SMOKE_LOOK.alpha * state.opacity * shown);
}

/** Composes a smoke at a moment of its life into its picture: its puffs' shadow, then the puffs from the top down; false without the sprites */
function composeSmoke(picture: IPicture, state: { grow: number; thin: number }, time: number, blasts: IBlast[], pictures: EffectPictures): boolean {
  const sprites = puffSprites();
  if (!sprites || !picture.composed) return false;
  const { w, h, puffs } = picture;
  const places = placesAt(picture, state, time, blasts);
  const g = picture.composed.ctx;
  g.globalCompositeOperation = "source-over";
  g.globalAlpha = 1;
  g.clearRect(0, 0, w, h);
  // Its shadow: the same puffs in black, shifted, as one layer; the puffs drawn over it hide it but around them
  const s = pictures.scratch(1, w, h);
  if (s) {
    const shift = SMOKE_LOOK.shadowUnits / PICTURE_UNITS;
    places.forEach((place) => drawPuff(s.ctx, sprites.shadow, picture, place, shift));
    g.globalAlpha = SMOKE_LOOK.shadowAlpha;
    g.drawImage(s.canvas, 0, 0, w, h, 0, 0, w, h);
    g.globalAlpha = 1;
  }
  places.forEach((place, k) => drawPuff(g, sprites.shades[puffs[k].shade], picture, place, 0));
  return true;
}

/** Draws a puff's sprite at its place on a picture, shifted by `shift` pixels to the bottom right */
function drawPuff(g: CanvasRenderingContext2D, sprite: HTMLCanvasElement, picture: IPicture, place: IPuffPlace, shift: number) {
  const r = place.r / PICTURE_UNITS;
  if (r < 0.25) return;
  const x = (place.x - picture.originX) / PICTURE_UNITS + shift;
  const y = (picture.originY - place.y) / PICTURE_UNITS + shift;
  g.drawImage(sprite, x - r, y - r, 2 * r, 2 * r);
}

/** Side of a puff's sprite, in pixels */
const SPRITE = 64;
interface ISprites {
  /** A puff lit from the top left, in the rim's, the middle's and the heart's shade */
  shades: HTMLCanvasElement[];
  /** Its disc in black, for the shadow */
  shadow: HTMLCanvasElement;
}
let sprites: ISprites | null | undefined;
forgetWhenLost(() => (sprites = undefined));

/** The puffs' sprites, made once: a soft disc, solid to 78% of its radius, lit from the top left; null where the browser gives no canvas */
function puffSprites(): ISprites | null {
  if (sprites !== undefined) return sprites;
  const half = SPRITE / 2;
  const make = (fill: (g: CanvasRenderingContext2D) => void): HTMLCanvasElement | null => {
    const made = newCanvas(SPRITE, SPRITE);
    if (!made) return null;
    const g = made.ctx;
    fill(g);
    g.fillRect(0, 0, SPRITE, SPRITE);
    const edge = g.createRadialGradient(half, half, 0, half, half, half);
    edge.addColorStop(0, "rgba(0, 0, 0, 1)");
    edge.addColorStop(0.78, "rgba(0, 0, 0, 1)");
    edge.addColorStop(1, "rgba(0, 0, 0, 0)");
    g.globalCompositeOperation = "destination-in";
    g.fillStyle = edge;
    g.fillRect(0, 0, SPRITE, SPRITE);
    g.globalCompositeOperation = "source-over";
    return made.canvas;
  };
  const rgb = (c: number[]) => `rgb(${c.map((v) => Math.max(0, Math.min(255, Math.round(v)))).join(", ")})`;
  const shade = (darker: number) =>
    make((g) => {
      const lit = SMOKE_LOOK.heart.map((v) => v * (1 - darker));
      const dim = SMOKE_LOOK.rim.map((v) => v * (1 - darker));
      const body = g.createRadialGradient(half * 0.62, half * 0.62, 0, half, half, half);
      body.addColorStop(0, rgb(lit));
      body.addColorStop(0.55, rgb(mix(lit, dim, 0.35)));
      body.addColorStop(1, rgb(dim));
      g.fillStyle = body;
    });
  const shades = [shade(SMOKE_LOOK.rimShade), shade(SMOKE_LOOK.rimShade / 2), shade(0)];
  const shadow = make((g) => {
    g.fillStyle = "rgb(0, 0, 0)";
  });
  sprites = shadow && shades.every((c) => c !== null) ? { shades: shades as HTMLCanvasElement[], shadow } : null;
  return sprites;
}

/** Where a picture lies on the map: its top left corner, and its size in pixels of PICTURE_UNITS game units */
interface IPicturePlace {
  originX: number;
  originY: number;
  w: number;
  h: number;
}

/** A fire's picture at a moment: it is composed anew when `version` changes */
export interface IFirePicture extends IPicturePlace {
  picture: HTMLCanvasElement;
  version: string;
  alpha: number;
  shape: IShape;
  /** How far its front has come, against each cell's in `fronts`, and how much of its flames is left, from 0 to 1 */
  frontLimit: number;
  fronts: ArrayLike<number>;
  flames: number;
}

function drawFire(ctx: CanvasRenderingContext2D, effect: IEffect, ended: boolean, projection: IProjection, tickRate: number, shapes: FloorShapes, pictures: EffectPictures, shown: number) {
  const fire = fireAt(effect, ended, tickRate, shapes, pictures);
  if (fire) put(ctx, fire.picture, fire, projection, fire.alpha * shown);
}

/** A fire at a moment (its scorch mark under moving, flickering flames, a thin smoke and sparks), or only its scorch once it has ended; null with nothing left */
export function fireAt(effect: IEffect, ended: boolean, tickRate: number, shapes: FloorShapes, pictures: EffectPictures): IFirePicture | null {
  const seconds = effect.elapsed / tickRate;
  const burn = effect.duration / tickRate;
  // Once it has ended, its scorch covers what burned (a fire put out early had not spread all the way)
  const state = ended ? { grow: growthShare(burn, FIRE_TIMING.growSeconds), thin: 0, opacity: 0 } : fireState(seconds, burn);
  const scorch = scorchAlpha(seconds, burn);
  if (state.opacity <= 0 && scorch <= 0) return null;
  const shape = shapes.shapeOf(effect.grenade);
  if (!shape) return null;
  const picture = pictures.pictureOf(shape, effect.grenade, false, state.grow, 0);
  if (!picture) return null;
  const { originX, originY, w, h, frontLimit } = picture;
  const fire = { originX, originY, w, h, shape, frontLimit, fronts: picture.features.front, flames: state.opacity };
  // Only the scorch mark is left
  if (state.opacity <= 0) return picture.scorch && { ...fire, picture: picture.scorch.canvas, version: "scorch", alpha: scorch };
  const time = stepped(seconds, FIRE_STEPS_PER_SECOND);
  const opacity = Math.round(state.opacity * 32) / 32;
  const scorchShown = Math.round(scorch * 32) / 32;
  const composedFor = `${picture.painted}|${time}|${opacity}|${scorchShown}`;
  const composed = picture.composed;
  if (!composed) return null;
  if (picture.composedFor !== composedFor) {
    if (!composeFire(picture, shape, time, opacity, scorchShown, pictures)) return null;
    picture.composedFor = composedFor;
  }
  return { ...fire, picture: composed.canvas, version: composedFor, alpha: 1 };
}

/** Composes a burning fire at a moment of its life into its picture's `composed`; false without the scratch canvas */
function composeFire(picture: IPicture, shape: IShape, time: number, opacity: number, scorch: number, pictures: EffectPictures): boolean {
  const { w, h, phaseX, phaseY } = picture;
  const s = pictures.scratch(0, w, h);
  if (!s || !picture.composed) return false;
  const out = picture.composed.ctx;
  out.globalCompositeOperation = "source-over";
  out.globalAlpha = 1;
  out.clearRect(0, 0, w, h);
  if (scorch > 0 && picture.scorch) {
    out.globalAlpha = scorch;
    out.drawImage(picture.scorch.canvas, 0, 0);
  }

  // The flames: the sharp tongues and the softer texture across them thin the picture, hot spots on top
  const flicker = 1 - FIRE_LOOK.flicker * planeNoise(time * 6, phaseY, 1, picture.seed);
  const g = s.ctx;
  g.drawImage(picture.canvas, 0, 0);
  g.globalCompositeOperation = "destination-in";
  fillTexture(g, "tongues", FIRE_LOOK.tongues, time, w, h, phaseX, phaseY);
  fillTexture(g, "lick", FIRE_LOOK.lick, time, w, h, phaseY, phaseX);
  g.globalCompositeOperation = "source-atop";
  g.globalAlpha = FIRE_LOOK.glow * flicker;
  fillTexture(g, "hot", FIRE_LOOK.tongues, time, w, h, phaseX, phaseY);
  g.globalAlpha = 1;
  g.globalCompositeOperation = "source-over";
  out.globalAlpha = FIRE_LOOK.alpha * opacity * flicker;
  out.drawImage(s.canvas, 0, 0, w, h, 0, 0, w, h);

  // A thin grey smoke drifting up the screen over it
  if (picture.haze) {
    g.clearRect(0, 0, w, h);
    g.drawImage(picture.haze.canvas, 0, 0);
    g.globalCompositeOperation = "destination-in";
    fillTexture(g, "haze", FIRE_LOOK.smokeDrift, time, w, h, phaseX, phaseY);
    g.globalCompositeOperation = "source-over";
    out.globalAlpha = FIRE_LOOK.smokeAlpha * opacity;
    out.drawImage(s.canvas, 0, 0, w, h, 0, 0, w, h);
  }

  out.globalCompositeOperation = "lighter";
  drawSparks(out, picture, shape, time, picture.frontLimit, opacity);
  out.globalCompositeOperation = "source-over";
  out.globalAlpha = 1;
  return true;
}

/** A few sparks at a time, each from a burning cell flying outwards and fading over its short life */
function drawSparks(g: CanvasRenderingContext2D, picture: IPicture, shape: IShape, seconds: number, frontLimit: number, opacity: number) {
  const { spread } = shape;
  const { seed } = picture;
  const size = FIRE_LOOK.sparkSize;
  g.fillStyle = "rgb(255, 238, 170)";
  for (let k = 0; k < FIRE_LOOK.sparks; k++) {
    const life = FIRE_LOOK.sparkLife * (1 + hash01(k, 1, seed));
    const at = seconds / life + hash01(k, 2, seed);
    const cycle = Math.floor(at);
    const age = at - cycle;
    const i = Math.floor(hash01(cycle, k, seed) * spread.count);
    if (i >= spread.count || picture.features.front[i] > frontLimit) continue;
    const angle = hash01(cycle, k + 50, seed) * Math.PI * 2;
    const flight = FIRE_LOOK.sparkFlight * age * (0.5 + 0.5 * hash01(cycle, k + 90, seed));
    const x = (spread.x[i] + Math.cos(angle) * flight - picture.originX) / PICTURE_UNITS;
    const y = (picture.originY - spread.y[i] - Math.sin(angle) * flight) / PICTURE_UNITS;
    g.globalAlpha = opacity * (1 - age);
    g.fillRect(x - size / 2, y - size / 2, size, size);
  }
}

/** Draws a composed picture onto the players canvas where its shape lies */
function put(ctx: CanvasRenderingContext2D, composed: HTMLCanvasElement, place: IPicturePlace, projection: IProjection, alpha: number) {
  const [x, y] = projection.toCanvas(place.originX, place.originY);
  const scale = projection.pixelsPerUnit * PICTURE_UNITS;
  ctx.globalAlpha = alpha;
  ctx.drawImage(composed, 0, 0, place.w, place.h, x, y, place.w * scale, place.h * scale);
}

/** The look of a shape: a picture large enough for every cell with its margin and the padding, centred on the shape; null for an empty shape */
function shapeLook(shape: IShape, grenade: IReplayGrenade, smoke: boolean): IShapeLook | null {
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
  const border = spread.cell / 2 + spread.margin + PICTURE_PAD * PICTURE_UNITS;
  const w = Math.ceil((maxX - minX + 2 * border) / PICTURE_UNITS);
  const h = Math.ceil((maxY - minY + 2 * border) / PICTURE_UNITS);
  const seed = (grenade.throwTick * 31 + (smoke ? 7 : 13)) | 0;
  const look = smoke ? SMOKE_LOOK : FIRE_LOOK;
  // A fire does not thin, so it has no wisps
  const features = shapeFeatures(spread, {
    front: look.front,
    frontScale: look.frontScale,
    wispCells: smoke ? SMOKE_LOOK.wispCells : 0,
    wispScale: SMOKE_LOOK.wispScale,
    seed,
  });
  const puffs = smoke ? layPuffs(spread, features, seed) : [];
  return {
    features,
    puffs,
    thinning: thinOrder(puffs),
    colours: smoke ? [] : fireColours(features, seed, spread),
    // Centred on the shape: the extra pixels of the rounding split between both sides
    originX: (minX + maxX) / 2 - (w * PICTURE_UNITS) / 2,
    originY: (minY + maxY) / 2 + (h * PICTURE_UNITS) / 2,
    w,
    h,
    phaseX: hash01(seed, 3, 1) * TILE_SIZE,
    phaseY: hash01(seed, 4, 1) * TILE_SIZE,
    seed,
  };
}

/** A picture of the look's size, with the canvases of its kind; null where the browser gives no canvas */
function createPicture(look: IShapeLook, smoke: boolean): IPicture | null {
  const made = newCanvas(look.w, look.h);
  if (!made) return null;
  return {
    ...made,
    ...look,
    painted: "",
    frontLimit: 0,
    scorch: smoke ? null : newCanvas(look.w, look.h),
    haze: smoke ? null : newCanvas(look.w, look.h),
    // A smoke is composed straight into its own canvas
    composed: smoke ? made : newCanvas(look.w, look.h),
    composedFor: "",
  };
}

/**
 * Paints the cells shown at the front limit and thinning level: each with its margin first (the mesh
 * stops a player's radius short of the walls; the drawing gives it back), then each cell's own pixels in
 * its own colour on top; then softens the edge by masking it with a copy four times smaller.
 */
function paint(picture: IPicture, shape: IShape, frontLimit: number, thinLevel: number, pictures: EffectPictures) {
  const { spread } = shape;
  const { features, colours, w, h } = picture;
  const g = picture.ctx;
  g.globalCompositeOperation = "source-over";
  g.globalAlpha = 1;
  g.clearRect(0, 0, w, h);
  const side = spread.cell / PICTURE_UNITS;
  const margin = Math.round(spread.margin / PICTURE_UNITS);
  const column = (i: number) => Math.round((spread.x[i] - picture.originX) / PICTURE_UNITS - side / 2);
  const row = (i: number) => Math.round((picture.originY - spread.y[i]) / PICTURE_UNITS - side / 2);
  const shown: number[] = [];
  for (let i = 0; i < spread.count; i++) if (isShown(features, i, frontLimit, thinLevel)) shown.push(i);
  if (shown.length === 0) return;
  if (margin > 0) {
    for (const i of shown) {
      g.fillStyle = colours[i];
      g.fillRect(column(i) - margin, row(i) - margin, side + 2 * margin, side + 2 * margin);
    }
  }
  for (const i of shown) {
    g.fillStyle = colours[i];
    g.fillRect(column(i), row(i), side, side);
  }
  const qw = Math.max(1, Math.round(w / 4));
  const qh = Math.max(1, Math.round(h / 4));
  const q = pictures.scratch(2, qw, qh);
  if (!q) return;
  q.ctx.drawImage(picture.canvas, 0, 0, w, h, 0, 0, qw, qh);
  g.globalCompositeOperation = "destination-in";
  g.imageSmoothingEnabled = true;
  g.drawImage(q.canvas, 0, 0, qw, qh, 0, 0, w, h);
  g.globalCompositeOperation = "source-over";
}

/** A fire's scorch mark (its shape dark brown and grainy) and the grey of its thin smoke (its shape shifted up) */
function paintScorchAndHaze(picture: IPicture) {
  const { w, h } = picture;
  if (picture.scorch) {
    const g = picture.scorch.ctx;
    g.globalCompositeOperation = "source-over";
    g.clearRect(0, 0, w, h);
    g.drawImage(picture.canvas, 0, 0);
    g.globalCompositeOperation = "source-in";
    g.fillStyle = `rgb(${SCORCH_LOOK.colour.join(", ")})`;
    g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = "destination-in";
    fillTexture(g, "grain", { x: 0, y: 0 }, 0, w, h, picture.phaseX, picture.phaseY);
    g.globalCompositeOperation = "source-over";
  }
  if (picture.haze) {
    const g = picture.haze.ctx;
    g.globalCompositeOperation = "source-over";
    g.clearRect(0, 0, w, h);
    g.drawImage(picture.canvas, 0, -FIRE_LOOK.smokeShift);
    g.globalCompositeOperation = "source-in";
    g.fillStyle = `rgb(${FIRE_LOOK.smoke.join(", ")})`;
    g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = "source-over";
  }
}

const mix = (a: number[], b: number[], t: number) => a.map((v, k) => v + (b[k] - v) * t);

/** A fire's cell colours by their depth from the edge: yellow at its heart and deep red at its edge, with a faint grain */
function fireColours(features: IShapeFeatures, seed: number, spread: IShape["spread"]): string[] {
  const colours: string[] = new Array(spread.count);
  for (let i = 0; i < spread.count; i++) {
    const grain = hash01(Math.round(spread.x[i] / spread.cell), Math.round(spread.y[i] / spread.cell), seed) - 0.5;
    const share = Math.min(1, features.depth[i] / FIRE_LOOK.shadeCells);
    const rgb = (share < 0.5 ? mix(FIRE_LOOK.edge, FIRE_LOOK.middle, share * 2) : mix(FIRE_LOOK.middle, FIRE_LOOK.core, share * 2 - 1)).map((v) => v * (1 + 0.2 * grain));
    const [r, g, b] = rgb.map((v) => Math.max(0, Math.min(255, Math.round(v))));
    colours[i] = `rgb(${r}, ${g}, ${b})`;
  }
  return colours;
}
