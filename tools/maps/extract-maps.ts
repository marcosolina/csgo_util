// Write the CS2 server page's map list, maps.json, and its pictures (ADR-007).
//
// The official maps come from the install (every map package the game has a screenshot for, less SKIP in
// picker.ts), named as the game names them; the Workshop maps from workshop-maps.json beside this file, each item
// checked in Steam's public item details (one request) before anything is written. Pictures are 640 by 360 JPEG:
// a picture already there is kept (made smaller when it is larger), a new official map gets the game's own
// screenshot, a new Workshop map its item's preview. See README.md.
//
// The same maps go into plugins/IxigoPlugin/maps.json, which our CS2 plugin takes the maps of the vote from (vote.ts).
//
// usage: node extract-maps.ts --cs2 <game/csgo folder> --s2v <Source2Viewer-CLI> [--out <dir>] [--list <file>] [--vote <file>] [--check]
// --check writes nothing: it prints what a run would change and exits 1 when anything would.

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { extractFile, type KeyValues, listVpk, parseKeyValues, REPO_ROOT, s2vPath, UI_PUBLIC } from "../lib/source2.ts";
import {
  buildEntries,
  differences,
  type ItemDetails,
  listProblems,
  officialMaps,
  PICTURE_HEIGHT,
  PICTURE_WIDTH,
  type PickerEntry,
  pictureSources,
  refusals,
  SCREENSHOTS,
  tooLarge,
  type WorkshopMap,
} from "./picker.ts";
import { type VoteMap, voteMaps } from "./vote.ts";

const USAGE = "usage: node extract-maps.ts --cs2 <game/csgo folder> --s2v <Source2Viewer-CLI> [--out <dir>] [--list <file>] [--vote <file>] [--check]";
const STEAM_DETAILS = "https://api.steampowered.com/ISteamRemoteStorage/GetPublishedFileDetails/v1/";
const NAMES = "resource/csgo_english.txt";
const GAME_MODES = "gamemodes.txt";
const TIMEOUT_MS = 60_000;

interface Options {
  cs2: string;
  s2v: string;
  out: string;
  list: string;
  vote: string;
  check: boolean;
}

function parseCommandLine(argv: string[]): Options {
  const usage = (msg?: string): never => {
    if (msg) console.error(`error: ${msg}\n`);
    console.error(USAGE);
    process.exit(2);
  };
  let cs2: string | undefined;
  let s2v: string | undefined;
  let out = path.join(UI_PUBLIC, "maps", "cs2");
  let list = path.join(import.meta.dirname, "workshop-maps.json");
  let vote = path.join(REPO_ROOT, "plugins", "IxigoPlugin", "maps.json");
  let check = false;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const value = (): string => (i + 1 < argv.length ? argv[++i] : usage(`${a} needs a value`));
    if (a === "--cs2") cs2 = path.resolve(value());
    else if (a === "--s2v") s2v = s2vPath(value());
    else if (a === "--out") out = path.resolve(value());
    else if (a === "--list") list = path.resolve(value());
    else if (a === "--vote") vote = path.resolve(value());
    else if (a === "--check") check = true;
    else if (a === "-h" || a === "--help") usage();
    else usage(`unknown argument ${a}`);
  }
  if (!cs2 || !s2v) return usage("--cs2 and --s2v are required");
  return { cs2, s2v, out, list, vote, check };
}

