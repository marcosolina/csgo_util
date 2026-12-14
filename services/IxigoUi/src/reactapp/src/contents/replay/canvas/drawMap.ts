import { IReplay } from "../../../services/dem-manager";
import { IRadar } from "../../../services/radars";
import { ICanvasSize, IProjection, isInPlay, radarRect } from "./projection";

const BACKGROUND = "#121212";

/** The radar picture, as large as fits, centred */
export const drawRadar = (ctx: CanvasRenderingContext2D, image: HTMLImageElement, radar: IRadar, canvas: ICanvasSize) => {
  ctx.fillStyle = BACKGROUND;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const [left, top, width, height] = radarRect(radar, canvas);
  ctx.drawImage(image, left, top, width, height);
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
