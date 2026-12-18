/**
 * How the smokes, fires and flashbang bursts look (IX-044, IX-074), in one place to tune by eye. Lengths
 * are game units unless named in pixels of an effect's picture (PICTURE_UNITS units each), times are
 * seconds of the replay's time, colours are [r, g, b]. The spread and the timings shared with it are in
 * floor/floorConstants.ts.
 */

/** Game units per pixel of a smoke's or fire's picture */
export const PICTURE_UNITS = 4;
/** Empty pixels on every side of a picture: room for the shadow, a blown puff, the soft edge and the sparks (their flight and size) */
export const PICTURE_PAD = 12;
/** While a shape grows or thins its picture is painted again in at most this many steps of each */
export const PAINT_STEPS = 48;
/** The ready-made noise tiles' side, in pixels */
export const TILE_SIZE = 128;

/** A texture moving over a picture: its speed in picture pixels per second */
export interface IDrift {
  x: number;
  y: number;
}

export const SMOKE_LOOK = {
  /** Opacity at its fullest */
  alpha: 0.97,
  /**
   * A cluster of round puffs (Marco's reference of 2026-12-18): about one every `puffSpacing` units of its
   * floor, `puffUnits` in radius give or take a quarter, larger inside (a third more at `shadeCells`
   * cells deep), never past the shape's drawn edge, so walls still stop it (canvas/effects/smokePuffs.ts)
   */
  puffSpacing: 32,
  puffUnits: 32,
  /** A puff with room for less than this share of its size is left out */
  puffLeast: 0.4,
  /** A puff's colour where it is lit (its top left) and at its edge; the rim's puffs darker by `rimShade`, the middle's by half that */
  heart: [255, 255, 255],
  rim: [196, 200, 209],
  rimShade: 0.12,
  shadeCells: 9,
  /** Each puff swells by up to this share and sways up to this many units, over its own periods (seconds) */
  swell: 0.12,
  sway: 5,
  periods: [2.5, 4.5],
  /** Its front while it rolls out: each cell's walking distance moved by up to this share of the reach, in lobes this wide; a puff grows to full over `growBand` of the reach after the front reaches it */
  front: 0.15,
  frontScale: 96,
  growBand: 0.2,
  /** A shadow of black at this opacity, this far towards the bottom right of the screen: seen only around it */
  shadowUnits: 14,
  shadowAlpha: 0.35,
  /**
   * The thinning: the puffs go at an even pace in the order of their depth (as a share of the shape's
   * deepest, from 0 to `thinDepth`) plus up to `wispCells` of ridged noise (strands this wide apart), each
   * shrinking over `thinBand` of those levels, so the rim goes first, the heart last, and strands outlast the rest
   */
  thinDepth: 10,
  wispCells: 10,
  wispScale: 70,
  thinBand: 3,
  /** As it thins every puff grows smaller, by this share at its end, so that what is left comes apart in wisps */
  thinShrink: 0.5,
  /** Opacity left at the end of the thinning (it falls from 1 to this, and to 0 over its last second) */
  thinAlpha: 0.6,
  /**
   * An HE going off inside blows the puffs within HE_HOLE.radius away: shrunk to nothing within this share
   * of it (a puff blown to less than `blowGone` of its size goes), pushed out up to `blowUnits`
   */
  blowCore: 0.55,
  blowGone: 0.3,
  blowUnits: 30,
};

/** A smoke's picture is composed again this many times a second of the replay's time, a fire's this many */
export const SMOKE_STEPS_PER_SECOND = 10;
export const FIRE_STEPS_PER_SECOND = 20;

export const FIRE_LOOK = {
  alpha: 0.95,
  /** Colours from the heart (deep inside) to the edge */
  core: [255, 230, 120],
  middle: [255, 140, 30],
  edge: [190, 45, 12],
  shadeCells: 6,
  front: 0.12,
  frontScale: 64,
  /** The flame tongues: a sharp texture moving fast and a soft one across it */
  tongues: { x: 7, y: -26 } as IDrift,
  lick: { x: -10, y: 12 } as IDrift,
  /** Hot spots added on top, this opaque */
  glow: 0.35,
  /** The brightness flickers between 1 - flicker and 1 */
  flicker: 0.18,
  /** The thin smoke over it: grey at this opacity, drifting up the screen, shifted this many pixels up */
  smoke: [86, 86, 92],
  smokeAlpha: 0.3,
  smokeDrift: { x: 1.5, y: -9 } as IDrift,
  smokeShift: 2,
  /** The sparks: this many at a time, each living from `sparkLife` to twice that, flying up to `sparkFlight` units */
  sparks: 5,
  sparkLife: 0.35,
  sparkFlight: 36,
  /** A spark's side, in picture pixels */
  sparkSize: 2,
};

/** A fire's scorch mark: dark brown, grainy, at this opacity at its fullest (its timings are FIRE_TIMING's) */
export const SCORCH_LOOK = {
  colour: [34, 22, 14],
  alpha: 0.55,
};

export const FLASH_LOOK = {
  /** The glare's reach at its fullest, and the share of the burst's time it takes to bloom */
  glareUnits: 200,
  bloomShare: 0.35,
  /** A small hot core, this share of the glare's reach as it goes off */
  coreShare: 0.16,
  /** Eight rays: four long and four short, as wide at their foot as this share of their length */
  longRayUnits: 260,
  shortRayUnits: 150,
  rayWidth: 0.07,
};
