import { CT_COLOR } from "../constants";
import { IFloorMarks, ONE_FLOOR, opacityOf } from "../floors/FloorView";
import { BOMB_TIMER_SECONDS, IBombState } from "../playback/bombState";
import { IPlayerSample } from "../playback/replayIndex";
import { dotRadius, ELSEWHERE_LABEL } from "./drawPlayers";
import { bodyOn, ICanvasSize, IProjection, scaleOn } from "./projection";
import { WeaponIcons } from "./weaponIcons";

const C4_ITEM = 49;
const BOMB_COLOR = "#ff5252";
/** How far the explosion's ring reaches, in world units, and how long it shows */
const EXPLOSION_UNITS = 500;
const EXPLOSION_SECONDS = 1.5;

/** The C4 icon, or a red square when the icons are not loaded, centred on a point */
function drawC4(ctx: CanvasRenderingContext2D, icons: WeaponIcons | null, x: number, y: number, size: number, color: string) {
  if (icons && icons.draw(ctx, C4_ITEM, x, y + size * 0.5, size * 1.6, size, color)) return;
  ctx.fillStyle = color;
  ctx.strokeStyle = "#000";
  ctx.lineWidth = 1.5;
  ctx.fillRect(x - size / 2, y - size / 2, size, size);
  ctx.strokeRect(x - size / 2, y - size / 2, size, size);
}

/** An arc around a dot for a plant's or a defuse's progress; dashed and grey when it stopped short */
function drawProgress(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, progress: number, color: string, stopped: boolean, width: number) {
  ctx.lineCap = "round";
  ctx.strokeStyle = "rgba(0, 0, 0, 0.6)";
  ctx.lineWidth = width + 2;
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = stopped ? "#9e9e9e" : color;
  ctx.lineWidth = width;
  ctx.setLineDash(stopped ? [3, 3] : []);
  ctx.beginPath();
  ctx.arc(x, y, radius, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0.02, progress));
  ctx.stroke();
  ctx.setLineDash([]);
}

/** Under the players: a bomb lying on the ground, the planted bomb with its countdown, the explosion; fainter on another floor */
export const drawBombOnMap = (ctx: CanvasRenderingContext2D, state: IBombState, icons: WeaponIcons | null, projection: IProjection, canvas: ICanvasSize, marks: IFloorMarks = ONE_FLOOR) => {
  const r = dotRadius(canvas);
  ctx.save();
  if (state.dropped) {
    ctx.globalAlpha = opacityOf(marks.point(state.dropped.x, state.dropped.y, state.dropped.z));
    const [x, y] = projection.toCanvas(state.dropped.x, state.dropped.y, state.dropped.z, "bomb");
    drawC4(ctx, icons, x, y, r * 1.6, BOMB_COLOR);
  }
  const shown = state.planted ? opacityOf(marks.point(state.planted.x, state.planted.y, state.planted.z)) : 1;
  ctx.globalAlpha = shown;
  if (state.planted && state.exploded === null) {
    const [x, y] = projection.toCanvas(state.planted.x, state.planted.y, state.planted.z, "bomb");
    const color = state.defused ? CT_COLOR : BOMB_COLOR;
    if (!state.defused) {
      // The ring empties over the bomb's time; it blinks faster in the last 10 s
      const left = state.planted.secondsLeft / BOMB_TIMER_SECONDS;
      const blink = state.planted.secondsLeft < 10 ? 0.6 + 0.4 * Math.cos(state.planted.secondsLeft * Math.PI * 4) : 1;
      ctx.globalAlpha = blink * shown;
      drawProgress(ctx, x, y, r * 2.2, left, BOMB_COLOR, false, Math.max(2, r / 2.5));
      ctx.globalAlpha = shown;
    }
    drawC4(ctx, icons, x, y, r * 1.6, color);
  }
  if (state.exploded !== null && state.exploded < EXPLOSION_SECONDS && state.planted) {
    const [x, y] = projection.toCanvas(state.planted.x, state.planted.y, state.planted.z, "bomb");
    const age = state.exploded / EXPLOSION_SECONDS;
    const reach = EXPLOSION_UNITS * scaleOn(projection, state.planted, "bomb") * (1 - (1 - age) ** 3);
    const glow = ctx.createRadialGradient(x, y, 0, x, y, Math.max(6, reach));
    glow.addColorStop(0, `rgba(255, 200, 80, ${0.9 * (1 - age)})`);
    glow.addColorStop(0.6, `rgba(255, 82, 82, ${0.5 * (1 - age)})`);
    glow.addColorStop(1, "rgba(255, 82, 82, 0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, Math.max(6, reach), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
};

/** Over the players: the carrier's C4 mark, and the progress of a plant or a defuse around the player's dot; fainter on another floor */
export const drawBombOnPlayers = (
  ctx: CanvasRenderingContext2D,
  state: IBombState,
  samples: IPlayerSample[],
  icons: WeaponIcons | null,
  projection: IProjection,
  canvas: ICanvasSize,
  marks: IFloorMarks = ONE_FLOOR
) => {
  const r = dotRadius(canvas);
  const byIndex = new Map(samples.map((s) => [s.index, s]));
  ctx.save();
  const carrier = state.carrier !== null ? byIndex.get(state.carrier) : undefined;
  if (carrier) {
    const [x, y] = bodyOn(projection, carrier, carrier.index);
    // On the left of a player on another floor: the floor's arrow is on the right
    const elsewhere = marks.player(carrier.index) !== 0;
    ctx.globalAlpha = elsewhere ? ELSEWHERE_LABEL : 1;
    drawC4(ctx, icons, x + r * (elsewhere ? -1.7 : 1.7), y + r * 1.1, r * 1.1, BOMB_COLOR);
    ctx.globalAlpha = 1;
  }
  const width = Math.max(2, r / 2.5);
  if (state.planting) {
    const planter = byIndex.get(state.planting.player);
    if (planter) {
      const [x, y] = bodyOn(projection, planter, planter.index);
      ctx.globalAlpha = opacityOf(marks.player(planter.index));
      drawProgress(ctx, x, y, r * 1.9, state.planting.progress, BOMB_COLOR, state.planting.stopped, width);
    }
  }
  if (state.defusing) {
    const defuser = byIndex.get(state.defusing.player);
    if (defuser) {
      const [x, y] = bodyOn(projection, defuser, defuser.index);
      ctx.globalAlpha = opacityOf(marks.player(defuser.index));
      drawProgress(ctx, x, y, r * 1.9, state.defusing.progress, CT_COLOR, state.defusing.stopped, state.defusing.kit ? width * 1.5 : width);
    }
  }
  ctx.restore();
};
