// Draw the floors of a building whose map has one radar picture only, from the map's navigation mesh.
//
// Lake's radar draws the storeys of its house over each other in one picture, so the replay viewer has nothing to
// switch between (IX-105); Bank's shows the inside of the bank and nothing of its roof (IX-115). For each map of DRAWN_FLOORS (tools/lib/maps.ts) this writes one picture a storey,
// <entry>_<floor>.png, of the size of the map's own: inside the building's walls the ground of that storey, and
// nothing (transparent) around them, where the viewer shows the map's own picture. A storey the map's own picture
// shows (`onRadar`) has that picture and none is written. It adds `floors` and `floors_within` (the walls) to the entry
// in radars.json; the entry's own picture stays as it is. Run it after the radar and the mesh of the map are
// extracted. It needs no game files.
//
// usage: node draw-floors.ts [--radars <dir>] [--meshes <dir>]

import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import zlib from "node:zlib";
import { DRAWN_FLOORS, type DrawnStorey, type Index, itemKey } from "../lib/maps.ts";
import { readPicture, writePng } from "../lib/picture.ts";
import { readJson, UI_PUBLIC, writeSortedJson } from "../lib/source2.ts";
import type { Mesh, Picture } from "./measure.ts";

/** The mesh stops this short of the walls, a player's radius, in game units: the ground is drawn up to them */
const PLAYER_RADIUS = 16;
/** The storey's ground and its edge, and how much is left of the picture around it inside the walls */
const GROUND = [112, 112, 118];
const EDGE = [205, 205, 210];
const AROUND = 0.3;
/** The radar's own lines are this bright: its walls and furniture, which are the main storey's */
const LINE = 135;

interface Numbers {
  pos_x: number;
  pos_y: number;
  scale: number;
}

/** The distance from (x, y) to a convex polygon, 0 inside it */
function distanceTo(xs: number[], ys: number[], x: number, y: number): number {
  let positive = false;
  let negative = false;
  let nearest = Infinity;
  for (let i = 0; i < xs.length; i++) {
    const j = (i + 1) % xs.length;
    const [dx, dy] = [xs[j] - xs[i], ys[j] - ys[i]];
    const side = dx * (y - ys[i]) - dy * (x - xs[i]);
    positive ||= side > 0;
    negative ||= side < 0;
    const length = dx * dx + dy * dy;
    const along = length > 0 ? Math.min(1, Math.max(0, ((x - xs[i]) * dx + (y - ys[i]) * dy) / length)) : 0;
    nearest = Math.min(nearest, Math.hypot(x - xs[i] - along * dx, y - ys[i] - along * dy));
  }
  return positive && negative ? nearest : 0;
}

/** The pixels where the mesh has ground between two heights, up to the walls: 1 for each, row by row */
export function groundMask(mesh: Mesh, r: Numbers, width: number, height: number, from: number, to: number): Uint8Array {
  const mask = new Uint8Array(width * height);
  for (const area of mesh.areas) {
    const xs = area.map((v) => mesh.vertices[v * 3]);
    const ys = area.map((v) => mesh.vertices[v * 3 + 1]);
    const zs = area.map((v) => mesh.vertices[v * 3 + 2]);
    const z = (Math.min(...zs) + Math.max(...zs)) / 2;
    if (z < from || z >= to) continue;
    const left = Math.max(0, Math.floor((Math.min(...xs) - PLAYER_RADIUS - r.pos_x) / r.scale));
    const right = Math.min(width - 1, Math.ceil((Math.max(...xs) + PLAYER_RADIUS - r.pos_x) / r.scale));
    const top = Math.max(0, Math.floor((r.pos_y - Math.max(...ys) - PLAYER_RADIUS) / r.scale));
    const bottom = Math.min(height - 1, Math.ceil((r.pos_y - Math.min(...ys) + PLAYER_RADIUS) / r.scale));
    for (let py = top; py <= bottom; py++) {
      for (let px = left; px <= right; px++) {
        const i = py * width + px;
        if (!mask[i] && distanceTo(xs, ys, r.pos_x + (px + 0.5) * r.scale, r.pos_y - (py + 0.5) * r.scale) <= PLAYER_RADIUS) mask[i] = 1;
      }
    }
  }
  return mask;
}

