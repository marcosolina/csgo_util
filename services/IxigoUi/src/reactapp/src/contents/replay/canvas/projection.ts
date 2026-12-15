import { IReplayPlayer } from "../../../services/dem-manager";
import { IRadar } from "../../../services/radars";
import { TEAM_CT, TEAM_T } from "../../../services/dem-manager/replayInterfaces";

/** The canvas, in CSS pixels: the map is fitted inside it, as large as it can be */
export interface ICanvasSize {
  width: number;
  height: number;
}

/** Turns game coordinates into canvas pixels */
export interface IProjection {
  toCanvas(x: number, y: number): [number, number];
  /** Canvas pixels per game unit */
  pixelsPerUnit: number;
}

export interface IWorldBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

/** Where the radar picture goes on the canvas, as large as fits and centred: [left, top, width, height] */
export const radarRect = (radar: IRadar, canvas: ICanvasSize): [number, number, number, number] => {
  const fit = Math.min(canvas.width / radar.width, canvas.height / radar.height);
  const width = radar.width * fit;
  const height = radar.height * fit;
  return [(canvas.width - width) / 2, (canvas.height - height) / 2, width, height];
};

/**
 * A game position lands on the radar pixel ((x - pos_x) / scale, (pos_y - y) / scale) of the picture's
 * own size, then on the canvas where radarRect draws the picture.
 */
export const radarProjection = (radar: IRadar, canvas: ICanvasSize): IProjection => {
  const [left, top, width] = radarRect(radar, canvas);
  const fit = width / radar.width;
  return {
    toCanvas: (x, y) => [left + ((x - radar.pos_x) / radar.scale) * fit, top + ((radar.pos_y - y) / radar.scale) * fit],
    pixelsPerUnit: fit / radar.scale,
  };
};

/** The area the players covered, as large as fits with a margin, centred, north up as on the radars */
export const boundsProjection = (bounds: IWorldBounds, canvas: ICanvasSize, marginRatio = 0.04): IProjection => {
  const spanX = Math.max(bounds.maxX - bounds.minX, 1);
  const spanY = Math.max(bounds.maxY - bounds.minY, 1);
  const k = Math.min((canvas.width * (1 - 2 * marginRatio)) / spanX, (canvas.height * (1 - 2 * marginRatio)) / spanY);
  const offsetX = (canvas.width - spanX * k) / 2;
  const offsetY = (canvas.height - spanY * k) / 2;
  return {
    toCanvas: (x, y) => [offsetX + (x - bounds.minX) * k, offsetY + (bounds.maxY - y) * k],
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
