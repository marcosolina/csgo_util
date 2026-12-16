import { teamColor } from "../constants";
import { IDeath, IPlayerSample } from "../playback/replayIndex";
import { ICanvasSize, IInsets, IProjection } from "./projection";
import { ICON_OUTLINE, WeaponIcons } from "./weaponIcons";

/** Sizes follow the canvas, so the map reads the same on a phone and on a large screen */
export const dotRadius = (canvas: ICanvasSize) => Math.max(4, Math.min(canvas.width, canvas.height) / 110);

/** The weapon icon's box above the name: 20 to 36 CSS pixels wide, 0.45 of that high */
export const iconBox = (r: number): { width: number; height: number } => {
  const width = Math.min(36, Math.max(20, r * 4));
  return { width, height: width * 0.45 };
};

/** The names' font size, in CSS pixels, for a dot of radius r */
const nameFontSize = (r: number) => Math.max(10, Math.round(r * 1.6));
/** The blur of the names' shadow, which reaches past their glyphs */
const NAME_SHADOW = 3;
/** The width of the dots' black outline, half of it outside the dot */
const DOT_OUTLINE = 1.5;

/**
 * The room the map keeps free along the canvas's edges (IX-054), so that a player at the edge of the area
 * the map is fitted to keeps the name and the weapon icon drawn above the dot, and the dot itself: no more
 * than they take, since this room can cost the map size. Above: the dot, the gap to the name, the name, the
 * gap to the icon, the icon's box, its outline, and half a pixel for the icon's snap to the screen's pixels
 * (the names' shadow stays under the icon, and reaches less high than the icon's box without one). The
 * sides and the bottom: the dot and its outline.
 */
export const labelInsets = (canvas: ICanvasSize): IInsets => {
  const r = dotRadius(canvas);
  const above = r + 3 + nameFontSize(r) + 2 + iconBox(r).height + ICON_OUTLINE + 0.5;
  const side = r + DOT_OUTLINE / 2;
  return { top: Math.ceil(above), right: Math.ceil(side), bottom: Math.ceil(side), left: Math.ceil(side) };
};

/** The colour of a shot: the flash at the gun and the weapon icon while shooting */
export const SHOT_COLOR = "#ffd54f";
const ICON_COLOR = "#fff";

/** Longer names are cut, so that one name cannot run across the map */
const MAX_NAME_LENGTH = 16;
export const shortName = (name: string): string => (name.length > MAX_NAME_LENGTH ? `${name.slice(0, MAX_NAME_LENGTH - 1)}\u2026` : name);

/**
 * Each living player: a dot in the team's colour, a line where they look, the name above and the
 * weapon in hand above the name. A player shooting (in `shooting`: player index to the bullet's yaw)
 * has a flash at the end of the line, pointing where the bullet went, and the weapon in yellow. Every
 * name and icon is drawn first and every dot over them, so they never hide another player's dot.
 */
export const drawPlayers = (
  ctx: CanvasRenderingContext2D,
  samples: IPlayerSample[],
  projection: IProjection,
  canvas: ICanvasSize,
  icons: WeaponIcons | null = null,
  shooting: Map<number, number> = new Map()
) => {
  const r = dotRadius(canvas);
  const fontSize = nameFontSize(r);
  const box = iconBox(r);
  ctx.font = `${fontSize}px Roboto, Helvetica, Arial, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "bottom";
  const labels = samples.map((sample) => {
    const [x, y] = projection.toCanvas(sample.x, sample.y);
    const name = shortName(sample.name);
    // Kept inside the canvas, so a name or an icon at the edge is not cut
    const half = Math.max(ctx.measureText(name).width, box.width) / 2;
    return { sample, name, x: Math.min(Math.max(x, half + 2), canvas.width - half - 2), y: y - r - 3 };
  });
  ctx.fillStyle = "#fff";
  ctx.shadowColor = "#000";
  ctx.shadowBlur = NAME_SHADOW;
  for (const label of labels) ctx.fillText(label.name, label.x, label.y);
  ctx.shadowBlur = 0;
  if (icons) {
    for (const label of labels) {
      const fill = shooting.has(label.sample.index) ? SHOT_COLOR : ICON_COLOR;
      icons.draw(ctx, label.sample.weapon, label.x, label.y - fontSize - 2, box.width, box.height, fill);
    }
  }

  for (const sample of samples) {
    const [x, y] = projection.toCanvas(sample.x, sample.y);
    const color = teamColor(sample.team);
    // Yaw grows counter-clockwise from +X; the canvas's y axis points down
    const angle = (sample.yaw * Math.PI) / 180;

    const tipX = x + Math.cos(angle) * r * 2.6;
    const tipY = y - Math.sin(angle) * r * 2.6;
    const bulletYaw = shooting.get(sample.index);
    if (bulletYaw !== undefined) drawFlash(ctx, tipX, tipY, (bulletYaw * Math.PI) / 180, r);

    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(1.5, r / 3);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(tipX, tipY);
    ctx.stroke();

    ctx.fillStyle = color;
    ctx.strokeStyle = "#000";
    ctx.lineWidth = DOT_OUTLINE;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
};

/** The muzzle flash: a short yellow cone from the end of the facing line, along the bullet's direction */
function drawFlash(ctx: CanvasRenderingContext2D, x: number, y: number, angle: number, r: number) {
  const length = r * 2;
  const spread = 0.38;
  ctx.fillStyle = SHOT_COLOR;
  ctx.strokeStyle = "rgba(0, 0, 0, 0.7)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + Math.cos(angle - spread) * length, y - Math.sin(angle - spread) * length);
  ctx.lineTo(x + Math.cos(angle) * length * 1.2, y - Math.sin(angle) * length * 1.2);
  ctx.lineTo(x + Math.cos(angle + spread) * length, y - Math.sin(angle + spread) * length);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

/** Each death of the round so far: an X in the team's colour where the player died */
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
