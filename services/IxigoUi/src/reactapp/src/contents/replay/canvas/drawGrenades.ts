import { GrenadeType } from "../../../services/dem-manager/replayInterfaces";
import { IFloorMarks, ONE_FLOOR, opacityOf } from "../floors/FloorView";
import { IGrenadeMoment } from "../playback/grenadeMoment";
import { IPlayerSample } from "../playback/replayIndex";
import { dotRadius } from "./drawPlayers";
import { FLASH_LOOK } from "./effects/effectLook";
import { hash01 } from "./effects/noise";
import { bodyOn, ICanvasSize, IProjection, scaleOn } from "./projection";

/** A colour per grenade type, for its marker and trail */
export const GRENADE_COLORS: Record<GrenadeType, string> = {
  he: "#ef5350",
  flash: "#ffffff",
  smoke: "#b0bec5",
  molotov: "#ff9800",
  incendiary: "#ffb74d",
  decoy: "#81c784",
};
/** How far an HE's burst ring reaches, in world units */
const HE_BURST_UNITS = 200;

/** Under the players: each grenade in the air as a small marker of its colour with a fading trail, and the decoys at work; fainter on another floor */
export const drawGrenadeFlights = (ctx: CanvasRenderingContext2D, moment: IGrenadeMoment, projection: IProjection, canvas: ICanvasSize, marks: IFloorMarks = ONE_FLOOR) => {
  const r = dotRadius(canvas);
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const flight of moment.flights) {
    const color = GRENADE_COLORS[flight.grenade.type];
    const shown = opacityOf(marks.air(flight.at.x, flight.at.y, flight.at.z));
    // All its trail is on the floor the grenade is over now
    const points = flight.trail.map((p) => projection.toCanvas(p.x, p.y, p.z, flight));
    for (let i = 1; i < points.length; i++) {
      ctx.globalAlpha = (0.15 + (0.6 * i) / points.length) * shown;
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(1.5, r / 3);
      ctx.beginPath();
      ctx.moveTo(points[i - 1][0], points[i - 1][1]);
      ctx.lineTo(points[i][0], points[i][1]);
      ctx.stroke();
    }
    const [x, y] = projection.toCanvas(flight.at.x, flight.at.y, flight.at.z, flight);
    const ground = projection.three?.toGround(flight.at, flight);
    if (ground) drawHeight(ctx, x, y, ground, r);
    ctx.globalAlpha = shown;
    ctx.fillStyle = color;
    ctx.strokeStyle = "#000";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(x, y, Math.max(2.5, r * 0.45), 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  for (const decoy of moment.decoys) {
    const [x, y] = projection.toCanvas(decoy.at.x, decoy.at.y, decoy.at.z, decoy);
    // A pulse every half second while it plays
    const pulse = (decoy.elapsed % 32) / 32;
    ctx.globalAlpha = (1 - pulse) * opacityOf(marks.point(decoy.at.x, decoy.at.y, decoy.at.z));
    ctx.strokeStyle = GRENADE_COLORS.decoy;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, r * (0.6 + pulse * 1.4), 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
};

/** How high a grenade flies, in the 3D view: a thin line down to its shadow on the ground */
function drawHeight(ctx: CanvasRenderingContext2D, x: number, y: number, [groundX, groundY]: [number, number], r: number) {
  ctx.globalAlpha = 0.45;
  ctx.strokeStyle = "#fff";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(groundX, groundY);
  ctx.stroke();
  ctx.fillStyle = "#000";
  ctx.beginPath();
  ctx.ellipse(groundX, groundY, r * 0.6, r * 0.35, 0, 0, Math.PI * 2);
  ctx.fill();
}

/** Over the players: the HE bursts, the flashbangs going off, and a white halo on every player still blinded, fading as the blindness ends */
export const drawBurstsAndBlinded = (
  ctx: CanvasRenderingContext2D,
  moment: IGrenadeMoment,
  samples: IPlayerSample[],
  projection: IProjection,
  canvas: ICanvasSize,
  marks: IFloorMarks = ONE_FLOOR
) => {
  const r = dotRadius(canvas);
  ctx.save();
  for (const burst of moment.bursts) {
    const [x, y] = projection.toCanvas(burst.at.x, burst.at.y, burst.at.z, burst);
    const scale = scaleOn(projection, burst.at, burst);
    const shown = opacityOf(marks.air(burst.at.x, burst.at.y, burst.at.z));
    if (burst.grenade.type === "flash") {
      drawFlash(ctx, x, y, burst.age, scale, burst.grenade.throwTick, shown);
      continue;
    }
    const reach = HE_BURST_UNITS * scale;
    const eased = 1 - (1 - burst.age) ** 3;
    ctx.globalAlpha = (1 - burst.age) * shown;
    ctx.strokeStyle = GRENADE_COLORS.he;
    ctx.lineWidth = Math.max(2, r / 2);
    ctx.beginPath();
    ctx.arc(x, y, Math.max(r, reach * eased), 0, Math.PI * 2);
    ctx.stroke();
  }
  const byIndex = new Map(samples.map((s) => [s.index, s]));
  for (const blinded of moment.blinded) {
    const sample = byIndex.get(blinded.player);
    if (!sample) continue;
    const [x, y] = bodyOn(projection, sample, sample.index);
    ctx.globalAlpha = (0.25 + 0.75 * blinded.left) * opacityOf(marks.player(blinded.player));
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

/**
 * A flashbang going off (IX-044): a white to pale blue glare that blooms quickly, eight rays (four long,
 * four short) at an angle of the grenade's own and a hot core, all fading out over the burst's time
 * (`age` from 0 to 1). No ring: the game has none. `shown` is its opacity: less than 1 on another floor.
 */
function drawFlash(ctx: CanvasRenderingContext2D, x: number, y: number, age: number, scale: number, seed: number, shown: number) {
  const fade = (1 - age) ** 1.6 * shown;
  const bloom = Math.min(1, age / FLASH_LOOK.bloomShare);
  const glare = Math.max(4, FLASH_LOOK.glareUnits * scale * (0.4 + 0.6 * (1 - (1 - bloom) ** 3)));
  ctx.globalAlpha = fade;
  const light = ctx.createRadialGradient(x, y, 0, x, y, glare);
  light.addColorStop(0, "rgba(255, 255, 255, 1)");
  light.addColorStop(0.2, "rgba(246, 249, 255, 0.85)");
  light.addColorStop(0.55, "rgba(215, 230, 255, 0.35)");
  light.addColorStop(1, "rgba(200, 220, 255, 0)");
  ctx.fillStyle = light;
  ctx.beginPath();
  ctx.arc(x, y, glare, 0, Math.PI * 2);
  ctx.fill();

  const turn = (hash01(seed, 5, 9) * Math.PI) / 4;
  for (let k = 0; k < 8; k++) {
    const length = (k % 2 === 0 ? FLASH_LOOK.longRayUnits : FLASH_LOOK.shortRayUnits) * scale * (0.7 + 0.3 * bloom);
    const half = (length * FLASH_LOOK.rayWidth) / 2;
    const angle = turn + (k * Math.PI) / 4;
    const tipX = x + Math.cos(angle) * length;
    const tipY = y + Math.sin(angle) * length;
    const ray = ctx.createLinearGradient(x, y, tipX, tipY);
    ray.addColorStop(0, "rgba(255, 255, 255, 0.95)");
    ray.addColorStop(1, "rgba(220, 235, 255, 0)");
    ctx.fillStyle = ray;
    ctx.beginPath();
    ctx.moveTo(x - Math.sin(angle) * half, y + Math.cos(angle) * half);
    ctx.lineTo(tipX, tipY);
    ctx.lineTo(x + Math.sin(angle) * half, y - Math.cos(angle) * half);
    ctx.closePath();
    ctx.fill();
  }

  const core = Math.max(1.5, FLASH_LOOK.coreShare * FLASH_LOOK.glareUnits * scale * (1 - age));
  ctx.globalAlpha = Math.min(shown, fade * 1.2);
  ctx.fillStyle = "rgb(255, 253, 245)";
  ctx.beginPath();
  ctx.arc(x, y, core, 0, Math.PI * 2);
  ctx.fill();
}
