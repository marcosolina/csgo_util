import { teamColor } from "../constants";
import { IFloorMarks, ONE_FLOOR, opacityOf } from "../floors/FloorView";
import { IMoment } from "../playback/moment";
import { dotRadius } from "./drawPlayers";
import { bodyOn, ICanvasSize, IProjection } from "./projection";

/** A bullet's line: a paler yellow than the flash at the gun, so the line does not hide the map */
const TRACER_COLOR = "255, 236, 150";
const HIT_COLOR = "244, 67, 54";
/** Ring radii, in dot radii: the headshot's ring goes round the hit's, so both show at the kill */
export const HIT_RING = 1.6;
export const HEADSHOT_RING = 2.3;

/**
 * Under the players: each bullet's line from the shooter along the bullet's direction (to the player
 * it hit, or a fixed length), each kill's line from the killer to where the victim died, and a white
 * ring around the body of a headshot. They fade out over the time they last, and are fainter when the shooter
 * (the victim, for the ring) is on another floor than the one shown.
 */
export const drawShotsAndKills = (ctx: CanvasRenderingContext2D, moment: IMoment, projection: IProjection, canvas: ICanvasSize, marks: IFloorMarks = ONE_FLOOR) => {
  const r = dotRadius(canvas);
  ctx.save();
  ctx.lineCap = "round";
  for (const tracer of moment.tracers) {
    const [x0, y0] = bodyOn(projection, tracer.from, tracer.shooter);
    // A bullet that hit no one stays on the floor it was fired on
    const [x1, y1] = bodyOn(projection, tracer.to, tracer.victim ?? tracer.shooter);
    const alpha = (0.25 + 0.75 * tracer.fade) * opacityOf(marks.player(tracer.shooter));
    ctx.strokeStyle = `rgba(${TRACER_COLOR}, ${alpha})`;
    ctx.lineWidth = tracer.victim === null ? 1 : 1.5;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
  }

  for (const kill of moment.kills) {
    const [x1, y1] = bodyOn(projection, kill.to, kill.victim);
    const fade = 0.3 + 0.7 * kill.fade;
    if (kill.from) {
      ctx.globalAlpha = fade * (kill.killer === null ? 1 : opacityOf(marks.player(kill.killer)));
      const [x0, y0] = bodyOn(projection, kill.from, kill.killer);
      const line = () => {
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();
      };
      ctx.strokeStyle = "#000";
      ctx.lineWidth = 4;
      line();
      ctx.strokeStyle = kill.team !== null ? teamColor(kill.team) : "#fff";
      ctx.lineWidth = 2;
      line();
    }
    if (kill.headshot) {
      ctx.globalAlpha = fade * opacityOf(marks.player(kill.victim));
      // Wider than the red ring of the killing hit, drawn at the same place at the same moment
      ctx.strokeStyle = "#000";
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(x1, y1, r * HEADSHOT_RING, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }
  ctx.restore();
};

/** Over the players: a red ring on each player just hit, fainter on another floor */
export const drawHits = (ctx: CanvasRenderingContext2D, moment: IMoment, projection: IProjection, canvas: ICanvasSize, marks: IFloorMarks = ONE_FLOOR) => {
  const r = dotRadius(canvas);
  ctx.save();
  for (const hit of moment.hits) {
    const [x, y] = bodyOn(projection, hit.at, hit.victim);
    ctx.strokeStyle = `rgba(${HIT_COLOR}, ${(0.3 + 0.7 * hit.fade) * opacityOf(marks.player(hit.victim))})`;
    ctx.lineWidth = Math.max(2, r / 2.5);
    ctx.beginPath();
    ctx.arc(x, y, r * HIT_RING, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
};
