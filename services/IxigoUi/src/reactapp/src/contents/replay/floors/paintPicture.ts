import { BACKGROUND } from "../canvas/drawMap";

/** A canvas of that size whose pixels are read or written, not drawn on; null where the browser gives none */
export const pixelCanvas = (width: number, height: number): CanvasRenderingContext2D | null => {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas.getContext("2d", { willReadFrequently: true });
};

/** The pixels of the pictures over the page's background, each over the one before; null where the browser does not give them */
export const pixelsOf = (pictures: CanvasImageSource[], width: number, height: number): Uint8ClampedArray | null => {
  try {
    const ctx = pixelCanvas(width, height);
    if (!ctx) return null;
    ctx.fillStyle = BACKGROUND;
    ctx.fillRect(0, 0, width, height);
    for (const picture of pictures) ctx.drawImage(picture, 0, 0, width, height);
    return ctx.getImageData(0, 0, width, height).data;
  } catch {
    return null;
  }
};
