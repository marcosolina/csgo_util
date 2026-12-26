// Draw the floors of a map with several storeys and one radar picture only, from the map's navigation mesh.
//
// For each map of DRAWN_FLOORS (tools/lib/maps.ts) this writes one picture a storey, <entry>_<floor>.png, of the size
// of the map's own, and adds `floors` to the entry in radars.json; the entry's own picture stays as it is. In one of
// two ways:
// - A building drawn whole (`drawStorey`): Lake's radar draws the storeys of its house over each other (IX-105), Bank's
//   shows the inside of the bank and nothing of its roof (IX-115). Inside the walls there is the ground of that storey,
//   and nothing (transparent) around them, where the viewer shows the map's own picture. A storey the map's own picture
//   shows (`onRadar`) has that picture and none is written.
// - Beside what the radar shows (`drawBesideRadar`, for `radarShowsHighest`): storeys all over the map, of which the
//   radar shows the highest at each place (IX-139). That one keeps the radar's picture, the others are drawn there.
// Storeys of one building have its walls in the entry too (`floors_within`). Run it after the radar and the mesh of the
// map are extracted. It needs no game files.
//
// usage: node draw-floors.ts [--radars <dir>] [--meshes <dir>]

import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import zlib from "node:zlib";
import { addAliases, DRAWN_FLOORS, type DrawnMap, type DrawnStorey, entryKeyOf, type Index } from "../lib/maps.ts";
import { readPicture, writePng } from "../lib/picture.ts";
import { readJson, UI_PUBLIC, writeSortedJson } from "../lib/source2.ts";
import type { Mesh, Picture } from "./measure.ts";

/** The mesh stops this short of the walls, a player's radius, in game units: the ground is drawn up to them */
const PLAYER_RADIUS = 16;
/** The storey's ground and its edge, and how much is left of the picture around it inside the walls */
const GROUND = [112, 112, 118];
const EDGE = [205, 205, 210];
const AROUND = 0.3;
/** The viewer's own background (BACKGROUND_RGB in the page's drawMap.ts): a storey without ground where another has some */
const NOTHING = [18, 18, 18];
/**
 * How light a storey's own ground is at least, in the brightest of its channels: all that is darker than `to` goes between
 * the two, its shades kept. The viewer takes two pictures no farther apart than 25 for the same ground (ALIKE in the
 * page's floorPicture.ts), and a radar's black shadows for nothing at all.
 */
const LEAST_LIGHT = { from: 50, to: 70 };
/** The radar's own lines are this bright: its walls and furniture, which are the main storey's */
const LINE = 135;
/**
 * How the viewer compares two pictures (floorPicture.ts there): square by square of so many pixels, by the mean colour of
 * every second pixel each way, alike when no channel is farther apart than ALIKE. One more is left as room.
 */
const SQUARE = 4;
const ALIKE = 25;
const APART = ALIKE + 2;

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

/**
 * A storey's picture on a map whose radar shows the highest storey at each place. Where that is this one, and where no
 * storey has ground (a wall, the outside), it is the radar's, its darkest ground a little lighter; where the radar shows
 * another one, this storey's ground and its edge are drawn; where only others have ground there is nothing, and the
 * viewer shows theirs darker.
 * `grounds` has every storey's; `onRadar` tells whether the radar can show a storey at a pixel. With `walls` the picture
 * lies over the radar's (`floors_within`), so the radar's own pixels are left out of it; without, it stands alone and has
 * them.
 */
export function drawBesideRadar(base: Picture, grounds: readonly Uint8Array[], onRadar: (storey: number, x: number, y: number) => boolean, storey: number, walls?: readonly number[]): Picture {
  const { width, height } = base;
  const data = new Uint8Array(base.data.length);
  const [left, top, right, bottom] = walls ?? [0, 0, width, height];
  const ground = grounds[storey];
  // The picture's edge is no edge of the ground, nor are the walls: the storey can go on beyond them
  const ends = (x: number, y: number) => x >= 0 && y >= 0 && x < width && y < height && ground[y * width + x] === 0;
  if (!walls) data.set(base.data);
  for (let y = top; y < bottom; y++) {
    for (let x = left; x < right; x++) {
      const at = y * width + x;
      const shown = grounds.findLastIndex((g, k) => g[at] === 1 && onRadar(k, x, y));
      if (!grounds.some((g) => g[at] === 1)) continue;
      const i = at * 4;
      if (shown === storey) {
        const seen = [0, 1, 2].map((c) => NOTHING[c] + ((base.data[i + c] - NOTHING[c]) * base.data[i + 3]) / 255);
        const light = Math.max(...seen);
        const lift = LEAST_LIGHT.from + (light * (LEAST_LIGHT.to - LEAST_LIGHT.from)) / LEAST_LIGHT.to - light;
        if (light < LEAST_LIGHT.to) data.set([...seen.map((v) => Math.round(v + lift)), 255], i);
        continue;
      }
      if (ground[at] === 0) {
        // Nothing: transparent on a picture that stands alone, as the radars have it, or the radar's would show through
        data.set(walls ? [...NOTHING, 255] : [0, 0, 0, 0], i);
        continue;
      }
      const isEdge = ends(x - 1, y) || ends(x + 1, y) || ends(x, y - 1) || ends(x, y + 1);
      data.set([...(isEdge ? EDGE : GROUND), 255], i);
    }
  }
  return { width, height, data };
}

