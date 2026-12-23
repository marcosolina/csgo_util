import { IReplayPlayer } from "../../../services/dem-manager";
import { IRadar } from "../../../services/radars";
import { IReplayGrenade, TEAM_CT, TEAM_T } from "../../../services/dem-manager/replayInterfaces";

/** The margin around the part of the map a radar is fitted to, as a share of its larger side */
export const VIEW_MARGIN = 0.05;
/** A radar is never drawn larger than this many times its whole picture fitted, whatever the view */
export const MAX_ZOOM = 3;
/** The walked area is never fitted to less than this many game units across (a game where nobody moved) */
export const MIN_WALKED_SPAN = 512;

/** The canvas, in CSS pixels: the map is fitted inside it, as large as it can be */
export interface ICanvasSize {
  width: number;
  height: number;
}

/** Room kept free along each edge of the canvas, in CSS pixels: the players' names and icons go above their dots */
export interface IInsets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export const NO_INSETS: IInsets = { top: 0, right: 0, bottom: 0, left: 0 };

/** A point of the map; its height counts in the 3D view only */
export interface IMapPoint {
  x: number;
  y: number;
  z?: number | null;
}

/**
 * What a point is of: a player (an index into the replay's players), a grenade or the bomb. Where the 3D view pulls the
 * floors apart it is drawn on the floor that is on, which the point alone does not always tell (on a box, in the air)
 */
export type IOwner = { player: number } | { grenade: IReplayGrenade } | "bomb";

/** Turns game coordinates into canvas pixels */
export interface IProjection {
  toCanvas(x: number, y: number, z?: number | null, of?: IOwner): [number, number];
  /** Canvas pixels per game unit */
  pixelsPerUnit: number;
  /** What only the 3D view has (IX-102): on the flat map there are no bodies and nothing is farther away */
  three?: IProjection3d;
}

export interface IProjection3d {
  /** The middle of a body standing at a point */
  toBody(at: IMapPoint, of?: IOwner): [number, number];
  /** The ground of its floor under a point in the air; null without any */
  toGround(at: IMapPoint, of?: IOwner): [number, number] | null;
  /** Canvas pixels per game unit at a point: fewer the farther it is */
  scaleAt(at: IMapPoint, of?: IOwner): number;
}

/** A player at a point: the point itself on the flat map, the middle of their body in the 3D view */
export const bodyOn = (projection: IProjection, at: IMapPoint, player: number | null): [number, number] =>
  projection.three ? projection.three.toBody(at, player === null ? undefined : { player }) : projection.toCanvas(at.x, at.y);

/** Canvas pixels per game unit at a point */
export const scaleOn = (projection: IProjection, at: IMapPoint, of?: IOwner): number => projection.three?.scaleAt(at, of) ?? projection.pixelsPerUnit;

export interface IWorldBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

/** A stretch along one axis, from lo to hi in the units being fitted (a picture's pixels, or game units) */
interface ISpan {
  lo: number;
  hi: number;
}

/**
 * Along one axis of `size` canvas pixels, the largest scale (canvas pixels per unit) at which the stretch to
 * show fits on the canvas and the players' stretch keeps `before` pixels free ahead of it and `after` behind it
 * (the room their names and icons need), both at once. Players away from the edges of what is shown need
 * nothing more: the room for the labels then costs no size.
 */
const axisScale = (show: ISpan, players: ISpan | null, size: number, before: number, after: number): number => {
  const room = (space: number, length: number) => (length > 0 ? Math.max(space, 1) / length : Infinity);
  let scale = room(size, show.hi - show.lo);
  if (players) {
    scale = Math.min(
      scale,
      room(size - before - after, players.hi - players.lo),
      room(size - before, show.hi - players.lo),
      room(size - after, players.hi - show.lo)
    );
  }
  return scale;
};

/** Where unit 0 of the axis lands on the canvas at that scale: the stretch to show centred, moved only as far as the players' room needs */
const axisOffset = (show: ISpan, players: ISpan | null, size: number, before: number, after: number, scale: number): number => {
  const centred = size / 2 - (scale * (show.lo + show.hi)) / 2;
  if (!players) return centred;
  const low = Math.max(-scale * show.lo, before - scale * players.lo);
  const high = Math.min(size - scale * show.hi, size - after - scale * players.hi);
  return low <= high ? Math.min(Math.max(centred, low), high) : (low + high) / 2;
};

