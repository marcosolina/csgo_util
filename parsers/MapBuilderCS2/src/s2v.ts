// Source 2 Viewer's command-line tool, which reads the game's packages for us

import fs from "node:fs";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { checkNames } from "./vpk.ts";

const run = promisify(execFile);
const MAX_OUTPUT = 1 << 30;
/** So many names in one call: a command line has an end, 32,000 characters on Windows */
const NAMES_AT_ONCE = 120;
/** A package of more than 2 GiB must be in parts, of so many MiB */
const CHUNK_MIB = "512";
/** How it ends when it could not read some of the files, though it did the others */
const SOME_FAILED = 2;

export class S2v {
  private readonly tool: string;
  private readonly work: string;

  /** `work`: where it runs, since it writes exceptions.txt into its current folder when a call fails */
  constructor(tool: string, work: string) {
    this.tool = tool;
    this.work = work;
    fs.mkdirSync(work, { recursive: true });
  }

  /** `someMayFail`: a file it cannot read is left out, and is not the end of the map */
  async call(args: string[], someMayFail = false): Promise<string> {
    try {
      return (await run(this.tool, args, { maxBuffer: MAX_OUTPUT, cwd: this.work })).stdout;
    } catch (e) {
      const { stdout = "", stderr = "", message, code } = e as { stdout?: string; stderr?: string; message: string; code?: number | string };
      if (/No files matched/.test(stdout + stderr)) return "";
      if (someMayFail && code === SOME_FAILED) return stdout;
      throw new Error(`Source 2 Viewer failed: ${(stderr || stdout || message).trim().slice(-400)}`);
    }
  }

  /** Every file of a package, or those starting with `filter`, with their sizes */
  async list(input: string, filter?: string): Promise<Map<string, number>> {
    const text = await this.call(["-i", input, "-l", ...(filter ? ["-f", filter] : [])]);
    const found = new Map<string, number>();
    for (const line of text.split(/\r?\n/)) {
      const m = /^(.*?) CRC:\S+ size:(\d+)/.exec(line);
      if (m) found.set(m[1], Number(m[2]));
    }
    return found;
  }

  /** Files of a package as they are, into a folder, under their own paths; throws when one of them would leave it */
  async extract(input: string, filter: string, to: string): Promise<void> {
    checkNames(input);
    await this.call(["-i", input, "-f", filter, "-q", "-o", to + path.sep]);
  }

  /** Makes a package of a folder's files; its name must end in _dir.vpk, since its parts are beside it */
  async pack(folder: string, filter: string, to: string): Promise<void> {
    fs.rmSync(to, { force: true });
    await this.call(["-i", folder, "--recursive", "-f", filter, "--vpk_create", to, "--vpk_create_chunk_size", CHUNK_MIB, "-q"]);
  }

  /** One block of files, as text; of several files one after another */
  async block(input: string, filter: string, block: string, extensions?: string, someMayFail = false): Promise<string> {
    return this.call(["-i", input, ...(fs.statSync(input).isDirectory() ? ["--recursive"] : []), "-f", filter, ...(extensions ? ["-e", extensions] : []), "-b", block], someMayFail);
  }

  /** The compiled resources that files of a package name, each once */
  async references(input: string, names: string[] | { filter: string; extensions: string }): Promise<Set<string>> {
    const found = new Set<string>();
    for (const references of (await this.referencesOf(input, names)).values()) for (const name of references) found.add(name);
    return found;
  }

  /** What each file names: its path to the resources it needs */
  async referencesOf(input: string, names: string[] | { filter: string; extensions: string }): Promise<Map<string, string[]>> {
    const texts: string[] = [];
    if (Array.isArray(names)) for (let i = 0; i < names.length; i += NAMES_AT_ONCE) texts.push(await this.block(input, names.slice(i, i + NAMES_AT_ONCE).join(","), "RERL", undefined, true));
    else texts.push(await this.block(input, names.filter, "RERL", names.extensions, true));
    return new Map(texts.flatMap((text) => [...readReferences(text)]));
  }
}

/** Reads the RERL blocks of one or more files as the tool prints them; a single file is under "" */
export function readReferences(text: string): Map<string, string[]> {
  const files = new Map<string, string[]>();
  let names: string[] = [];
  files.set("", names);
  for (const line of text.split(/\r?\n/)) {
    const file = /^\[\d+\/\d+\] (.+)$/.exec(line);
    if (file) {
      names = [];
      files.set(file[1].trim(), names);
      continue;
    }
    const reference = /^\s*[0-9A-F]{16}\s+(\S+\.v[a-z]+)\s*$/.exec(line);
    if (reference) names.push(`${reference[1]}_c`);
  }
  return files;
}
