// Fits a radar's numbers (pos_x, pos_y, scale) to its map's navigation mesh, the walkable floor in game units,
// with no game needed: for a radar that does not line up with our games (a wrong scale or offset in the item's
// overview, as Chalice's and Dogtown's). Prints the score of the entry's numbers and of the fitted ones, both
// ways (the mesh on the drawn floor, the drawn floor covered by the mesh), and the line to add to RADAR_FIXES in
// tools/lib/maps.ts. The search starts both from the extents of the floor and the mesh and from the entry's numbers,
// so it never reports worse than those. Writes nothing. See README.md.
//
// usage: node fit-radar.ts <entry> [--radars <dir>] [--meshes <dir>]
// <entry> is a key of radars.json and navmeshes.json: a map name, or <map>@<item>.

import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { readPicture } from "../lib/picture.ts";
import { UI_PUBLIC } from "../lib/source2.ts";
import { type Fit, type FitScore, type Mesh, MeshFit, type RadarNumbers, rasterMesh } from "./measure.ts";

const USAGE = "usage: node fit-radar.ts <entry> [--radars <dir>] [--meshes <dir>]";

function parseCommandLine(argv: string[]): { entry: string; radars: string; meshes: string } {
  const usage = (msg?: string): never => {
    if (msg) console.error(`error: ${msg}\n`);
    console.error(USAGE);
    process.exit(2);
  };
  let entry: string | undefined;
  let radars = path.join(UI_PUBLIC, "radars");
  let meshes = path.join(UI_PUBLIC, "navmeshes");
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const value = (): string => (i + 1 < argv.length ? argv[++i] : usage(`${a} needs a value`));
    if (a === "--radars") radars = path.resolve(value());
    else if (a === "--meshes") meshes = path.resolve(value());
    else if (a === "-h" || a === "--help") usage();
    else if (a.startsWith("--")) usage(`unknown option ${a}`);
    else if (entry) usage("one entry only");
    else entry = a;
  }
  if (!entry) return usage("the entry is required");
  return { entry, radars, meshes };
}

const pct = (v: number) => `${(100 * v).toFixed(1)}%`;
const describe = (f: Fit, s: FitScore) =>
  `pos_x ${f.pos_x.toFixed(3)} pos_y ${f.pos_y.toFixed(3)} scale ${f.scale.toFixed(4)}: the mesh on the drawn floor ${pct(s.meshOnFloor)}, the drawn floor covered by the mesh ${pct(s.floorCovered)}`;

async function main(): Promise<number> {
  const opts = parseCommandLine(process.argv.slice(2));
  const radars = JSON.parse(fs.readFileSync(path.join(opts.radars, "radars.json"), "utf8")) as Record<string, RadarNumbers & { corrected?: string }>;
  const meshes = JSON.parse(fs.readFileSync(path.join(opts.meshes, "navmeshes.json"), "utf8")) as Record<string, { file: string }>;
  const r = radars[opts.entry];
  if (!r) throw new Error(`${opts.entry} is not in ${path.join(opts.radars, "radars.json")}`);
  const m = meshes[opts.entry];
  if (!m) throw new Error(`${opts.entry} has no mesh in ${path.join(opts.meshes, "navmeshes.json")}: extract it first (tools/navmesh)`);
  const mesh = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(opts.meshes, m.file))).toString("utf8")) as Mesh;
  const fit = new MeshFit(await readPicture(path.join(opts.radars, r.image)), rasterMesh(mesh));

  console.log(`${opts.entry}: ${r.image}, mesh ${m.file}${r.workshop_id ? `, item ${r.workshop_id}` : ""}`);
  console.log(`  entry's numbers${r.corrected ? " (already corrected)" : ""}: ${describe(r, fit.score(r))}`);
  const best = fit.fit(r);
  console.log(`  fitted:          ${describe(best, best)}`);
  const map = opts.entry.split("@")[0];
  const item = r.workshop_id ? `workshopId: "${r.workshop_id}", ` : "";
  console.log("  to correct the entry: add this to RADAR_FIXES in tools/lib/maps.ts with the <parts> filled in, run the radar tool");
  console.log("  for the map, then check our games with check-radars --min 95 (the fix-radar skill, steps 4 and 5):");
  console.log(
    `  { map: "${map}", ${item}pos_x: ${best.pos_x.toFixed(3)}, pos_y: ${best.pos_y.toFixed(3)}, scale: ${best.scale.toFixed(7)}, reason: "<what was wrong>; fitted to the map's navigation mesh: ${pct(best.meshOnFloor)} of the mesh on the drawn floor, ${pct(best.floorCovered)} of the floor covered; then <games> with check-radars: <shares>" },`,
  );
  return 0;
}

main().then(
  (code) => (process.exitCode = code),
  (e) => {
    console.error(`error: ${(e as Error).message}`);
    process.exitCode = 1;
  },
);
