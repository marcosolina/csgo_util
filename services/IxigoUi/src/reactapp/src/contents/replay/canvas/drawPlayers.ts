import { teamColor } from "../constants";
import { IDeath, IPlayerSample } from "../playback/replayIndex";
import { ICanvasSize, IProjection } from "./projection";

/** Sizes follow the canvas, so the map reads the same on a phone and on a large screen */
const dotRadius = (canvas: ICanvasSize) => Math.max(4, Math.min(canvas.width, canvas.height) / 110);

/** Longer names are cut, so that one name cannot run across the map */
const MAX_NAME_LENGTH = 16;
export const shortName = (name: string): string => (name.length > MAX_NAME_LENGTH ? `${name.slice(0, MAX_NAME_LENGTH - 1)}\u2026` : name);

/**
 * Each living player: a dot in the team's colour, a line where they look, the name above. Every name is
 * drawn first and every dot over them, so a name never hides another player's dot.
 */
export const drawPlayers = (ctx: CanvasRenderingContext2D, samples: IPlayerSample[], projection: IProjection, canvas: ICanvasSize) => {
  const r = dotRadius(canvas);
  ctx.font = `${Math.max(10, Math.round(r * 1.6))}px Roboto, Helvetica, Arial, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "bottom";
  ctx.fillStyle = "#fff";
  ctx.shadowColor = "#000";
  ctx.shadowBlur = 3;
  for (const sample of samples) {
    const [x, y] = projection.toCanvas(sample.x, sample.y);
    const name = shortName(sample.name);
    // Kept inside the canvas, so a name at the edge is not cut
    const half = ctx.measureText(name).width / 2;
    const labelX = Math.min(Math.max(x, half + 2), canvas.width - half - 2);
    ctx.fillText(name, labelX, y - r - 3);
  }
  ctx.shadowBlur = 0;

  for (const sample of samples) {
    const [x, y] = projection.toCanvas(sample.x, sample.y);
    const color = teamColor(sample.team);
    // Yaw grows counter-clockwise from +X; the canvas's y axis points down
    const angle = (sample.yaw * Math.PI) / 180;

    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(1.5, r / 3);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(angle) * r * 2.6, y - Math.sin(angle) * r * 2.6);
    ctx.stroke();

    ctx.fillStyle = color;
    ctx.strokeStyle = "#000";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
};

/** Each death of the round so far: an X in the team's colour where the player was last alive */
export const drawDeaths = (ctx: CanvasRenderingContext2D, deaths: IDeath[], projection: IProjection, canvas: ICanvasSize) => {
  const r = dotRadius(canvas);
  const width = Math.max(2, r / 2.5);
  for (const death of deaths) {
    const [x, y] = projection.toCanvas(death.x, death.y);
    const cross = () => {
      ctx.beginPath();
      ctx.moveTo(x - r, y - r);
      ctx.lineTo(x + r, y + r);
      ctx.moveTo(x + r, y - r);
      ctx.lineTo(x - r, y + r);
      ctx.stroke();
    };
    // A dark outline first, so the mark reads on the radar and on the bright walked area alike
    ctx.strokeStyle = "#000";
    ctx.lineWidth = width + 3;
    cross();
    ctx.strokeStyle = teamColor(death.team);
    ctx.lineWidth = width;
    cross();
  }
};
