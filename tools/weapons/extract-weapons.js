#!/usr/bin/env node
// Extract the CS2 HUD weapon icons for the 2D replay viewer.
//
// It extracts the equipment icons (panorama/images/icons/equipment/*.vsvg_c, decompiled to SVG) and the
// item definitions (scripts/items/items_game.txt) from the game's pak01_dir.vpk with Source 2 Viewer's
// command-line tool, and writes <out>/weapons.json: every weapon_* item definition index -> icon name,
// and each icon's size and SVG path data, ready for Path2D.
//
// usage: node extract-weapons.js --cs2 <game/csgo folder> --s2v <Source2Viewer-CLI> [--out <dir>] [--decimals <n>]
// The icon of a weapon follows the game's own rule (panorama loadout_grid.js, playerstats.js):
// icons/equipment/<item definition name without "weapon_">.svg, so weapon_ak47 is ak47.svg.

"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");
const zlib = require("zlib");
const { spawnSync } = require("child_process");

const DEFAULT_OUT = path.resolve(__dirname, "..", "..", "services", "IxigoUi", "src", "reactapp", "public", "weapons");
const ICON_DIR = "panorama/images/icons/equipment/";
const ITEMS_GAME = "scripts/items/items_game.txt";

function usage(msg) {
  if (msg) console.error(`error: ${msg}\n`);
  console.error("usage: node extract-weapons.js --cs2 <game/csgo folder> --s2v <Source2Viewer-CLI> [--out <dir>] [--decimals <n>]");
  process.exit(2);
}

function parseArgs(argv) {
  const opts = { out: DEFAULT_OUT, decimals: 2 };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const value = () => { if (i + 1 >= argv.length) usage(`${a} needs a value`); return argv[++i]; };
    if (a === "--cs2") opts.cs2 = value();
    else if (a === "--s2v") opts.s2v = value();
    else if (a === "--out") opts.out = path.resolve(value());
    else if (a === "--decimals") opts.decimals = Number(value());
    else if (a === "-h" || a === "--help") usage();
    else usage(`unknown argument ${a}`);
  }
  if (!opts.cs2 || !opts.s2v) usage("--cs2 and --s2v are required");
  if (!Number.isInteger(opts.decimals) || opts.decimals < 0 || opts.decimals > 6) usage("--decimals must be a whole number from 0 to 6");
  return opts;
}

// KeyValues1 reader of tools/radars/extract-radars.js: quoted or bare tokens, { }, // comments, keys
// lower-cased. items_game.txt repeats some blocks ("items" more than once), so a repeated block is merged.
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
      if (t.b === "{") throw new Error("unexpected { in items_game.txt");
      const key = t.s.toLowerCase();
      const next = tokens[i++];
      if (!next) break;
      const value = next.b === "{" ? readObject() : next.s;
      if (typeof value === "object" && typeof obj[key] === "object") Object.assign(obj[key], value);
      else obj[key] = value;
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

function gameVersion(cs2) {
  try {
    const m = fs.readFileSync(path.join(cs2, "steam.inf"), "utf8").match(/^PatchVersion=(.+)$/m);
    return m ? m[1].trim() : undefined;
  } catch { return undefined; }
}

// ---- SVG path data -------------------------------------------------------------------------------------

// Numbers each command takes. Arcs (A) are not here on purpose: no icon uses them today, and their
// one-character flags need a reader of their own, so an icon with an arc is refused and noticed.
const PARAMS = { m: 2, l: 2, h: 1, v: 1, c: 6, s: 4, q: 4, t: 2, z: 0 };

