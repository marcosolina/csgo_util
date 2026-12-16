// Extract CS2 navigation meshes (the walkable floor the game's bots use) for the 2D replay viewer, which
// spreads smokes and fires over that floor (ADR-005).
//
// For each map name (an official map, read from game/csgo/maps/<map>.vpk) or Workshop id (every map
// package inside that item's package), it extracts maps/<map>.nav with Source 2 Viewer's command-line
// tool, reads it (CS2 nav versions 30 to 36, or a CS:GO version 16 mesh some Workshop ports still carry),
// writes <out>/<entry>.json.gz and merges an entry into <out>/navmeshes.json. <entry> is the map name, or
// <map>@<item> for a second Workshop item with the same map name, by the radars' rule (ADR-006,
// tools/lib/maps.ts). With no map named, every map with a mesh in the install and in the Workshop folder.
// See README.md for the file's shape.
//
// usage: node extract-navmesh.ts --cs2 <game/csgo folder> --s2v <Source2Viewer-CLI> [--out <dir>]
//                                [--workshop <workshop/content/730 folder>] [<map name | workshop id>...]

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { addAliases, type Index, type IndexEntry, keysOf, moveDisplaced, officialNamesOf, type Origin, plainOwner } from "../lib/maps.ts";
import {
  extractFile,
  gameVersion,
  isWorkshopId,
  listVpk,
  parseMapCommandLine,
  readJson,
  UI_PUBLIC,
  workshopIds,
  workshopPackage,
  writeSortedJson,
} from "../lib/source2.ts";

const USAGE =
  "usage: node extract-navmesh.ts --cs2 <game/csgo folder> --s2v <Source2Viewer-CLI> [--out <dir>] [--workshop <workshop/content/730 folder>] [<map name | workshop id>...]";
/** The shape of <map>.json.gz; the viewer refuses another (navMesh.ts) */
const FILE_FORMAT = 1;
/** A nav file smaller than this holds no floor (the workshop_preview_* maps carry a 247-byte one) */
const EMPTY_NAV_BYTES = 1024;

// ---------------------------------------------------------------------------------------------------
// Nav readers. CS2 (versions 30 to 36) after Source 2 Viewer's NavMeshFile.cs, NavMeshArea.cs and
// NavMeshLadder.cs (ValveResourceFormat, MIT); CS:GO (versions 10 to 16) after the layout gonav reads.

interface NavArea {
  id: number;
  hull: number;
  /** x, y, z of each corner */
  corners: number[];
  /** Ids of the areas it links to */
  links: number[];
}

interface Nav {
  version: number;
  format: "cs2" | "csgo";
  areas: NavArea[];
}

function reader(buf: Buffer) {
  let p = 0;
  const need = (n: number) => {
    if (p + n > buf.length) throw new Error(`nav file ends early (at byte ${p} of ${buf.length})`);
  };
  return {
    get pos() {
      return p;
    },
    set pos(v: number) {
      p = v;
    },
    u8() {
      need(1);
      return buf.readUInt8(p++);
    },
    u16() {
      need(2);
      const v = buf.readUInt16LE(p);
      p += 2;
      return v;
    },
    u32() {
      need(4);
      const v = buf.readUInt32LE(p);
      p += 4;
      return v;
    },
    f32() {
      need(4);
      const v = buf.readFloatLE(p);
      p += 4;
      return v;
    },
    skip(n: number) {
      need(n);
      p += n;
    },
  };
}

