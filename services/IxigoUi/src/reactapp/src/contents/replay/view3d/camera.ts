import { ICanvasSize, IProjection } from "../canvas/projection";

export type Vector = [number, number, number];

/** How the person holds the map: turned and tilted (radians), zoomed, and what of it is in the middle of the canvas */
export interface IHold {
  turn: number;
  tilt: number;
  /** 1 shows the whole map */
  zoom: number;
  /** The point of the world in the middle of the canvas; null for the whole map */
  target: Vector | null;
}

/** How a map is first shown */
export const FIRST_HOLD: IHold = { turn: 0.5, tilt: 0.9, zoom: 1, target: null };
/** From nearly straight above to nearly level with the ground */
const TILTS = { least: 0.1, most: 1.35 };
const MOST_ZOOM = 6;

/** The map as the camera needs it */
export interface IWorld {
  /** Its middle, and the height of its main floor */
  x: number;
  y: number;
  z: number;
  /** Half its sides, in game units, and how far its farthest point is from its middle */
  halfWidth: number;
  halfHeight: number;
  reach: number;
  /** The points around its ground (x, y, z, x, y, z, ...): with them on the canvas all of it is, however it is held */
  points: Float32Array;
  /** On its way to another arrangement of the same map (its floors pulled apart): that one's points, and how far it is, from 0 to 1 */
  towards?: { points: Float32Array; share: number };
  /** Its floors from the highest drawn down: at what height each is drawn, and where it has ground */
  floors: { z: number; hasGround(x: number, y: number): boolean }[];
}

export interface ICamera {
  /** From the world to the canvas, column by column as WebGL takes it */
  matrix: Float32Array;
  /** The canvas's directions in the world: to its right, up it, and out of it towards the eye */
  right: Vector;
  up: Vector;
  eye: Vector;
  /** Where the eye is */
  position: Vector;
  /** A point's place on the canvas, in CSS pixels, and its distance */
  toScreen(x: number, y: number, z: number): Vector;
  /** CSS pixels per game unit at a distance */
  pixelsPerUnit(distance: number): number;
}

/** Half the angle the camera sees, in radians: narrow, so that the far side of the map is not much smaller than the near one */
const HALF_ANGLE = 0.26;
/** The room kept free around the whole map, in CSS pixels: above it for the players standing on its far edge, and their names */
const ROOM = { side: 14, top: 66, bottom: 14 };

const multiply = (a: Float32Array, b: Float32Array): Float32Array => {
  const out = new Float32Array(16);
  for (let column = 0; column < 4; column++) {
    for (let row = 0; row < 4; row++) {
      for (let k = 0; k < 4; k++) out[column * 4 + row] += a[k * 4 + row] * b[column * 4 + k];
    }
  }
  return out;
};

const mix = (from: number, to: number, share: number) => from + (to - from) * share;
const between = (value: number, least: number, most: number) => Math.min(most, Math.max(least, value));

/**
 * How far the middle of the canvas can be from the whole map's middle, as a share of the way to its edges: not at all
 * zoomed out, so that the whole map comes back without a jump, and as far as they are from twice the size on. A place
 * of the map under the pointer still stays there at every step of the wheel (half of this would do for it).
 */
const freedom = (zoom: number) => Math.min(1, 2 * (1 - 1 / zoom));

/**
 * The map seen from a hold's side, before the picture is enlarged and moved: places on it go from -1 to 1 across the
 * canvas and up it. Zooming and moving change only which part of this picture is shown, so what is under the pointer
 * stays there, on whichever floor it is.
 */