function parsePath(d, name) {
  const segs = [];
  const re = /([A-Za-z])|([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)|([\s,]+)/y;
  while (re.lastIndex < d.length) {
    const at = re.lastIndex;
    const m = re.exec(d);
    if (!m) throw new Error(`${name}: cannot read the path data at "${d.slice(at, at + 20)}"`);
    if (m[1]) {
      if (PARAMS[m[1].toLowerCase()] === undefined) throw new Error(`${name}: path command ${m[1]} is not supported`);
      segs.push({ cmd: m[1], nums: [] });
    } else if (m[2]) {
      if (!segs.length) throw new Error(`${name}: path data starts with a number`);
      segs[segs.length - 1].nums.push(Number(m[2]));
    }
  }
  if (!segs.length || segs[0].cmd.toLowerCase() !== "m") throw new Error(`${name}: path data does not start with M`);
  for (const s of segs) {
    const n = PARAMS[s.cmd.toLowerCase()];
    if (n === 0 ? s.nums.length : !s.nums.length || s.nums.length % n) throw new Error(`${name}: ${s.cmd} has ${s.nums.length} numbers`);
  }
  return segs;
}

// Shortest form of n rounded to <decimals> places: no trailing zeros, no leading zero (".15", "-.4").
function fmt(n, decimals) {
  return String(Number(n.toFixed(decimals))).replace(/^(-?)0\./, "$1.");
}

// Same commands in the same order, every number rounded to <decimals> places. Most icons are drawn with
// relative commands (c, l, v), whose rounding errors would add up along a path (half a unit by the end of
// the traced SG 553), so a relative number is rounded against the rounded pen position, not the exact
// one: every point stays within one rounding step of where the game draws it. Numbers are separated by a
// comma, or by nothing before a minus sign, as in the game's own files.
function roundPath(d, decimals, name) {
  const segs = parsePath(d, name);
  const round = (n) => Number(n.toFixed(decimals));
  const exact = [0, 0], drawn = [0, 0], exactStart = [0, 0], drawnStart = [0, 0];
  const written = segs.map((s) => {
    const lc = s.cmd.toLowerCase();
    const rel = s.cmd === lc;
    const n = PARAMS[lc];
    if (lc === "z") {
      exact.splice(0, 2, ...exactStart);
      drawn.splice(0, 2, ...drawnStart);
      return { cmd: s.cmd, nums: [] };
    }
    const nums = [];
    for (let g = 0; g < s.nums.length; g += n) {
      const group = s.nums.slice(g, g + n);
      const axes = lc === "h" ? [0] : lc === "v" ? [1] : group.map((_, i) => i % 2);
      const out = group.map((v, i) => (rel ? round(exact[axes[i]] + v - drawn[axes[i]]) : round(v)));
      // The group's last number (last two for a point) moves the pen.
      for (let i = group.length - (lc === "h" || lc === "v" ? 1 : 2); i < group.length; i++) {
        const a = axes[i];
        exact[a] = (rel ? exact[a] : 0) + group[i];
        drawn[a] = (rel ? drawn[a] : 0) + out[i];
      }
      if (lc === "m" && g === 0) {
        exactStart.splice(0, 2, ...exact);
        drawnStart.splice(0, 2, ...drawn);
      }
      nums.push(...out);
    }
    return { cmd: s.cmd, nums };
  });
  let out = "";
  for (const s of written) {
    out += s.cmd;
    s.nums.forEach((n, i) => {
      const t = fmt(n, decimals);
      if (i > 0 && !t.startsWith("-")) out += ",";
      out += t;
    });
  }
  // Read the result back: it must give the same commands and exactly the numbers meant.
  const back = parsePath(out, name);
  const same = back.length === written.length && back.every((s, k) => s.cmd === written[k].cmd && s.nums.length === written[k].nums.length
    && s.nums.every((v, j) => v === written[k].nums[j]));
  if (!same) throw new Error(`${name}: the rounded path data does not read back the same`);
  return out;
}

// ---- SVG -----------------------------------------------------------------------------------------------

// What the game's icons contain today. Anything else (a transform, a style, a gradient, a stroke, a shape
// other than <path>) would draw differently from the path data alone, so the icon is refused.
const ALLOWED = {
  svg: ["id", "version", "xmlns", "xmlns:xlink", "x", "y", "width", "height", "viewBox", "enable-background", "xml:space", "fill"],
  g: ["id"],
  path: ["id", "d", "fill", "fill-rule", "clip-rule", "fill-opacity", "opacity"],
};
const WHITE = /^(#fff|#ffffff|white)$/i;

function readAttrs(text, el, name) {
  const attrs = {};
  const re = /([A-Za-z_:][\w:.-]*)\s*=\s*"([^"]*)"/g;
  let m;
  while ((m = re.exec(text))) {
    if (!ALLOWED[el].includes(m[1])) throw new Error(`${name}: <${el}> has ${m[1]}="${m[2].slice(0, 30)}", which the script does not handle`);
    attrs[m[1]] = m[2];
  }
  if (text.replace(re, "").replace(/\/\s*$/, "").trim()) throw new Error(`${name}: cannot read the attributes of <${el}>`);
  return attrs;
}

function svgToIcon(svg, name, decimals) {
  const body = svg.replace(/<\?xml[\s\S]*?\?>|<!--[\s\S]*?-->|<!DOCTYPE[^>]*>/g, "");
  let root;
  const paths = [];
  for (const m of body.matchAll(/<(\/?)([A-Za-z][\w:.-]*)([^>]*)>/g)) {
    const [, closing, el, rest] = m;
    if (!ALLOWED[el]) throw new Error(`${name}: has a <${el}> element, which the script does not handle`);
    if (closing) continue;
    const attrs = readAttrs(rest, el, name);
    if (el === "svg") root = attrs;
    else if (el === "path") paths.push(attrs);
  }
  if (!root) throw new Error(`${name}: no <svg> element`);
  const vb = (root.viewBox || "").trim().split(/[\s,]+/).map(Number);
  if (vb.length !== 4 || !vb.every(Number.isFinite) || vb[2] <= 0 || vb[3] <= 0) throw new Error(`${name}: no usable viewBox`);
  if (vb[0] !== 0 || vb[1] !== 0) throw new Error(`${name}: the viewBox does not start at 0 0`);
  if (!paths.length) throw new Error(`${name}: no <path>`);
  return {
    w: vb[2],
    h: vb[3],
    paths: paths.map((a) => {
      const fill = a.fill || root.fill;
      if (!fill || !WHITE.test(fill)) throw new Error(`${name}: a path is filled with ${fill || "black (the default)"}, not white`);
      if (!a.d) throw new Error(`${name}: a path has no d`);
      const p = { d: roundPath(a.d, decimals, name) };
      const rule = a["fill-rule"] || "nonzero";
      if (rule === "evenodd") p.evenodd = true;
      else if (rule !== "nonzero") throw new Error(`${name}: fill-rule ${rule}`);
      const opacity = Number(a["fill-opacity"] || 1) * Number(a.opacity || 1);
      if (!(opacity > 0 && opacity <= 1)) throw new Error(`${name}: opacity ${opacity}`);
      if (opacity !== 1) p.opacity = Number(opacity.toFixed(3));
      return p;
    }),
  };
}