function readCs2Nav(buf: Buffer): Nav {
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
  let verts: Float32Array | null = null;
  let polys: number[][] | null = null;
  if (version >= 31) {
    const vertexCount = r.u32();
    verts = new Float32Array(vertexCount * 3);
    for (let i = 0; i < verts.length; i++) verts[i] = r.f32();
    const polyCount = r.u32();
    polys = new Array<number[]>(polyCount);
    for (let i = 0; i < polyCount; i++) {
      const n = r.u8();
      const corners = new Array<number>(n);
      for (let k = 0; k < n; k++) {
        corners[k] = r.u32();
        if (corners[k] >= vertexCount) throw new Error(`polygon ${i} uses vertex ${corners[k]} of ${vertexCount}`);
      }
      if (version >= 35) r.u32(); // movable mesh id
      polys[i] = corners;
    }
    if (version >= 32 && r.u32() & 1) r.skip(r.u32() * 12); // corner gravity vectors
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
  const areas = new Array<NavArea>(areaCount);
  for (let i = 0; i < areaCount; i++) {
    const id = r.u32();
    r.skip(8); // attribute flags
    const hull = r.u8();
    const corners: number[] = [];
    if (verts && polys) {
      const pi = r.u32();
      if (pi >= polys.length) throw new Error(`area ${id} uses polygon ${pi} of ${polys.length}`);
      for (const v of polys[pi]) corners.push(verts[v * 3], verts[v * 3 + 1], verts[v * 3 + 2]);
    } else {
      const n = r.u32();
      if (n > 64) throw new Error(`area ${id} has ${n} corners`);
      for (let k = 0; k < n * 3; k++) corners.push(r.f32());
    }
    if (corners.length < 9) throw new Error(`area ${id} has ${corners.length / 3} corners`);
    r.f32(); // unused
    const links: number[] = [];
    for (let k = 0; k < corners.length / 3; k++) {
      const n = r.u32();
      for (let j = 0; j < n; j++) {
        links.push(r.u32());
        r.u32(); // edge id
      }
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

function readCsgoNav(buf: Buffer): Nav {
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
  const areas = new Array<NavArea>(areaCount);
  for (let i = 0; i < areaCount; i++) {
    const id = r.u32();
    r.skip(version < 13 ? 2 : 4); // attribute flags
    const nw = [r.f32(), r.f32(), r.f32()];
    const se = [r.f32(), r.f32(), r.f32()];
    const neZ = r.f32();
    const swZ = r.f32();
    const links: number[] = [];
    for (let d = 0; d < 4; d++) {
      const n = r.u32();
      for (let k = 0; k < n; k++) links.push(r.u32());
    }
    r.skip(r.u8() * (4 + 12 + 1)); // hiding spots
    if (version < 15) r.skip(r.u8() * 14); // approach spots
    const encounters = r.u32();
    for (let k = 0; k < encounters; k++) {
      r.skip(4 + 1 + 4 + 1);
      r.skip(r.u8() * 5);
    }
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

function readNav(buf: Buffer): Nav {
  if (buf.length < 12 || buf.readUInt32LE(0) !== 0xfeedface) throw new Error("not a nav file");
  return buf.readUInt32LE(4) >= 30 ? readCs2Nav(buf) : readCsgoNav(buf);
}

// ---------------------------------------------------------------------------------------------------
// The viewer's shape: hull 0 only, vertices rounded to whole units and shared, each area a list of
// vertex indexes, its links as area indexes (README.md)

interface MeshFile {
  format: number;
  map: string;
  vertices: number[];
  areas: number[][];
  links: number[][];
}

function toMeshFile(map: string, nav: Nav): { file: MeshFile; hulls: number; droppedLinks: number } {
  const areas = nav.areas.filter((a) => a.hull === 0);
  const indexOf = new Map(areas.map((a, i) => [a.id, i]));
  if (indexOf.size !== areas.length) throw new Error("two areas share an id");
  const vertexOf = new Map<string, number>();
  const vertices: number[] = [];
  let droppedLinks = 0;
  const polygons = areas.map((a) => {
    const out: number[] = [];
    for (let k = 0; k < a.corners.length; k += 3) {
      const x = Math.round(a.corners[k]);
      const y = Math.round(a.corners[k + 1]);
      const z = Math.round(a.corners[k + 2]);
      if (![x, y, z].every(Number.isFinite) || Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) > 65536) {
        throw new Error(`area ${a.id} has a corner outside the map (${x}, ${y}, ${z})`);
      }
      const key = `${x},${y},${z}`;
      let v = vertexOf.get(key);
      if (v === undefined) {
        v = vertices.length / 3;
        vertexOf.set(key, v);
        vertices.push(x, y, z);
      }
      out.push(v);
    }
    return out;
  });
  const links = areas.map((a) => {
    const seen = new Set<number>();
    for (const id of a.links) {
      const j = indexOf.get(id);
      if (j === undefined) droppedLinks++;
      else seen.add(j);
    }
    return [...seen];
  });
  return {
    file: { format: FILE_FORMAT, map, vertices, areas: polygons, links },
    hulls: new Set(nav.areas.map((a) => a.hull)).size,
    droppedLinks,
  };
}

// ---------------------------------------------------------------------------------------------------
// Finding the meshes

interface Candidate extends Origin {
  map: string;
  label: string;
  buf: Buffer;
  gameVersion?: string;
  nav?: Nav;
  mesh?: ReturnType<typeof toMeshFile>;
}

/** Reads one map's nav from a package that holds maps/<map>.nav; null when it has none or an empty one */
function readMapNav(s2v: string, vpk: string, map: string, tmp: string, label: string): Buffer | null {
  const inner = `maps/${map}.nav`;
  if (!listVpk(s2v, vpk, inner).includes(inner)) return null;
  const buf = fs.readFileSync(extractFile(s2v, vpk, inner, tmp));
  if (buf.length < EMPTY_NAV_BYTES) {
    console.log(`  skipped ${label}: ${inner} holds no floor (${buf.length} bytes)`);
    return null;
  }
  return buf;
}

function officialCandidates(s2v: string, cs2: string, maps: string[], tmp: string, explicit: boolean) {
  const found: Candidate[] = [];
  let failed = 0;
  const version = gameVersion(cs2);
  for (const map of maps) {
    const vpk = path.join(cs2, "maps", `${map}.vpk`);
    try {
      if (!fs.existsSync(vpk)) throw new Error(`${map}: ${vpk} not found (not an official map of this install)`);
      const buf = readMapNav(s2v, vpk, map, tmp, map);
      if (!buf) {
        if (explicit) throw new Error(`${map}: no usable maps/${map}.nav in ${vpk}`);
        continue;
      }
      found.push({ map, buf, source: "official", gameVersion: version, label: map });
    } catch (e) {
      console.error(`  error: ${(e as Error).message}`);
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
function workshopCandidates(s2v: string, workshop: string, id: string, tmp: string, explicit: boolean) {
  const vpk = workshopPackage(workshop, id);
  if (!vpk) {
    if (explicit) throw new Error(`Workshop ${id}: no .vpk in ${path.join(workshop, id)} (is the map downloaded? CS:GO-era items are not read)`);
    return { found: [] as Candidate[], failed: 0 };
  }
  const top = listVpk(s2v, vpk, "maps/");
  const maps = top.map((p) => /^maps\/([^/]+)\.vpk$/.exec(p)?.[1]).filter((m): m is string => m !== undefined);
  const overviews = listVpk(s2v, vpk, "resource/overviews/")
    .map((p) => /^resource\/overviews\/([^/]+)\.txt$/.exec(p)?.[1])
    .filter((m): m is string => m !== undefined);
  const described = maps.filter((m) => overviews.includes(m));
  const wanted = described.length ? described : maps;
  const found: Candidate[] = [];
  let failed = 0;
  for (const map of wanted) {
    const inner = path.join(tmp, `ws-${id}`);
    try {
      const mapVpk = extractFile(s2v, vpk, `maps/${map}.vpk`, inner);
      const buf = readMapNav(s2v, mapVpk, map, inner, `${id} ${map}`);
      if (buf) found.push({ map, buf, source: "workshop", workshopId: id, label: `${id} ${map}` });
    } catch (e) {
      console.error(`  error: Workshop ${id} ${map}: ${(e as Error).message}`);
      failed++;
    } finally {
      fs.rmSync(inner, { recursive: true, force: true });
    }
  }
  const skipped = maps.filter((m) => !wanted.includes(m) && !/_skybox/.test(m));
  if (skipped.length) console.log(`  ${id}: left out ${skipped.join(", ")} (no radar overview in the package)`);
  if (top.some((p) => /^maps\/[^/]+\.nav$/.test(p))) console.log(`  ${id}: ignored the nav outside the map package`);
  if (!found.length && !failed && explicit) throw new Error(`Workshop ${id}: no map package with a usable nav in ${vpk}`);
  return { found, failed };
}

function main(): number {
  const opts = parseMapCommandLine(process.argv.slice(2), USAGE, path.join(UI_PUBLIC, "navmeshes"));
  const mapsDir = path.join(opts.cs2, "maps");
  if (!fs.existsSync(mapsDir)) {
    console.error(`error: ${mapsDir} not found: --cs2 must be the game/csgo folder\n${USAGE}`);
    return 2;
  }
  fs.mkdirSync(opts.out, { recursive: true });
  const indexFile = path.join(opts.out, "navmeshes.json");
  const index = readJson<Index>(indexFile) as Index;
  const before: Index = { ...index };
  const radars = readJson<Index>(path.join(opts.out, "..", "radars", "radars.json")) as Index;
  const officialNames = officialNamesOf(opts.cs2);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "navmesh-"));
  const all = !opts.targets.length;
  let failed = 0;
  const candidates: Candidate[] = [];
  try {
    const officialMaps = all
      ? fs.readdirSync(mapsDir).filter((f) => f.endsWith(".vpk") && !/_vanity\.vpk$/.test(f)).map((f) => path.basename(f, ".vpk")).sort()
      : opts.targets.filter((t) => !isWorkshopId(t));
    if (officialMaps.length) {
      console.log(`official: ${mapsDir}`);
      const r = officialCandidates(opts.s2v, opts.cs2, officialMaps, tmp, !all);
      candidates.push(...r.found);
      failed += r.failed;
    }
    const ids = all ? workshopIds(opts.workshop) : opts.targets.filter(isWorkshopId);
    if (ids.length) console.log(`workshop: ${opts.workshop}`);
    for (const id of ids) {
      try {
        const r = workshopCandidates(opts.s2v, opts.workshop, id, tmp, !all);
        candidates.push(...r.found);
        failed += r.failed;
      } catch (e) {
        console.error(`  error: ${(e as Error).message}`);
        failed++;
      }
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }

  // Read every candidate, then write each under its entry: the plain one by the radars' rule, <map>@<item> for the others
  const byMap = new Map<string, Candidate[]>();
  for (const c of candidates) {
    try {
      c.nav = readNav(c.buf);
      c.mesh = toMeshFile(c.map, c.nav);
      if (!c.mesh.file.areas.length) {
        console.log(`  skipped ${c.label}: no area of hull 0`);
        continue;
      }
      byMap.set(c.map, [...(byMap.get(c.map) ?? []), c]);
    } catch (e) {
      console.error(`  error: ${c.label}: ${(e as Error).message}`);
      failed++;
    }
  }
  let written = 0;
  for (const map of [...byMap.keys()].sort()) {
    const list = byMap.get(map) as Candidate[];
    const owner = plainOwner(map, list, [radars, before], officialNames);
    const filesOf = (e: IndexEntry) => [String(e.file)];
    const renamed = (e: IndexEntry, from: string, to: string): IndexEntry => ({ ...e, file: to + String(e.file).slice(from.length) });
    for (const move of moveDisplaced(map, owner, list, index, opts.out, filesOf, renamed)) console.log(`  moved ${move}: ${map} now belongs to ${owner.workshopId ? "Workshop " + owner.workshopId : "the official map"}`);
    const keys = keysOf(map, list, owner);
    list.forEach((c, i) => {
      const key = keys[i];
      const nav = c.nav as Nav;
      const mesh = c.mesh as ReturnType<typeof toMeshFile>;
      const old = index[key]; // after a move, the moved entry is no longer here
      if (old && (old.workshop_id ?? "official") !== (c.workshopId ?? "official")) {
        console.log(`  note: ${key} replaces an entry from ${old.workshop_id ? "Workshop " + old.workshop_id : "the official files"}`);
      }
      const gz = zlib.gzipSync(JSON.stringify(mesh.file), { level: 9 });
      const file = `${key}.json.gz`;
      fs.writeFileSync(path.join(opts.out, file), gz);
      const entry: Index[string] = { file, source: c.source };
      if (c.workshopId) entry.workshop_id = c.workshopId;
      else if (c.gameVersion) entry.game_version = c.gameVersion;
      entry.nav_format = nav.format;
      entry.nav_version = nav.version;
      entry.areas = mesh.file.areas.length;
      index[key] = entry;
      written++;
      const links = mesh.file.links.reduce((s, l) => s + l.length, 0);
      const notes: string[] = [];
      if (mesh.hulls > 1) notes.push(`kept hull 0 of ${mesh.hulls}`);
      if (mesh.droppedLinks) notes.push(`${mesh.droppedLinks} links to other hulls dropped`);
      if (nav.format === "csgo") notes.push("CS:GO mesh");
      console.log(
        `  ${key}: ${c.label}, nav ${nav.version}, ${entry.areas} areas, ${mesh.file.vertices.length / 3} vertices, ${links} links -> ${file} (${(gz.length / 1024).toFixed(1)} KB)${notes.length ? `; ${notes.join("; ")}` : ""}`,
      );
    });
  }
  for (const line of addAliases(index)) console.log(`  alias ${line}`);
  writeSortedJson(indexFile, index);
  console.log(`wrote ${written} mesh(es) and ${indexFile}`);
  if (failed) {
    console.error(`${failed} map(s) failed, see the errors above`);
    return 1;
  }
  return 0;
}

try {
  process.exitCode = main();
} catch (e) {
  console.error(`error: ${(e as Error).message}`);
  process.exitCode = 1;
}
