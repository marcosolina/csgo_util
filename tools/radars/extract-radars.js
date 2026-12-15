#!/usr/bin/env node
// Extract CS2 radar pictures and their alignment numbers for the 2D replay viewer.
//
// For each map name (an official map, read from the game's pak01_dir.vpk) or Workshop id (read
// from that item's package), it extracts resource/overviews/<map>.txt and the radar texture with
// Source 2 Viewer's command-line tool, writes <out>/<map>.png (plus <map>_<section>.png for every
// extra floor of a two-floor map) and merges the numbers into <out>/radars.json.
//
// usage: node extract-radars.js --cs2 <game/csgo folder> --s2v <Source2Viewer-CLI> [--out <dir>]
//                               [--workshop <workshop/content/730 folder>] <map name | workshop id>...
// A player at game position (x, y) is drawn at pixel ((x - pos_x) / scale, (pos_y - y) / scale).

"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawnSync } = require("child_process");

const DEFAULT_OUT = path.resolve(__dirname, "..", "..", "services", "IxigoUi", "src", "reactapp", "public", "radars");

function usage(msg) {
  if (msg) console.error(`error: ${msg}\n`);
  console.error("usage: node extract-radars.js --cs2 <game/csgo folder> --s2v <Source2Viewer-CLI> [--out <dir>] [--workshop <workshop/content/730 folder>] <map name | workshop id>...");
  process.exit(2);
}

function parseArgs(argv) {
  const opts = { out: DEFAULT_OUT, targets: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const value = () => { if (i + 1 >= argv.length) usage(`${a} needs a value`); return argv[++i]; };
    if (a === "--cs2") opts.cs2 = value();
    else if (a === "--s2v") opts.s2v = value();
    else if (a === "--out") opts.out = path.resolve(value());
    else if (a === "--workshop") opts.workshop = value();
    else if (a === "-h" || a === "--help") usage();
    else if (a.startsWith("--")) usage(`unknown option ${a}`);
    else opts.targets.push(a);
  }
  if (!opts.cs2 || !opts.s2v) usage("--cs2 and --s2v are required");
  if (!opts.targets.length) usage("give at least one map name or Workshop id");
  // <steamapps>/common/Counter-Strike Global Offensive/game/csgo -> <steamapps>/workshop/content/730
  if (!opts.workshop) opts.workshop = path.resolve(opts.cs2, "..", "..", "..", "..", "workshop", "content", "730");
  return opts;
}

// Minimal KeyValues1 reader: quoted or bare tokens, { }, // comments. Keys are lower-cased.
function parseKeyValues(text) {
  const tokens = [];
  const re = /\/\/[^\n]*|"((?:[^"\\]|\\.)*)"|([{}])|([^\s{}"]+)/g;
  let m;
  while ((m = re.exec(text))) {
    if (m[0].startsWith("//")) continue;
    if (m[1] !== undefined) tokens.push({ s: m[1] });
    else if (m[2]) tokens.push({ b: m[2] });
    else tokens.push({ s: m[3] });
  }
  let i = 0;
  function readObject() {
    const obj = {};
    while (i < tokens.length) {
      const t = tokens[i++];
      if (t.b === "}") return obj;
      if (t.b === "{") throw new Error("unexpected { in overview file");
      const key = t.s.toLowerCase();
      const next = tokens[i++];
      if (!next) break;
      obj[key] = next.b === "{" ? readObject() : next.s;
    }
    return obj;
  }
  return readObject();
}

