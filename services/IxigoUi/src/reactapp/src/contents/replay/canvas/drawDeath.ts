import { teamColor } from "../constants";
import { IFloorMarks, ONE_FLOOR } from "../floors/FloorView";
import { IDeath } from "../playback/replayIndex";
import { dotRadius } from "./drawPlayers";
import { forgetWhenLost } from "./lostCanvases";
import { ICanvasSize, IProjection } from "./projection";

/** From the head to the feet, in dot radii */
const BODY_LENGTH = 7;
/** At least this long, in CSS pixels, so that a phone shows a body and not a blot */
const BODY_MIN = 32;
/** The outline's widths, as shares of the body's length: a limb, the chalk on each side of it, the dark edge around the chalk */
const LIMB = 0.075;
const CHALK = 0.042;
const EDGE = 0.025;
/** On a phone the chalk stays at least this wide, in CSS pixels */
const CHALK_MIN = 1;

type Point = [number, number];
/**
 * The body from above, lying on its back, in shares of its length: across, then from the middle towards the feet.
 */
const LINES: Point[][] = [
  [[0.01, -0.34], [0, -0.22]],
  // The trunk: its outline, whose inside the width fills
  [[-0.055, -0.2], [0.055, -0.2], [0.045, 0.06], [-0.045, 0.06], [-0.055, -0.2]],
  [[-0.06, -0.21], [-0.26, -0.21], [-0.32, -0.41]],
  [[0.06, -0.21], [0.25, -0.08], [0.41, -0.17]],
  [[-0.045, 0.07], [-0.16, 0.27], [-0.1, 0.48]],
  [[0.045, 0.07], [0.21, 0.24], [0.19, 0.47]],
];
const HEAD: { at: Point; radius: number } = { at: [0.01, -0.4], radius: 0.036 };

const CHALK_COLOR = "#f5f5f5";
/** What is on another floor is darker, as the floor is: colours, not opacity, since the outline's layers lie over each other */
const CHALK_DARK = "#8c8c8c";
const EDGE_COLOR = "#000";

/** A colour mixed with black: `share` of it is kept */
const darker = (color: string, share: number): string => {
  const named: Record<string, string> = { orange: "#ffa500" };
  const hex = named[color] ?? color;
  const channel = (i: number) => Math.round(parseInt(hex.slice(i, i + 2), 16) * share);
  return `rgb(${channel(1)}, ${channel(3)}, ${channel(5)})`;
};

/** Draws the outline around the origin, the feet down */
const drawBody = (g: CanvasRenderingContext2D, length: number, chalkColor: string, inside: string) => {
  const limb = length * LIMB;
  const chalk = Math.max(CHALK_MIN, length * CHALK);
  g.lineCap = "round";
  g.lineJoin = "round";
  // One path stroked whole, so that no limb is seen through another
  const layer = (width: number, color: string) => {
    g.strokeStyle = color;
    g.lineWidth = width;
    g.beginPath();
    for (const line of LINES) line.forEach(([across, down], i) => (i === 0 ? g.moveTo(across * length, down * length) : g.lineTo(across * length, down * length)));
    const [headX, headY] = [HEAD.at[0] * length, HEAD.at[1] * length];
    g.moveTo(headX + HEAD.radius * length, headY);
    g.arc(headX, headY, HEAD.radius * length, 0, Math.PI * 2);
    g.stroke();
  };
  layer(limb + 2 * (chalk + length * EDGE), EDGE_COLOR);
  layer(limb + 2 * chalk, chalkColor);
  layer(limb, inside);
};

/** The side of a body's picture, in body lengths: the widest layer reaches past the feet */
const PICTURE_SIDE = 1.2;
/** The pictures are this much finer than the screen, since they are turned as they are put on the map */
const FINER = 2;
/** The bodies' pictures at one size: one for each side, here and on another floor */
let pictures: { size: string; made: Map<string, HTMLCanvasElement | null> } = { size: "", made: new Map() };
forgetWhenLost(() => pictures.made.clear());

/** A body's picture, made once for a size: stroking up to ten outlines at every frame was most of what this iteration added to playing at 8x */
const bodyPicture = (length: number, chalkColor: string, inside: string): HTMLCanvasElement | null => {
  const scale = (window.devicePixelRatio || 1) * FINER;
  const size = `${length}|${scale}`;
  if (pictures.size !== size) pictures = { size, made: new Map() };
  const key = `${chalkColor}|${inside}`;
  const made = pictures.made.get(key);
  if (made !== undefined) return made;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = Math.ceil(length * PICTURE_SIDE * scale);
  // What the automated tests know the picture by, to read the outline drawn on it
  canvas.setAttribute("data-testid", "replay-body");
  const g = canvas.getContext("2d");
  if (g) {
    g.setTransform(scale, 0, 0, scale, canvas.width / 2, canvas.height / 2);
    drawBody(g, length, chalkColor, inside);
  }
  pictures.made.set(key, g && canvas);
  return g && canvas;
};

/** A side's chalk outline as a picture this many pixels wide, the head at its top, for the ground of the 3D view */
export const chalkPicture = (team: number, side: number): HTMLCanvasElement | null => {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = side;
  const g = canvas.getContext("2d");
  if (!g) return null;
  g.translate(side / 2, side / 2);
  drawBody(g, side / PICTURE_SIDE, CHALK_COLOR, darker(teamColor(team), 0.7));
  return canvas;
};

/**
 * Each death of the round so far (IX-015): the chalk outline of a body where the player died, white around the
 * side's colour, the head away from where they looked, as they fell on their back.
 */
export const drawDeaths = (ctx: CanvasRenderingContext2D, deaths: IDeath[], projection: IProjection, canvas: ICanvasSize, marks: IFloorMarks = ONE_FLOOR) => {
  const length = Math.max(BODY_MIN, dotRadius(canvas) * BODY_LENGTH);
  for (const death of deaths) {
    const [x, y] = projection.toCanvas(death.x, death.y);
    const here = marks.point(death.x, death.y, death.z) === 0;
    const picture = bodyPicture(length, here ? CHALK_COLOR : CHALK_DARK, darker(teamColor(death.team), here ? 0.7 : 0.35));
    if (!picture) continue;
    // The feet point where the player looked: yaw grows counter-clockwise from +X, the canvas's y axis points down
    const yaw = (death.yaw * Math.PI) / 180;
    const [cos, sin] = [Math.cos(yaw), -Math.sin(yaw)];
    const side = picture.width / ((window.devicePixelRatio || 1) * FINER);
    ctx.save();
    ctx.transform(sin, -cos, cos, sin, x, y);
    ctx.drawImage(picture, -side / 2, -side / 2, side, side);
    ctx.restore();
  }
};
