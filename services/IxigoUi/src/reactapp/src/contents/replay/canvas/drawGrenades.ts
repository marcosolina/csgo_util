import { GrenadeType } from "../../../services/dem-manager/replayInterfaces";
import { IGrenadeMoment } from "../playback/grenadeMoment";
import { IPlayerSample } from "../playback/replayIndex";
import { dotRadius } from "./drawPlayers";
import { ICanvasSize, IProjection } from "./projection";

/** A colour per grenade type, for its marker and trail */
export const GRENADE_COLORS: Record<GrenadeType, string> = {
  he: "#ef5350",
  flash: "#ffffff",
  smoke: "#b0bec5",
  molotov: "#ff9800",
  incendiary: "#ffb74d",
  decoy: "#81c784",
};
/** How far an HE's and a flash's burst rings reach, in world units */
const HE_BURST_UNITS = 200;
const FLASH_BURST_UNITS = 140;

/** Under the players: each grenade in the air as a small marker of its colour with a fading trail, and the decoys at work */
export const drawGrenadeFlights = (ctx: CanvasRenderingContext2D, moment: IGrenadeMoment, projection: IProjection, canvas: ICanvasSize) => {
  const r = dotRadius(canvas);
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const flight of moment.flights) {
    const color = GRENADE_COLORS[flight.grenade.type];
    const points = flight.trail.map((p) => projection.toCanvas(p.x, p.y));
    for (let i = 1; i < points.length; i++) {
      ctx.globalAlpha = 0.15 + (0.6 * i) / points.length;
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(1.5, r / 3);
      ctx.beginPath();
      ctx.moveTo(points[i - 1][0], points[i - 1][1]);
      ctx.lineTo(points[i][0], points[i][1]);
      ctx.stroke();
    }
    const [x, y] = projection.toCanvas(flight.at.x, flight.at.y);
    ctx.globalAlpha = 1;
    ctx.fillStyle = color;
    ctx.strokeStyle = "#000";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(x, y, Math.max(2.5, r * 0.45), 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  for (const decoy of moment.decoys) {
    const [x, y] = projection.toCanvas(decoy.at.x, decoy.at.y);
    // A pulse every half second while it plays
    const pulse = (decoy.elapsed % 32) / 32;
    ctx.globalAlpha = 1 - pulse;
    ctx.strokeStyle = GRENADE_COLORS.decoy;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, r * (0.6 + pulse * 1.4), 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
};

/** Over the players: the HE and flash bursts, and a white halo on every player still blinded, fading as the blindness ends */
export const drawBurstsAndBlinded = (
  ctx: CanvasRenderingContext2D,
  moment: IGrenadeMoment,
  samples: IPlayerSample[],
  projection: IProjection,
  canvas: ICanvasSize
) => {
  const r = dotRadius(canvas);
  const scale = projection.pixelsPerUnit;
  ctx.save();
  for (const burst of moment.bursts) {
    const [x, y] = projection.toCanvas(burst.at.x, burst.at.y);
    const he = burst.grenade.type === "he";
    const reach = (he ? HE_BURST_UNITS : FLASH_BURST_UNITS) * scale;
    const eased = 1 - (1 - burst.age) ** 3;
    ctx.globalAlpha = 1 - burst.age;
    if (!he) {
      const glow = ctx.createRadialGradient(x, y, 0, x, y, Math.max(4, reach * eased));
      glow.addColorStop(0, "rgba(255, 255, 255, 0.9)");
      glow.addColorStop(1, "rgba(255, 255, 255, 0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(x, y, Math.max(4, reach * eased), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = he ? GRENADE_COLORS.he : "#fff";
    ctx.lineWidth = Math.max(2, r / 2);
    ctx.beginPath();
    ctx.arc(x, y, Math.max(r, reach * eased), 0, Math.PI * 2);
    ctx.stroke();
  }
  const byIndex = new Map(samples.map((s) => [s.index, s]));
  for (const blinded of moment.blinded) {
    const sample = byIndex.get(blinded.player);
    if (!sample) continue;
    const [x, y] = projection.toCanvas(sample.x, sample.y);
    ctx.globalAlpha = 0.25 + 0.75 * blinded.left;
    const glow = ctx.createRadialGradient(x, y, r * 0.8, x, y, r * 2.4);
    glow.addColorStop(0, "rgba(255, 255, 255, 0.95)");
    glow.addColorStop(1, "rgba(255, 255, 255, 0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, r * 2.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
};