/** A picture as the viewer shows it: over the map's own when it is of one building, and over the viewer's background */
function seenOf(picture: Picture, under?: Picture): Uint8Array {
  const seen = new Uint8Array(picture.data.length);
  for (let i = 0; i < seen.length; i += 4) {
    for (let c = 0; c < 3; c++) {
      const back = under ? NOTHING[c] + ((under.data[i + c] - NOTHING[c]) * under.data[i + 3]) / 255 : NOTHING[c];
      seen[i + c] = Math.round(back + ((picture.data[i + c] - back) * picture.data[i + 3]) / 255);
    }
    seen[i + 3] = 255;
  }
  return seen;
}

/**
 * Keeps the storeys' pictures apart where the viewer would take two of them for the same ground though only one has some:
 * at the edge of a roof over a street the light corner of the one and the dark corner of the other even out, and whoever
 * stood in the street was drawn as on the roof (IX-138, on Westwood for 20 seconds). In such a square the ground of the
 * storey that needs the least of it is drawn a little lighter, until the two differ. Where the viewer looks at none of
 * its pixels, the square is wholly the storey's that has ground there: nothing on the other's picture, not the radar's
 * walls either, or else that ground is widened to it. Changes `pictures`.
 */
export function keepApart(base: Picture, pictures: readonly Picture[], grounds: readonly Uint8Array[], walls?: readonly number[]): void {
  const { width, height } = base;
  const seen = pictures.map((picture) => seenOf(picture, walls ? base : undefined));
  const [left, top, right, bottom] = walls ?? [0, 0, width, height];
  const squareOf = (x0: number, y0: number, step: number) => {
    const all: number[] = [];
    for (let y = y0; y < Math.min(height, y0 + SQUARE); y += step) for (let x = x0; x < Math.min(width, x0 + SQUARE); x += step) all.push(y * width + x);
    return all;
  };
  const isInside = (at: number) => at % width >= left && at % width < right && at >= top * width && at < bottom * width;
  const paint = (storey: number, at: number, colour: readonly number[]) => {
    const rounded = [...colour.map((v) => Math.min(255, Math.round(v))), 255];
    pictures[storey].data.set(rounded, at * 4);
    seen[storey].set(rounded, at * 4);
  };
  const colourOf = (storey: number, at: number) => [0, 1, 2].map((c) => seen[storey][at * 4 + c]);
  for (let y0 = top - (top % SQUARE); y0 < bottom; y0 += SQUARE) {
    for (let x0 = left - (left % SQUARE); x0 < right; x0 += SQUARE) {
      const whole = squareOf(x0, y0, 1).filter(isInside);
      const looked = squareOf(x0, y0, 2);
      const own = grounds.map((ground) => new Set(whole.filter((at) => ground[at] === 1)));
      /** By how much storey a's picture is lighter than b's as the viewer sees it, channel by channel, with a's own ground so much lighter */
      const over = (a: number, b: number, more = 0) => [0, 1, 2].map((c) => looked.reduce((sum, at) => sum + Math.min(255, seen[a][at * 4 + c] + (own[a].has(at) ? more : 0)) - seen[b][at * 4 + c], 0) / looked.length);
      const isAlike = (a: number, b: number) => over(a, b).every((by) => Math.abs(by) <= ALIKE);
      const lighterBy = (a: number, b: number) => {
        for (let more = 1; more < 256; more++) if (over(a, b, more).some((by) => by >= APART)) return more;
        return Infinity;
      };
      const lighten = (a: number, b: number) => {
        const [forA, forB] = [lighterBy(a, b), lighterBy(b, a)];
        const more = Math.min(forA, forB);
        const storey = forA <= forB ? a : b;
        if (more < Infinity) for (const at of own[storey]) paint(storey, at, colourOf(storey, at).map((v) => v + more));
      };
      // Lighter against one storey, it can be like a third one: once more for each
      for (let again = 0; again < pictures.length; again++) {
        for (let a = 0; a < pictures.length; a++) {
          for (let b = a + 1; b < pictures.length; b++) {
            if (whole.every((at) => own[a].has(at) === own[b].has(at)) || !isAlike(a, b)) continue;
            if (!looked.some((at) => own[a].has(at) || own[b].has(at))) {
              const [most, least] = own[a].size >= own[b].size ? [a, b] : [b, a];
              if (own[least].size === 0) for (const at of whole) paint(least, at, NOTHING);
              if (isAlike(a, b)) {
                const ground = [...own[most]].map((at) => colourOf(most, at));
                const mean = [0, 1, 2].map((c) => ground.reduce((sum, colour) => sum + colour[c], 0) / ground.length);
                for (const at of whole.filter((p) => !own[most].has(p))) paint(most, at, mean);
                own[most] = new Set(whole);
              }
            }
            if (isAlike(a, b)) lighten(a, b);
          }
        }
      }
    }
  }
}

