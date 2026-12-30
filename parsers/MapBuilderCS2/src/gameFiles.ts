// A map's own package and the pieces of the game's shared one that it needs, put where Source 2 Viewer finds them:
// from a game on this machine, or from server-helper beside the game server (ADR-010).

import fs from "node:fs";
import path from "node:path";
import { OutOfReach, readPieces } from "./pieces.ts";
import { S2v } from "./s2v.ts";
import { signedNow } from "./serviceSignature.ts";

export interface IMapFiles {
  /** The map's package, and its name there: an item can name its map otherwise than the demos do */
  vpk: string;
  map: string;
  /** The folder with the gameinfo.gi that names every place to look in */
  game: string;
  /** Which file of the game the map was made from: when it changes, the map is made again */
  stamp: string;
}

export interface IMapName {
  map: string;
  /** The Workshop item it comes from; none for the game's own maps */
  workshop?: string;
}

/**
 * What a source gives: the package as the game has it (a Workshop item's can be in parts; one of the community's that the
 * game itself ships has its textures in another, <map>_dir.vpk, also in parts), and pieces of the shared one
 */
export interface IGameSource {
  /** Which files the map would be made from now, without fetching them */
  stamp(name: IMapName): Promise<string>;
  packages(name: IMapName, to: string): Promise<{ files: string[]; stamp: string }>;
  /** The folder of a game to look in for what the map lacks; null when the pieces must be fetched */
  readonly shared: string | null;
  pieces(names: string[], to: string): Promise<string[]>;
}

/** Beside game/csgo: the textures and models of the community's maps that the game ships for now, a folder each */
const COMMUNITY = "csgo_community_addons";

/** A map name the game can have; nothing that leaves its folder */
export const isMapName = (name: string) => /^[A-Za-z0-9][A-Za-z0-9_\-]{0,63}$/.test(name);

/** The game has the files that were asked for, but not the map in them */
export class NoSuchMap extends Error {}

export async function gather(source: IGameSource, name: IMapName, s2v: S2v, work: string, say: (text: string) => void): Promise<IMapFiles> {
  const game = path.join(work, "game", "csgo");
  fs.mkdirSync(path.join(game, "maps"), { recursive: true });
  const { files, stamp } = await source.packages(name, path.join(work, "packages"));
  const listed = files.find((f) => f.endsWith("_dir.vpk"));
  let vpk = files.find((f) => path.basename(f) === `${name.map}.vpk`) ?? files[0];
  let { map } = name;
  if (name.workshop) {
    const outer = listed ?? files[0];
    // A Workshop item holds each map's package inside its own, and beside them the textures and models it brings
    const inside = [...(await s2v.list(outer, "maps/")).keys()].flatMap((file) => /^maps\/([^/]+)\.vpk$/.exec(file)?.[1] ?? []);
    const found = mapAmong(name.map, inside);
    if (!found) throw new NoSuchMap(`Workshop item ${name.workshop} has no map ${name.map}: ${inside.join(", ")}`);
    map = found;
    await s2v.extract(outer, `maps/${map}.vpk`, game);
    vpk = path.join(game, "maps", `${map}.vpk`);
    await s2v.extract(outer, "materials/,models/", game);
    // The map's own package can hold another version of the same file: the game takes that one, so it goes on top
    await s2v.extract(vpk, "materials/,models/", game);
  } else if (listed) await s2v.extract(listed, "materials/,models/", game);
  if (!source.shared) await fetchPieces(source, { ...name, map }, s2v, vpk, game, say);
  // Source 2 Viewer looks in packages before folders: as a package, the map's own files come before the game's
  if (hasOwn(game)) await s2v.pack(game, "materials/,models/", path.join(game, "pak01_dir.vpk"));
  const places = [game, ...(source.shared ? [source.shared, path.join(source.shared, "..", "core")] : [])];
  fs.writeFileSync(path.join(game, "gameinfo.gi"), gameInfo(places));
  return { vpk, map, game, stamp };
}

/** Whether files of the map's own, or fetched ones, are there loose */
const hasOwn = (game: string) => fs.existsSync(path.join(game, "materials")) || fs.existsSync(path.join(game, "models"));

/** Which of an item's packages is a map: the one of its name, or the nearest to it; an item also holds its sky and parts of its map as packages */
export function mapAmong(map: string, packages: string[]): string | undefined {
  if (packages.includes(map)) return map;
  const others = packages.filter((name) => !/sky|3dsb|prefab|instance/i.test(name) && (map.startsWith(name) || name.startsWith(map)));
  return others.sort((a, b) => Math.abs(a.length - map.length) - Math.abs(b.length - map.length))[0];
}

/** What the map names and does not have, then what that names, until nothing is missing */
async function fetchPieces(source: IGameSource, name: IMapName, s2v: S2v, vpk: string, game: string, say: (text: string) => void): Promise<void> {
  const own = new Set((await s2v.list(vpk)).keys());
  const has = (file: string) => own.has(file) || fs.existsSync(path.join(game, ...file.split("/")));
  let next = await s2v.references(vpk, { filter: `maps/${name.map}/`, extensions: "vmdl_c,vwnod_c,vwrld_c,vmesh_c,vmat_c,vents_c" });
  // The loose objects and the sky are only named in the map's list of things
  for (const file of namesIn(await s2v.block(vpk, `maps/${name.map}/entities/`, "DATA", "vents_c"))) next.add(file);
  if (hasOwn(game)) for (const file of await s2v.references(game, { filter: "m", extensions: "vmdl_c,vmat_c" })) next.add(file);
  const asked = new Set<string>();
  let fetched = 0;
  while (next.size > 0) {
    const missing = [...next].filter((file) => /\.v(mat|tex|mdl|mesh|phys)_c$/.test(file) && !asked.has(file) && !has(file));
    if (missing.length === 0) break;
    missing.forEach((file) => asked.add(file));
    const got = await source.pieces(missing, game);
    fetched += got.length;
    const more = got.filter((file) => !file.endsWith(".vtex_c"));
    next = more.length > 0 ? await s2v.references(game, more) : new Set();
  }
  say(`${fetched} files of the game's shared packages`);
  const absent = [...asked].filter((file) => !has(file));
  if (absent.length > 0) say(`${absent.length} files that nobody has, among them ${absent.slice(0, 5).join(", ")}`);
}