/** A box of game units as stretches of the radar picture's own pixels: x across, y down */
const pictureSpans = (radar: IRadar, box: IWorldBounds): [ISpan, ISpan] => [
  { lo: (box.minX - radar.pos_x) / radar.scale, hi: (box.maxX - radar.pos_x) / radar.scale },
  { lo: (radar.pos_y - box.maxY) / radar.scale, hi: (radar.pos_y - box.minY) / radar.scale },
];

/**
 * Where the radar picture goes on the canvas: [left, top, width, height]. With a view (a part of the map in
 * game units), that part is as large as the canvas allows, centred, and the rest of the picture may fall
 * outside the canvas, which clips it; without one, the whole picture is. The players' box (every position in
 * play) keeps the insets free for their names and icons, so the labels only cost size when players stood near
 * an edge of the view. Never more than MAX_ZOOM times the whole picture's size, so a game where the players
 * hardly moved still shows its map.
 */
export const radarRect = (
  radar: IRadar,
  canvas: ICanvasSize,
  view?: IWorldBounds | null,
  insets: IInsets = NO_INSETS,
  players: IWorldBounds | null = null
): [number, number, number, number] => {
  const [showX, showY]: [ISpan, ISpan] = view ? pictureSpans(radar, view) : [{ lo: 0, hi: radar.width }, { lo: 0, hi: radar.height }];
  const [playersX, playersY]: [ISpan | null, ISpan | null] = view && players ? pictureSpans(radar, players) : [null, null];
  const whole = Math.min(canvas.width / radar.width, canvas.height / radar.height);
  const fit = Math.min(
    axisScale(showX, playersX, canvas.width, insets.left, insets.right),
    axisScale(showY, playersY, canvas.height, insets.top, insets.bottom),
    MAX_ZOOM * whole
  );
  const left = axisOffset(showX, playersX, canvas.width, insets.left, insets.right, fit);
  const top = axisOffset(showY, playersY, canvas.height, insets.top, insets.bottom, fit);
  return [left, top, radar.width * fit, radar.height * fit];
};

/**
 * A game position lands on the radar pixel ((x - pos_x) / scale, (pos_y - y) / scale) of the picture's
 * own size, then on the canvas where radarRect draws the picture (fitted to the view when there is one).
 */
export const radarProjection = (
  radar: IRadar,
  canvas: ICanvasSize,
  view?: IWorldBounds | null,
  insets: IInsets = NO_INSETS,
  players: IWorldBounds | null = null
): IProjection => {
  const [left, top, width] = radarRect(radar, canvas, view, insets, players);
  const fit = width / radar.width;
  return {
    toCanvas: (x, y) => [left + ((x - radar.pos_x) / radar.scale) * fit, top + ((radar.pos_y - y) / radar.scale) * fit],
    pixelsPerUnit: fit / radar.scale,
  };
};

/**
 * The area the players covered, as large as fits in the canvas with a margin, centred, north up as on the
 * radars; at least MIN_WALKED_SPAN across, so a game where nobody moved is not one flat colour. The insets
 * stay free for the names and icons: they take the margin's place, and cost size only where they are wider.
 */
export const boundsProjection = (bounds: IWorldBounds, canvas: ICanvasSize, marginRatio = 0.04, insets: IInsets = NO_INSETS): IProjection => {
  const spanX = Math.max(bounds.maxX - bounds.minX, MIN_WALKED_SPAN);
  const spanY = Math.max(bounds.maxY - bounds.minY, MIN_WALKED_SPAN);
  const centreX = (bounds.minX + bounds.maxX) / 2;
  const centreY = (bounds.minY + bounds.maxY) / 2;
  // Across, then down (north up: the canvas's y runs against the game's)
  const across: ISpan = { lo: centreX - spanX / 2, hi: centreX + spanX / 2 };
  const down: ISpan = { lo: -centreY - spanY / 2, hi: -centreY + spanY / 2 };
  const k = Math.min(
    (canvas.width * (1 - 2 * marginRatio)) / spanX,
    (canvas.height * (1 - 2 * marginRatio)) / spanY,
    axisScale(across, across, canvas.width, insets.left, insets.right),
    axisScale(down, down, canvas.height, insets.top, insets.bottom)
  );
  const left = axisOffset(across, across, canvas.width, insets.left, insets.right, k);
  const top = axisOffset(down, down, canvas.height, insets.top, insets.bottom, k);
  return {
    toCanvas: (x, y) => [left + x * k, top - y * k],
    pixelsPerUnit: k,
  };
};

