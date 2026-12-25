import { IRealMap, IRealMapHead, IRealMaterial, IRealShape, Pause } from "../../../../services/real-maps";
import { IRuns, ISight, runsOf, sightOf } from "./inSight";
import { BLOCK_BYTES, blockStride, materialBlocks } from "./materialBlock";
import { RealPrograms } from "./RealPrograms";
import { WALLS_UNIFORMS } from "./shaders";

/** A side of the picture of what the sun sees, in pixels */
const SHADOW = 4096;
const SAME = [1, 0, 0, 0, 1, 0];
/** The textures' places on the graphics card */
const UNITS = { coloursA: 0, reliefA: 1, matterA: 2, coloursB: 3, reliefB: 4, matterB: 5, coloursC: 6, reliefC: 7, matterC: 8, sharedOver: 9, lightAt: 10, lightFrom: 11, sunAt: 12, sunDepth: 13, ground: 14, around: 15 } as const;
const LAYERS = [
  [UNITS.coloursA, UNITS.reliefA, UNITS.matterA],
  [UNITS.coloursB, UNITS.reliefB, UNITS.matterB],
  [UNITS.coloursC, UNITS.reliefC, UNITS.matterC],
];

/** Draws many runs of a list in one call, where the browser has it */
interface IManyDraws {
  multiDrawElementsWEBGL(mode: number, counts: Int32Array, countsAt: number, type: number, starts: Int32Array, startsAt: number, length: number): void;
}

/** The heights of the walkable floor, for the cut from above: one grid for each floor of the map, the lowest first */
export interface ICutFloors {
  /** Numbers across, and along, the grids; and where on the map they lie */
  across: number;
  along: number;
  area: [number, number, number, number];
  grids: Float32Array[];
  /** The heights each floor takes, and where on the map there is more than one: left, bottom, right, top */
  heights: [number, number][];
  box: [number, number, number, number];
  main: number;
}

/** How the map is seen from above */
export interface IFromAbove {
  /** So far over the walkable floor all is cut away, in game units */
  cut: number;
  /** The floor it is open at, by its index; or each floor's lift, when they are pulled apart */
  open: number;
  lifts: number[] | null;
}

/**
 * Draws a map's real walls on a WebGL2 canvas: from a player's eyes, or from above with the roofs cut away. It has its
 * textures sent to the graphics card a few at a time, since a map's hundreds would stop the page.
 */
export class RealMap {
  readonly head: IRealMapHead;
  private readonly blocks: WebGLBuffer;
  private readonly stride: number;
  private readonly many: IManyDraws | null;
  private readonly runs: IRuns;
  /** What is in each of the graphics card's places for textures: putting it there again costs time */
  private bound: (WebGLTexture | null)[] = [];
  private readonly at: Record<string, WebGLUniformLocation | null> = {};
  private readonly array: WebGLVertexArrayObject;
  private readonly buffers: WebGLBuffer[] = [];
  private readonly textures: WebGLTexture[] = [];
  /** In the place of a colour, and of a relief, that has not come yet */
  private readonly white: WebGLTexture;
  private readonly flat: WebGLTexture;
  /** Every picture is on the graphics card */
  isWhole = false;
  /** Another one when the map would be drawn otherwise from the same place */
  version = 0;
  readonly hasWater: boolean;
  private sunDepth: WebGLTexture | null = null;
  private sunMatrix = new Float32Array(16);
  private floors: ICutFloors | null = null;
  private ground: WebGLTexture | null = null;
  /** The shape and the pictures' files, until they are on the graphics card */
  private map: IRealMap | null;

