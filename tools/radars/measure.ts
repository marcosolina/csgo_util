// What check-radars.ts and fit-radar.ts share: a radar picture's drawn floor, a game position on the picture,
// the floor of a two-floor map, the entry a demo asks for, and the fit of a radar's numbers to its map's navigation
// mesh. Pure functions on pictures already decoded, so that the tests need no files; the rules are those iteration
// 5 measured the radars with (tracking/research/IX-042-every-radar.md).

/** A decoded picture: four bytes per pixel, red, green, blue, alpha */
export interface Picture {
  width: number;
  height: number;
  data: Uint8Array;
}

/** The radar entry's fields the measures use (radars.json) */
export interface RadarNumbers {
  image: string;
  pos_x: number;
  pos_y: number;
  scale: number;
  workshop_id?: string;
  floors?: Array<{ name: string; image: string; altitude_min: number; altitude_max: number }>;
  /** The floors are of one building, drawn by draw-floors.ts: the entry's own picture is the whole map's */
  floors_within?: number[];
}

/** A navigation mesh as the mesh tool writes it: x, y, z per vertex, and each area's vertex indices */
export interface Mesh {
  vertices: number[];
  areas: number[][];
}

/** A colour of the border within this many steps (the three channels summed) is the picture's background */
const BACKGROUND_STEP = 36;
/** A position counts as on the floor when a drawn pixel is this close (a player is about 16 units wide) */
export const NEAR_PIXELS = 2;

/** A picture with at most this share of transparent pixels along its border paints its own background */
const PAINTED_BORDER = 0.05;

/**
 * Which pixels are drawn floor. A transparent pixel never is. A picture that paints its background (the Workshop
 * radars: next to no transparent pixel along the border, though not all of them fully opaque) has the border's
 * most common colour as its background, and a pixel close to it is not drawn either. A picture with transparent
 * pixels along its border (the official radars) has no background colour: transparency alone decides, so a
 * faint frame (Nuke's, at a quarter opacity) or a few stray pixels at the edge (Overpass) are not taken for the
 * background, which once dropped a third of Nuke's floor and made it look like a radar that does not fit.
 */