/**
 * A storey's picture: inside `walls` (left, top, right, bottom in pixels) its ground and its edge over the map's
 * picture made darker, transparent outside them.
 * The main storey (`main`) has the radar's own lines over its ground too, and its bomb site as the radar draws it.
 */
export function drawStorey(base: Picture, ground: Uint8Array, walls: readonly number[], main?: { site?: readonly number[] }): Picture {
  const { width, height } = base;
  const data = new Uint8Array(base.data.length);
  const [left, top, right, bottom] = walls;
  const inside = (x: number, y: number) => x >= left && x < right && y >= top && y < bottom;
  const on = (x: number, y: number) => inside(x, y) && ground[y * width + x] === 1;
  for (let y = top; y < bottom; y++) {
    for (let x = left; x < right; x++) {
      const site = main?.site;
      const i = (y * width + x) * 4;
      const inSite = site && x >= site[0] && x < site[2] && y >= site[1] && y < site[3];
      const onLine = main && on(x, y) && Math.min(base.data[i], base.data[i + 1], base.data[i + 2]) >= LINE;
      const edge = on(x, y) && !(on(x - 1, y) && on(x + 1, y) && on(x, y - 1) && on(x, y + 1));
      for (let c = 0; c < 3; c++) data[i + c] = inSite || onLine ? base.data[i + c] : edge ? EDGE[c] : on(x, y) ? GROUND[c] : Math.round(base.data[i + c] * AROUND);
      data[i + 3] = 255;
    }
  }
  return { width, height, data };
}

/** The lowest and the highest storey take everything below and above, as the game's own floors do */
export const heightsOf = (storeys: readonly DrawnStorey[]): Array<[number, number]> =>
  storeys.map((s, i) => [i === 0 ? -16384 : s.from, i === storeys.length - 1 ? 16384 : s.to]);

async function main() {
  const dir = (name: string, fallback: string) => {
    const at = process.argv.indexOf(name);
    return at > 0 ? process.argv[at + 1] : path.join(UI_PUBLIC, fallback);
  };
  const [radarDir, meshDir] = [dir("--radars", "radars"), dir("--meshes", "navmeshes")];
  const radars = readJson<Index>(path.join(radarDir, "radars.json"));
  const meshes = readJson<Record<string, { file: string }>>(path.join(meshDir, "navmeshes.json"));
  for (const building of DRAWN_FLOORS) {
    const key = [building.map, itemKey(building.map, building.workshopId)].find((k) => radars[k]?.workshop_id === building.workshopId);
    if (!key || !meshes[key]) throw new Error(`${building.map} of Workshop ${building.workshopId}: extract its radar and its mesh first`);
    const entry = radars[key] as Index[string] & Numbers & { image: string };
    const mesh = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(meshDir, meshes[key].file))).toString("utf8")) as Mesh;
    const base = await readPicture(path.join(radarDir, entry.image));
    const heights = heightsOf(building.storeys);
    const floors = [];
    for (const [i, storey] of building.storeys.entries()) {
      if (storey.onRadar) {
        floors.push({ name: storey.name, image: entry.image, altitude_min: heights[i][0], altitude_max: heights[i][1] });
        console.log(`  ${key}: ${storey.name}, ${storey.from} to ${storey.to}: the radar's own picture`);
        continue;
      }
      const image = `${key}_${storey.name === "default" ? "main" : storey.name}.png`;
      const ground = groundMask(mesh, entry, base.width, base.height, storey.from, storey.to);
      await writePng(drawStorey(base, ground, building.walls, storey.name === "default" ? { site: building.site } : undefined), path.join(radarDir, image));
      floors.push({ name: storey.name, image, altitude_min: heights[i][0], altitude_max: heights[i][1] });
      console.log(`  ${key}: ${storey.name}, ${storey.from} to ${storey.to} -> ${image}`);
    }
    radars[key] = { ...entry, floors, floors_within: [...building.walls] };
  }
  writeSortedJson(path.join(radarDir, "radars.json"), radars);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e: Error) => {
    console.error(`error: ${e.message}`);
    process.exitCode = 1;
  });
}
