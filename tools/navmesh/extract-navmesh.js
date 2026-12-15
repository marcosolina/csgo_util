#!/usr/bin/env node
// Extract CS2 navigation meshes (the walkable floor the game's bots use) for the 2D replay viewer, which
// spreads smokes and fires over that floor (ADR-005).
//
// For each map name (an official map, read from game/csgo/maps/<map>.vpk) or Workshop id (every map
// package inside that item's package), it extracts maps/<map>.nav with Source 2 Viewer's command-line
// tool, reads it (CS2 nav versions 30 to 36, or a CS:GO version 16 mesh some Workshop ports still carry),
// writes <out>/<map>.json.gz and merges an entry into <out>/navmeshes.json. With no map named, every map
// with a mesh in the install and in the Workshop folder. See README.md for the file's shape.
//
// usage: node extract-navmesh.js --cs2 <game/csgo folder> --s2v <Source2Viewer-CLI> [--out <dir>]
//                                [--workshop <workshop/content/730 folder>] [<map name | workshop id>...]

"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");
const zlib = require("zlib");
const { spawnSync } = require("child_process");

const DEFAULT_OUT = path.resolve(__dirname, "..", "..", "services", "IxigoUi", "src", "reactapp", "public", "navmeshes");
/** The shape of <map>.json.gz; the viewer refuses another (navMesh.ts) */
const FILE_FORMAT = 1;
/** A nav file smaller than this holds no floor (the workshop_preview_* maps carry a 247-byte one) */
const EMPTY_NAV_BYTES = 1024;

function usage(msg) {
  if (msg) console.error(`error: ${msg}\n`);
  console.error("usage: node extract-navmesh.js --cs2 <game/csgo folder> --s2v <Source2Viewer-CLI> [--out <dir>] [--workshop <workshop/content/730 folder>] [<map name | workshop id>...]");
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
  // <steamapps>/common/Counter-Strike Global Offensive/game/csgo -> <steamapps>/workshop/content/730
  if (!opts.workshop) opts.workshop = path.resolve(opts.cs2, "..", "..", "..", "..", "workshop", "content", "730");
  return opts;
}

// ---------------------------------------------------------------------------------------------------
// Source 2 Viewer