const pictureFrom = (world: IWorld, canvas: ICanvasSize, turn: number, tilt: number) => {
  const { width, height } = canvas;
  const focal = 1 / Math.tan(HALF_ANGLE);
  // Far enough to see the whole map from above, and for nothing of it, its floors apart, to be beside the camera
  const distance = Math.max(Math.max(world.halfHeight, (world.halfWidth * height) / width) * focal * 1.04, world.reach * 2);
  const near = distance * 0.05;
  const far = distance * 6;
  const [ct, st, cu, su] = [Math.cos(turn), Math.sin(turn), Math.cos(tilt), Math.sin(tilt)];
  const moved = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -world.x, -world.y, -world.z, 1]);
  const turned = new Float32Array([ct, st, 0, 0, -st, ct, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  const tilted = new Float32Array([1, 0, 0, 0, 0, cu, -su, 0, 0, su, cu, 0, 0, 0, -distance, 1]);
  const lens = new Float32Array([(focal * height) / width, 0, 0, 0, 0, focal, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, (2 * far * near) / (near - far), 0]);
  const seen = multiply(lens, multiply(tilted, multiply(turned, moved)));

  const [right, up, eye]: Vector[] = [[ct, -st, 0], [cu * st, cu * ct, su], [-su * st, -su * ct, cu]];

  // How much larger the whole map fills the canvas, and what is in its middle then
  const box = boxOf(seen, world.points);
  if (world.towards) {
    const other = boxOf(seen, world.towards.points);
    (Object.keys(box) as (keyof typeof box)[]).forEach((side) => (box[side] = mix(box[side], other[side], world.towards?.share ?? 0)));
  }
  const fit = Math.min(Math.max(0.2, 2 - (4 * ROOM.side) / width) / (box.right - box.left), Math.max(0.2, 2 - (2 * (ROOM.top + ROOM.bottom)) / height) / (box.top - box.bottom));
  const [wholeX, wholeY] = [(box.left + box.right) / 2, (box.bottom + box.top) / 2 + (ROOM.top - ROOM.bottom) / height / fit];
  return {
    seen,
    fit,
    focal,
    distance,
    right,
    up,
    eye,
    /** The place in the middle of the canvas, the nearest there can be to the one wanted */
    middleFor: ([x, y]: [number, number], zoom: number): [number, number] => {
      const free = freedom(zoom);
      return [
        between(x, wholeX + (box.left - wholeX) * free, wholeX + (box.right - wholeX) * free),
        between(y, wholeY + (Math.min(box.bottom, wholeY) - wholeY) * free, wholeY + (Math.max(box.top, wholeY) - wholeY) * free),
      ];
    },
    /** What is at a place of the picture: the ground of the highest floor seen there, or else the point there nearest to the map's middle */
    pointAt: ([x, y]: [number, number]): Vector => {
      const [across, along] = [(x * width) / (focal * height), y / focal];
      const [dx, dy, dz] = [0, 1, 2].map((i) => right[i] * across + up[i] * along - eye[i]);
      const at = (away: number): Vector => [world.x + eye[0] * distance + dx * away, world.y + eye[1] * distance + dy * away, world.z + eye[2] * distance + dz * away];
      for (const floor of world.floors) {
        const away = (floor.z - world.z - eye[2] * distance) / dz;
        if (!(away > near && away < far)) continue;
        const point = at(away);
        if (floor.hasGround(point[0], point[1])) return point;
      }
      return at(distance / (1 + across ** 2 + along ** 2));
    },
  };
};

/**
 * The camera over a map held so. `change` goes from 0, straight above with the main floor exactly where the flat map
 * draws it (`flat`), to 1, held as the person holds it: going from one view to the other is one movement.
 */
export const cameraFor = (world: IWorld, canvas: ICanvasSize, hold: IHold, change = 1, flat: IProjection | null = null): ICamera => {
  const { width, height } = canvas;
  const { seen, fit, focal, distance, right, up, eye, middleFor } = pictureFrom(world, canvas, hold.turn * change, hold.tilt * change);
  let scale = fit * hold.zoom;
  // Turning and tilting take the target elsewhere on the picture: it can be nearer to its edge than the zoom lets the middle be
  let [middleX, middleY] = middleFor(hold.target ? placeOf(seen, ...hold.target) : [0, 0], hold.zoom);
  if (flat && change < 1) {
    const [x, y] = flat.toCanvas(world.x, world.y);
    const flatScale = (flat.pixelsPerUnit * 2 * distance) / (height * focal);
    scale = mix(flatScale, scale, change);
    middleX = mix((1 - (2 * x) / width) / flatScale, middleX, change);
    middleY = mix(((2 * y) / height - 1) / flatScale, middleY, change);
  }
  const m = multiply(new Float32Array([scale, 0, 0, 0, 0, scale, 0, 0, 0, 0, 1, 0, -scale * middleX, -scale * middleY, 0, 1]), seen);
  const distanceOf = (x: number, y: number, z: number) => m[3] * x + m[7] * y + m[11] * z + m[15];
  return {
    matrix: m,
    right,
    up,
    eye,
    position: [world.x + eye[0] * distance, world.y + eye[1] * distance, world.z + eye[2] * distance],
    toScreen: (x, y, z) => {
      const [px, py] = placeOf(m, x, y, z);
      return [((px + 1) * width) / 2, ((1 - py) * height) / 2, distanceOf(x, y, z)];
    },
    pixelsPerUnit: (at) => (focal * scale * height) / 2 / at,
  };
};

/** Where a matrix puts a point: from -1 to 1 across the canvas and up it */
const placeOf = (m: Float32Array, x: number, y: number, z: number): [number, number] => {
  const distance = m[3] * x + m[7] * y + m[11] * z + m[15];
  return [(m[0] * x + m[4] * y + m[8] * z + m[12]) / distance, (m[1] * x + m[5] * y + m[9] * z + m[13]) / distance];
};

const boxOf = (m: Float32Array, points: Float32Array) => {
  const box = { left: Infinity, right: -Infinity, bottom: Infinity, top: -Infinity };
  // At every frame, for some 400 points: without an array for each
  for (let i = 0; i < points.length; i += 3) {
    const px = points[i];
    const py = points[i + 1];
    const pz = points[i + 2];
    const distance = m[3] * px + m[7] * py + m[11] * pz + m[15];
    const x = (m[0] * px + m[4] * py + m[8] * pz + m[12]) / distance;
    const y = (m[1] * px + m[5] * py + m[9] * pz + m[13]) / distance;
    if (x < box.left) box.left = x;
    if (x > box.right) box.right = x;
    if (y < box.bottom) box.bottom = y;
    if (y > box.top) box.top = y;
  }
  return box;
};

/** The map turned and tilted by so many radians */
export const heldTurned = (hold: IHold, turn: number, tilt: number): IHold => ({ ...hold, turn: hold.turn + turn, tilt: between(hold.tilt + tilt, TILTS.least, TILTS.most) });

/**
 * The map zoomed `times`, with what was under the place `from` of the canvas now under `to`: a step of the wheel (the
 * same place), a pinch, a drag with two fingers. Zoomed all the way out the whole map is in the middle again; `most` is
 * as far in as it goes.
 */
export const heldMoved = (world: IWorld, canvas: ICanvasSize, hold: IHold, from: [number, number], to: [number, number], times: number, most = MOST_ZOOM): IHold => {
  const zoom = between(hold.zoom * times, 1, most);
  if (zoom <= 1) return { ...hold, zoom: 1, target: null };
  const { seen, fit, middleFor, pointAt } = pictureFrom(world, canvas, hold.turn, hold.tilt);
  const middle = middleFor(hold.target ? placeOf(seen, ...hold.target) : [0, 0], hold.zoom);
  // From the middle of the canvas to a place on it, as far as it is on the picture enlarged so many times
  const reachOf = ([x, y]: [number, number], times: number) => [((2 * x) / canvas.width - 1) / (fit * times), (1 - (2 * y) / canvas.height) / (fit * times)];
  const [before, after] = [reachOf(from, hold.zoom), reachOf(to, zoom)];
  // Any point there gives the same picture; the ground there is what the map then turns around
  return { ...hold, zoom, target: pointAt(middleFor([middle[0] + before[0] - after[0], middle[1] + before[1] - after[1]], zoom)) };
};
