import { IEyes } from "../../playback/playerEyes";
import { IPuff3d } from "../Scene";

/** Blinded, all is white for this share of the time, then it comes back */
const BLIND_SHARE = 0.35;
/** The rifles' scopes only bring nearer; through a sniper rifle's one looks through a tube, at this angle or less */
const TUBE_FOV = 40;
/** A smoke's puff is this much of a wall from its middle, in its radii, and none any more this much beyond its edge */
const THICK = { from: 0.55, to: 1.1 };

/** How much of a smoke is right before the eyes, from 0 to 1 */
export const smokeBefore = ({ x, y, z }: Pick<IEyes, "x" | "y" | "z">, puffs: IPuff3d[]): number =>
  puffs.reduce((most, { at, radius, opacity }) => {
    const away = Math.hypot(at[0] - x, at[1] - y, at[2] - z) / radius;
    return Math.max(most, opacity * Math.min(1, Math.max(0, (THICK.to - away) / (THICK.to - THICK.from))));
  }, 0);

/** How white all is for a blinded player, from 0 to 1; `left`: the share of the blindness still to come */
export const whiteOf = (left: number): number => Math.min(1, Math.max(0, left / (1 - BLIND_SHARE)) ** 1.4);

/** Over what a player sees: the smoke they are in, the flash that blinds them, the scope, and the middle of it all */
export const drawOverEyes = (ctx: CanvasRenderingContext2D, eyes: IEyes, { smoke, white }: { smoke: number; white: number }, width: number, height: number) => {
  const all = (colour: string) => {
    ctx.fillStyle = colour;
    ctx.fillRect(0, 0, width, height);
  };
  if (smoke > 0) all(`rgba(196, 198, 202, ${0.97 * smoke})`);
  if (eyes.fov <= TUBE_FOV && eyes.isAlive) {
    const [x, y, r] = [width / 2, height / 2, height * 0.48];
    ctx.fillStyle = "#000";
    ctx.beginPath();
    ctx.rect(0, 0, width, height);
    ctx.arc(x, y, r, 0, Math.PI * 2, true);
    ctx.fill();
    ctx.fillRect(0, y - 0.5, width, 1);
    ctx.fillRect(x - 0.5, 0, 1, height);
  } else if (eyes.isAlive) {
    // The game's cross in the middle, on a dark edge
    const [x, y] = [Math.round(width / 2), Math.round(height / 2)];
    const [gap, length] = [Math.max(2, height / 120), Math.max(4, height / 55)];
    for (const [colour, wide] of [["rgba(0, 0, 0, 0.6)", 3], ["#5dff5d", 1.4]] as const) {
      ctx.strokeStyle = colour;
      ctx.lineWidth = wide;
      ctx.beginPath();
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        ctx.moveTo(x + dx * gap, y + dy * gap);
        ctx.lineTo(x + dx * (gap + length), y + dy * (gap + length));
      }
      ctx.stroke();
    }
  }
  if (white > 0) all(`rgba(255, 255, 255, ${white})`);
  if (!eyes.isAlive) all("rgba(28, 0, 0, 0.55)");
};