/** The models and materials a text names, as the game keeps them */
export const namesIn = (text: string): Set<string> => new Set([...text.matchAll(/[\w/.-]+\.(?:vmdl|vmat)\b/g)].map(([name]) => `${name}_c`));

export function gameInfo(places: string[]): string {
  const lines = places.map((place) => `\t\t\tGame\t"${path.resolve(place).replaceAll("\\", "/")}"`);
  return ['"GameInfo"', "{", '\tgame\t"map builder"', "\tFileSystem", "\t{", "\t\tSearchPaths", "\t\t{", ...lines, "\t\t}", "\t}", "}", ""].join("\n");
}

/** A game installed on this machine: `game` is its game/csgo folder, `workshop` the folder its Workshop items are in */
export class InstalledGame implements IGameSource {
  readonly shared: string;

  private readonly workshop: string;

  constructor(game: string, workshop: string) {
    this.workshop = workshop;
    this.shared = game;
  }

  async stamp(name: IMapName): Promise<string> {
    return (await this.packages(name)).stamp;
  }

  async packages({ map, workshop }: IMapName): Promise<{ files: string[]; stamp: string }> {
    const packagesIn = (folder: string) => (fs.existsSync(folder) ? fs.readdirSync(folder).filter((f) => f.endsWith(".vpk")).sort().map((f) => path.join(folder, f)) : []);
    const folder = workshop ? path.join(this.workshop, workshop) : path.join(this.shared, "maps");
    const own = packagesIn(folder).filter((f) => workshop || path.basename(f) === `${map}.vpk`);
    if (own.length === 0) throw new Error(`${workshop ? `Workshop item ${workshop}` : map} is not in ${folder}`);
    const files = workshop ? own : [...own, ...packagesIn(path.join(this.shared, "..", COMMUNITY, map))];
    return { files, stamp: stampOf(files.map((f) => fs.statSync(f)).map((s) => ({ size: s.size, modified: s.mtimeMs }))) };
  }

  async pieces(): Promise<string[]> {
    return [];
  }
}

/** The game beside a server-helper: `url` is its context path, such as http://192.168.1.24:8089/ixigohelper */
export class HelpedGame implements IGameSource {
  readonly shared = null;

  private readonly url: string;

  constructor(url: string) {
    this.url = url;
  }

  async stamp({ map, workshop }: IMapName): Promise<string> {
    return stampOf(await this.listed(new URLSearchParams({ map, ...(workshop ? { workshop } : {}) })));
  }

  private async listed(query: URLSearchParams): Promise<{ name: string; size: number; modified: number }[]> {
    const answer = await this.ask(`/gamefiles/map?${query}`);
    return ((await answer.json()) as { files: { name: string; size: number; modified: number }[] }).files;
  }

  async packages({ map, workshop }: IMapName, to: string): Promise<{ files: string[]; stamp: string }> {
    const query = new URLSearchParams({ map, ...(workshop ? { workshop } : {}) });
    const files = await this.listed(query);
    fs.mkdirSync(to, { recursive: true });
    const paths: string[] = [];
    for (const { name, size } of files) {
      const file = path.join(to, path.basename(name));
      const part = await this.ask(`/gamefiles/map/package?${query}&${new URLSearchParams({ file: name })}`);
      if (!part.body) throw new OutOfReach(`server-helper sent no ${name}`);
      await fs.promises.writeFile(file, part.body).catch((e: NodeJS.ErrnoException) => {
        // A full disk is no fault of the other side's
        throw e.syscall ? e : new OutOfReach(`${name} was cut: ${e.message}`);
      });
      const got = fs.statSync(file).size;
      if (got !== size) throw new OutOfReach(`server-helper sent ${got} of ${size} bytes of ${name}`);
      paths.push(file);
    }
    return { files: paths, stamp: stampOf(files) };
  }

  async pieces(names: string[], to: string): Promise<string[]> {
    const got: string[] = [];
    for (let i = 0; i < names.length; i += 500) {
      const answer = await this.ask("/gamefiles/shared", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ files: names.slice(i, i + 500) }) });
      if (!answer.body) continue;
      got.push(...(await readPieces(answer.body, to)));
    }
    return got;
  }

  private async ask(route: string, init?: RequestInit): Promise<Response> {
    const answer = await fetch(this.url + route, { ...init, headers: { ...init?.headers, ...signedNow() } }).catch((e: Error) => {
      throw new OutOfReach(`server-helper does not answer: ${e.message}`);
    });
    if (!answer.ok) {
      const said = `server-helper answered ${answer.status} to ${route.split("?")[0]}: ${(await answer.text().catch(() => "")).slice(0, 200)}`;
      throw answer.status >= 500 ? new OutOfReach(said) : new Error(said);
    }
    return answer;
  }
}

/** The packages' sizes and dates, to the second: what a file system and an API both keep */
export const stampOf = (files: { size: number; modified: number }[]) => files.map((f) => `${f.size}-${Math.floor(f.modified / 1000)}`).join("_");