/** The lowest and the highest storey take everything below and above, as the game's own floors do */
export const heightsOf = (storeys: readonly DrawnStorey[]): Array<[number, number]> =>
  storeys.map((s, i) => [i === 0 ? -16384 : s.from, i === storeys.length - 1 ? 16384 : s.to]);

/** The picture of a storey, in the way its map asks for */
export function pictureOf({ map, storeys, walls, site, radarShowsHighest, radarShows = [] }: DrawnMap, storey: number, base: Picture, grounds: readonly Uint8Array[]): Picture {
  const onRadar = (k: number, x: number, y: number) => {
    const other = radarShows.find(({ within: [left, top, right, bottom] }) => x >= left && x < right && y >= top && y < bottom);
    return other ? storeys[k].name === other.storey : !storeys[k].notOnRadar;
  };
  if (radarShowsHighest) return drawBesideRadar(base, grounds, onRadar, storey, walls);
  if (!walls) throw new Error(`${map}: storeys all over the map are drawn beside the radar's (radarShowsHighest)`);
  return drawStorey(base, grounds[storey], walls, storeys[storey].name === "default" ? { site } : undefined);
}

async function main() {
  const dir = (name: string, fallback: string) => {
    const at = process.argv.indexOf(name);
    return at > 0 ? process.argv[at + 1] : path.join(UI_PUBLIC, fallback);
  };
  const [radarDir, meshDir] = [dir("--radars", "radars"), dir("--meshes", "navmeshes")];
  const radars = readJson<Index>(path.join(radarDir, "radars.json"));
  const meshes = readJson<Record<string, { file: string }>>(path.join(meshDir, "navmeshes.json"));
  for (const drawn of DRAWN_FLOORS) {
    const key = entryKeyOf(radars, drawn);
    if (!key || !meshes[key]) throw new Error(`${drawn.map} of ${drawn.workshopId ? `Workshop ${drawn.workshopId}` : "the game"}: extract its radar and its mesh first`);
    const { floors: _floors, floors_within: _within, ...entry } = radars[key] as Index[string] & Numbers & { image: string };
    const { storeys, walls, asBefore } = drawn;
    const mesh = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(meshDir, meshes[key].file))).toString("utf8")) as Mesh;
    const base = await readPicture(path.join(radarDir, entry.image));
    const heights = heightsOf(storeys);
    const grounds = storeys.map((s) => groundMask(mesh, entry, base.width, base.height, s.from, s.to));
    // Over the radar's own picture there is nothing to draw, but for the squares keepApart changes
    const pictures = storeys.map((storey, i) => (storey.onRadar ? { ...base, data: new Uint8Array(base.data.length) } : pictureOf(drawn, i, base, grounds)));
    if (!asBefore) keepApart(base, pictures, grounds, walls);
    const floors = [];
    for (const [i, storey] of storeys.entries()) {
      const picture = pictures[i];
      if (storey.onRadar && picture.data.every((v) => v === 0)) {
        floors.push({ name: storey.name, image: entry.image, altitude_min: heights[i][0], altitude_max: heights[i][1] });
        console.log(`  ${key}: ${storey.name}, ${storey.from} to ${storey.to}: the radar's own picture`);
        continue;
      }
      const image = `${key}_${storey.name === "default" ? "main" : storey.name}.png`;
      await writePng(picture, path.join(radarDir, image));
      floors.push({ name: storey.name, image, altitude_min: heights[i][0], altitude_max: heights[i][1] });
      console.log(`  ${key}: ${storey.name}, ${storey.from} to ${storey.to} -> ${image}`);
    }
    radars[key] = { ...entry, floors, ...(walls ? { floors_within: [...walls] } : {}) };
  }
  // A map under an alias (Rush) has the floors of the entry it copies
  addAliases(radars);
  writeSortedJson(path.join(radarDir, "radars.json"), radars);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e: Error) => {
    console.error(`error: ${e.message}`);
    process.exitCode = 1;
  });
}
