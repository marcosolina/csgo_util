// Reads the light pictures that Source 2 Viewer writes as OpenEXR: half floats or whole ones, in ZIP blocks of 16 lines

import fs from "node:fs";
import zlib from "node:zlib";

const ZIP = 3;
const LINES = 16;

/** Reads the picture line block by line block, so that 8192 by 8192 never stands in memory whole */
export function readExr(file: string, onLines: (y: number, lines: number, rgb: Float32Array) => void): { width: number; height: number } {
  const fd = fs.openSync(file, "r");
  try {
    const head = Buffer.alloc(65536);
    fs.readSync(fd, head, 0, head.length, 0);
    if (head.readUInt32LE(0) !== 20000630) throw new Error(`${file} is not an OpenEXR picture`);
    let at = 8;
    const text = () => {
      const end = head.indexOf(0, at);
      const s = head.toString("latin1", at, end);
      at = end + 1;
      return s;
    };
    let width = 0;
    let height = 0;
    const channels: string[] = [];
    /** Bytes of a number */
    let deep = 0;
    while (head[at] !== 0) {
      const name = text();
      text();
      const size = head.readInt32LE(at);
      at += 4;
      if (name === "dataWindow") {
        width = head.readInt32LE(at + 8) - head.readInt32LE(at) + 1;
        height = head.readInt32LE(at + 12) - head.readInt32LE(at + 4) + 1;
      } else if (name === "compression" && head[at] !== ZIP) throw new Error(`OpenEXR compression ${head[at]} is not read`);
      else if (name === "channels") {
        for (let p = at; head[p] !== 0; ) {
          const end = head.indexOf(0, p);
          channels.push(head.toString("latin1", p, end));
          const type = head.readInt32LE(end + 1);
          if (type !== 1 && type !== 2) throw new Error("OpenEXR: only floats are read");
          if (deep && deep !== type * 2) throw new Error("OpenEXR: channels of two kinds are not read");
          deep = type * 2;
          p = end + 17;
        }
      }
      at += size;
    }
    at++;
    const blocks = Math.ceil(height / LINES);
    const table = Buffer.alloc(blocks * 8);
    fs.readSync(fd, table, 0, table.length, at);
    const order = ["R", "G", "B"].map((c) => channels.indexOf(c));
    if (order.includes(-1)) throw new Error(`OpenEXR: no red, green and blue in ${channels.join()}`);
    const rgb = new Float32Array(width * LINES * 3);
    const intro = Buffer.alloc(8);
    for (let b = 0; b < blocks; b++) {
      const offset = Number(table.readBigUInt64LE(b * 8));
      fs.readSync(fd, intro, 0, 8, offset);
      const packed = Buffer.alloc(intro.readInt32LE(4));
      fs.readSync(fd, packed, 0, packed.length, offset + 8);
      const lines = Math.min(LINES, height - b * LINES);
      const raw = width * channels.length * deep * lines;
      const bytes = packed.length === raw ? packed : unpack(zlib.inflateSync(packed));
      for (let y = 0; y < lines; y++) {
        const line = y * width * channels.length * deep;
        for (let k = 0; k < 3; k++) {
          const from = line + order[k] * width * deep;
          for (let x = 0; x < width; x++) rgb[(y * width + x) * 3 + k] = deep === 2 ? HALF[bytes[from + x * 2] | (bytes[from + x * 2 + 1] << 8)] : light(bytes.readFloatLE(from + x * 4));
        }
      }
      onLines(b * LINES, lines, rgb);
    }
    return { width, height };
  } finally {
    fs.closeSync(fd);
  }
}

/** Undoes what OpenEXR does before it packs: differences, then the bytes in two halves */
function unpack(data: Buffer): Buffer {
  for (let i = 1; i < data.length; i++) data[i] = (data[i - 1] + data[i] - 128) & 255;
  const out = Buffer.alloc(data.length);
  const half = (data.length + 1) >> 1;
  for (let i = 0; i < half; i++) out[i * 2] = data[i];
  for (let i = half; i < data.length; i++) out[(i - half) * 2 + 1] = data[i];
  return out;
}

const light = (v: number) => (v > 0 && v < Infinity ? v : 0);

/** Every half float's value; what is no number, or below nothing, is 0: light is neither */
const HALF = Float32Array.from({ length: 65536 }, (_, h) => {
  const exponent = (h >> 10) & 31;
  const fraction = h & 1023;
  if (h & 0x8000 || exponent === 31) return 0;
  return exponent === 0 ? fraction * 2 ** -24 : (1 + fraction / 1024) * 2 ** (exponent - 15);
});
