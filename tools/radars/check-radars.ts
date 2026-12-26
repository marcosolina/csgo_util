// How well each radar lines up with our games: for every CS2 demo under a folder, the share of the players'
// positions that fall on the drawn floor of the radar the viewer would pick for it (radars.json, ADR-006), as
// iteration 5 measured the radars. Reads the demos only; never point it at a shared folder: copy the demos to a
// local folder first. See README.md.
//
// usage: node check-radars.ts <demo folder> [--radars <dir>] [--min <percent>] [--picture <out dir>] [--every <ticks>]
// --min exits 1 when a demo scores under it, has nothing to measure (no round, no position, an unreadable demo)
// or its map has no radar, and when the folder holds no CS2 demo at all;
// --picture writes <out dir>/<demo>.png, the radar with each position drawn green on the floor, red elsewhere on the
// picture, and blue at the picture's edge for a position outside it. Every demo gets a line, a skipped one too.

import fs from "node:fs";
import path from "node:path";
import { parseEvent, parseHeader, parseTicks } from "@laihoe/demoparser2";
import { readPicture, writePng } from "../lib/picture.ts";
import { UI_PUBLIC } from "../lib/source2.ts";
import { countShares, drawnMask, entryKeys, floorImage, grow, mainImage, type Picture, type RadarNumbers, toPixel } from "./measure.ts";

const USAGE = "usage: node check-radars.ts <demo folder> [--radars <dir>] [--min <percent>] [--picture <out dir>] [--every <ticks>]";

interface Options {
  folder: string;
  radars: string;
  min?: number;
  picture?: string;
  every: number;
}

function parseCommandLine(argv: string[]): Options {
  const usage = (msg?: string): never => {
    if (msg) console.error(`error: ${msg}\n`);
    console.error(USAGE);
    process.exit(2);
  };
  let folder: string | undefined;
  let radars = path.join(UI_PUBLIC, "radars");
  let min: number | undefined;
  let picture: string | undefined;
  let every = 128;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const value = (): string => (i + 1 < argv.length ? argv[++i] : usage(`${a} needs a value`));
    if (a === "--radars") radars = path.resolve(value());
    else if (a === "--min") min = Number(value());
    else if (a === "--picture") picture = path.resolve(value());
    else if (a === "--every") every = Number(value());
    else if (a === "-h" || a === "--help") usage();
    else if (a.startsWith("--")) usage(`unknown option ${a}`);
    else if (folder) usage("one demo folder only");
    else folder = path.resolve(a);
  }
  if (!folder) return usage("the demo folder is required");
  if (min !== undefined && !(min >= 0 && min <= 100)) usage("--min is a percentage");
  if (!(every > 0)) usage("--every is a number of ticks");
  return { folder, radars, min, picture, every };
}

/** Every .dem under the folder, three levels deep at most (one folder per night), sorted */
function demosUnder(folder: string): string[] {
  const out: string[] = [];
  const walk = (dir: string, depth: number) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory() && depth < 3) walk(p, depth + 1);
      else if (e.isFile() && /\.dem$/i.test(e.name)) out.push(p);
    }
  };
  walk(folder, 0);
  return out.sort();
}

const isCs2Demo = (file: string): boolean => {
  const fd = fs.openSync(file, "r");
  try {
    const b = Buffer.alloc(8);
    fs.readSync(fd, b, 0, 8, 0);
    return b.toString("latin1", 0, 7) === "PBDEMS2";
  } finally {
    fs.closeSync(fd);
  }
};

const percent = (n: number, of: number) => (of ? ((100 * n) / of).toFixed(1) : "0.0");