function runS2v(s2v, args) {
  const r = spawnSync(s2v, args, { encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
  if (r.error) throw new Error(`cannot run ${s2v}: ${r.error.message}`);
  if (r.status !== 0) throw new Error(`Source 2 Viewer failed (${r.status}): ${args.join(" ")}\n${r.stdout}\n${r.stderr}`);
  return r.stdout;
}

/** The paths in the package that start with `filter` (lines read "<path> CRC:... size:...") */
function listVpk(s2v, vpk, filter) {
  const r = spawnSync(s2v, ["-i", vpk, "-l", "-f", filter], { encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
  if (r.error) throw new Error(`cannot run ${s2v}: ${r.error.message}`);
  // Nothing under the filter is an exit code 1 with this message, not an error here
  if (r.status !== 0 && /No files matched/.test(`${r.stdout}${r.stderr}`)) return [];
  if (r.status !== 0) throw new Error(`Source 2 Viewer failed (${r.status}) listing ${filter} in ${vpk}\n${r.stdout}\n${r.stderr}`);
  return r.stdout.split(/\r?\n/).map(l => (/^(.*?) CRC:/.exec(l) || [])[1]).filter(p => p && p.startsWith(filter));
}

function extractFile(s2v, vpk, inner, tmp) {
  runS2v(s2v, ["-i", vpk, "-f", inner, "-o", tmp + path.sep]);
  const file = path.join(tmp, ...inner.split("/"));
  if (!fs.existsSync(file)) throw new Error(`Source 2 Viewer did not write ${inner}`);
  return file;
}

function gameVersion(cs2) {
  try {
    const m = fs.readFileSync(path.join(cs2, "steam.inf"), "utf8").match(/^PatchVersion=(.+)$/m);
    return m ? m[1].trim() : undefined;
  } catch { return undefined; }
}

// ---------------------------------------------------------------------------------------------------
// Nav readers. CS2 (versions 30 to 36) after Source 2 Viewer's NavMeshFile.cs, NavMeshArea.cs and
// NavMeshLadder.cs (ValveResourceFormat, MIT); CS:GO (versions 10 to 16) after the layout gonav reads.
// Both return { version, format, areas: [{ id, hull, corners: [x, y, z, ...], links: [area id, ...] }] }.

function reader(buf) {
  let p = 0;
  const need = n => { if (p + n > buf.length) throw new Error(`nav file ends early (at byte ${p} of ${buf.length})`); };
  return {
    get pos() { return p; },
    set pos(v) { p = v; },
    u8() { need(1); return buf.readUInt8(p++); },
    u16() { need(2); const v = buf.readUInt16LE(p); p += 2; return v; },
    u32() { need(4); const v = buf.readUInt32LE(p); p += 4; return v; },
    f32() { need(4); const v = buf.readFloatLE(p); p += 4; return v; },
    skip(n) { need(n); p += n; },
  };
}

function readCs2Nav(buf) {
  const r = reader(buf);
  // A binary KV3 block, from its 8-byte aligned start to the KV3 trailer
  const skipKv3 = () => {
    r.pos = (r.pos + 7) & ~7;
    const magic = r.u32();
    if ((magic & 0xffffff00) >>> 0 !== 0x4b563300) throw new Error(`no KV3 block at byte ${r.pos - 4}`);
    const end = buf.indexOf(Buffer.from([0x00, 0xdd, 0xee, 0xff]), r.pos);
    if (end < 0) throw new Error("KV3 block without its end marker");
    r.pos = end + 4;
  };
  if (r.u32() !== 0xfeedface) throw new Error("not a nav file");
  const version = r.u32();
  if (version < 30 || version > 36) throw new Error(`CS2 nav version ${version} not supported (30 to 36)`);
  r.u32(); // sub-version
  r.u8(); // analyzed
  const placeCount = r.u16();
  for (let i = 0; i < placeCount; i++) r.skip(r.u16());
  r.u8(); // has unnamed areas
  if (version >= 36) skipKv3(); // MovableMeshSettings
  let verts = null;
  let polys = null;
  if (version >= 31) {
    const vertexCount = r.u32();
    verts = new Float32Array(vertexCount * 3);
    for (let i = 0; i < verts.length; i++) verts[i] = r.f32();
    const polyCount = r.u32();
    polys = new Array(polyCount);
    for (let i = 0; i < polyCount; i++) {
      const n = r.u8();
      const corners = new Array(n);
      for (let k = 0; k < n; k++) {
        corners[k] = r.u32();
        if (corners[k] >= vertexCount) throw new Error(`polygon ${i} uses vertex ${corners[k]} of ${vertexCount}`);
      }
      if (version >= 35) r.u32(); // movable mesh id
      polys[i] = corners;
    }
    if (version >= 32 && (r.u32() & 1)) r.skip(r.u32() * 12); // corner gravity vectors
  }
  if (version >= 35) {
    const movableCount = r.u32();
    for (let i = 0; i < movableCount; i++) {
      const end = buf.indexOf(0, r.pos);
      if (end < 0) throw new Error("movable mesh name without its end");
      r.pos = end + 1;
      r.skip(48); // 3x4 matrix
    }
  }
  if (version >= 36) skipKv3(); // GameData
  const areaCount = r.u32();
  if (areaCount > buf.length / 16) throw new Error(`${areaCount} areas cannot fit in ${buf.length} bytes`);
  const areas = new Array(areaCount);
  for (let i = 0; i < areaCount; i++) {
    const id = r.u32();
    r.skip(8); // attribute flags
    const hull = r.u8();
    let corners;
    if (version >= 31) {
      const pi = r.u32();
      if (pi >= polys.length) throw new Error(`area ${id} uses polygon ${pi} of ${polys.length}`);
      corners = [];
      for (const v of polys[pi]) corners.push(verts[v * 3], verts[v * 3 + 1], verts[v * 3 + 2]);
    } else {
      const n = r.u32();
      if (n > 64) throw new Error(`area ${id} has ${n} corners`);
      corners = [];
      for (let k = 0; k < n * 3; k++) corners.push(r.f32());
    }
    if (corners.length < 9) throw new Error(`area ${id} has ${corners.length / 3} corners`);
    r.f32(); // unused
    const links = [];
    for (let k = 0; k < corners.length / 3; k++) {
      const n = r.u32();
      for (let j = 0; j < n; j++) { links.push(r.u32()); r.u32(); /* edge id */ }
    }
    if (r.u8() !== 0) throw new Error(`area ${id}: hiding spots inside the area, not expected in a CS2 nav`);
    if (r.u32() !== 0) throw new Error(`area ${id}: encounter paths, not expected in a CS2 nav`);
    r.skip(r.u32() * 4); // ladders above
    r.skip(r.u32() * 4); // ladders below
    areas[i] = { id, hull, corners, links };
  }
  // The ladders (not kept: a smoke or a fire does not climb them) close the part the viewer needs
  const ladderCount = r.u32();
  r.skip(ladderCount * (version >= 33 ? 4 + 4 + 12 + 12 + 4 + 4 + 7 * 4 : 4 + 4 + 12 + 12 + 4 + 4 + 5 * 4));
  return { version, format: "cs2", areas };
}

function readCsgoNav(buf) {
  const r = reader(buf);
  if (r.u32() !== 0xfeedface) throw new Error("not a nav file");
  const version = r.u32();
  if (version < 10 || version > 16) throw new Error(`CS:GO nav version ${version} not supported (10 to 16)`);
  r.u32(); // sub-version
  r.u32(); // BSP size
  if (version >= 14) r.u8(); // analyzed
  const placeCount = r.u16();
  for (let i = 0; i < placeCount; i++) r.skip(r.u16());
  if (version > 11) r.u8(); // has unnamed areas
  const areaCount = r.u32();
  if (areaCount > buf.length / 16) throw new Error(`${areaCount} areas cannot fit in ${buf.length} bytes`);
  const areas = new Array(areaCount);
  for (let i = 0; i < areaCount; i++) {
    const id = r.u32();
    r.skip(version < 13 ? 2 : 4); // attribute flags
    const nw = [r.f32(), r.f32(), r.f32()];
    const se = [r.f32(), r.f32(), r.f32()];
    const neZ = r.f32();
    const swZ = r.f32();
    const links = [];
    for (let d = 0; d < 4; d++) { const n = r.u32(); for (let k = 0; k < n; k++) links.push(r.u32()); }
    r.skip(r.u8() * (4 + 12 + 1)); // hiding spots
    if (version < 15) r.skip(r.u8() * 14); // approach spots
    const encounters = r.u32();
    for (let k = 0; k < encounters; k++) { r.skip(4 + 1 + 4 + 1); r.skip(r.u8() * 5); }
    r.u16(); // place
    for (let d = 0; d < 2; d++) r.skip(r.u32() * 4); // ladders up, down
    r.skip(8); // earliest occupy times
    if (version >= 11) r.skip(16); // light intensity
    if (version >= 16) r.skip(r.u32() * 5); // visible areas
    r.u32(); // inherit visibility from
    r.skip(r.u8() * 14); // game-specific data
    // Corners in order north-west, north-east, south-east, south-west
    const corners = [nw[0], nw[1], nw[2], se[0], nw[1], neZ, se[0], se[1], se[2], nw[0], se[1], swZ];
    areas[i] = { id, hull: 0, corners, links };
  }
  // The ladders end the file: 60 bytes each. Anything else means the layout was misread
  const ladderCount = r.u32();
  if (r.pos + ladderCount * 60 !== buf.length) {
    throw new Error(`CS:GO nav: ${ladderCount} ladders after the areas leave ${buf.length - r.pos - ladderCount * 60} bytes unread`);
  }
  return { version, format: "csgo", areas };
}

function readNav(buf) {
  if (buf.length < 12 || buf.readUInt32LE(0) !== 0xfeedface) throw new Error("not a nav file");
  return buf.readUInt32LE(4) >= 30 ? readCs2Nav(buf) : readCsgoNav(buf);
}

// ---------------------------------------------------------------------------------------------------
// The viewer's shape: hull 0 only, vertices rounded to whole units and shared, each area a list of
// vertex indexes, its links as area indexes (README.md)

function toMeshFile(map, nav) {
  const areas = nav.areas.filter(a => a.hull === 0);
  const indexOf = new Map(areas.map((a, i) => [a.id, i]));
  if (indexOf.size !== areas.length) throw new Error("two areas share an id");
  const vertexOf = new Map();
  const vertices = [];
  let droppedLinks = 0;
  const polygons = areas.map(a => {
    const out = [];
    for (let k = 0; k < a.corners.length; k += 3) {
      const x = Math.round(a.corners[k]);
      const y = Math.round(a.corners[k + 1]);
      const z = Math.round(a.corners[k + 2]);
      if (![x, y, z].every(Number.isFinite) || Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) > 65536) {
        throw new Error(`area ${a.id} has a corner outside the map (${x}, ${y}, ${z})`);
      }
      const key = `${x},${y},${z}`;
      let v = vertexOf.get(key);
      if (v === undefined) { v = vertices.length / 3; vertexOf.set(key, v); vertices.push(x, y, z); }
      out.push(v);
    }
    return out;
  });
  const links = areas.map(a => {
    const seen = new Set();
    for (const id of a.links) {
      const j = indexOf.get(id);
      if (j === undefined) droppedLinks++;
      else seen.add(j);
    }
    return [...seen];
  });
  return {
    file: { format: FILE_FORMAT, map, vertices, areas: polygons, links },
    hulls: new Set(nav.areas.map(a => a.hull)).size,
    droppedLinks,
  };
}

// ---------------------------------------------------------------------------------------------------
// Finding the meshes

/** Reads one map's nav from a package that holds maps/<map>.nav; null when it has none or an empty one */
function readMapNav(opts, vpk, map, tmp, label) {
  const inner = `maps/${map}.nav`;
  if (!listVpk(opts.s2v, vpk, inner).includes(inner)) return null;
  const buf = fs.readFileSync(extractFile(opts.s2v, vpk, inner, tmp));
  if (buf.length < EMPTY_NAV_BYTES) {
    console.log(`  skipped ${label}: ${inner} holds no floor (${buf.length} bytes)`);
    return null;
  }
  return buf;
}

function officialCandidates(opts, maps, tmp, explicit) {
  const found = [];
  let failed = 0;
  const version = gameVersion(opts.cs2);
  for (const map of maps) {
    const vpk = path.join(opts.cs2, "maps", `${map}.vpk`);
    try {
      if (!fs.existsSync(vpk)) throw new Error(`${map}: ${vpk} not found (not an official map of this install)`);
      const buf = readMapNav(opts, vpk, map, tmp, map);
      if (!buf) {
        if (explicit) throw new Error(`${map}: no usable maps/${map}.nav in ${vpk}`);
        continue;
      }
      found.push({ map, buf, source: "official", gameVersion: version, explicit, label: map });
    } catch (e) {
      console.error(`  error: ${e.message}`);
      failed++;
    }
  }
  return { found, failed };
}

/**
 * A Workshop item's package holds each map's own package as maps/<map>.vpk, and the nav is inside that
 * one (a nav outside it, as Lake 3219506727 carries, is the old item's mesh in other coordinates).
 * Source 2 Viewer cannot open a package inside a package, so the inner one is extracted first. When the
 * item has a radar overview, only the maps it describes are taken (Lake's package also carries
 * testmap01 and untitled_1, Whiterun's a temp map).
 */
function workshopCandidates(opts, id, tmp, explicit) {
  const dir = path.join(opts.workshop, id);
  const vpks = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith(".vpk")) : [];
  if (!vpks.length) {
    if (explicit) throw new Error(`Workshop ${id}: no .vpk in ${dir} (is the map downloaded? CS:GO-era items are not read)`);
    return { found: [], failed: 0 };
  }
  const vpk = path.join(dir, vpks.find(f => f.endsWith("_dir.vpk")) || vpks[0]);
  const top = listVpk(opts.s2v, vpk, "maps/");
  const maps = top.map(p => (/^maps\/([^/]+)\.vpk$/.exec(p) || [])[1]).filter(Boolean);
  const overviews = listVpk(opts.s2v, vpk, "resource/overviews/")
    .map(p => (/^resource\/overviews\/([^/]+)\.txt$/.exec(p) || [])[1]).filter(Boolean);
  const described = maps.filter(m => overviews.includes(m));
  const wanted = described.length ? described : maps;
  const found = [];
  let failed = 0;
  for (const map of wanted) {
    const inner = path.join(tmp, `ws-${id}`);
    try {
      const mapVpk = extractFile(opts.s2v, vpk, `maps/${map}.vpk`, inner);
      const buf = readMapNav(opts, mapVpk, map, inner, `${id} ${map}`);
      if (buf) found.push({ map, buf, source: "workshop", workshopId: id, explicit, label: `${id} ${map}` });
    } catch (e) {
      console.error(`  error: Workshop ${id} ${map}: ${e.message}`);
      failed++;
    } finally {
      fs.rmSync(inner, { recursive: true, force: true });
    }
  }
  const skipped = maps.filter(m => !wanted.includes(m) && !/_skybox/.test(m));
  if (skipped.length) console.log(`  ${id}: left out ${skipped.join(", ")} (no radar overview in the package)`);
  if (top.some(p => /^maps\/[^/]+\.nav$/.test(p))) console.log(`  ${id}: ignored the nav outside the map package`);
  if (!found.length && !failed && explicit) throw new Error(`Workshop ${id}: no map package with a usable nav in ${vpk}`);
  return { found, failed };
}

/**
 * Two candidates for one map name (two Workshop items share de_lake on this PC, or a Workshop item
 * shares an official map's name): a map named on the command line wins; then the item the radar came
 * from (radars.json), since the mesh must be in the radar's coordinates; then the one already in
 * navmeshes.json; then a CS2 mesh over a CS:GO one, the official map over the Workshop, the newest item.
 */
function choose(candidates, radar, existing) {
  const sameSource = (c, entry) => entry && (entry.workshop_id ? c.workshopId === entry.workshop_id : c.source === "official");
  const score = c => [
    c.explicit ? 1 : 0,
    sameSource(c, radar) ? 1 : 0,
    sameSource(c, existing) ? 1 : 0,
    c.nav.format === "cs2" ? 1 : 0,
    c.source === "official" ? 1 : 0,
    c.workshopId ? Number(c.workshopId) : 0,
  ];
  const better = (a, b) => {
    const sa = score(a);
    const sb = score(b);
    for (let i = 0; i < sa.length; i++) if (sa[i] !== sb[i]) return sa[i] > sb[i];
    return false;
  };
  return candidates.reduce((best, c) => (better(c, best) ? c : best));
}

function readJson(file) {
  if (!fs.existsSync(file)) return {};
  try { return JSON.parse(fs.readFileSync(file, "utf8")); } catch (e) { throw new Error(`cannot read ${file}: ${e.message}`); }
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  const mapsDir = path.join(opts.cs2, "maps");
  if (!fs.existsSync(mapsDir)) usage(`${mapsDir} not found: --cs2 must be the game/csgo folder`);
  fs.mkdirSync(opts.out, { recursive: true });
  const indexFile = path.join(opts.out, "navmeshes.json");
  const index = readJson(indexFile);
  const radars = readJson(path.join(opts.out, "..", "radars", "radars.json"));
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "navmesh-"));
  const all = !opts.targets.length;
  let failed = 0;
  const candidates = [];
  try {
    const officialMaps = all
      ? fs.readdirSync(mapsDir).filter(f => f.endsWith(".vpk") && !/_vanity\.vpk$/.test(f)).map(f => path.basename(f, ".vpk"))
      : opts.targets.filter(t => !/^\d+$/.test(t));
    if (officialMaps.length) {
      console.log(`official: ${mapsDir}`);
      const r = officialCandidates(opts, officialMaps, tmp, !all);
      candidates.push(...r.found);
      failed += r.failed;
    }
    const ids = all
      ? (fs.existsSync(opts.workshop) ? fs.readdirSync(opts.workshop).filter(f => /^\d+$/.test(f)) : [])
      : opts.targets.filter(t => /^\d+$/.test(t));
    if (ids.length) console.log(`workshop: ${opts.workshop}`);
    for (const id of ids) {
      try {
        const r = workshopCandidates(opts, id, tmp, !all);
        candidates.push(...r.found);
        failed += r.failed;
      } catch (e) {
        console.error(`  error: ${e.message}`);
        failed++;
      }
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }

  // Read every candidate, then keep one per map name
  const byMap = new Map();
  for (const c of candidates) {
    try {
      c.nav = readNav(c.buf);
      c.mesh = toMeshFile(c.map, c.nav);
      if (!c.mesh.file.areas.length) { console.log(`  skipped ${c.label}: no area of hull 0`); continue; }
      if (!byMap.has(c.map)) byMap.set(c.map, []);
      byMap.get(c.map).push(c);
    } catch (e) {
      console.error(`  error: ${c.label}: ${e.message}`);
      failed++;
    }
  }
  let written = 0;
  for (const map of [...byMap.keys()].sort()) {
    const list = byMap.get(map);
    const pick = choose(list, radars[map], index[map]);
    for (const other of list.filter(c => c !== pick)) {
      console.log(`  note: ${map} from ${pick.label} rather than ${other.label}`);
    }
    if (index[map] && index[map].workshop_id !== pick.workshopId) {
      console.log(`  note: ${map} replaces an entry from ${index[map].workshop_id ? "Workshop " + index[map].workshop_id : "the official files"}`);
    }
    const json = JSON.stringify(pick.mesh.file);
    const gz = zlib.gzipSync(json, { level: 9 });
    const file = `${map}.json.gz`;
    fs.writeFileSync(path.join(opts.out, file), gz);
    const entry = { file, source: pick.source };
    if (pick.workshopId) entry.workshop_id = pick.workshopId;
    else if (pick.gameVersion) entry.game_version = pick.gameVersion;
    entry.nav_format = pick.nav.format;
    entry.nav_version = pick.nav.version;
    entry.areas = pick.mesh.file.areas.length;
    index[map] = entry;
    written++;
    const links = pick.mesh.file.links.reduce((s, l) => s + l.length, 0);
    const notes = [];
    if (pick.mesh.hulls > 1) notes.push(`kept hull 0 of ${pick.mesh.hulls}`);
    if (pick.mesh.droppedLinks) notes.push(`${pick.mesh.droppedLinks} links to other hulls dropped`);
    if (pick.nav.format === "csgo") notes.push("CS:GO mesh");
    console.log(`  ${map}: ${pick.label}, nav ${pick.nav.version}, ${entry.areas} areas, ${pick.mesh.file.vertices.length / 3} vertices, ${links} links -> ${file} (${(gz.length / 1024).toFixed(1)} KB)${notes.length ? `; ${notes.join("; ")}` : ""}`);
  }
  const sorted = Object.fromEntries(Object.keys(index).sort().map(k => [k, index[k]]));
  fs.writeFileSync(indexFile, JSON.stringify(sorted, null, 2) + "\n");
  console.log(`wrote ${written} mesh(es) and ${indexFile}`);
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