// ---- weapons.json --------------------------------------------------------------------------------------

// Pretty at the top, one line per item and per icon: a game update then shows in a diff as the lines of the
// icons that changed. Item keys come out in number order (JavaScript orders integer keys), icons by name.
function writeJson(file, version, items, icons) {
  const lines = ["{"];
  if (version) lines.push(`  "game_version": ${JSON.stringify(version)},`);
  const block = (key, obj, last) => {
    const entries = Object.keys(obj).map((k) => `    ${JSON.stringify(k)}: ${JSON.stringify(obj[k])}`);
    lines.push(`  ${JSON.stringify(key)}: {`, entries.join(",\n"), last ? "  }" : "  },");
  };
  block("items", items, false);
  block("icons", Object.fromEntries(Object.keys(icons).sort().map((k) => [k, icons[k]])), true);
  lines.push("}");
  const text = lines.join("\n") + "\n";
  JSON.parse(text);
  fs.writeFileSync(file, text);
  return text;
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  const vpk = path.join(opts.cs2, "pak01_dir.vpk");
  if (!fs.existsSync(vpk)) usage(`${vpk} not found: --cs2 must be the game/csgo folder`);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "weapons-"));
  const items = {};
  const icons = {};
  const failed = [];
  try {
    console.log(`reading ${vpk}`);
    runS2v(opts.s2v, ["-i", vpk, "-f", ICON_DIR, "-o", tmp + path.sep, "-d", "-q"]);
    runS2v(opts.s2v, ["-i", vpk, "-f", ITEMS_GAME, "-o", tmp + path.sep, "-q"]);
    const iconDir = path.join(tmp, ...ICON_DIR.split("/"));
    const itemsFile = path.join(tmp, ...ITEMS_GAME.split("/"));
    if (!fs.existsSync(iconDir)) throw new Error(`Source 2 Viewer wrote nothing under ${ICON_DIR}`);
    if (!fs.existsSync(itemsFile)) throw new Error(`Source 2 Viewer did not write ${ITEMS_GAME}`);
    const kv = parseKeyValues(fs.readFileSync(itemsFile, "utf8"));
    const defs = kv.items_game && kv.items_game.items;
    if (!defs || typeof defs !== "object") throw new Error(`${ITEMS_GAME} has no items_game/items block`);

    const weapons = Object.entries(defs).filter(([idx, def]) => /^\d+$/.test(idx) && def && typeof def.name === "string" && def.name.startsWith("weapon_"));
    if (!weapons.length) throw new Error(`no weapon_* definition in ${ITEMS_GAME}`);
    for (const [idx, def] of weapons) {
      const icon = def.name.slice("weapon_".length);
      try {
        if (!icons[icon]) {
          const file = path.join(iconDir, `${icon}.svg`);
          if (!fs.existsSync(file)) throw new Error(`${icon}: no ${ICON_DIR}${icon} icon`);
          icons[icon] = svgToIcon(fs.readFileSync(file, "utf8"), icon, opts.decimals);
        }
        items[idx] = icon;
      } catch (e) {
        failed.push(`${idx} ${def.name}: ${e.message}`);
      }
    }
    fs.mkdirSync(opts.out, { recursive: true });
    const jsonFile = path.join(opts.out, "weapons.json");
    const text = writeJson(jsonFile, gameVersion(opts.cs2), items, icons);
    const bytes = Buffer.byteLength(text);
    console.log(`${weapons.length} weapon definitions, ${Object.keys(items).length} with an icon, ${Object.keys(icons).length} icons`);
    console.log(`wrote ${jsonFile} (${bytes} bytes, ${zlib.gzipSync(text, { level: 9 }).length} gzipped)`);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  if (failed.length) {
    for (const f of failed) console.error(`  error: ${f}`);
    console.error(`${failed.length} weapon(s) have no icon in weapons.json, see the errors above`);
    process.exit(1);
  }
}

try {
  main();
} catch (e) {
  console.error(`error: ${e.message}`);
  process.exit(1);
}
