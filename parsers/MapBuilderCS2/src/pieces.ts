// Many small files in one answer, as server-helper sends them: for each, the length of its name (4 bytes, big endian),
// its name, its size (8 bytes, big endian) and its bytes. A name of no length ends it, so a cut answer is seen.

import fs from "node:fs";
import path from "node:path";

/** The other side went away, or sent half of it: it can go well another time */
export class OutOfReach extends Error {}

/** Writes the files under a folder, each under its own path, and gives their names */
export async function readPieces(body: AsyncIterable<Uint8Array>, to: string): Promise<string[]> {
  const reader = new Reader(body);
  const names: string[] = [];
  for (;;) {
    const length = (await reader.take(4)).readUInt32BE(0);
    if (length === 0) return names;
    if (length > 1024) throw new Error(`a name of ${length} bytes`);
    const name = (await reader.take(length)).toString("utf8");
    if (!/^[A-Za-z0-9_\-./ ()+]+$/.test(name) || name.startsWith("/") || name.split("/").includes("..")) throw new Error(`not a file of the game: ${name}`);
    const bytes = await reader.take(Number((await reader.take(8)).readBigUInt64BE(0)));
    const file = path.join(to, ...name.split("/"));
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, bytes);
    names.push(name);
  }
}

class Reader {
  private readonly parts: AsyncIterator<Uint8Array>;
  private held: Buffer[] = [];
  private size = 0;

  constructor(body: AsyncIterable<Uint8Array>) {
    this.parts = body[Symbol.asyncIterator]();
  }

  async take(count: number): Promise<Buffer> {
    while (this.size < count) {
      const { done, value } = await this.parts.next().catch((e: Error) => {
        throw new OutOfReach(`the answer was cut: ${e.message}`);
      });
      if (done) throw new OutOfReach("the answer ended half way");
      this.held.push(Buffer.from(value.buffer, value.byteOffset, value.byteLength));
      this.size += value.byteLength;
    }
    const all = this.held.length === 1 ? this.held[0] : Buffer.concat(this.held);
    this.held = all.length > count ? [all.subarray(count)] : [];
    this.size = all.length - count;
    return all.subarray(0, count);
  }
}
