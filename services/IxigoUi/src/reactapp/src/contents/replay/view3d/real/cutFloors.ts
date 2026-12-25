import { IReplayPlayer } from "../../../../services/dem-manager";
import { IRadar } from "../../../../services/radars";
import { isInPlay } from "../../canvas/projection";
import { INavArea } from "../../floor/navMesh";
import { IMapFloor } from "../../floors/mapFloors";
import { floorOfPoint } from "../ground";
import { ICutFloors } from "./RealMap";

/** The side of the squares the floors' heights are kept for, in game units */
const SQUARE = 16;
/** The ground goes on this far beyond the mesh, so that the walls around it are cut as it is: a map's, and a building's upper floor's */
const AROUND = { map: 560, building: 112 };
/** Two storeys of one floor are at least this far apart, in game units */
const STOREY = 80;
/** Where the players have been is kept by squares of this side, and heights of as much */
const BEEN = 64;
/** One position a second for each player is plenty to tell */
const SAMPLE_FRAMES = 8;
const NOTHING = -1e6;
/** Where the ground ends, in the fraction of a height that says how far away it is */
export const EDGE = 0.9;
/** As far down and up as a floor goes that says no end */
const ENDLESS = 1e5;

type RadarPlace = Pick<IRadar, "pos_x" | "pos_y" | "scale" | "width" | "height" | "floors_within">;
type Track = Pick<IReplayPlayer, "x" | "y" | "z" | "alive" | "team">;

const keyOf = (x: number, y: number, z: number) => `${Math.floor(x / BEEN)},${Math.floor(y / BEEN)},${Math.floor(z / BEEN)}`;

/** Whether anybody was at a place in the replay */
export const placesBeen = (players: Track[], frameCount: number): Set<string> => {
  const been = new Set<string>();
  for (const player of players) {
    for (let f = 0; f < frameCount; f += SAMPLE_FRAMES) {
      const [x, y, z] = [player.x[f], player.y[f], player.z[f]];
      if (x === null || y === null || z === null || x === undefined || y === undefined || z === undefined || !isInPlay(player as IReplayPlayer, f)) continue;
      been.add(keyOf(x, y, z));
      // Over the edge between two heights, both
      been.add(keyOf(x, y, z + 20));
    }
  }
  return been;
};

const wasBeen = (area: INavArea, been: Set<string>): boolean => {
  const z = (area.minZ + area.maxZ) / 2;
  for (let x = area.minX; x <= area.maxX + BEEN; x += BEEN) {
    for (let y = area.minY; y <= area.maxY + BEEN; y += BEEN) if (been.has(keyOf(Math.min(x, area.maxX), Math.min(y, area.maxY), z))) return true;
  }
  return false;
};

/**
 * The heights of the ground for the cut from above, floor by floor, over the whole of the real map (`within`): all that is
 * too far above them is taken away. Where a floor has a storey over another, the upper one counts when somebody was on it
 * in this replay: a roof one could walk on, but nobody did, would hide the rooms under it.
 */
