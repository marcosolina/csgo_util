import { IEyes } from "../../playback/playerEyes";
import { ICamera, Vector } from "../camera";

const NEAR = 2;
const FAR = 30000;
/** The game's angles are for a picture of this shape; a wider one shows more at its sides */
const SHAPE = 4 / 3;

/** What a player sees, on a picture so many pixels wide and high */
export const eyesCamera = ({ x, y, z, yaw, pitch, fov }: IEyes, { width, height }: { width: number; height: number }): ICamera => {
  const [a, b] = [(yaw * Math.PI) / 180, (pitch * Math.PI) / 180];
  const ahead: Vector = [Math.cos(a) * Math.cos(b), Math.sin(a) * Math.cos(b), -Math.sin(b)];
  const right: Vector = [Math.sin(a), -Math.cos(a), 0];
  const up: Vector = [Math.cos(a) * Math.sin(b), Math.sin(a) * Math.sin(b), Math.cos(b)];
  const tall = SHAPE / Math.tan((fov * Math.PI) / 360);
  const wide = (tall * height) / width;
  const [depth, shift] = [(FAR + NEAR) / (FAR - NEAR), (-2 * FAR * NEAR) / (FAR - NEAR)];
  const from = (v: Vector) => -(v[0] * x + v[1] * y + v[2] * z);
  const matrix = Float32Array.from([
    ...[0, 1, 2].flatMap((i) => [right[i] * wide, up[i] * tall, ahead[i] * depth, ahead[i]]),
    ...[from(right) * wide, from(up) * tall, from(ahead) * depth + shift, from(ahead)],
  ]);
  return {
    matrix,
    right,
    up,
    eye: [-ahead[0], -ahead[1], -ahead[2]],
    position: [x, y, z],
    toScreen: (px, py, pz) => {
      const at = (row: number) => matrix[row] * px + matrix[4 + row] * py + matrix[8 + row] * pz + matrix[12 + row];
      const away = at(3);
      return [((at(0) / away + 1) * width) / 2, ((1 - at(1) / away) * height) / 2, away];
    },
    pixelsPerUnit: (away) => (tall * height) / 2 / away,
  };
};
