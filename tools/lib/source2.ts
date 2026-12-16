// What the extraction tools share: Source 2 Viewer's command-line tool, the CS2 install, the Workshop folder,
// Valve's KeyValues text files, and the tools' small command lines.

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";

/** The repository's root, from tools/lib */
export const REPO_ROOT = path.resolve(import.meta.dirname, "..", "..");
/** Where the UI serves the extracted files from */
export const UI_PUBLIC = path.join(REPO_ROOT, "services", "IxigoUi", "src", "reactapp", "public");

const MAX_OUTPUT = 256 * 1024 * 1024;
/**
 * Source 2 Viewer writes exceptions.txt into its current folder when a call fails: run it in the temporary
 * folder, never in the repository the tools are usually started from.
 */
const S2V_OPTIONS = { encoding: "utf8" as const, maxBuffer: MAX_OUTPUT, cwd: os.tmpdir() };

/** Runs Source 2 Viewer's command-line tool; its standard output, or an error with what it printed */
export function runS2v(s2v: string, args: string[]): string {
  const r = spawnSync(s2v, args, S2V_OPTIONS);
  if (r.error) throw new Error(`cannot run ${s2v}: ${r.error.message}`);
  if (r.status !== 0) throw new Error(`Source 2 Viewer failed (${r.status}): ${args.join(" ")}\n${r.stdout}\n${r.stderr}`);
  return r.stdout;
}

/** The paths in the package that start with `filter` (Source 2 Viewer prints "<path> CRC:... size:...") */
export function listVpk(s2v: string, vpk: string, filter: string): string[] {
  const r = spawnSync(s2v, ["-i", vpk, "-l", "-f", filter], S2V_OPTIONS);
  if (r.error) throw new Error(`cannot run ${s2v}: ${r.error.message}`);
  // Nothing under the filter is an exit code 1 with this message, not an error here
  if (r.status !== 0 && /No files matched/.test(`${r.stdout}${r.stderr}`)) return [];
  if (r.status !== 0) throw new Error(`Source 2 Viewer failed (${r.status}) listing ${filter} in ${vpk}\n${r.stdout}\n${r.stderr}`);
  return r.stdout
    .split(/\r?\n/)
    .map((line) => /^(.*?) CRC:/.exec(line)?.[1])
    .filter((p): p is string => p !== undefined && p.startsWith(filter));
}

/**
 * Extracts one file of the package into `tmp` and returns where it was written. With `decompile`, a compiled
 * texture (`.vtex_c`) is written as a PNG beside the same path.
 */
export function extractFile(s2v: string, vpk: string, inner: string, tmp: string, decompile = false): string {
  const args = ["-i", vpk, "-f", inner, "-o", tmp + path.sep];
  if (decompile) args.push("-d");
  runS2v(s2v, args);
  const written = decompile ? inner.replace(/\.vtex_c$/, ".png") : inner;
  const file = path.join(tmp, ...written.split("/"));
  if (!fs.existsSync(file)) throw new Error(`Source 2 Viewer did not write ${written}`);
  return file;
}

/** The `PatchVersion` of the CS2 install (steam.inf), such as "1.42.0.1"; undefined when it cannot be read */
export function gameVersion(cs2: string): string | undefined {
  try {
    const m = fs.readFileSync(path.join(cs2, "steam.inf"), "utf8").match(/^PatchVersion=(.+)$/m);
    return m ? m[1].trim() : undefined;
  } catch {
    return undefined;
  }
}

/** <steamapps>/common/Counter-Strike Global Offensive/game/csgo -> <steamapps>/workshop/content/730 */
export function workshopFolderOf(cs2: string): string {
  return path.resolve(cs2, "..", "..", "..", "..", "workshop", "content", "730");
}

/** A Workshop item's package (its `_dir.vpk` when it is split), or undefined when it has none (CS:GO-era items) */
export function workshopPackage(workshop: string, id: string): string | undefined {
  const dir = path.join(workshop, id);
  const vpks = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith(".vpk")) : [];
  if (!vpks.length) return undefined;
  return path.join(dir, vpks.find((f) => f.endsWith("_dir.vpk")) ?? vpks[0]);
}

