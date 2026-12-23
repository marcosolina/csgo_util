import { HE_HOLE } from "../../floor/floorConstants";
import { IFloorSpread } from "../../floor/spread";
import { SMOKE_LOOK } from "./effectLook";
import { hash01 } from "./noise";
import { IShapeFeatures } from "./shapeFeatures";

/**
 * A smoke drawn as a cluster of round puffs (IX-044, after Marco's reference of 2026-12-18): laid once per
 * shape over its floor cells, then each sized and placed at a moment by the replay's time alone, so the
 * same tick always gives the same cloud.
 */
export interface IPuff {
  /** Its centre, in game units */
  x: number;
  y: number;
  /** The height of its floor, and how deep inside the shape it is, from 0 at the rim to 1 at the deepest: the 3D view piles the puffs up by it */
  z: number;
  deep: number;
  /** Its radius when fully grown and not swelling, in game units */
  radius: number;
  /** 0 at the rim, 1 in the middle, 2 deep inside: the shade it is drawn in */
  shade: number;
  /** Its cell's front (the growth reaches it there) and how long it lasts the thinning (its depth's share of the shape's deepest, scaled, plus its wisp) */
  front: number;
  last: number;
  /** Its own swell's and sway's period (seconds) and phase (0 to 1) */
  swellPeriod: number;
  swellPhase: number;
  swayPeriod: number;
  swayPhase: number;
}

/** An HE going off near the smoke: where, and how open its hole is (holeOpening, 0 to 1) */
export interface IBlast {
  x: number;
  y: number;
  opening: number;
}

/** A puff at a moment: its centre and radius in game units (0: not drawn) */
export interface IPuffPlace {
  x: number;
  y: number;
  r: number;
}

export const smoothstep = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

/**
 * The puffs of a shape: one in every block of cells about SMOKE_LOOK.puffSpacing wide (about its deepest cell,
 * moved by a hash, so they lie evenly but not in rows, and as few small ones on the rim as can be), larger
 * deep inside, each small enough to end at the shape's drawn edge (its depth, half a cell and the margin)
 * when at rest, so walls still stop the smoke.
 * Sorted from the top of the screen down: each lower puff's lit top is drawn over the one above it.
 */
export function layPuffs(spread: IFloorSpread, features: IShapeFeatures, seed: number): IPuff[] {
  const { cell } = spread;
  const block = Math.max(1, Math.round(SMOKE_LOOK.puffSpacing / cell));
  const chosen = new Map<string, { i: number; h: number }>();
  for (let i = 0; i < spread.count; i++) {
    const ix = Math.round(spread.x[i] / cell);
    const iy = Math.round(spread.y[i] / cell);
    const key = `${Math.floor(ix / block)},${Math.floor(iy / block)}`;
    const h = features.depth[i] + 2 * hash01(ix, iy, seed);
    const best = chosen.get(key);
    if (!best || h > best.h) chosen.set(key, { i, h });
  }
  let deepest = 0;
  for (let i = 0; i < spread.count; i++) deepest = Math.max(deepest, features.depth[i]);
  const [shortest, longest] = SMOKE_LOOK.periods;
  const period = (k: number, i: number) => shortest + (longest - shortest) * hash01(i, k, seed);
  const puffs: IPuff[] = [];
  chosen.forEach(({ i }) => {
    const depth = features.depth[i];
    const deep = Math.min(1, depth / SMOKE_LOOK.shadeCells);
    const wanted = SMOKE_LOOK.puffUnits * (0.75 + 0.5 * hash01(i, 1, seed)) * (1 + deep / 3);
    const room = depth * cell + cell / 2 + spread.margin;
    // A puff left far smaller than it wants (on a disc's rim, which has no margin) would be a speck: its neighbours cover the rim
    if (room < SMOKE_LOOK.puffLeast * wanted) return;
    puffs.push({
      x: spread.x[i],
      y: spread.y[i],
      z: spread.z[i],
      deep: deepest > 0 ? depth / deepest : 1,
      radius: Math.min(wanted, room),
      shade: deep < 1 / 3 ? 0 : deep < 0.75 ? 1 : 2,
      front: features.front[i],
      // A wide disc and a narrow corridor thin alike: the depth as a share of the deepest, against the same wisps
      last: SMOKE_LOOK.thinDepth * (deepest > 0 ? depth / deepest : 1) + features.wisp[i],
      swellPeriod: period(2, i),
      swellPhase: hash01(i, 3, seed),
      swayPeriod: period(4, i),
      swayPhase: hash01(i, 5, seed),
    });
  });
  // The game's y grows up the screen
  return puffs.sort((a, b) => b.y - a.y);
}

