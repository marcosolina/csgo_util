/** The shapes of the 3D view, one unit high, as triangles: x, y, z and the direction each corner faces */

type Point2 = [number, number];
type Point3 = [number, number, number];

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

/** A ball of three radii */
const ball = (middle: Point3, radii: Point3, rings = 8, slices = 14): number[] => {
  const out: number[] = [];
  const at = (i: number, k: number) => {
    const [up, round] = [(i / rings - 0.5) * Math.PI, (k / slices) * 2 * Math.PI];
    const n = [Math.cos(up) * Math.cos(round), Math.cos(up) * Math.sin(round), Math.sin(up)];
    const faces = n.map((v, a) => v / radii[a]);
    const length = Math.hypot(...faces);
    return [...n.map((v, a) => middle[a] + v * radii[a]), ...faces.map((v) => v / length)];
  };
  for (let i = 0; i < rings; i++) {
    for (let k = 0; k < slices; k++) {
      const [A, B, C, D] = [at(i, k), at(i, k + 1), at(i + 1, k + 1), at(i + 1, k)];
      out.push(...A, ...B, ...C, ...A, ...C, ...D);
    }
  }
  return out;
};

/** A limb: from one place to another, thinner towards its end */
const limb = (from: Point3, to: Point3, thick: number, thin: number, slices = 10): number[] => {
  const way = to.map((v, a) => v - from[a]);
  const length = Math.hypot(...way);
  const [x, y, z] = way.map((v) => v / length);
  // Two directions across it
  const side = Math.abs(z) > 0.9 ? [1, 0, 0] : [-y / Math.hypot(x, y), x / Math.hypot(x, y), 0];
  const across = [y * side[2] - z * side[1], z * side[0] - x * side[2], x * side[1] - y * side[0]];
  const out: number[] = [];
  const at = (end: Point3, radius: number, k: number) => {
    const a = (k / slices) * 2 * Math.PI;
    const n = [0, 1, 2].map((i) => side[i] * Math.cos(a) + across[i] * Math.sin(a));
    return [...n.map((v, i) => end[i] + v * radius), ...n];
  };
  for (let k = 0; k < slices; k++) {
    const [A, B, C, D] = [at(from, thick, k), at(from, thick, k + 1), at(to, thin, k + 1), at(to, thin, k)];
    out.push(...A, ...B, ...C, ...A, ...C, ...D);
  }
  return out;
};

/** A block with its sides along the axes */
const block = (middle: Point3, half: Point3): number[] => {
  const out: number[] = [];
  for (const axis of [0, 1, 2]) {
    for (const way of [-1, 1]) {
      const [u, v] = [(axis + 1) % 3, (axis + 2) % 3];
      const corner = (a: number, b: number) => {
        const p = [...middle];
        p[axis] += way * half[axis];
        p[u] += a * half[u];
        p[v] += b * half[v];
        return [...p, ...[0, 1, 2].map((i) => (i === axis ? way : 0))];
      };
      const [A, B, C, D] = [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)];
      out.push(...(way > 0 ? [...A, ...B, ...C, ...A, ...C, ...D] : [...A, ...C, ...B, ...A, ...D, ...C]));
    }
  }
  return out;
};

/** A person as another player sees them (IX-020), with a gun in their hands, looking along x: in game units over 72, their height */
export const personShape = (): Float32Array =>
  Float32Array.from(
    [
      ...limb([1, 5, 2], [0, 4.5, 36], 3.4, 5.2),
      ...limb([1, -5, 2], [0, -4.5, 36], 3.4, 5.2),
      ...block([3.5, 5, 2], [5.5, 2.4, 2]),
      ...block([3.5, -5, 2], [5.5, 2.4, 2]),
      ...ball([0, 0, 36], [6, 8.6, 6]),
      ...ball([0, 0, 46], [6.4, 9.4, 12.5]),
      ...ball([-0.5, 0, 53.5], [5.8, 12, 5]),
      // The vest, a little prouder than the chest
      ...ball([0.8, 0, 48], [6.9, 8.6, 8]),
      ...limb([0, 0, 55], [1, 0, 62], 3, 2.8),
      ...ball([1.5, 0, 65], [4.6, 4, 5.6]),
      ...ball([0.8, 0, 67.6], [5.8, 5.2, 4.8]),
      ...limb([-0.5, 11, 53], [8, 8, 45], 3.2, 2.7),
      ...limb([8, 8, 45], [17, 0, 50], 2.7, 2.2),
      ...limb([-0.5, -11, 53], [4, -9, 45], 3.2, 2.7),
      ...limb([4, -9, 45], [10, -2, 49], 2.7, 2.2),
      ...block([15, -1.5, 51.5], [10, 1.2, 2]),
      ...block([15, -1.5, 47], [1.4, 1, 4]),
      ...block([1, -1.5, 50.5], [5, 1, 2.4]),
      ...limb([24, -1.5, 52], [35, -1.5, 52], 0.8, 0.7),
    ].map((v, i) => (i % 6 < 3 ? v / PERSON : v))
  );
export const PERSON = 72;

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