export const cutFloors = (areas: INavArea[], radar: RadarPlace, floors: IMapFloor[], been: Set<string>, within: { min: number[]; max: number[] }): ICutFloors => {
  // A margin, or the skyline around some maps would make the grid a hundred times the map
  const [width, height] = [radar.width * radar.scale, radar.height * radar.scale];
  const west = Math.max(within.min[0], radar.pos_x - width / 4);
  const south = Math.max(within.min[1], radar.pos_y - height * 1.25);
  const across = Math.max(1, Math.ceil((Math.min(within.max[0], radar.pos_x + width * 1.25) - west) / SQUARE));
  const along = Math.max(1, Math.ceil((Math.min(within.max[1], radar.pos_y + height / 4) - south) / SQUARE));
  const main = Math.max(0, floors.findIndex((floor) => floor.number === 0));
  const count = Math.max(1, floors.length);
  const grids = Array.from({ length: count }, () => new Float32Array(across * along).fill(NOTHING));
  const beenAt = Array.from({ length: count }, () => new Uint8Array(across * along));
  for (const area of areas) {
    const z = (area.minZ + area.maxZ) / 2;
    const floor = floorOfPoint(radar, floors, (area.minX + area.maxX) / 2, (area.minY + area.maxY) / 2, z + 1);
    const isBeen = wasBeen(area, been) ? 1 : 0;
    const [grid, known] = [grids[floor], beenAt[floor]];
    const [x0, x1] = [Math.max(0, Math.floor((area.minX - west) / SQUARE)), Math.min(across - 1, Math.floor((area.maxX - west) / SQUARE))];
    const [y0, y1] = [Math.max(0, Math.floor((area.minY - south) / SQUARE)), Math.min(along - 1, Math.floor((area.maxY - south) / SQUARE))];
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const i = y * across + x;
        if (grid[i] !== NOTHING && !isRather(z, isBeen, grid[i], known[i])) continue;
        grid[i] = z;
        known[i] = isBeen;
      }
    }
  }
  const isBuilding = radar.floors_within !== undefined;
  grids.forEach((grid, floor) => widen(grid, across, along, Math.round((isBuilding && floor !== main ? AROUND.building : AROUND.map) / SQUARE)));
  const within_ = radar.floors_within;
  return {
    across,
    along,
    area: [west, south, across * SQUARE, along * SQUARE],
    grids,
    heights: floors.length > 0 ? floors.map(({ from, to }): [number, number] => [Math.max(-ENDLESS, from), Math.min(ENDLESS, to)]) : [[-ENDLESS, ENDLESS]],
    box:
      floors.length < 2
        ? [1, 1, 0, 0]
        : within_
        ? [radar.pos_x + within_[0] * radar.scale, radar.pos_y - within_[3] * radar.scale, radar.pos_x + within_[2] * radar.scale, radar.pos_y - within_[1] * radar.scale]
        : [-ENDLESS, -ENDLESS, ENDLESS, ENDLESS],
    main,
  };
};

/** Whether a height counts rather than the one known at the same place */
const isRather = (z: number, isBeen: number, before: number, wasBefore: number): boolean => {
  if (Math.abs(z - before) < STOREY) return z > before;
  if (isBeen !== wasBefore) return isBeen > wasBefore;
  return isBeen ? z > before : z < before;
};

/**
 * The ground's height goes on around it, so many squares: at each place the nearest ground's, the higher of two as near.
 * A height is kept whole, and in its fraction how far from the ground the place is, EDGE where it ends: the shader has the
 * edge run smoothly between the squares.
 */
const widen = (grid: Float32Array, across: number, along: number, squares: number) => {
  // How far each place's nearest ground is, across and along (Danielsson's two sweeps)
  const FAR = 1e4;
  const dx = new Float32Array(grid.length);
  const dy = new Float32Array(grid.length);
  const heights = Float32Array.from(grid);
  for (let i = 0; i < grid.length; i++) if (grid[i] === NOTHING) dx[i] = dy[i] = FAR;
  const compare = (i: number, x: number, y: number, ox: number, oy: number) => {
    if (x + ox < 0 || x + ox >= across || y + oy < 0 || y + oy >= along) return;
    const j = i + oy * across + ox;
    const [nx, ny] = [dx[j] - ox, dy[j] - oy];
    const [there, here] = [nx * nx + ny * ny, dx[i] * dx[i] + dy[i] * dy[i]];
    if (there > here || (there === here && heights[j] <= heights[i])) return;
    dx[i] = nx;
    dy[i] = ny;
    heights[i] = heights[j];
  };
  for (const way of [1, -1]) {
    for (let row = 0; row < along; row++) {
      const y = way === 1 ? row : along - 1 - row;
      for (let column = 0; column < across; column++) {
        const x = way === 1 ? column : across - 1 - column;
        const i = y * across + x;
        compare(i, x, y, -way, 0);
        for (const ox of [-1, 0, 1]) compare(i, x, y, ox, -way);
      }
      for (let column = 0; column < across; column++) {
        const x = way === 1 ? across - 1 - column : column;
        compare(y * across + x, x, y, way, 0);
      }
    }
  }
  for (let i = 0; i < grid.length; i++) {
    const far = Math.hypot(dx[i], dy[i]);
    // A little beyond the edge too, for it to run between two squares
    grid[i] = far > squares + 2 ? NOTHING : Math.round(heights[i]) + Math.min(0.99, (far / squares) * EDGE);
  }
};
