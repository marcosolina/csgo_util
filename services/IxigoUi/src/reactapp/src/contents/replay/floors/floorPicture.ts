/**
 * How a map with several floors is drawn with one of them chosen (IX-015): that floor in colour, the others
 * darker. The game's own pictures cannot be used as they are: they turn the other floors nearly black
 * (Palais), leave them out (Vertigo) or repeat them (Train, Militia). Everything here works on plain arrays of
 * pixels, so it is tested without a canvas.
 */

/** The side of the squares the floors are compared on, in pixels of the picture */
export const FLOOR_CELL_PIXELS = 4;
/** How much of its colour a floor that is not the chosen one keeps */
export const OTHER_FLOOR_LIGHT = 0.38;
/** A pixel this bright (its brightest channel, of 255) is a floor its picture draws lit */
const LIT = 70;
/** So is a darker one where the navigation mesh has floor of that storey (Vertigo's lower floor is a dark purple) */
const LIT_ON_MESH = 45;
/** Two pictures show the same thing in a square when their mean colours differ by no more than this in any channel */
const ALIKE = 25;

/** The pictures of a map's floors, from the lowest up, all of one size, laid over the page's background: RGBA, opaque */
export interface IFloorPictures {
  width: number;
  height: number;
  pixels: Uint8ClampedArray[];
}

/** One value for each square of FLOOR_CELL_PIXELS pixels, row by row */
export interface ICellGrid {
  columns: number;
  rows: number;
  cells: Uint8Array;
}

export const cellGrid = (width: number, height: number): ICellGrid => {
  const columns = Math.ceil(width / FLOOR_CELL_PIXELS);
  const rows = Math.ceil(height / FLOOR_CELL_PIXELS);
  return { columns, rows, cells: new Uint8Array(columns * rows) };
};

/**
 * Where each pair of floors is drawn alike: `alike[a][b]` is 1 in those squares. Train's two pictures differ in one
 * corridor only. Read from every second pixel each way; most squares are the same pixel for pixel and need no more.
 * On a map whose floors are of one building (`within`, its walls in pixels), only its squares are looked at.
 */
export const alikeCells = (pictures: IFloorPictures, within?: number[]): Uint8Array[][] => {
  const { width, height, pixels } = pictures;
  const { columns, rows } = cellGrid(width, height);
  const whole = pixels.map((p) => new Uint32Array(p.buffer, p.byteOffset, p.byteLength / 4));
  const alike = pixels.map(() => pixels.map(() => new Uint8Array(columns * rows).fill(1)));
  const [left, top, right, bottom] = (within ?? [0, 0, width, height]).map((edge) => edge / FLOOR_CELL_PIXELS);
  for (let a = 0; a < pixels.length; a++) {
    for (let b = a + 1; b < pixels.length; b++) {
      for (let row = Math.floor(top); row < Math.min(rows, Math.ceil(bottom)); row++) {
        for (let column = Math.floor(left); column < Math.min(columns, Math.ceil(right)); column++) {
          if (isSquareAlike(whole[a], whole[b], column * FLOOR_CELL_PIXELS, row * FLOOR_CELL_PIXELS, width, height)) continue;
          alike[a][b][row * columns + column] = alike[b][a][row * columns + column] = 0;
        }
      }
    }
  }
  return alike;
};

/** Whether two pictures' squares at (x0, y0) are the same, or their mean colours no farther apart than ALIKE; each pixel is one number, a byte a channel */
const isSquareAlike = (a: Uint32Array, b: Uint32Array, x0: number, y0: number, width: number, height: number): boolean => {
  const right = Math.min(width, x0 + FLOOR_CELL_PIXELS);
  const bottom = Math.min(height, y0 + FLOOR_CELL_PIXELS);
  let red = 0;
  let green = 0;
  let blue = 0;
  let count = 0;
  for (let y = y0; y < bottom; y += 2) {
    for (let x = x0; x < right; x += 2) {
      const p = a[y * width + x];
      const q = b[y * width + x];
      count++;
      if (p === q) continue;
      red += (p & 255) - (q & 255);
      green += ((p >> 8) & 255) - ((q >> 8) & 255);
      blue += ((p >> 16) & 255) - ((q >> 16) & 255);
    }
  }
  const most = ALIKE * count;
  return Math.abs(red) <= most && Math.abs(green) <= most && Math.abs(blue) <= most;
};

/** The brightest channel of a pixel */
const lightOf = (pixels: Uint8ClampedArray, i: number): number => {
  const red = pixels[i];
  const green = pixels[i + 1];
  const blue = pixels[i + 2];
  return red > green ? (red > blue ? red : blue) : green > blue ? green : blue;
};

/**
 * The picture with floor `shown` in colour and the others darker, written into `out`. Each pixel is the shown
 * floor's where its own picture is lit there (LIT, or LIT_ON_MESH over `grounds[shown]`, or drawn like another
 * floor that is lit); elsewhere it is the brightest lit floor's at OTHER_FLOOR_LIGHT, and with none lit, the shown
 * picture's as it is.
 */
export const composeFloor = (pictures: IFloorPictures, alike: Uint8Array[][], grounds: ICellGrid[] | null, shown: number, background: [number, number, number], out: Uint8ClampedArray) => {
  const { width, height, pixels } = pictures;
  const { columns, rows } = cellGrid(width, height);
  const own = pixels[shown];
  // Most squares show the same on every floor, and the rest needs a look at some pixels only: start from the floor's own
  out.set(own);
  const dark = background.map((from) => Uint8ClampedArray.from({ length: 256 }, (_, light) => from + (light - from) * OTHER_FLOOR_LIGHT));
  const lit = pixels.map(() => LIT);
  // Plain loops: this goes over every pixel of the picture while the page opens
  for (let cell = 0; cell < columns * rows; cell++) {
    let differs = false;
    for (let k = 0; k < pixels.length; k++) {
      if (alike[shown][k][cell] === 0) differs = true;
      lit[k] = grounds !== null && grounds[k].cells[cell] === 1 ? LIT_ON_MESH : LIT;
    }
    if (!differs) continue;
    const left = (cell % columns) * FLOOR_CELL_PIXELS;
    const top = Math.floor(cell / columns) * FLOOR_CELL_PIXELS;
    const right = Math.min(width, left + FLOOR_CELL_PIXELS);
    const bottom = Math.min(height, top + FLOOR_CELL_PIXELS);
    for (let y = top; y < bottom; y++) {
      for (let x = left; x < right; x++) {
        const i = (y * width + x) * 4;
        if (lightOf(own, i) >= lit[shown]) continue;
        let best = -1;
        // The brightest lit floor; one drawn like the floor shown is the same ground, which keeps its colours
        let from = -1;
        for (let k = 0; k < pixels.length; k++) {
          if (k === shown) continue;
          const light = lightOf(pixels[k], i);
          if (light < lit[k] || light < best) continue;
          const isSame = alike[shown][k][cell] === 1;
          if (light === best && !isSame) continue;
          best = light;
          from = isSame ? -1 : k;
        }
        if (from < 0) continue;
        out[i] = dark[0][pixels[from][i]];
        out[i + 1] = dark[1][pixels[from][i + 1]];
        out[i + 2] = dark[2][pixels[from][i + 2]];
      }
    }
  }
};
