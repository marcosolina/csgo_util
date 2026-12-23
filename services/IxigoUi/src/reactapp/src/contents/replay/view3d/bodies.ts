/** The shapes of the 3D view, one unit high, as triangles: x, y, z and the direction each corner faces */

type Point2 = [number, number];

const SIDES = 24;

/** A shape turned around its axis, from its outline: radius and height, from the bottom up */
const turned = (outline: Point2[]): number[] => {
  const out: number[] = [];
  for (let i = 0; i < outline.length - 1; i++) {
    const [r0, z0] = outline[i];
    const [r1, z1] = outline[i + 1];
    const length = Math.hypot(r1 - r0, z1 - z0) || 1;
    const [out0, up] = [(z1 - z0) / length, -(r1 - r0) / length];
    for (let k = 0; k < SIDES; k++) {
      const a = (k / SIDES) * 2 * Math.PI;
      const b = ((k + 1) / SIDES) * 2 * Math.PI;
      const at = (r: number, angle: number, z: number) => [r * Math.cos(angle), r * Math.sin(angle), z, out0 * Math.cos(angle), out0 * Math.sin(angle), up];
      const [A, B, C, D] = [at(r0, a, z0), at(r0, b, z0), at(r1, b, z1), at(r1, a, z1)];
      out.push(...A, ...B, ...C, ...A, ...C, ...D);
    }
  }
  return out;
};

const arc = (radius: number, z: number, from: number, to: number, steps = 9): Point2[] =>
  Array.from({ length: steps + 1 }, (_, i) => {
    const angle = ((from + (i * (to - from)) / steps) * Math.PI) / 180;
    return [Math.max(0, radius * Math.cos(angle)), z + radius * Math.sin(angle)];
  });

/** The little man (Marco's choice of 2026-12-22): legs, shoulders, a head; as high as MAN_TOP */
export const manShape = (): Float32Array =>
  Float32Array.from(turned([[0, 0], [0.13, 0], [0.15, 0.04], [0.17, 0.3], [0.25, 0.6], [0.22, 0.67], [0.08, 0.7], ...arc(0.16, 0.84, -60, 90)]));
export const MAN_TOP = 1.04;

/** Where a player looks: a solid arrowhead beside the feet, seen from every side */
export const arrowShape = (): Float32Array => {
  const out: number[] = [];
  const z = 0.26;
  const length = Math.hypot(0.5, 0.2);
  const [nx, nr] = [0.2 / length, 0.5 / length];
  for (let k = 0; k < 20; k++) {
    const a = (k / 20) * 2 * Math.PI;
    const b = ((k + 1) / 20) * 2 * Math.PI;
    const at = (angle: number) => [0.52, 0.2 * Math.cos(angle), z + 0.2 * Math.sin(angle)];
    const faces = (angle: number) => [nx, nr * Math.cos(angle), nr * Math.sin(angle)];
    out.push(...at(a), ...faces(a), ...at(b), ...faces(b), 1.02, 0, z, ...faces((a + b) / 2));
    out.push(...at(b), -1, 0, 0, ...at(a), -1, 0, 0, 0.52, 0, z, -1, 0, 0);
  }
  return Float32Array.from(out);
};

/** A flat ring on the ground */
export const ringShape = (): Float32Array => {
  const out: number[] = [];
  for (let k = 0; k < 36; k++) {
    const a = (k / 36) * 2 * Math.PI;
    const b = ((k + 1) / 36) * 2 * Math.PI;
    const at = (r: number, angle: number) => [r * Math.cos(angle), r * Math.sin(angle), 0.03, 0, 0, 1];
    out.push(...at(0.4, a), ...at(0.5, a), ...at(0.5, b), ...at(0.4, a), ...at(0.5, b), ...at(0.4, b));
  }
  return Float32Array.from(out);
};
