// Pictures decoded to four bytes a pixel and written back, with sharp (a development package of tools/).

import sharp from "sharp";
import type { Picture } from "../radars/measure.ts";

/** Any picture sharp reads (PNG, JPEG), as red, green, blue and alpha bytes */
export async function readPicture(file: string): Promise<Picture> {
  const { data, info } = await sharp(file).toColourspace("srgb").ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  if (info.channels !== 4) throw new Error(`${file}: ${info.channels} channels after decoding, 4 expected`);
  return { width: info.width, height: info.height, data: new Uint8Array(data.buffer, data.byteOffset, data.length) };
}

export async function writePng(pic: Picture, file: string): Promise<void> {
  await sharp(Buffer.from(pic.data), { raw: { width: pic.width, height: pic.height, channels: 4 } })
    .png()
    .toFile(file);
}
