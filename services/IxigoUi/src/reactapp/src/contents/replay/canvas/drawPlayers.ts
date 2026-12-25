import { teamColor } from "../constants";
import { FloorMark, IFloorMarks, ONE_FLOOR, opacityOf } from "../floors/FloorView";
import { IPlayerSample } from "../playback/replayIndex";
import { BACKGROUND } from "./drawMap";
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
/** How much of their opacity the name, the weapon and the bomb of a player on another floor keep */
export const ELSEWHERE_LABEL = 0.75;

/** Longer names are cut, so that one name cannot run across the map */
const MAX_NAME_LENGTH = 16;
export const shortName = (name: string): string => (name.length > MAX_NAME_LENGTH ? `${name.slice(0, MAX_NAME_LENGTH - 1)}\u2026` : name);

/** A player's name with the weapon in hand above it: the middle of its foot on the canvas, and how wide it is */
export interface IPlayerLabel {
  name: string;
  weapon: number | null;
  isShooting: boolean;
  x: number;
  y: number;
  width: number;
  opacity: number;
}

/** The names' font: once before a frame's names are measured and drawn, since setting it again for each costs as much as drawing it */
export const setLabelFont = (ctx: CanvasRenderingContext2D, canvas: ICanvasSize) => {
  ctx.font = `${nameFontSize(dotRadius(canvas))}px Roboto, Helvetica, Arial, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "bottom";
};

/** How high a name is with its weapon above it */
export const labelHeight = (canvas: ICanvasSize): number => {
  const r = dotRadius(canvas);
  return nameFontSize(r) + 2 + iconBox(r).height;
};

/** The label of a player over a point, with the names' font set: kept inside the canvas, so a name or an icon at the edge is not cut */
export const labelOf = (ctx: CanvasRenderingContext2D, sample: IPlayerSample, canvas: ICanvasSize, x: number, shooting: Map<number, number>): Omit<IPlayerLabel, "y" | "opacity"> => {
  const name = shortName(sample.name);
  const width = Math.max(ctx.measureText(name).width, iconBox(dotRadius(canvas)).width);
  return { name, weapon: sample.weapon, isShooting: shooting.has(sample.index), width, x: Math.min(Math.max(x, width / 2 + 2), canvas.width - width / 2 - 2) };
};

/** Every name, then every weapon over the names, with the names' font set: in white, in yellow while it shoots */
export const drawLabels = (ctx: CanvasRenderingContext2D, labels: IPlayerLabel[], canvas: ICanvasSize, icons: WeaponIcons | null) => {
  const r = dotRadius(canvas);
  const box = iconBox(r);
  ctx.fillStyle = "#fff";
  ctx.shadowColor = "#000";
  ctx.shadowBlur = NAME_SHADOW;
  for (const label of labels) {
    ctx.globalAlpha = label.opacity;
    ctx.fillText(label.name, label.x, label.y);
  }
  ctx.shadowBlur = 0;
  if (icons) {
    for (const label of labels) {
      ctx.globalAlpha = label.opacity;
      icons.draw(ctx, label.weapon, label.x, label.y - nameFontSize(r) - 2, box.width, box.height, label.isShooting ? SHOT_COLOR : ICON_COLOR);
    }
  }
  ctx.globalAlpha = 1;
};

/**
 * Each living player: a dot in the team's colour, a line where they look, the name above and the
 * weapon in hand above the name. A player shooting (in `shooting`: player index to the bullet's yaw)
 * has a flash at the end of the line, pointing where the bullet went, and the weapon in yellow. Every
 * name and icon is drawn first and every dot over them, so they never hide another player's dot. On a map
 * with several floors a player on another one than the floor shown is a hollow circle with an arrow beside
 * it, up or down, under the name and the weapon a little fainter (IX-015). The `chosen` one has a white ring.
 */
export const drawPlayers = (
  ctx: CanvasRenderingContext2D,
  samples: IPlayerSample[],
  projection: IProjection,
  canvas: ICanvasSize,
  icons: WeaponIcons | null = null,
  shooting: Map<number, number> = new Map(),
  marks: IFloorMarks = ONE_FLOOR,
  chosen: number | null = null
) => {
  const r = dotRadius(canvas);
  setLabelFont(ctx, canvas);
  const labels = samples.map((sample) => {
    const [x, y] = projection.toCanvas(sample.x, sample.y);
    const opacity = marks.player(sample.index) === 0 ? 1 : ELSEWHERE_LABEL;
    return { ...labelOf(ctx, sample, canvas, x, shooting), y: y - r - 3, opacity };
  });
  drawLabels(ctx, labels, canvas, icons);

  for (const sample of samples) {
    const [x, y] = projection.toCanvas(sample.x, sample.y);
    const color = teamColor(sample.team);
    // Yaw grows counter-clockwise from +X; the canvas's y axis points down
    const angle = (sample.yaw * Math.PI) / 180;

    const tipX = x + Math.cos(angle) * r * 2.6;
    const tipY = y - Math.sin(angle) * r * 2.6;
    const bulletYaw = shooting.get(sample.index);
    const mark = marks.player(sample.index);
    if (bulletYaw !== undefined) {
      ctx.globalAlpha = opacityOf(mark);
      drawFlash(ctx, tipX, tipY, (bulletYaw * Math.PI) / 180, r);
      ctx.globalAlpha = 1;
    }

    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(1.5, r / 3);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(tipX, tipY);
    ctx.stroke();

    ctx.fillStyle = mark === 0 ? color : BACKGROUND;
    ctx.strokeStyle = mark === 0 ? "#000" : color;
    ctx.lineWidth = mark === 0 ? DOT_OUTLINE : Math.max(2, r / 3);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    if (mark !== 0) drawFloorArrow(ctx, x, y, r, mark);
    if (sample.index === chosen) {
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, r + 4, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
};

/** Beside a player on another floor, on the right: a white triangle pointing up for a floor above, down for one below */
function drawFloorArrow(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, mark: FloorMark) {
  const half = Math.max(3.5, r * 0.75);
  const left = x + r + Math.max(3, r * 0.5);
  const base = y + mark * half;
  ctx.fillStyle = "#fff";
  ctx.strokeStyle = "#000";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(left, base);
  ctx.lineTo(left + 2 * half, base);
  ctx.lineTo(left + half, y - mark * half);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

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
