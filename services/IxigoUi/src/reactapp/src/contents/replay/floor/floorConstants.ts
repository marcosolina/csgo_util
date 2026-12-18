/**
 * The sizes and timings of smokes and fires drawn over the floor (ADR-005), in one place to tune by eye.
 * All lengths are game units (a player is 32 wide), all times seconds. The spread rules that use them are
 * in spread.ts; their origin is tracking/research/IX-037-nav-mesh-smokes.md (smokes, the spread) and
 * IX-036-fire-cells.md (the fires' real reach).
 */

/** How a cloud or a fire spreads over the floor from its burst point (spread.ts) */
export interface ISpreadParams {
  /** Side of the floor cells, the grain of the shape */
  cell: number;
  /**
   * The drawn shape keeps the floor area of a circle of this radius: on open ground it is that circle, in a
   * corridor a longer band. Also the radius of the circle drawn without a mesh or without floor under the burst
   */
  radius: number;
  /** Never farther than this by walking from the burst point, however narrow the place */
  maxWalk: number;
  /** Height window around the floor under the burst: the shape never reaches floors outside it */
  up: number;
  down: number;
  /** Largest step up between two neighbouring cells; a step down further than this only along a drop-down */
  climb: number;
  /** The drawing extends the shape this far beyond its cells: the mesh stops a player's radius short of walls */
  margin: number;
  /** The floor under the burst may be at most this far above the burst point (a grenade rests on it) */
  floorAbove: number;
  /** With no floor right under the burst point, the nearest floor within this distance */
  floorSearch: number;
  /** A shape that fills less than this share of its area (it landed on a box top or a ledge with no way
   * down) spills the rest onto the nearest floor below, within `spillSearch` */
  islandShare: number;
  spillSearch: number;
}

/** Side of a floor cell */
export const FLOOR_CELL = 8;
/** The mesh keeps 16 units (a player's radius) from every wall: the drawing gives them back */
export const WALL_MARGIN = 16;

const COMMON = {
  cell: FLOOR_CELL,
  climb: 40,
  margin: WALL_MARGIN,
  floorAbove: 16,
  floorSearch: 160,
  islandShare: 0.5,
  spillSearch: 96,
};

/**
 * A smoke: the floor area of CS:GO's 144-unit smoke (CS2 adopted its compact shape in August 2023), at
 * most 250 units of walking (one narrow corridor does not take a 500-unit strip), from 128 units below
 * to 80 above the floor it burst on.
 */
export const SMOKE_SPREAD: ISpreadParams = { ...COMMON, radius: 144, maxWalk: 250, up: 80, down: 128 };

/**
 * The flames of a molotov reach 150 units from where it burst, an incendiary's 110 (IX-036, from the real
 * cells), and a flame burns about 60 units around it (every burned player was within 72 units of one).
 * So a fire reaches its flames' range plus a flame by walking, and keeps the area of 60-unit discs around
 * the real cells: as a circle, 166 units for a molotov and 137 for an incendiary (IX-036's medians).
 * Fires climb at most 24 units above their floor (they run down steps, not up).
 */
export const FLAME_RADIUS = 60;
export const MOLOTOV_SPREAD: ISpreadParams = { ...COMMON, radius: 166, maxWalk: 150 + FLAME_RADIUS, up: 24, down: 128 };
export const INCENDIARY_SPREAD: ISpreadParams = { ...COMMON, radius: 137, maxWalk: 110 + FLAME_RADIUS, up: 24, down: 128 };

/** A smoke's life from its burst (IX-037 section 4) */
export const SMOKE_TIMING = {
  /** The cloud pours along the floor: cells up to reach times easeOutCubic(t / growSeconds) (1 s until IX-044) */
  growSeconds: 1.5,
  /** Opacity from 0 to full */
  fadeInSeconds: 0.25,
  /** Full until then, then thinning from its edges to nothing at endSeconds (or at smokegrenade_expired, or the round's end) */
  fullSeconds: 18.5,
  endSeconds: 22,
  /** While it thins it fades out over its last this many seconds */
  lastSeconds: 1,
};

/** An HE grenade going off inside a smoke opens a hole in it (IX-037 section 4) */
export const HE_HOLE = {
  /** It counts as inside when it went off within this distance of the drawn cloud (each cell grown by half a cell and the margin), every smoke it touches */
  touch: 24,
  /** and at most this far above or below that cell */
  height: 120,
  /** Radius of the soft disc taken out of the cloud around the explosion */
  radius: 120,
  /** Fully open this long, then closing evenly over closeSeconds */
  openSeconds: 1,
  closeSeconds: 2,
};

/** A fire's life from inferno_startburn to inferno_expire (sooner when a smoke puts it out) */
export const FIRE_TIMING = {
  /** It spreads by walking distance over this time (the real flames appear over a median of 1.3 s) */
  growSeconds: 1,
  /** It fades over the last half second before its end */
  fadeSeconds: 0.5,
  /** Its usual length when the replay has no end for it */
  molotovSeconds: 7,
  incendiarySeconds: 5.5,
  /** Its scorch mark comes in under the flames over this time, and stays this long after the fire ends, fading (IX-044) */
  scorchComeInSeconds: 1,
  scorchSeconds: 4,
};