/** True on the frames where the player is alive on CT or T: the positions that show the map */
export const isInPlay = (player: IReplayPlayer, frame: number): boolean =>
  player.alive[frame] === 1 && (player.team[frame] === TEAM_T || player.team[frame] === TEAM_CT);

/**
 * The smallest rectangle holding every position of a living player on CT or T, or null when there is
 * none. Players not in play are left out: one who just joined waits at (0, 0), which on some maps is
 * far from where anybody plays.
 */
export const worldBounds = (players: IReplayPlayer[]): IWorldBounds | null => {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const player of players) {
    for (let i = 0; i < player.x.length; i++) {
      const x = player.x[i];
      const y = player.y[i];
      if (x === null || y === null || !isInPlay(player, i)) continue;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  return minX === Infinity ? null : { minX, maxX, minY, maxY };
};

/** The smallest rectangle holding every area of a navigation mesh (its areas carry their own bounds) */
export const floorBounds = (areas: Array<{ minX: number; maxX: number; minY: number; maxY: number }>): IWorldBounds | null => {
  if (!areas.length) return null;
  return areas.reduce<IWorldBounds>(
    (b, a) => ({ minX: Math.min(b.minX, a.minX), maxX: Math.max(b.maxX, a.maxX), minY: Math.min(b.minY, a.minY), maxY: Math.max(b.maxY, a.maxY) }),
    { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity }
  );
};

/** The radar picture's own extent, in game units */
export const pictureBounds = (radar: IRadar): IWorldBounds => ({
  minX: radar.pos_x,
  maxX: radar.pos_x + radar.width * radar.scale,
  minY: radar.pos_y - radar.height * radar.scale,
  maxY: radar.pos_y,
});

const union = (a: IWorldBounds | null, b: IWorldBounds): IWorldBounds =>
  a ? { minX: Math.min(a.minX, b.minX), maxX: Math.max(a.maxX, b.maxX), minY: Math.min(a.minY, b.minY), maxY: Math.max(a.maxY, b.maxY) } : { ...b };

const inside = (b: IWorldBounds, x: number, y: number): boolean => x >= b.minX && x <= b.maxX && y >= b.minY && y <= b.maxY;

/**
 * The part of the map a radar is fitted to (IX-054): the map's walkable floor on the picture (its navigation
 * mesh, when it has one; some meshes reach far past what the picture draws, and the view would take in empty
 * background), every position of a living player (worldBounds) and every grenade's burst point on the picture,
 * with a margin of VIEW_MARGIN of its larger side, the margin never past the picture's edge unless players
 * stood past it. Most radars are a square picture the map fills only part of, so fitting the whole picture
 * left wide empty borders. A burst off the picture (a decoy fallen under the map, a smoke in the sky) is left
 * out: it would only pull empty background in. Null with nothing to fit: the whole picture is drawn.
 */
export const radarView = (
  radar: IRadar,
  bounds: IWorldBounds | null,
  grenades: IReplayGrenade[] = [],
  floor: IWorldBounds | null = null,
  marginRatio = VIEW_MARGIN
): IWorldBounds | null => {
  // Bursts only widen the area of play: without positions or a floor there is nothing to fit
  if (!bounds && !floor) return null;
  const picture = pictureBounds(radar);
  let box: IWorldBounds | null = bounds ? { ...bounds } : null;
  if (floor) {
    const drawn = { minX: Math.max(floor.minX, picture.minX), maxX: Math.min(floor.maxX, picture.maxX), minY: Math.max(floor.minY, picture.minY), maxY: Math.min(floor.maxY, picture.maxY) };
    if (drawn.minX < drawn.maxX && drawn.minY < drawn.maxY) box = union(box, drawn);
  }
  for (const g of grenades) {
    if (g.x !== null && g.y !== null && inside(picture, g.x, g.y)) box = union(box, { minX: g.x, maxX: g.x, minY: g.y, maxY: g.y });
  }
  if (!box) return null;
  const margin = marginRatio * Math.max(box.maxX - box.minX, box.maxY - box.minY, 1);
  const limit = bounds ? union(picture, bounds) : picture;
  return {
    minX: Math.max(box.minX - margin, Math.min(limit.minX, box.minX)),
    maxX: Math.min(box.maxX + margin, Math.max(limit.maxX, box.maxX)),
    minY: Math.max(box.minY - margin, Math.min(limit.minY, box.minY)),
    maxY: Math.min(box.maxY + margin, Math.max(limit.maxY, box.maxY)),
  };
};