  constructor(private readonly gl: WebGL2RenderingContext, map: IRealMap, private readonly programs: RealPrograms) {
    this.head = map.head;
    this.hasWater = map.head.materials.some(({ kind }) => kind === "water");
    this.map = map;
    this.many = gl.getExtension("WEBGL_multi_draw") as IManyDraws | null;
    const most = this.head.materials.reduce((many, m) => Math.max(many, m.squares.length), 1);
    this.runs = { starts: new Int32Array(most), counts: new Int32Array(most), length: 0 };
    this.stride = blockStride(gl.getParameter(gl.UNIFORM_BUFFER_OFFSET_ALIGNMENT));
    this.blocks = this.sure(gl.createBuffer());
    this.buffers.push(this.blocks);
    gl.bindBuffer(gl.UNIFORM_BUFFER, this.blocks);
    gl.bufferData(gl.UNIFORM_BUFFER, materialBlocks(this.head.materials, this.stride), gl.STATIC_DRAW);
    gl.bindBuffer(gl.UNIFORM_BUFFER, null);
    this.array = this.sure(gl.createVertexArray());
    this.white = this.plain([180, 180, 180, 255]);
    this.flat = this.plain([128, 128, 215, 255]);
  }

  /** Asked of a program that is not ready, these would make the page wait */
  private takePrograms() {
    const { gl } = this;
    const { walls } = this.programs;
    WALLS_UNIFORMS.forEach((name) => (this.at[name] = gl.getUniformLocation(walls, name)));
    gl.uniformBlockBinding(walls, gl.getUniformBlockIndex(walls, "Material"), 0);
  }

  /**
   * Sends the shape and the pictures to the graphics card, with a `pause` after each for the page to go on. `onShown`: the
   * shape and its light are there, so it can be drawn, while the surfaces' own pictures still come; `onStep`: how many of
   * them are there. False when `isWanted` says that nobody waits any more.
   */
  async load(isWanted: () => boolean, pause: Pause = async () => undefined, { onStep, onShown }: { onStep?: (share: number) => void; onShown?: () => void } = {}): Promise<boolean> {
    const { gl, head, map } = this;
    if (!map) return false;
    const light = new Set([head.light?.light, head.light?.from, head.light?.sun, head.skyPicture]);
    const colours = new Set(head.materials.flatMap((m) => [...m.layers.map((l) => l.colour), m.shared?.picture]));
    const first = Array.from(light).filter((index): index is number => typeof index === "number");
    // The colours before the relief: without them a surface is white
    const [coloured, others] = [true, false].map((isColour) => head.pictures.map((_, index) => index).filter((index) => !light.has(index) && colours.has(index) === isColour));
    const surfaces = [...coloured, ...others];
    let done = 0;
    const work = async (list: number[]): Promise<void> => {
      for (let index = list.shift(); index !== undefined && isWanted(); index = list.shift()) {
        const file = new Blob([await map.picture(index)], { type: "image/webp" });
        // The numbers as they are: they are not only colours, and an alpha is not always how much is seen
        const picture = await createImageBitmap(file, { premultiplyAlpha: "none", colorSpaceConversion: "none" });
        if (!isWanted()) {
          picture.close();
          return;
        }
        this.textures[index] = this.texture(picture, { isColour: colours.has(index), isLight: light.has(index), isOne: index === head.light?.sun });
        picture.close();
        this.version++;
        onStep?.(++done / head.pictures.length);
        await pause();
      }
    };
    const begin = async () => {
      await Promise.all([this.programs.ready(isWanted), this.loadShape(map.shape, isWanted, pause), ...first.map((index) => work([index]))]);
      if (!isWanted()) return;
      this.takePrograms();
      this.drawSunDepth();
      onShown?.();
    };
    // The browser unpacks them on threads of its own; twice as many are on their way, so that none stands still while the page draws
    await Promise.all([begin(), ...Array.from({ length: 2 * Math.min(16, Math.max(4, navigator.hardwareConcurrency || 4)) }, () => work(surfaces))]);
    this.map = null;
    if (!isWanted()) return false;
    // Once more, now that leaves and fences have their holes
    this.drawSunDepth();
    gl.finish();
    this.isWhole = true;
    this.version++;
    return true;
  }