function runS2v(s2v, args) {
  const r = spawnSync(s2v, args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  if (r.error) throw new Error(`cannot run ${s2v}: ${r.error.message}`);
  if (r.status !== 0) throw new Error(`Source 2 Viewer failed (${r.status}): ${args.join(" ")}\n${r.stdout}\n${r.stderr}`);
  return r.stdout;
}

function listVpk(s2v, vpk, filter) {
  const out = runS2v(s2v, ["-i", vpk, "-l", "-f", filter]);
  return out.split(/\r?\n/).map(l => l.split(" ")[0]).filter(p => p.startsWith(filter));
}

function extractFile(s2v, vpk, inner, tmp, decompile) {
  const args = ["-i", vpk, "-f", inner, "-o", tmp + path.sep];
  if (decompile) args.push("-d");
  runS2v(s2v, args);
  const written = decompile ? inner.replace(/\.vtex_c$/, ".png") : inner;
  const file = path.join(tmp, ...written.split("/"));
  if (!fs.existsSync(file)) throw new Error(`Source 2 Viewer did not write ${written}`);
  return file;
}

function pngSize(file) {
  const b = fs.readFileSync(file);
  if (b.toString("latin1", 1, 4) !== "PNG") throw new Error(`${file} is not a PNG`);
  return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
}

function num(v, what, map) {
  const n = Number(v);
  if (v === undefined || !Number.isFinite(n)) throw new Error(`${map}: overview has no numeric ${what}`);
  return n;
}

// The radar of floor <section> is <map>_radar_*.vtex_c for "default", <map>_<section>_radar_*.vtex_c otherwise.
function pickRadar(textures, map, section) {
  const base = `panorama/images/overheadmaps/${section === "default" ? map : `${map}_${section}`}_radar`;
  for (const suffix of ["_psd.vtex_c", "_tga.vtex_c", "_png.vtex_c"]) {
    if (textures.includes(base + suffix)) return base + suffix;
  }
  return textures.find(t => t.startsWith(base + "_png_") && t.endsWith(".vtex_c"));
}

function gameVersion(cs2) {
  try {
    const m = fs.readFileSync(path.join(cs2, "steam.inf"), "utf8").match(/^PatchVersion=(.+)$/m);
    return m ? m[1].trim() : undefined;
  } catch { return undefined; }
}

// Returns the number of maps that failed; each failure is printed and the other maps go on.
function processPackage(opts, vpk, maps, source, workshopId, tmp, radars) {
  const overviews = listVpk(opts.s2v, vpk, "resource/overviews/").filter(p => p.endsWith(".txt"));
  const textures = listVpk(opts.s2v, vpk, "panorama/images/overheadmaps/");
  let wanted = maps;
  if (!wanted) {
    // A Workshop package: every overview that has a radar picture. Some packages also carry
    // leftover overview files (de_ravine_skybox.txt, de_vandal_radar.txt) with no picture.
    const names = overviews.map(p => path.posix.basename(p, ".txt"));
    wanted = names.filter(n => pickRadar(textures, n, "default"));
    for (const n of names.filter(n => !wanted.includes(n))) console.log(`  skipped ${n}.txt: no ${n}_radar picture in the package`);
    if (!wanted.length) throw new Error(`${vpk}: no resource/overviews/*.txt with a radar picture in this package`);
  }
  let failed = 0;
  for (const map of wanted) {
    try {
      processMap(opts, vpk, map, overviews, textures, source, workshopId, tmp, radars);
    } catch (e) {
      console.error(`  error: ${e.message}`);
      failed++;
    }
  }
  return failed;
}

function processMap(opts, vpk, map, overviews, textures, source, workshopId, tmp, radars) {
  const inner = `resource/overviews/${map}.txt`;
  if (!overviews.includes(inner)) throw new Error(`${map}: ${inner} is not in ${vpk}`);
  const kv = parseKeyValues(fs.readFileSync(extractFile(opts.s2v, vpk, inner, tmp, false), "utf8"));
  const root = Object.values(kv).find(v => typeof v === "object");
  if (!root) throw new Error(`${map}: cannot read ${inner}`);
  const entry = {
    image: `${map}.png`,
    pos_x: num(root.pos_x, "pos_x", map),
    pos_y: num(root.pos_y, "pos_y", map),
    scale: num(root.scale, "scale", map),
  };
  const sections = root.verticalsections && typeof root.verticalsections === "object"
    ? Object.entries(root.verticalsections) : [];
  const floorNames = sections.length ? sections.map(([name]) => name) : ["default"];
  if (!floorNames.includes("default")) floorNames.unshift("default");

  // Decompile every floor first, so a map with a missing floor writes nothing.
  const floors = floorNames.map(name => {
    const texture = pickRadar(textures, map, name);
    if (!texture) throw new Error(`${map}: no radar texture for floor "${name}" under panorama/images/overheadmaps/`);
    const png = extractFile(opts.s2v, vpk, texture, tmp, true);
    const section = (sections.find(([n]) => n === name) || [])[1] || {};
    return { name, texture, png, image: name === "default" ? `${map}.png` : `${map}_${name}.png`, ...pngSize(png), section };
  });
  entry.width = floors[0].width;
  entry.height = floors[0].height;
  entry.source = source;
  if (workshopId) entry.workshop_id = workshopId;
  else if (gameVersion(opts.cs2)) entry.game_version = gameVersion(opts.cs2);
  if (sections.length) {
    entry.floors = floors.map(f => ({
      name: f.name,
      image: f.image,
      altitude_min: num(f.section.altitudemin, "AltitudeMin", map),
      altitude_max: num(f.section.altitudemax, "AltitudeMax", map),
    }));
  }
  if (floors.some(f => f.width !== entry.width || f.height !== entry.height)) {
    console.warn(`  warning: ${map} floors have different picture sizes`);
  }
  if (radars[map] && radars[map].workshop_id !== entry.workshop_id) {
    console.warn(`  note: ${map} replaces an entry from ${radars[map].workshop_id ? "Workshop " + radars[map].workshop_id : "the official files"}`);
  }
  for (const f of floors) {
    fs.copyFileSync(f.png, path.join(opts.out, f.image));
    console.log(`  ${map} ${f.name}: ${f.texture} -> ${f.image} (${f.width}x${f.height})`);
  }
  radars[map] = entry;
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  const official = path.join(opts.cs2, "pak01_dir.vpk");
  if (!fs.existsSync(official)) usage(`${official} not found: --cs2 must be the game/csgo folder`);
  fs.mkdirSync(opts.out, { recursive: true });
  const jsonFile = path.join(opts.out, "radars.json");
  const radars = fs.existsSync(jsonFile) ? JSON.parse(fs.readFileSync(jsonFile, "utf8")) : {};
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "radars-"));
  let failed = 0;
  try {
    const officialMaps = opts.targets.filter(t => !/^\d+$/.test(t));
    if (officialMaps.length) {
      console.log(`official: ${official}`);
      failed += processPackage(opts, official, officialMaps, "official", undefined, tmp, radars);
    }
    for (const id of opts.targets.filter(t => /^\d+$/.test(t))) {
      try {
        const dir = path.join(opts.workshop, id);
        const vpks = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith(".vpk")) : [];
        if (!vpks.length) throw new Error(`Workshop ${id}: no .vpk in ${dir} (is the map downloaded?)`);
        const vpk = path.join(dir, vpks.find(f => f.endsWith("_dir.vpk")) || vpks[0]);
        console.log(`workshop ${id}: ${vpk}`);
        failed += processPackage(opts, vpk, null, "workshop", id, tmp, radars);
      } catch (e) {
        console.error(`  error: ${e.message}`);
        failed++;
      }
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  const sorted = Object.fromEntries(Object.keys(radars).sort().map(k => [k, radars[k]]));
  fs.writeFileSync(jsonFile, JSON.stringify(sorted, null, 2) + "\n");
  console.log(`wrote ${jsonFile}`);
  if (failed) {
    console.error(`${failed} map(s) failed, see the errors above`);
    process.exit(1);
  }
}

try {
  main();
} catch (e) {
  console.error(`error: ${e.message}`);
  process.exit(1);
}