async function main(): Promise<number> {
  const opts = parseCommandLine(process.argv.slice(2));
  const radars = JSON.parse(fs.readFileSync(path.join(opts.radars, "radars.json"), "utf8")) as Record<string, RadarNumbers>;
  const pictures = new Map<string, { pic: Picture; near: Uint8Array }>();
  const pictureOf = async (image: string) => {
    let p = pictures.get(image);
    if (!p) {
      const pic = await readPicture(path.join(opts.radars, image));
      p = { pic, near: grow(drawnMask(pic), pic.width, pic.height) };
      pictures.set(image, p);
    }
    return p;
  };
  if (opts.picture) fs.mkdirSync(opts.picture, { recursive: true });
  let below = 0;
  let measured = 0;
  let cs2Demos = 0;
  for (const demo of demosUnder(opts.folder)) {
    const name = path.basename(demo);
    if (!isCs2Demo(demo)) {
      console.log(`${name}: not a CS2 demo, skipped`);
      continue;
    }
    cs2Demos++;
    let header: { map_name?: string; addons?: string };
    try {
      header = parseHeader(demo);
    } catch (e) {
      console.log(`${name}: cannot read its header (${(e as Error).message})`);
      if (opts.min !== undefined) below++;
      continue;
    }
    const map = header.map_name ?? "?";
    const key = entryKeys(map, header.addons).find((k) => radars[k]);
    if (!key) {
      // No radar to check: under --min that is no pass either
      const low = opts.min !== undefined;
      if (low) below++;
      console.log(`${name}: ${map}${header.addons ? ` (addons ${header.addons})` : ""} has no radar${low ? "  <- counted as under the minimum" : ""}`);
      continue;
    }
    const r = radars[key];
    let rows: Array<{ X: number; Y: number; Z: number; is_alive: boolean; team_num: number }>;
    try {
      const starts = (parseEvent(demo, "round_freeze_end") as Array<{ tick: number }>).map((e) => e.tick);
      const ends = (parseEvent(demo, "round_end") as Array<{ tick: number }>).map((e) => e.tick);
      if (!starts.length || !ends.length) {
        // Nothing to measure: under --min that is no pass
        const low = opts.min !== undefined;
        if (low) below++;
        console.log(`${name}: ${key}: no round played, nothing measured${low ? "  <- counted as under the minimum" : ""}`);
        continue;
      }
      const ticks: number[] = [];
      for (let t = Math.min(...starts); t < Math.max(...ends); t += opts.every) ticks.push(t);
      rows = parseTicks(demo, ["X", "Y", "Z", "is_alive", "team_num"], ticks) as typeof rows;
    } catch (e) {
      // A cut or damaged recording gets its line, and the run goes on with the next demo
      const low = opts.min !== undefined;
      if (low) below++;
      console.log(`${name}: ${key}: cannot read it (${(e as Error).message})${low ? "  <- counted as under the minimum" : ""}`);
      continue;
    }
    const points = [];
    const drawn: Array<{ image: string; px: number; py: number; on: boolean }> = [];
    for (const row of rows) {
      if (!row.is_alive || (row.team_num !== 2 && row.team_num !== 3)) continue;
      const image = floorImage(r, row.Z);
      const { pic, near } = await pictureOf(image);
      const [px, py] = toPixel(r, row.X, row.Y);
      points.push({ px, py, near, width: pic.width, height: pic.height });
      drawn.push({ image, px, py, on: px >= 0 && py >= 0 && px < pic.width && py < pic.height && near[py * pic.width + px] === 1 });
    }
    const s = countShares(points);
    const share = s.positions ? (100 * s.onFloor) / s.positions : 0;
    measured++;
    const low = opts.min !== undefined && (s.positions === 0 || share < opts.min);
    if (low) below++;
    console.log(
      `${name}: ${key}${r.workshop_id ? ` (item ${r.workshop_id})` : ""}: ${s.positions} positions, on the floor ${percent(s.onFloor, s.positions)}%, off it ${percent(s.offFloor, s.positions)}%, outside the picture ${percent(s.outside, s.positions)}%${low ? `  <- under ${opts.min}%` : ""}`,
    );
    if (opts.picture) {
      // The default floor's picture with the positions on that floor: green on the floor, red elsewhere on the
      // picture, and blue for a position outside the picture, drawn at the picture's edge nearest to it
      const main = mainImage(r);
      const { pic } = await pictureOf(main);
      const out: Picture = { width: pic.width, height: pic.height, data: Uint8Array.from(pic.data) };
      for (const d of drawn.filter((p) => p.image === main)) {
        const outside = d.px < 0 || d.py < 0 || d.px >= out.width || d.py >= out.height;
        const cx = Math.min(Math.max(d.px, 1), out.width - 2);
        const cy = Math.min(Math.max(d.py, 1), out.height - 2);
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            const p = ((cy + dy) * out.width + cx + dx) * 4;
            out.data.set(outside ? [60, 140, 255, 255] : d.on ? [40, 220, 60, 255] : [230, 40, 40, 255], p);
          }
      }
      const file = path.join(opts.picture, `${path.basename(demo, path.extname(demo))}.png`);
      await writePng(out, file);
      console.log(`  picture: ${file}`);
    }
  }
  if (!cs2Demos) {
    console.log(`no CS2 demo under ${opts.folder}${opts.min !== undefined ? "  <- counted as under the minimum" : ""}`);
    if (opts.min !== undefined) below++;
  }
  console.log(`${measured} demo(s) measured${opts.min !== undefined ? `, ${below} under ${opts.min}%` : ""}`);
  return below ? 1 : 0;
}

main().then(
  (code) => (process.exitCode = code),
  (e) => {
    console.error(`error: ${(e as Error).message}`);
    process.exitCode = 1;
  },
);