export function drawnMask(pic: Picture): Uint8Array {
  const { width: w, height: h, data } = pic;
  const counts = new Map<string, number>();
  let borderPixels = 0;
  let transparent = 0;
  const border = (x: number, y: number) => {
    const p = (y * w + x) * 4;
    borderPixels++;
    if (data[p + 3] === 0) {
      transparent++;
      return;
    }
    const key = `${data[p] >> 3},${data[p + 1] >> 3},${data[p + 2] >> 3}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  };
  for (let x = 0; x < w; x++) {
    border(x, 0);
    border(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    border(0, y);
    border(w - 1, y);
  }
  const top = transparent <= PAINTED_BORDER * borderPixels ? [...counts].sort((a, b) => b[1] - a[1])[0] : undefined;
  const bg = top ? top[0].split(",").map((v) => Number(v) * 8 + 4) : null;
  const mask = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const p = i * 4;
    if (data[p + 3] === 0) continue;
    if (bg && Math.abs(data[p] - bg[0]) + Math.abs(data[p + 1] - bg[1]) + Math.abs(data[p + 2] - bg[2]) <= BACKGROUND_STEP) continue;
    mask[i] = 1;
  }
  return mask;
}

/** The mask grown by `radius` pixels: a position this close to drawn floor counts as on it */
export function grow(mask: Uint8Array, width: number, height: number, radius = NEAR_PIXELS): Uint8Array {
  const out = new Uint8Array(mask.length);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      if (!mask[y * width + x]) continue;
      for (let dy = -radius; dy <= radius; dy++)
        for (let dx = -radius; dx <= radius; dx++) {
          const xx = x + dx;
          const yy = y + dy;
          if (xx >= 0 && yy >= 0 && xx < width && yy < height) out[yy * width + xx] = 1;
        }
    }
  return out;
}

/** The picture pixel of a game position: ((x - pos_x) / scale, (pos_y - y) / scale), as the viewer draws it */
export const toPixel = (r: { pos_x: number; pos_y: number; scale: number }, x: number, y: number): [number, number] => [
  Math.floor((x - r.pos_x) / r.scale),
  Math.floor((r.pos_y - y) / r.scale),
];

/** The floor a height is on, for a two-floor map; the default floor's picture otherwise */
export const floorImage = (r: RadarNumbers, z: number): string =>
  (r.floors_within ? undefined : r.floors?.find((f) => z >= f.altitude_min && z < f.altitude_max)?.image) ?? r.image;

/** The main floor's picture: the entry's own, but on a map whose storeys draw-floors.ts drew all over it */
export const mainImage = (r: RadarNumbers): string => (r.floors_within ? undefined : r.floors?.find((f) => f.name === "default")?.image) ?? r.image;

/** The entries a demo asks for, in the viewer's order (ADR-006): `<map>@<item>` per Workshop id in `addons`, then `<map>` */
export const entryKeys = (map: string, addons: string | null | undefined): string[] => [
  ...(addons ?? "")
    .split(",")
    .map((a) => a.trim())
    .filter((a) => /^\d+$/.test(a))
    .map((id) => `${map}@${id}`),
  map,
];

export interface Shares {
  positions: number;
  onFloor: number;
  offFloor: number;
  outside: number;
}

/** Counts positions on the drawn floor (within NEAR_PIXELS), on the rest of the picture, and outside it */
export function countShares(points: Array<{ px: number; py: number; near: Uint8Array; width: number; height: number }>): Shares {
  const s: Shares = { positions: points.length, onFloor: 0, offFloor: 0, outside: 0 };
  for (const p of points) {
    if (p.px < 0 || p.py < 0 || p.px >= p.width || p.py >= p.height) s.outside++;
    else if (p.near[p.py * p.width + p.px]) s.onFloor++;
    else s.offFloor++;
  }
  return s;
}

// ----- the fit to the navigation mesh -----

/** The mesh's floor on a grid of CELL game units: a cell is floor when its centre is inside an area */
export const CELL = 16;

export interface MeshGrid {
  x0: number;
  y0: number;
  width: number;
  height: number;
  cells: Uint8Array;
}

export function rasterMesh(mesh: Mesh): MeshGrid {
  const v = mesh.vertices;
  const vx = (i: number) => v[3 * i];
  const vy = (i: number) => v[3 * i + 1];
  let x0 = Infinity;
  let x1 = -Infinity;
  let y0 = Infinity;
  let y1 = -Infinity;
  for (let i = 0; i < v.length / 3; i++) {
    x0 = Math.min(x0, vx(i));
    x1 = Math.max(x1, vx(i));
    y0 = Math.min(y0, vy(i));
    y1 = Math.max(y1, vy(i));
  }
  const width = Math.ceil((x1 - x0) / CELL) + 1;
  const height = Math.ceil((y1 - y0) / CELL) + 1;
  const cells = new Uint8Array(width * height);
  const inside = (poly: number[], x: number, y: number) => {
    let c = false;
    for (let a = 0, b = poly.length - 1; a < poly.length; b = a++) {
      const xa = vx(poly[a]);
      const ya = vy(poly[a]);
      const xb = vx(poly[b]);
      const yb = vy(poly[b]);
      if (ya > y !== yb > y && x < ((xb - xa) * (y - ya)) / (yb - ya) + xa) c = !c;
    }
    return c;
  };
  for (const poly of mesh.areas) {
    let ax0 = Infinity;
    let ax1 = -Infinity;
    let ay0 = Infinity;
    let ay1 = -Infinity;
    for (const i of poly) {
      ax0 = Math.min(ax0, vx(i));
      ax1 = Math.max(ax1, vx(i));
      ay0 = Math.min(ay0, vy(i));
      ay1 = Math.max(ay1, vy(i));
    }
    for (let gy = Math.floor((ay0 - y0) / CELL); gy <= Math.ceil((ay1 - y0) / CELL); gy++)
      for (let gx = Math.floor((ax0 - x0) / CELL); gx <= Math.ceil((ax1 - x0) / CELL); gx++)
        if (gx >= 0 && gy >= 0 && gx < width && gy < height && inside(poly, x0 + gx * CELL, y0 + gy * CELL)) cells[gy * width + gx] = 1;
  }
  return { x0, y0, width, height, cells };
}

export interface FitScore {
  /** The share of the mesh's floor that lands on the radar's drawn floor */
  meshOnFloor: number;
  /** The share of the radar's drawn floor the mesh covers */
  floorCovered: number;
  /** Both in one number (their harmonic mean), so that neither shrinking nor stretching wins */
  f1: number;
}

export interface Fit {
  pos_x: number;
  pos_y: number;
  scale: number;
}

/**
 * Scores and fits a radar's numbers against its map's mesh, with no game needed. The mesh is grown by two cells
 * (32 units: the drawn floor reaches the walls, the mesh stops a player's width short) and the drawn floor by two
 * pixels; a sample of each is projected onto the other.
 */
export class MeshFit {
  private readonly meshPoints: Array<[number, number]> = [];
  private readonly drawnPoints: Array<[number, number]> = [];
  private readonly nearFloor: Uint8Array;
  private readonly grownMesh: Uint8Array;
  private readonly pic: Picture;
  private readonly grid: MeshGrid;

  constructor(pic: Picture, grid: MeshGrid) {
    this.pic = pic;
    this.grid = grid;
    const { width: gw, height: gh, cells } = grid;
    for (let gy = 0; gy < gh; gy++) for (let gx = 0; gx < gw; gx++) if (cells[gy * gw + gx]) this.meshPoints.push([grid.x0 + gx * CELL, grid.y0 + gy * CELL]);
    this.grownMesh = grow(cells, gw, gh, 2);
    const mask = drawnMask(pic);
    for (let y = 0; y < pic.height; y += 2) for (let x = 0; x < pic.width; x += 2) if (mask[y * pic.width + x]) this.drawnPoints.push([x, y]);
    this.nearFloor = grow(mask, pic.width, pic.height, 2);
    if (!this.meshPoints.length) throw new Error("the mesh has no floor");
    if (!this.drawnPoints.length) throw new Error("the radar has no drawn floor");
  }

  score(f: Fit, every = 1): FitScore {
    const { width: w, height: h } = this.pic;
    const g = this.grid;
    let on = 0;
    let n = 0;
    for (let i = 0; i < this.meshPoints.length; i += every) {
      const [x, y] = this.meshPoints[i];
      const px = Math.floor((x - f.pos_x) / f.scale);
      const py = Math.floor((f.pos_y - y) / f.scale);
      n++;
      if (px >= 0 && py >= 0 && px < w && py < h && this.nearFloor[py * w + px]) on++;
    }
    let covered = 0;
    let m = 0;
    for (let i = 0; i < this.drawnPoints.length; i += every) {
      const [x, y] = this.drawnPoints[i];
      const gx = Math.round((f.pos_x + x * f.scale - g.x0) / CELL);
      const gy = Math.round((f.pos_y - y * f.scale - g.y0) / CELL);
      m++;
      if (gx >= 0 && gy >= 0 && gx < g.width && gy < g.height && this.grownMesh[gy * g.width + gx]) covered++;
    }
    const p = on / n;
    const r = covered / m;
    return { meshOnFloor: p, floorCovered: r, f1: p + r ? (2 * p * r) / (p + r) : 0 };
  }

  /**
   * Anchored on the extents (1st to 99th percentile) of the mesh and of the drawn floor, then searched: a coarse
   * pass over the scale within 15% and the offset within 40 pixels on a sample, three finer passes after it.
   * Given a start (the entry's own numbers), the finer passes also run from there and the better result wins, so
   * the fit never reports worse than the numbers it was given: a radar that draws more than the bots walk (Canals'
   * water) pulls the extents apart, and the anchor alone then lands on a worse answer.
   */
  fit(start?: Fit): Fit & FitScore {
    const q = (a: number[], f: number) => {
      const s = [...a].sort((u, v) => u - v);
      return s[Math.floor(f * (s.length - 1))];
    };
    const ex = [q(this.meshPoints.map((p) => p[0]), 0.01), q(this.meshPoints.map((p) => p[0]), 0.99)];
    const ey = [q(this.meshPoints.map((p) => p[1]), 0.01), q(this.meshPoints.map((p) => p[1]), 0.99)];
    const dx = [q(this.drawnPoints.map((p) => p[0]), 0.01), q(this.drawnPoints.map((p) => p[0]), 0.99)];
    const dy = [q(this.drawnPoints.map((p) => p[1]), 0.01), q(this.drawnPoints.map((p) => p[1]), 0.99)];
    const s0 = ((ex[1] - ex[0]) / (dx[1] - dx[0]) + (ey[1] - ey[0]) / (dy[1] - dy[0])) / 2;
    const at = (s: number) => ({ px0: ex[0] - dx[0] * s, py0: ey[1] + dy[0] * s });
    let best = { pos_x: 0, pos_y: 0, scale: s0, f1: -1 };
    for (let s = s0 * 0.85; s <= s0 * 1.15; s += s0 * 0.005) {
      const { px0, py0 } = at(s);
      for (let ox = -40; ox <= 40; ox += 4)
        for (let oy = -40; oy <= 40; oy += 4) {
          const c = { pos_x: px0 + ox * s, pos_y: py0 - oy * s, scale: s };
          const sc = this.score(c, 4);
          if (sc.f1 > best.f1) best = { ...c, f1: sc.f1 };
        }
    }
    const fromAnchor = this.refine(best);
    if (!start) return fromAnchor;
    const fromStart = this.refine({ pos_x: start.pos_x, pos_y: start.pos_y, scale: start.scale, f1: this.score(start, 4).f1 });
    // The passes compare on samples, so the start itself, scored in full, is a candidate too
    const given = { pos_x: start.pos_x, pos_y: start.pos_y, scale: start.scale, ...this.score(start) };
    return [fromStart, fromAnchor, given].reduce((a, b) => (b.f1 > a.f1 ? b : a));
  }

  /** Three finer passes around a candidate, each with a smaller step; the last on every sample */
  private refine(start: Fit & { f1: number }): Fit & FitScore {
    let best = start;
    for (let round = 0; round < 3; round++) {
      const step = [1, 0.5, 0.25][round];
      const sstep = best.scale * [0.002, 0.001, 0.0005][round];
      let b = best;
      for (let s = best.scale - 4 * sstep; s <= best.scale + 4 * sstep + 1e-9; s += sstep)
        for (let ox = -6; ox <= 6; ox++)
          for (let oy = -6; oy <= 6; oy++) {
            const c = { pos_x: best.pos_x + ox * step * s, pos_y: best.pos_y - oy * step * s, scale: s };
            const sc = this.score(c, round < 2 ? 4 : 1);
            if (sc.f1 > b.f1) b = { ...c, f1: sc.f1 };
          }
      best = b;
    }
    return { pos_x: best.pos_x, pos_y: best.pos_y, scale: best.scale, ...this.score(best) };
  }
}