/**
 * A puff at a moment: grown to full once the front has passed it by `growBand` (game units of walking
 * distance), shrunk away as the thinning level (thinLevelAt; -Infinity before the thinning) passes its
 * `last`, over SMOKE_LOOK.thinBand cells, and smaller as the thinning goes on (by SMOKE_LOOK.thinShrink at its
 * end, `thinShare` from 0 to 1, so what is left comes apart), swelling and swaying with the replay's time, and blown away by the HEs going off
 * within HE_HOLE.radius of it: shrunk to nothing within SMOKE_LOOK.blowCore of that radius (gone once shrunk
 * under SMOKE_LOOK.blowGone, rather than left as a speck), pushed out up to SMOKE_LOOK.blowUnits, as open as
 * each hole is.
 */
export function puffAt(p: IPuff, seconds: number, frontLimit: number, growBand: number, thinLevel: number, thinShare: number, blasts: IBlast[]): IPuffPlace {
  const grown = growBand > 0 ? smoothstep((frontLimit - p.front) / growBand) : frontLimit >= p.front ? 1 : 0;
  const left = smoothstep((p.last - thinLevel) / SMOKE_LOOK.thinBand) * (1 - SMOKE_LOOK.thinShrink * thinShare);
  let scale = grown * left * (1 + SMOKE_LOOK.swell * Math.sin(2 * Math.PI * (seconds / p.swellPeriod + p.swellPhase)));
  const turn = 2 * Math.PI * (seconds / p.swayPeriod + p.swayPhase);
  let x = p.x + SMOKE_LOOK.sway * Math.cos(turn);
  let y = p.y + SMOKE_LOOK.sway * Math.sin(turn);
  for (const blast of blasts) {
    const dx = p.x - blast.x;
    const dy = p.y - blast.y;
    const apart = Math.hypot(dx, dy);
    if (blast.opening <= 0 || apart >= HE_HOLE.radius) continue;
    const near = 1 - apart / HE_HOLE.radius;
    const blown = 1 - blast.opening * smoothstep(near / (1 - SMOKE_LOOK.blowCore));
    scale *= blown < SMOKE_LOOK.blowGone ? 0 : blown;
    const push = (blast.opening * near * SMOKE_LOOK.blowUnits) / Math.max(apart, 1);
    x += dx * push;
    y += dy * push;
  }
  return { x, y, r: p.radius * Math.max(0, scale) };
}

/** The puffs' `last`s in order, for thinLevelAt */
export const thinOrder = (puffs: IPuff[]): Float64Array => Float64Array.from(puffs.map((p) => p.last)).sort();

/**
 * The thinning level at a share (0 to 1) of the thinning: the puffs go at an even pace, those with the
 * lowest `last` (the rim, away from the wisps) first, so the strands and the heart are what is left; at 0
 * every puff is whole (the level a band below the first), at 1 none is left (the level at the last).
 */
export function thinLevelAt(order: Float64Array, share: number): number {
  if (order.length === 0) return 0;
  const t = Math.min(1, Math.max(0, share));
  const at = t * (order.length - 1);
  const k = Math.floor(at);
  const quantile = k + 1 < order.length ? order[k] + (order[k + 1] - order[k]) * (at - k) : order[k];
  return quantile - SMOKE_LOOK.thinBand * (1 - t);
}