  private async loadShape(shape: IRealShape, isWanted: () => boolean, pause: Pause) {
    const { gl } = this;
    const columns: [Promise<ArrayBufferView>, number, number, boolean][] = [
      [shape.places, 4, gl.UNSIGNED_SHORT, false],
      [shape.normals, 4, gl.BYTE, true],
      [shape.uv, 2, gl.FLOAT, false],
      [shape.light, 2, gl.UNSIGNED_SHORT, true],
      [shape.objects, 4, gl.UNSIGNED_BYTE, true],
      [shape.tints, 4, gl.UNSIGNED_BYTE, true],
      [shape.uvShared, 2, gl.FLOAT, false],
      [shape.paints, 4, gl.UNSIGNED_BYTE, true],
      [shape.blends, 4, gl.UNSIGNED_BYTE, true],
    ];
    const list = this.sure(gl.createBuffer());
    this.buffers.push(list);
    gl.bindVertexArray(this.array);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, list);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, this.head.indices * Uint32Array.BYTES_PER_ELEMENT, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    let end = 0;
    const starts = this.head.list.map(({ count }) => (end += count) - count);
    // Each as soon as it is unpacked
    const send = async <T,>(numbers: Promise<T>, act: (numbers: T) => void) => {
      const all = await numbers;
      if (!isWanted()) return;
      gl.bindVertexArray(this.array);
      act(all);
      gl.bindVertexArray(null);
      await pause();
    };
    await Promise.all([
      ...columns.map(([numbers, count, type, isShare], place) => send(numbers, (all) => this.numbers(place, all, count, type, isShare))),
      // Only as the array's own can a list be written to
      ...shape.indices.map((piece, i) => send(piece, (corners) => gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER, starts[i] * Uint32Array.BYTES_PER_ELEMENT, corners))),
    ]);
  }

  setFloors(floors: ICutFloors) {
    const { gl } = this;
    this.floors = floors;
    this.version++;
    if (this.ground) gl.deleteTexture(this.ground);
    // Each floor's heights in one of the four colours
    const heights = new Float32Array(floors.across * floors.along * 4).fill(-1e6);
    floors.grids.slice(0, 4).forEach((grid, i) => grid.forEach((height, at) => (heights[at * 4 + i] = height)));
    this.ground = this.sure(gl.createTexture());
    this.place(0, this.ground);
    this.takeAsNumbers();
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, floors.across, floors.along, 0, gl.RGBA, gl.FLOAT, heights);
    this.edges(gl.NEAREST, gl.NEAREST, gl.CLAMP_TO_EDGE);
  }

  /** Draws the map as a camera sees it, over whatever depth there is; `eye` for the shine, `above` for the cut from above, without which the sky is drawn too */
  draw(matrix: Float32Array, eye: number[], seconds: number, above: IFromAbove | null) {
    const { gl, at, head, floors } = this;
    const sight = sightOf(matrix, eye, gl.getParameter(gl.VIEWPORT)[2]);
    // Others draw on this canvas too: what they left in its places is not known
    this.bound = [];
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(true);
    gl.disable(gl.CULL_FACE);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(this.array);
    gl.useProgram(this.programs.walls);
    gl.uniformMatrix4fv(at.m, false, matrix);
    gl.uniformMatrix4fv(at.sunMatrix, false, this.sunMatrix);
    gl.uniform3fv(at.least, head.box.min);
    gl.uniform1f(at.step, head.step);
    gl.uniform3fv(at.eye, eye);
    gl.uniform3fv(at.sunWay, head.sun.direction);
    gl.uniform3fv(at.sunColour, head.sun.colour);
    gl.uniform3fv(at.sky, head.sky);
    gl.uniform1f(at.lightLow, head.light?.low ?? -8);
    gl.uniform1f(at.lightRange, head.light?.range ?? 12);
    gl.uniform1f(at.hasLight, head.light ? 1 : 0);
    gl.uniform1f(at.hasSun, this.sunDepth ? 1 : 0);
    gl.uniform1f(at.seconds, seconds);
    gl.uniform1f(at.exposure, exposureOf(head) * (above ? 1.15 : 1));
    Object.entries(UNITS).forEach(([name, unit]) => gl.uniform1i(at[name], unit));
    this.bind(UNITS.lightAt, head.light && this.textures[head.light.light]);
    this.bind(UNITS.lightFrom, head.light && this.textures[head.light.from]);
    this.bind(UNITS.sunAt, head.light && head.light.sun !== null ? this.textures[head.light.sun] : undefined);
    this.bind(UNITS.sunDepth, this.sunDepth);
    this.bind(UNITS.ground, this.ground);
    this.bind(UNITS.around, head.skyPicture === undefined ? undefined : this.textures[head.skyPicture]);
    gl.uniform1f(at.hasPicture, head.skyPicture === undefined ? 0 : 1);
    gl.uniform1f(at.skyExposure, Math.min(EXPOSURE, exposureOf(head)));
    gl.uniform1i(at.above, above && floors ? 1 : 0);
    if (above && floors) {
      gl.uniform1f(at.cut, above.cut);
      gl.uniform4fv(at.box, floors.box);
      gl.uniform4fv(at.area, floors.area);
      const four = (index: 0 | 1) => [0, 1, 2, 3].map((i) => floors.heights[i]?.[index] ?? 0);
      gl.uniform4fv(at.lows, four(0));
      gl.uniform4fv(at.highs, four(1));
      gl.uniform1i(at.floors, floors.grids.length);
      gl.uniform1i(at.mainFloor, floors.main);
    }
    if (above?.lifts && floors) {
      gl.uniform1i(at.mode, 0);
      above.lifts.forEach((lift, i) => {
        gl.uniform1i(at.me, i);
        gl.uniform1f(at.lift, lift);
        this.drawMaterials({ ...sight, within: partOf(floors, i) }, lift);
      });
    } else {
      gl.uniform1i(at.mode, 1);
      gl.uniform1i(at.open, above?.open ?? 0);
      gl.uniform1f(at.lift, 0);
      this.drawMaterials(sight, 0, above ? undefined : () => this.drawSky(matrix, eye));
    }
    gl.bindVertexArray(null);
    gl.disable(gl.BLEND);
    gl.depthMask(true);
    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, null);
    gl.activeTexture(gl.TEXTURE0);
  }

  dispose() {
    const { gl } = this;
    this.map?.stop();
    this.map = null;
    gl.deleteVertexArray(this.array);
    this.buffers.forEach((b) => gl.deleteBuffer(b));
    [...this.textures, this.ground, this.white, this.flat, this.sunDepth].forEach((t) => t && gl.deleteTexture(t));
  }

  /** `between`: what is drawn after all that is solid, and before what is seen through */
  private drawMaterials(sight: ISight, lift: number, between?: () => void) {
    const { gl, head, textures } = this;
    let kind = "";
    let isTwice = false;
    let isDone = !between;
    head.materials.forEach((m, index) => {
      // What has holes, or is laid over something, is nothing without its picture
      if (m.kind !== "solid" && !this.isWhole && m.layers.some((l) => !textures[l.colour])) return;
      const isOver = m.kind === "overlay" || m.kind === "water" || m.kind === "glass";
      if (isOver && !isDone) {
        isDone = true;
        between?.();
        gl.useProgram(this.programs.walls);
        gl.bindVertexArray(this.array);
      }
      const runs = runsOf(m, sight, this.runs, lift);
      if (runs.length === 0) return;
      if (m.kind !== kind) {
        kind = m.kind;
        gl.depthMask(!isOver);
        if (isOver) {
          gl.enable(gl.BLEND);
          gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
          isTwice = false;
        } else gl.disable(gl.BLEND);
        if (kind === "overlay") {
          gl.enable(gl.POLYGON_OFFSET_FILL);
          gl.polygonOffset(-1.5, -4);
        } else gl.disable(gl.POLYGON_OFFSET_FILL);
      }
      if (isOver && (m.over === "twice") !== isTwice) {
        isTwice = !isTwice;
        if (isTwice) gl.blendFuncSeparate(gl.DST_COLOR, gl.SRC_COLOR, gl.ZERO, gl.ONE);
        else gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
      }
      gl.bindBufferRange(gl.UNIFORM_BUFFER, 0, this.blocks, index * this.stride, BLOCK_BYTES);
      m.layers.forEach((l, i) => {
        this.bind(LAYERS[i][0], textures[l.colour]);
        this.bind(LAYERS[i][1], textures[l.relief] ?? this.flat);
        if (l.matter !== undefined) this.bind(LAYERS[i][2], textures[l.matter]);
      });
      if (m.shared) this.bind(UNITS.sharedOver, textures[m.shared.picture]);
      this.drawRuns(runs);
    });
    if (!isDone) between?.();
  }

  private drawRuns({ starts, counts, length }: IRuns) {
    const { gl, many } = this;
    if (many) many.multiDrawElementsWEBGL(gl.TRIANGLES, counts, 0, gl.UNSIGNED_INT, starts, 0, length);
    else for (let i = 0; i < length; i++) gl.drawElements(gl.TRIANGLES, counts[i], gl.UNSIGNED_INT, starts[i]);
  }

  /** Only how far what is solid is, as the sun sees it */
  private drawDepth(matrix: Float32Array, sight: ISight) {
    const { gl, head } = this;
    const depthOnly = this.programs.depth;
    gl.useProgram(depthOnly);
    const place = (name: string) => gl.getUniformLocation(depthOnly, name);
    gl.uniformMatrix4fv(place("m"), false, matrix);
    gl.uniform3fv(place("least"), head.box.min);
    gl.uniform1f(place("step"), head.step);
    gl.uniform1i(place("colours"), 0);
    const [uvA, uvB, cutoff] = ["uvA", "uvB", "cutoff"].map(place);
    head.materials.forEach((m: IRealMaterial) => {
      if (m.kind !== "solid" && (m.kind !== "cutout" || !this.textures[m.layers[0].colour])) return;
      const runs = runsOf(m, sight, this.runs);
      if (runs.length === 0) return;
      const [{ uv = SAME, colour }] = m.layers;
      gl.uniform3f(uvA, uv[0], uv[1], uv[2]);
      gl.uniform3f(uvB, uv[3], uv[4], uv[5]);
      gl.uniform1f(cutoff, m.kind === "cutout" ? m.cutoff ?? 0.5 : 0);
      if (m.kind === "cutout") this.bind(0, this.textures[colour]);
      this.drawRuns(runs);
    });
  }

  private drawSky(matrix: Float32Array, eye: number[]) {
    const { gl, head } = this;
    const skyProgram = this.programs.sky;
    gl.useProgram(skyProgram);
    const place = (name: string) => gl.getUniformLocation(skyProgram, name);
    gl.uniformMatrix4fv(place("m"), false, matrix);
    gl.uniform3fv(place("eye"), eye);
    gl.uniform3fv(place("sky"), head.sky);
    gl.uniform1f(place("lightLow"), head.light?.low ?? -8);
    gl.uniform1f(place("lightRange"), head.light?.range ?? 12);
    gl.uniform1f(place("exposure"), Math.min(EXPOSURE, exposureOf(head)));
    gl.uniform1f(place("hasPicture"), head.skyPicture === undefined ? 0 : 1);
    gl.uniform1i(place("around"), 0);
    this.bind(0, head.skyPicture === undefined ? undefined : this.textures[head.skyPicture]);
    gl.bindVertexArray(null);
    gl.drawArrays(gl.TRIANGLES, 0, 36);
  }

  /** What the sun sees, drawn once: for the objects that are on no picture of the light */
  private drawSunDepth() {
    const { gl, head } = this;
    if (this.sunDepth) gl.deleteTexture(this.sunDepth);
    const texture = this.sure(gl.createTexture());
    this.place(0, texture);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SHADOW, SHADOW);
    this.edges(gl.LINEAR, gl.LINEAR, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    const frame = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, texture, 0);
    gl.drawBuffers([gl.NONE]);
    this.sunMatrix = sunMatrixOf(head);
    gl.viewport(0, 0, SHADOW, SHADOW);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(true);
    gl.disable(gl.CULL_FACE);
    gl.disable(gl.BLEND);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    this.place(0, null);
    gl.bindVertexArray(this.array);
    this.drawDepth(this.sunMatrix, { ...sightOf(this.sunMatrix, [0, 0, 0], SHADOW), far: Infinity });
    gl.bindVertexArray(null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.deleteFramebuffer(frame);
    this.sunDepth = texture;
  }

  /** Puts a texture in one of the graphics card's places, a plain one where there is none */
  private bind(unit: number, texture: WebGLTexture | null | undefined) {
    this.place(unit, texture ?? this.white);
  }

  private place(unit: number, texture: WebGLTexture | null) {
    const { gl, bound } = this;
    if (texture && bound[unit] === texture) return;
    bound[unit] = texture;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, texture);
  }

  private texture(picture: ImageBitmap, { isColour, isLight, isOne }: { isColour: boolean; isLight: boolean; isOne: boolean }): WebGLTexture {
    const { gl } = this;
    const texture = this.sure(gl.createTexture());
    this.place(0, texture);
    this.takeAsNumbers();
    if (isOne) gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, picture);
    else gl.texImage2D(gl.TEXTURE_2D, 0, isColour ? gl.SRGB8_ALPHA8 : gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, picture);
    if (isLight) this.edges(gl.LINEAR, gl.LINEAR, gl.CLAMP_TO_EDGE);
    else {
      gl.generateMipmap(gl.TEXTURE_2D);
      this.edges(gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR, gl.REPEAT);
      const sharper = gl.getExtension("EXT_texture_filter_anisotropic");
      if (sharper) gl.texParameterf(gl.TEXTURE_2D, sharper.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    }
    return texture;
  }

  /** Pictures and lists go to the graphics card as they are: others who draw on this canvas have it multiply the colours by their alpha */
  private takeAsNumbers() {
    const { gl } = this;
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  }

  private plain(colour: number[]): WebGLTexture {
    const { gl } = this;
    const texture = this.sure(gl.createTexture());
    this.place(0, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, Uint8Array.from(colour));
    this.edges(gl.NEAREST, gl.NEAREST, gl.CLAMP_TO_EDGE);
    return texture;
  }

  private edges(small: number, large: number, wrap: number) {
    const { gl } = this;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, small);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, large);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  }

  private numbers(place: number, data: ArrayBufferView, count: number, type: number, isShare: boolean) {
    const { gl } = this;
    const buffer = this.sure(gl.createBuffer());
    this.buffers.push(buffer);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(place);
    gl.vertexAttribPointer(place, count, type, isShare, 0, 0);
  }

  private sure<T>(made: T | null): T {
    if (!made) throw new Error("Real map: the graphics card gave nothing");
    return made;
  }
}

