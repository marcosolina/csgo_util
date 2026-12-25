import { IFromAbove, RealMap } from "./RealMap";
import { wholeCanvas } from "./StillMap";

/** The most pixels across the picture from straight above, and how many game units one is at the least */
const MOST_PIXELS = 1024;
const LEAST_STEP = 8;
/** Somebody is looked at this far to each side, in game units: a cable or a lamp over their head hides nobody */
const AROUND = 20;
/** Over the ground they are on, in game units, is what no wall and no shelf of their own floor reaches, since those are cut lower */
const OVER = 116;

/** How far away what is drawn is, as three bytes: a script cannot read it otherwise */
const FRAGMENT = `#version 300 es
  precision highp float;
  uniform highp sampler2D depths;
  out vec4 colour;
  void main() {
    float d = floor(texelFetch(depths, ivec2(gl_FragCoord.xy), 0).r * 16777215.0 + 0.5);
    colour = vec4(floor(d / 65536.0), floor(mod(d, 65536.0) / 256.0), mod(d, 256.0), 255.0) / 255.0;
  }`;

/** How high the map is at each place of a grid, as it is shown: rows from the least y up */
export interface ITops {
  left: number;
  bottom: number;
  step: number;
  columns: number;
  rows: number;
  /** Game units; what is empty is lower than anything */
  heights: Float32Array;
}

/** How high the map is drawn at a place; lower than anything where it is not */
export const topAt = ({ left, bottom, step, columns, rows, heights }: ITops, x: number, y: number): number => {
  const [column, row] = [Math.floor((x - left) / step), Math.floor((y - bottom) / step)];
  return column >= 0 && row >= 0 && column < columns && row < rows ? heights[row * columns + column] : -1e6;
};

/** Whether most of what is shown right over a place is a floor over it; `z`: the ground there, whatever somebody stands on or how high they jump */
export const isUnder = (tops: ITops, x: number, y: number, z: number): boolean => {
  let over = 0;
  for (const dy of [-AROUND, 0, AROUND]) for (const dx of [-AROUND, 0, AROUND]) if (topAt(tops, x + dx, y + dy) > z + OVER) over++;
  return over >= 5;
};

/**
 * The map as it is shown open at a floor, seen from straight above: who stands under that floor's slab is told by what is
 * drawn over them, also where nobody can walk. Drawn and read once for each floor.
 */
export class Overhead {
  private readonly tops = new Map<number, ITops>();
  /** The map had all its pictures when they were made: fences and leaves are nothing before */
  private wereWhole = false;

  constructor(private readonly gl: WebGL2RenderingContext, private readonly real: RealMap) {}

  at(open: number, above: IFromAbove): ITops {
    if (this.real.isWhole !== this.wereWhole) {
      this.wereWhole = this.real.isWhole;
      this.tops.clear();
    }
    let tops = this.tops.get(open);
    if (!tops) this.tops.set(open, (tops = this.drawn({ ...above, open, lifts: null })));
    return tops;
  }

  /** The map as it is drawn, from straight above; its floors pulled apart too, if they are */
  drawn(above: IFromAbove): ITops {
    const { gl, real } = this;
    const lifts = above.lifts ?? [0];
    const [min, max] = [[...real.head.box.min], [...real.head.box.max]];
    min[2] += Math.min(0, ...lifts);
    max[2] += Math.max(0, ...lifts);
    const step = Math.max(LEAST_STEP, (max[0] - min[0]) / MOST_PIXELS, (max[1] - min[1]) / MOST_PIXELS);
    const [columns, rows] = [0, 1].map((k) => Math.max(1, Math.ceil((max[k] - min[k]) / step)));
    const [wide, high, deep] = [columns * step, rows * step, max[2] - min[2] + 2];
    // Up on the map is up on the picture, and what is higher is nearer
    const matrix = Float32Array.from([2 / wide, 0, 0, 0, 0, 2 / high, 0, 0, 0, 0, -2 / deep, 0, (-2 * min[0]) / wide - 1, (-2 * min[1]) / high - 1, (2 * (max[2] + 1)) / deep - 1, 1]);
    const eye = [min[0] + wide / 2, min[1] + high / 2, max[2] + 1000];
    const made: (() => void)[] = [];
    const texture = (format: number) => {
      const one = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, one);
      gl.texStorage2D(gl.TEXTURE_2D, 1, format, columns, rows);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.bindTexture(gl.TEXTURE_2D, null);
      made.push(() => gl.deleteTexture(one));
      return one;
    };
    const frame = (colours: WebGLTexture | null, depths: WebGLTexture | null) => {
      const one = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, one);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, colours, 0);
      if (depths) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depths, 0);
      gl.viewport(0, 0, columns, rows);
      made.push(() => gl.deleteFramebuffer(one));
    };
    try {
      const [colours, depths] = [texture(gl.RGBA8), texture(gl.DEPTH_COMPONENT24)];
      frame(colours, depths);
      gl.depthMask(true);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      real.draw(matrix, eye, 0, above);
      frame(texture(gl.RGBA8), null);
      const program = wholeCanvas(gl, FRAGMENT);
      made.push(() => gl.deleteProgram(program));
      gl.useProgram(program);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, depths);
      gl.uniform1i(gl.getUniformLocation(program, "depths"), 0);
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      gl.bindVertexArray(null);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      const bytes = new Uint8Array(columns * rows * 4);
      gl.readPixels(0, 0, columns, rows, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
      gl.bindTexture(gl.TEXTURE_2D, null);
      const heights = new Float32Array(columns * rows);
      for (let i = 0; i < heights.length; i++) {
        const away = (bytes[i * 4] * 65536 + bytes[i * 4 + 1] * 256 + bytes[i * 4 + 2]) / 16777215;
        heights[i] = away >= 1 ? -1e6 : max[2] + 1 - away * deep;
      }
      return { left: min[0], bottom: min[1], step, columns, rows, heights };
    } finally {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      made.forEach((remove) => remove());
    }
  }
}