/** Every folder of the Workshop folder named by an id, sorted */
export function workshopIds(workshop: string): string[] {
  return fs.existsSync(workshop) ? fs.readdirSync(workshop).filter((f) => /^\d+$/.test(f)).sort() : [];
}

export function readJson<T>(file: string): T | Record<string, never> {
  if (!fs.existsSync(file)) return {};
  try {
    return JSON.parse(fs.readFileSync(file, "utf8")) as T;
  } catch (e) {
    throw new Error(`cannot read ${file}: ${(e as Error).message}`);
  }
}

/** Writes an index with its keys sorted, two-space indented, ending with a newline */
export function writeSortedJson(file: string, index: Record<string, unknown>): void {
  const sorted = Object.fromEntries(Object.keys(index).sort().map((k) => [k, index[k]]));
  fs.writeFileSync(file, JSON.stringify(sorted, null, 2) + "\n");
}

export type KeyValues = { [key: string]: string | KeyValues };

/**
 * Minimal KeyValues1 reader: quoted or bare tokens, { }, // comments. Keys are lower-cased; a block that comes
 * again under the same key is merged into the first (items_game.txt repeats "items").
 */
export function parseKeyValues(text: string): KeyValues {
  const tokens: Array<{ s?: string; b?: string }> = [];
  const re = /\/\/[^\n]*|"((?:[^"\\]|\\.)*)"|([{}])|([^\s{}"]+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (m[0].startsWith("//")) continue;
    if (m[1] !== undefined) tokens.push({ s: m[1] });
    else if (m[2]) tokens.push({ b: m[2] });
    else tokens.push({ s: m[3] });
  }
  let i = 0;
  const readObject = (): KeyValues => {
    const obj: KeyValues = {};
    while (i < tokens.length) {
      const t = tokens[i++];
      if (t.b === "}") return obj;
      if (t.b === "{" || t.s === undefined) throw new Error("unexpected { in a KeyValues file");
      const key = t.s.toLowerCase();
      const next = tokens[i++];
      if (!next) break;
      const value = next.b === "{" ? readObject() : (next.s ?? "");
      const before = obj[key];
      if (typeof value === "object" && typeof before === "object") Object.assign(before, value);
      else obj[key] = value;
    }
    return obj;
  };
  return readObject();
}

export interface CommandLine {
  cs2: string;
  s2v: string;
  out: string;
  workshop: string;
  targets: string[];
}

/**
 * The radar and mesh tools' shared command line: --cs2, --s2v, --out, --workshop and the maps named (official
 * map names or Workshop ids; none means every map). Prints the usage and exits on a mistake.
 */
export function parseMapCommandLine(argv: string[], usageLine: string, defaultOut: string): CommandLine {
  const usage = (msg?: string): never => {
    if (msg) console.error(`error: ${msg}\n`);
    console.error(usageLine);
    process.exit(2);
  };
  let cs2: string | undefined;
  let s2v: string | undefined;
  let workshop: string | undefined;
  let out = defaultOut;
  const targets: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const value = (): string => (i + 1 < argv.length ? argv[++i] : usage(`${a} needs a value`));
    if (a === "--cs2") cs2 = value();
    else if (a === "--s2v") s2v = value();
    else if (a === "--out") out = path.resolve(value());
    else if (a === "--workshop") workshop = value();
    else if (a === "-h" || a === "--help") usage();
    else if (a.startsWith("--")) usage(`unknown option ${a}`);
    else targets.push(a);
  }
  if (!cs2 || !s2v) return usage("--cs2 and --s2v are required");
  // Source 2 Viewer runs in the temporary folder: relative paths must not depend on where the tool was started
  const cs2Folder = path.resolve(cs2);
  return { cs2: cs2Folder, s2v: s2vPath(s2v), out, workshop: workshop ? path.resolve(workshop) : workshopFolderOf(cs2Folder), targets };
}

/** The Source 2 Viewer given on the command line: a file made absolute, or a command name left for the PATH */
export function s2vPath(s2v: string): string {
  return fs.existsSync(s2v) ? path.resolve(s2v) : s2v;
}

/** Workshop ids are all digits; anything else is an official map name */
export const isWorkshopId = (target: string): boolean => /^\d+$/.test(target);