/** Where a floor's own part of the map is; not said for the main one round a building the others are in */
const partOf = ({ box, heights, main }: ICutFloors, floor: number): number[] | undefined => {
  const isAround = floor === main && box[0] > -1e4;
  return isAround ? undefined : [box[0] - 40, box[1] - 40, heights[floor][0], box[2] + 40, box[3] + 40, heights[floor][1]];
};

/** How a map as light as Mirage is shown; a darker one lighter, though not as light, as the eye does, and none so much that its sunny walls are all white */
const EXPOSURE = 0.62;
const MEAN = 0.38;
const MOST = 1.5;
export const exposureOf = ({ brightness: { mean, high } }: Pick<IRealMapHead, "brightness">) =>
  Math.min(2.2, MOST / Math.max(0.2, high), EXPOSURE * (MEAN / Math.max(0.01, mean)) ** 0.6);

/** The whole map as the sun sees it, from its side */
export const sunMatrixOf = ({ box, sun }: Pick<IRealMapHead, "box" | "sun">): Float32Array => {
  const middle = box.min.map((v, k) => (v + box.max[k]) / 2);
  const reach = Math.hypot(...box.min.map((v, k) => box.max[k] - v)) / 2;
  const [x, y, z] = sun.direction;
  const flat = Math.hypot(x, y) || 1;
  const right = flat < 1e-3 ? [1, 0, 0] : [-y / flat, x / flat, 0];
  const up = [y * right[2] - z * right[1], z * right[0] - x * right[2], x * right[1] - y * right[0]];
  const from = (axis: number[]) => -(axis[0] * middle[0] + axis[1] * middle[1] + axis[2] * middle[2]) / reach;
  const s = 1 / reach;
  // Nearer the sun is nearer the eye
  return Float32Array.from([right[0] * s, up[0] * s, -x * s, 0, right[1] * s, up[1] * s, -y * s, 0, right[2] * s, up[2] * s, -z * s, 0, from(right), from(up), -from([x, y, z]), 1]);
};
