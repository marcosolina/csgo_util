// Finds a file of the game wherever it is: in the map's package, loose beside it, or in the game's shared packages

import fs from "node:fs";
import path from "node:path";
import type { IMapFiles } from "./gameFiles.ts";
import { readReferences, type S2v } from "./s2v.ts";

export class GameFiles {
  private readonly s2v: S2v;
  private readonly places: { input: string; loose: boolean; has: (name: string) => boolean }[];
  private readonly pictures: string;

  private constructor(s2v: S2v, places: GameFiles["places"], pictures: string) {
    this.s2v = s2v;
    this.places = places;
    this.pictures = pictures;
  }

  static async open(s2v: S2v, files: IMapFiles, shared: string | null, work: string): Promise<GameFiles> {
    const own = await s2v.list(files.vpk);
    const places: GameFiles["places"] = [
      { input: files.game, loose: true, has: (name) => fs.existsSync(path.join(files.game, ...name.split("/"))) },
      { input: files.vpk, loose: false, has: (name) => own.has(name) },
    ];
    if (shared) {
      // The engine's own few files are in a package beside the game's
      for (const pak of [path.join(shared, "pak01_dir.vpk"), path.join(shared, "..", "core", "pak01_dir.vpk")].filter((file) => fs.existsSync(file))) {
        const all = await s2v.list(pak);
        places.push({ input: pak, loose: false, has: (name) => all.has(name) });
      }
    }
    return new GameFiles(s2v, places, path.join(work, "pictures"));
  }

  /** What each file names, by the file */
  async references(names: string[]): Promise<Map<string, string[]>> {
    const found = new Map<string, string[]>();
    for (const { place, names: here } of this.sorted(names)) {
      for (const some of chunks(here, 100)) {
        const text = await this.s2v.call(["-i", place.input, ...(place.loose ? ["--recursive"] : []), "-f", some.join(","), "-b", "RERL"], true);
        const read = readReferences(text);
        for (const name of some) {
          const file = [...read.keys()].find((k) => k.replaceAll("\\", "/").endsWith(name)) ?? (some.length === 1 ? "" : undefined);
          if (file !== undefined) found.set(name, read.get(file) ?? []);
        }
      }
    }
    return found;
  }

  /** Decodes textures: where the picture of each was written; none for a texture that is missing or no picture */
  async decode(names: string[]): Promise<Map<string, string>> {
    const found = new Map<string, string>();
    for (const { place, names: here } of this.sorted(names)) {
      // A few calls side by side: one thread each decodes a map's thousand textures in a minute
      const some = [...chunks(here, 40)];
      const next = async (): Promise<void> => {
        for (let list = some.shift(); list; list = some.shift()) {
          await this.s2v.call(["-i", place.input, ...(place.loose ? ["--recursive"] : []), "-f", list.join(","), "-d", "-q", "-o", this.pictures + path.sep], true);
        }
      };
      await Promise.all(Array.from({ length: 6 }, next));
      for (const name of here) {
        // Light and skies go beyond a picture's numbers: they come as OpenEXR. A cube comes as six pictures: the upper one stands for them
        const file = [".png", ".exr", CUBE_UP].map((end) => path.join(this.pictures, ...name.replace(/\.vtex_c$/, end).split("/"))).find((f) => fs.existsSync(f));
        if (file) found.set(name, file);
      }
    }
    return found;
  }

  private sorted(names: string[]): { place: GameFiles["places"][number]; names: string[] }[] {
    const by = this.places.map((place) => ({ place, names: [] as string[] }));
    for (const name of new Set(names)) by.find(({ place }) => place.has(name))?.names.push(name);
    return by.filter((b) => b.names.length > 0);
  }
}

/** The end of the name of a cube's upper side; the others have the same with _rt, _lf, _bk, _ft and _dn */
export const CUBE_UP = "_up.png";

function* chunks<T>(list: T[], size: number): Generator<T[]> {
  for (let i = 0; i < list.length; i += size) yield list.slice(i, i + size);
}