/** Steam's public details of every item, in one request (never one Workshop page per item: Steam blocks that) */
async function itemDetails(ids: string[]): Promise<ItemDetails[]> {
  if (!ids.length) return [];
  const body = new URLSearchParams({ itemcount: String(ids.length) });
  ids.forEach((id, i) => body.append(`publishedfileids[${i}]`, id));
  const res = await fetch(STEAM_DETAILS, { method: "POST", body, signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok) throw new Error(`Steam's item details answered ${res.status}`);
  const json = (await res.json()) as { response?: { publishedfiledetails?: ItemDetails[] } };
  const details = json.response?.publishedfiledetails;
  if (!Array.isArray(details)) throw new Error("Steam's item details gave no list of items");
  return details;
}

/** The game's English map names (SFUI_Map_<map>), read from pak01_dir.vpk */
function gameNames(s2v: string, pak01: string, tmp: string): (map: string) => string | undefined {
  const text = fs.readFileSync(extractFile(s2v, pak01, NAMES, tmp), "utf8").replace(/^﻿/, "");
  const lang = parseKeyValues(text).lang;
  const tokens = typeof lang === "object" ? lang.tokens : undefined;
  if (typeof tokens !== "object") throw new Error(`no Tokens in ${NAMES}`);
  return (map) => {
    const v = (tokens as KeyValues)[`sfui_map_${map}`];
    return typeof v === "string" && v.trim() ? v.trim() : undefined;
  };
}

/** The maps the game knows by name, installed or not: the players' games have a name, and room for a picture, for each */
function knownMaps(s2v: string, pak01: string, tmp: string): Set<string> {
  const modes = parseKeyValues(fs.readFileSync(extractFile(s2v, pak01, GAME_MODES, tmp), "utf8").replace(/^﻿/, ""));
  const root = modes["gamemodes.txt"];
  const maps = typeof root === "object" ? root.maps : undefined;
  if (typeof maps !== "object") throw new Error(`no maps in ${GAME_MODES}`);
  return new Set(Object.keys(maps));
}

const voteFile = (maps: VoteMap[]): string => JSON.stringify(maps, null, 2) + "\n";

function readList(file: string): WorkshopMap[] {
  let list: unknown;
  try {
    list = JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (e) {
    throw new Error(`cannot read ${file}: ${(e as Error).message}`);
  }
  if (!Array.isArray(list)) throw new Error(`${file} must be a list of { "id", "map", "name"? }`);
  return list.map((w) => ({ ...w, id: String(w.id) })) as WorkshopMap[];
}

function readEntries(file: string): PickerEntry[] {
  if (!fs.existsSync(file)) return [];
  const json = JSON.parse(fs.readFileSync(file, "utf8")) as { maps?: PickerEntry[] };
  return Array.isArray(json.maps) ? json.maps : [];
}

/** Makes a 640 by 360 JPEG, cut to fill, from a picture of any size */
async function writePicture(input: Buffer, file: string): Promise<void> {
  const jpeg = await sharp(input).resize(PICTURE_WIDTH, PICTURE_HEIGHT, { fit: "cover", position: "centre" }).jpeg({ quality: 80, mozjpeg: true }).toBuffer();
  fs.writeFileSync(file, jpeg);
}

async function download(url: string): Promise<Buffer> {
  const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok) throw new Error(`${url} answered ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

/** What a run does for an entry's picture, and from which file or source */
type PicturePlan =
  | { kind: "keep" }
  | { kind: "shrink"; from: string }
  | { kind: "rename"; from: string }
  | { kind: "screenshot" }
  | { kind: "preview"; url: string };

async function planPicture(e: PickerEntry, out: string, previews: Map<string, string | undefined>): Promise<PicturePlan> {
  const from = pictureSources(e).find((f) => fs.existsSync(path.join(out, f)));
  if (from) {
    const meta = await sharp(path.join(out, from)).metadata();
    if (tooLarge(meta.width ?? Infinity, meta.height ?? Infinity)) return { kind: "shrink", from };
    return from === e.picture ? { kind: "keep" } : { kind: "rename", from };
  }
  if (!e.workshop_id) return { kind: "screenshot" };
  const url = previews.get(e.workshop_id);
  if (!url) throw new Error(`item ${e.workshop_id} (${e.name}) has no preview picture in Steam and none in ${out}`);
  return { kind: "preview", url };
}

async function main(): Promise<number> {
  const opts = parseCommandLine(process.argv.slice(2));
  const pak01 = path.join(opts.cs2, "pak01_dir.vpk");
  if (!fs.existsSync(pak01)) {
    console.error(`error: ${pak01} not found: --cs2 must be the game/csgo folder\n${USAGE}`);
    return 2;
  }
  const list = readList(opts.list);
  const problems = listProblems(list);
  if (problems.length) {
    for (const p of problems) console.error(`error: ${opts.list}: ${p}`);
    return 1;
  }

  // Every item is checked before anything is written: a list with one bad item writes nothing
  const details = await itemDetails(list.map((w) => w.id));
  const refused = refusals(list, details);
  if (refused.length) {
    for (const r of refused) console.error(`error: ${r}`);
    console.error(`nothing written: take the items above out of ${opts.list}, or replace them`);
    return 1;
  }

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "maps-"));
  try {
    const packages = fs.readdirSync(path.join(opts.cs2, "maps")).filter((f) => f.endsWith(".vpk")).map((f) => path.basename(f, ".vpk"));
    const { maps: official, skipped } = officialMaps(packages, listVpk(opts.s2v, pak01, SCREENSHOTS));
    for (const [map, why] of skipped) console.log(`  left out ${map}: ${why}`);
    const entries = buildEntries(official, list, details, gameNames(opts.s2v, pak01, path.join(tmp, "names")));
    const jsonFile = path.join(opts.out, "maps.json");
    const changes = differences(readEntries(jsonFile), entries);
    for (const c of changes) console.log(`  ${c}`);

    const vote = voteFile(voteMaps(entries, knownMaps(opts.s2v, pak01, path.join(tmp, "modes"))));
    const voteChanged = !fs.existsSync(opts.vote) || fs.readFileSync(opts.vote, "utf8").replaceAll("\r\n", "\n") !== vote;
    if (voteChanged) console.log(`  the plugin's list, ${opts.vote}, changes`);

    const previews = new Map(details.map((d) => [String(d.publishedfileid), d.preview_url]));
    const plans = new Map<PickerEntry, PicturePlan>();
    for (const e of entries) plans.set(e, await planPicture(e, opts.out, previews));
    const used = new Set(entries.map((e) => e.picture));
    const unused = fs.existsSync(opts.out) ? fs.readdirSync(opts.out).filter((f) => f.endsWith(".jpeg") && !used.has(f)) : [];
    const pictureWork = [...plans].filter(([, p]) => p.kind !== "keep");

    if (opts.check) {
      for (const [e, p] of pictureWork) console.log(`  picture ${e.picture}: ${p.kind === "shrink" || p.kind === "rename" ? `${p.kind} from ${p.from}` : `new, from the ${p.kind}`}`);
      for (const f of unused) console.log(`  picture ${f}: no longer used`);
      const pending = changes.length + (voteChanged ? 1 : 0) + pictureWork.length + unused.filter((f) => !pictureWork.some(([, p]) => "from" in p && p.from === f)).length;
      console.log(pending ? `check: ${pending} change(s) to make; run without --check to write them` : `check: both lists and the pictures agree with the install and the list (${entries.length} maps)`);
      return pending ? 1 : 0;
    }

    fs.mkdirSync(opts.out, { recursive: true });
    const counts = { keep: 0, shrink: 0, rename: 0, screenshot: 0, preview: 0 };
    for (const [e, p] of plans) {
      const file = path.join(opts.out, e.picture);
      if (p.kind === "shrink") await writePicture(fs.readFileSync(path.join(opts.out, p.from)), file);
      else if (p.kind === "rename") fs.copyFileSync(path.join(opts.out, p.from), file);
      else if (p.kind === "screenshot") {
        const png = extractFile(opts.s2v, pak01, `${SCREENSHOTS}${e.map}_png.vtex_c`, path.join(tmp, e.map), true);
        await writePicture(fs.readFileSync(png), file);
      } else if (p.kind === "preview") await writePicture(await download(p.url), file);
      counts[p.kind]++;
      if (p.kind !== "keep") console.log(`  picture ${e.picture}: ${"from" in p ? `${p.kind} from ${p.from}` : `from the ${p.kind}`}`);
    }
    for (const f of unused) {
      fs.rmSync(path.join(opts.out, f));
      console.log(`  removed ${f}: no longer used`);
    }
    fs.writeFileSync(jsonFile, JSON.stringify({ maps: entries }, null, 2) + "\n");
    fs.writeFileSync(opts.vote, vote);
    const officialCount = entries.filter((e) => !e.workshop_id).length;
    console.log(
      `wrote ${jsonFile}: ${entries.length} maps (${officialCount} official, ${entries.length - officialCount} Workshop); pictures: ${counts.keep} kept, ${counts.shrink} made smaller, ${counts.rename} renamed, ${counts.screenshot} from the game, ${counts.preview} from Steam, ${unused.length} removed`,
    );
    return 0;
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

main().then(
  (code) => (process.exitCode = code),
  (e) => {
    console.error(`error: ${(e as Error).message}`);
    process.exitCode = 1;
  },
);
