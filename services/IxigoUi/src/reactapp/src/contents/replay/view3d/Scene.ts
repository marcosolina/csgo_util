import { ICamera } from "./camera";
import { arrowShape, manShape, personShape, ringShape } from "./bodies";
import { ISurface } from "./ground";
import { BODY, DECAL, FLAME, GROUND, OUTLINE, PUFF } from "./shaders";

type Colour = [number, number, number];
type Point = [number, number, number];

/** A little man on the map: his feet, his height in game units, where he looks, in radians */
export interface IMan {
  at: Point;
  size: number;
  yaw: number;
  colour: Colour;
  /** Seconds since he was killed; not set while he lives */
  dead?: number;
  /** On a floor that is not shown: a faint shape through everything */
  isElsewhere?: boolean;
  /** The one the person has chosen: his ring is white */
  isChosen?: boolean;
}

/** A chalk outline on the ground, `ink` from 0 to 1 */
export interface IOutline {
  at: Point;
  size: number;
  yaw: number;
  team: number;
  ink: number;
}

/** A picture lying on the ground: a fire's, or its scorch mark's */
export interface IDecal {
  /** What its squares and its picture are kept by from one frame to the next */
  key: object;
  picture: HTMLCanvasElement;
  /** Another one when the picture has changed */
  version: string;
  /** The squares it lies on, asked once: x, y, z and the place on the picture of each corner of their triangles */
  squares: () => Float32Array;
  lift: number;
  opacity: number;
}

/** A ball of smoke */
export interface IPuff3d {
  at: Point;
  radius: number;
  light: number;
  opacity: number;
}

export interface IFlame {
  at: Point;
  width: number;
  height: number;
  /** From 0 to 1, so that no two flames lick alike */
  phase: number;
  opacity: number;
}

/** Everything standing on the map at a moment */
export interface IMoment3d {
  men: IMan[];
  outlines: IOutline[];
  decals: IDecal[];
  puffs: IPuff3d[];
  flames: IFlame[];
  /** The replay's time: the flames lick with it, so that the same moment always looks the same */
  seconds: number;
}

/** The page's background, #121212 */
const BACKGROUND = 18 / 255;
/** The sides of the map's edge, before their light: plain, the same on every map (Marco, 2026-12-23) */
const SIDES = [92, 92, 99, 255];
const RED: Colour = [1, 0.25, 0.2];
const WHITE: Colour = [1, 1, 1];
const DARK: Colour = [0.03, 0.03, 0.03];
/** What a wall hides is seen through it this much */
const THROUGH_WALLS = 0.42;
/** One on a floor that is not shown */
const ELSEWHERE = 0.28;
/** What a smoke hides, through it; and what a wall hides behind a smoke, darker than on the ground: smoke is white */
const THROUGH_SMOKE = 0.6;
const THROUGH_BOTH = 0.5;
/** A killed man falls over, lies there and fades, and a red ring opens around him; in seconds */
const FALL = 0.45;
const LIE = 0.75;
const FADE = 0.6;
const RING = 0.9;
/** A man's dark edge, in his heights */
const EDGE = 0.045;

/** What the shader is told of each body, in this order (shaders.ts, BODY) */
const BODY_ATTRIBUTES: [string, number][] = [["stands", 4], ["turns", 4], ["tint", 4], ["plain", 1]];
const BODY_NUMBERS = 13;

const bodyOf = ({ at, size, yaw, colour, fallen = 0 }: IMan & { fallen?: number }, { opacity, plain = 0, grown = 0 }: { opacity: number; plain?: number; grown?: number }): number[] => [
  ...at,
  size,
  Math.cos(yaw),
  Math.sin(yaw),
  grown,
  fallen,
  ...colour,
  opacity,
  plain,
];

/** A man killed a moment ago, as he falls over and fades; nobody else */
const fallenOf = (man: IMan): IFallen[] => {
  const { dead } = man;
  if (dead === undefined || dead >= LIE + FADE) return [];
  const down = Math.min(1, dead / FALL);
  const angle = 0.97 * down * down * (Math.PI / 2);
  // Lying, he is on his back, not half in the ground
  const back: Point = [man.at[0], man.at[1], man.at[2] + man.size * 0.2 * Math.sin(angle)];
  return [{ ...man, dead, foot: man.at, at: back, down, fallen: angle, left: dead < LIE ? 1 : 1 - (dead - LIE) / FADE }];
};

interface IProgram {
  program: WebGLProgram;
  at: Record<string, WebGLUniformLocation | null>;
}

interface IShape {
  array: WebGLVertexArrayObject;
  count: number;
}

interface IEach {
  array: WebGLVertexArrayObject;
  buffer: WebGLBuffer;
}

interface IKeptDecal extends IShape {
  buffer: WebGLBuffer;
  texture: WebGLTexture;
  picture: HTMLCanvasElement;
  version: string;
}

/** A killed man as he falls: how far he is tilted back, in radians, and how much of him is left as he fades */
type IFallen = IMan & { dead: number; foot: Point; down: number; fallen: number; left: number };


/** Draws the 3D view with WebGL2 (ADR-009). It knows nothing of replays: it is given men, outlines, puffs and flames, and where they are */
export class Scene {
  private readonly ground: IProgram;
  private readonly body: IProgram;
  private readonly outline: IProgram;
  private readonly decal: IProgram;
  private readonly puff: IProgram;
  private readonly flame: IProgram;
  private readonly man: IShape;
  private readonly arrow: IShape;
  private readonly ring: IShape;
  private readonly person: IShape;
  /** What each body of a pass is like: one buffer for the three shapes, filled anew for each pass */
  private readonly bodies: WebGLBuffer;
  private readonly nothing: WebGLVertexArrayObject;
  private readonly puffs: IEach;
  private readonly flames: IEach;
  private readonly buffers = new Set<WebGLBuffer>();
  private readonly outlines = new Map<number, WebGLTexture>();
  private readonly decals = new Map<object, IKeptDecal>();
  private floors: { shape: IShape; edge: number; texture: WebGLTexture; lift: number }[] = [];
  private readonly sides: WebGLTexture;
  private place: [number, number, number, number] = [0, 0, 1, 1];

  /** Throws when the browser gives no program, buffer or texture: there is no 3D view then */
  constructor(private readonly gl: WebGL2RenderingContext) {
    this.ground = this.program(GROUND);
    this.body = this.program(BODY);
    this.outline = this.program(OUTLINE);
    this.decal = this.program(DECAL);
    this.puff = this.program(PUFF);
    this.flame = this.program(FLAME);
    this.sides = this.texture(new ImageData(Uint8ClampedArray.from(SIDES), 1, 1), false);
    this.bodies = this.filled(new Float32Array(0));
    this.man = this.solid(manShape());
    this.arrow = this.solid(arrowShape());
    this.ring = this.solid(ringShape());
    this.person = this.solid(personShape());
    this.nothing = this.made(gl.createVertexArray());
    this.puffs = this.each(this.puff, [["ball", 4], ["look", 2]]);
    this.flames = this.each(this.flame, [["foot", 4], ["look", 3]]);
  }

  /** The map: each floor's ground with its picture and how far it is moved, and where on the map the pictures lie */
  setGround(floors: { surface: ISurface; picture: TexImageSource; lift: number }[], place: { left: number; top: number; width: number; height: number }) {
    const { gl } = this;
    this.place = [place.left, place.top, 1 / place.width, 1 / place.height];
    this.floors = floors.map(({ surface, picture, lift }) => {
      const array = this.made(gl.createVertexArray());
      gl.bindVertexArray(array);
      this.filled(surface.positions);
      this.attribute(this.ground, "position", 3, 0, 0);
      this.filled(surface.lights);
      const light = gl.getAttribLocation(this.ground.program, "light");
      gl.enableVertexAttribArray(light);
      gl.vertexAttribPointer(light, 1, gl.UNSIGNED_BYTE, true, 0, 0);
      this.filled(surface.triangles, gl.ELEMENT_ARRAY_BUFFER);
      gl.bindVertexArray(null);
      return { shape: { array, count: surface.triangles.length }, edge: surface.edge, texture: this.texture(picture, true), lift };
    });
  }

  /** The chalk outline of a side's dead */
  setOutline(team: number, picture: HTMLCanvasElement) {
    this.outlines.set(team, this.texture(picture, true));
  }

  /** Draws a moment. `apart`: how far the floors are pulled apart, from 0 to 1; `shown`: how much is seen of what stands on them; `drawMap`: draws the map instead of the ground (the real one) */
  draw(camera: ICamera, moment: IMoment3d, apart: number, shown: number, drawMap?: () => void) {
    const { gl } = this;
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
    gl.clearColor(BACKGROUND, BACKGROUND, BACKGROUND, 1);
    gl.depthMask(true);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.disable(gl.CULL_FACE);
    gl.disable(gl.BLEND);
    if (drawMap) drawMap();
    else this.drawGround(camera, apart);
    gl.enable(gl.BLEND);
    this.drawDecals(camera, moment.decals, shown);
    const elsewhere = moment.men.filter((q) => q.dead === undefined && q.isElsewhere);
    if (elsewhere.length > 0) {
      gl.depthMask(false);
      gl.depthFunc(gl.ALWAYS);
      this.drawHidden(camera, elsewhere, [], ELSEWHERE * shown);
    }
    const living = moment.men.filter((q) => q.dead === undefined && !q.isElsewhere);
    const fallen = moment.men.flatMap(fallenOf);
    this.drawMen(camera, living, fallen, moment.outlines, shown);
    this.drawFlames(camera, moment.flames, moment.seconds);
    if (moment.puffs.length > 0) {
      // Where there is smoke on the canvas is marked, and what it hides is drawn there again
      gl.enable(gl.STENCIL_TEST);
      gl.stencilFunc(gl.ALWAYS, 1, 1);
      gl.stencilOp(gl.KEEP, gl.KEEP, gl.REPLACE);
      this.drawPuffs(camera, moment.puffs);
      gl.stencilFunc(gl.EQUAL, 1, 1);
      gl.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP);
      this.drawVeiled(camera, living, fallen, shown);
      gl.disable(gl.STENCIL_TEST);
    }
    gl.bindVertexArray(null);
  }

  /**
   * Draws what a player sees into the canvas's lower left corner, `width` by `height` pixels of it: the men are people of
   * their own height, and nothing is seen through a wall
   */
  drawEyes(camera: ICamera, moment: IMoment3d, { width, height }: { width: number; height: number }, drawMap: () => void) {
    const { gl } = this;
    gl.viewport(0, 0, width, height);
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(0, 0, width, height);
    gl.clearColor(BACKGROUND, BACKGROUND, BACKGROUND, 1);
    gl.depthMask(true);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    drawMap();
    gl.enable(gl.BLEND);
    this.drawDecals(camera, moment.decals, 1, false);
    gl.depthMask(false);
    gl.depthFunc(gl.LEQUAL);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(-4, -4);
    this.drawOutlines(camera, moment.outlines, 1);
    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.depthMask(true);
    const living = moment.men.filter((q) => q.dead === undefined);
    const fallen = moment.men.flatMap(fallenOf);
    this.drawBodies(camera, this.person, [
      ...fallen.map((q) => bodyOf(q, { opacity: q.left })),
      ...living.map((q) => bodyOf(q, { opacity: 1 })),
    ]);
    this.drawFlames(camera, moment.flames, moment.seconds);
    if (moment.puffs.length > 0) this.drawPuffs(camera, moment.puffs);
    gl.bindVertexArray(null);
    gl.disable(gl.SCISSOR_TEST);
  }

  private drawGround(camera: ICamera, apart: number) {
    const { gl } = this;
    this.use(this.ground, camera);
    gl.uniform4f(this.ground.at.place, ...this.place);
    for (const floor of this.floors) {
      gl.uniform1f(this.ground.at.lift, floor.lift * apart);
      gl.bindVertexArray(floor.shape.array);
      gl.bindTexture(gl.TEXTURE_2D, floor.texture);
      gl.drawElements(gl.TRIANGLES, floor.edge, gl.UNSIGNED_INT, 0);
      gl.bindTexture(gl.TEXTURE_2D, this.sides);
      gl.drawElements(gl.TRIANGLES, floor.shape.count - floor.edge, gl.UNSIGNED_INT, floor.edge * Uint32Array.BYTES_PER_ELEMENT);
    }
  }

  /** Gives the graphics card's memory back */
  dispose() {
    const { gl } = this;
    for (const { program } of [this.ground, this.body, this.outline, this.decal, this.puff, this.flame]) gl.deleteProgram(program);
    for (const { array } of [this.man, this.arrow, this.ring, this.person, this.puffs, this.flames, ...this.floors.map((f) => f.shape)]) gl.deleteVertexArray(array);
    for (const { texture } of this.floors) gl.deleteTexture(texture);
    gl.deleteTexture(this.sides);
    this.outlines.forEach((texture) => gl.deleteTexture(texture));
    this.decals.forEach((kept) => this.letGo(kept));
    this.buffers.forEach((buffer) => gl.deleteBuffer(buffer));
  }

  private drawMen(camera: ICamera, living: IMan[], fallen: IFallen[], outlines: IOutline[], shown: number) {
    const { gl } = this;
    // Behind a wall, a faint shape through it: nobody is ever lost
    gl.depthMask(false);
    gl.depthFunc(gl.GREATER);
    this.drawOutlines(camera, outlines, THROUGH_WALLS * shown);
    this.drawHidden(camera, living, fallen, THROUGH_WALLS * shown);
    // On the ground: the chalk, the red ring opening where a man was killed, and everybody's own
    gl.depthFunc(gl.LEQUAL);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(-4, -4);
    this.drawOutlines(camera, outlines, shown);
    gl.disable(gl.CULL_FACE);
    const opening = fallen.filter((q) => q.dead < RING).map((q) => bodyOf({ ...q, at: q.foot, fallen: 0, size: q.size * (1.2 + q.dead * 3.6), colour: RED }, { opacity: (1 - q.dead / RING) * shown, plain: 1 }));
    this.drawBodies(camera, this.ring, [...opening, ...living.map((q) => bodyOf(q.isChosen ? { ...q, size: q.size * 1.25, colour: WHITE } : q, { opacity: 0.95 * shown, plain: 1 }))]);
    gl.disable(gl.POLYGON_OFFSET_FILL);
    // The men, each in a dark outline: the back of the same shape, a little larger
    gl.depthMask(true);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.FRONT);
    const dark = living.map((q) => bodyOf({ ...q, colour: DARK }, { opacity: shown, plain: 1, grown: EDGE }));
    this.drawBodies(camera, this.man, [...fallen.map((q) => bodyOf({ ...q, colour: DARK }, { opacity: q.left * shown, plain: 1, grown: EDGE })), ...dark]);
    this.drawBodies(camera, this.arrow, dark);
    gl.cullFace(gl.BACK);
    const lit = living.map((q) => bodyOf(q, { opacity: shown }));
    this.drawBodies(camera, this.man, [...fallen.map((q) => bodyOf({ ...q, colour: q.colour.map((c) => c * (1 - 0.3 * q.down)) as Colour }, { opacity: q.left * shown })), ...lit]);
    this.drawBodies(camera, this.arrow, lit);
    gl.disable(gl.CULL_FACE);
  }

  /** The men where something hides them, as one plain shape each: called with the depth test turned round */
  private drawHidden(camera: ICamera, living: IMan[], fallen: IFallen[], opacity: number) {
    this.gl.enable(this.gl.CULL_FACE);
    const faint = living.map((q) => bodyOf(q, { opacity, plain: 1 }));
    this.drawBodies(camera, this.man, [...fallen.map((q) => bodyOf(q, { opacity: opacity * q.left, plain: 1 })), ...faint]);
    this.drawBodies(camera, this.arrow, faint);
  }

  /** The men again over the smokes, half seen: one in a smoke is veiled, not lost, nor is one a wall hides behind it */
  private drawVeiled(camera: ICamera, living: IMan[], fallen: IFallen[], shown: number) {
    const { gl } = this;
    gl.depthMask(false);
    gl.depthFunc(gl.GREATER);
    this.drawHidden(camera, living, fallen, THROUGH_BOTH * shown);
    gl.depthFunc(gl.LEQUAL);
    const veiled = living.map((q) => bodyOf(q, { opacity: THROUGH_SMOKE * shown }));
    this.drawBodies(camera, this.man, [...fallen.map((q) => bodyOf(q, { opacity: THROUGH_SMOKE * q.left * shown })), ...veiled]);
    this.drawBodies(camera, this.arrow, veiled);
    gl.disable(gl.CULL_FACE);
    gl.depthMask(true);
  }

  /** Draws a shape for each of the bodies, all in one call: a call for each man was most of a frame's work on a phone */
  private drawBodies(camera: ICamera, shape: IShape, bodies: number[][]) {
    if (bodies.length === 0) return;
    const { gl } = this;
    // Their colours do not come out multiplied by their opacity
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.use(this.body, camera);
    const data = new Float32Array(bodies.length * BODY_NUMBERS);
    bodies.forEach((body, i) => data.set(body, i * BODY_NUMBERS));
    gl.bindBuffer(gl.ARRAY_BUFFER, this.bodies);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STREAM_DRAW);
    gl.bindVertexArray(shape.array);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, shape.count, bodies.length);
  }

  private drawOutlines(camera: ICamera, outlines: IOutline[], shown: number) {
    const { gl } = this;
    this.pictures(this.outline, camera);
    gl.bindVertexArray(this.nothing);
    gl.disable(gl.CULL_FACE);
    const to = this.outline.at;
    for (const q of outlines) {
      const texture = this.outlines.get(q.team);
      if (!texture || q.ink <= 0) continue;
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.uniform3f(to.middle, q.at[0], q.at[1], q.at[2] + 2);
      gl.uniform2f(to.looks, Math.cos(q.yaw), Math.sin(q.yaw));
      gl.uniform1f(to.size, q.size);
      gl.uniform1f(to.opacity, q.ink * shown);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
  }

  private drawDecals(camera: ICamera, decals: IDecal[], shown: number, isLast = true) {
    const { gl } = this;
    this.pictures(this.decal, camera);
    gl.depthMask(false);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(-2, -2);
    for (const decal of decals) {
      const kept = this.keptDecal(decal);
      gl.uniform1f(this.decal.at.lift, decal.lift);
      gl.uniform1f(this.decal.at.opacity, decal.opacity * shown);
      gl.bindTexture(gl.TEXTURE_2D, kept.texture);
      gl.bindVertexArray(kept.array);
      gl.drawArrays(gl.TRIANGLES, 0, kept.count);
    }
    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.depthMask(true);
    // Those of the fires that are over are let go, once a frame
    if (!isLast) return;
    const used = new Set(decals.map((decal) => decal.key));
    this.decals.forEach((kept, key) => {
      if (used.has(key)) return;
      this.letGo(kept);
      this.decals.delete(key);
    });
  }

  private keptDecal(decal: IDecal): IKeptDecal {
    const { gl } = this;
    const known = this.decals.get(decal.key);
    if (known) {
      if (known.version !== decal.version || known.picture !== decal.picture) this.upload(known.texture, decal.picture);
      known.version = decal.version;
      known.picture = decal.picture;
      return known;
    }
    const array = this.made(gl.createVertexArray());
    gl.bindVertexArray(array);
    const squares = decal.squares();
    const buffer = this.filled(squares);
    this.attribute(this.decal, "position", 3, 20, 0);
    this.attribute(this.decal, "place", 2, 20, 12);
    const kept = { array, buffer, count: squares.length / 5, texture: this.texture(decal.picture, false), picture: decal.picture, version: decal.version };
    this.decals.set(decal.key, kept);
    return kept;
  }

  private letGo({ array, buffer, texture }: IKeptDecal) {
    this.gl.deleteVertexArray(array);
    this.gl.deleteBuffer(buffer);
    this.gl.deleteTexture(texture);
    this.buffers.delete(buffer);
  }

  private drawPuffs(camera: ICamera, puffs: IPuff3d[]) {
    // The farthest first: each is drawn over those behind it
    const [x, y, z] = camera.eye;
    const nearness = puffs.map(({ at }) => at[0] * x + at[1] * y + at[2] * z);
    const order = puffs.map((_, i) => i).sort((a, b) => nearness[a] - nearness[b]);
    const data = new Float32Array(puffs.length * 6);
    order.forEach((i, k) => {
      const { at, radius, light, opacity } = puffs[i];
      data.set(at, k * 6);
      data[k * 6 + 3] = radius;
      data[k * 6 + 4] = light;
      data[k * 6 + 5] = opacity;
    });
    this.pictures(this.puff, camera);
    this.many(this.puffs, data, puffs.length);
  }

  private drawFlames(camera: ICamera, flames: IFlame[], seconds: number) {
    if (flames.length === 0) return;
    const data = new Float32Array(flames.length * 7);
    flames.forEach(({ at, width, height, phase, opacity }, i) => {
      data.set(at, i * 7);
      data[i * 7 + 3] = width;
      data[i * 7 + 4] = height;
      data[i * 7 + 5] = phase;
      data[i * 7 + 6] = opacity;
    });
    this.pictures(this.flame, camera);
    // The graphics card counts with few digits: the time within a quarter of an hour
    this.gl.uniform1f(this.flame.at.seconds, seconds % 900);
    this.many(this.flames, data, flames.length);
  }

  /** Squares turned to the eye, one for each entry of the data; they hide nothing behind them */
  private many(into: IEach, data: Float32Array, count: number) {
    const { gl } = this;
    gl.depthMask(false);
    gl.bindBuffer(gl.ARRAY_BUFFER, into.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STREAM_DRAW);
    gl.bindVertexArray(into.array);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
    gl.depthMask(true);
  }

  /** A program whose colours come out multiplied by their opacity */
  private pictures(program: IProgram, camera: ICamera) {
    this.gl.blendFunc(this.gl.ONE, this.gl.ONE_MINUS_SRC_ALPHA);
    this.use(program, camera);
  }

  private use({ program, at }: IProgram, camera: ICamera) {
    const { gl } = this;
    gl.useProgram(program);
    gl.uniformMatrix4fv(at.m, false, camera.matrix);
    if (at.right) gl.uniform3f(at.right, ...camera.right);
    if (at.up) gl.uniform3f(at.up, ...camera.up);
  }

  private program({ vertex, fragment, uniforms }: typeof BODY): IProgram {
    const { gl } = this;
    const program = this.made(gl.createProgram());
    const shaders = [this.shader(gl.VERTEX_SHADER, vertex), this.shader(gl.FRAGMENT_SHADER, fragment)];
    shaders.forEach((shader) => gl.attachShader(program, shader));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(`3D view: ${gl.getProgramInfoLog(program)}`);
    shaders.forEach((shader) => gl.deleteShader(shader));
    return { program, at: Object.fromEntries(uniforms.map((name) => [name, gl.getUniformLocation(program, name)])) };
  }

  private shader(type: number, source: string): WebGLShader {
    const { gl } = this;
    const shader = this.made(gl.createShader(type));
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(`3D view: ${gl.getShaderInfoLog(shader)}`);
    return shader;
  }

  /** A body's shape: each corner's place, and where it faces */
  private solid(corners: Float32Array): IShape {
    const { gl } = this;
    const array = this.made(gl.createVertexArray());
    gl.bindVertexArray(array);
    this.filled(corners);
    this.attribute(this.body, "position", 3, 24, 0);
    this.attribute(this.body, "faces", 3, 24, 12);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.bodies);
    this.attributesOfEach(this.body, BODY_ATTRIBUTES);
    gl.bindVertexArray(null);
    return { array, count: corners.length / 6 };
  }

  /** A buffer that holds one entry for each square, not for each corner */
  private each(program: IProgram, attributes: [string, number][]): IEach {
    const { gl } = this;
    const array = this.made(gl.createVertexArray());
    gl.bindVertexArray(array);
    const buffer = this.filled(new Float32Array(0));
    this.attributesOfEach(program, attributes);
    gl.bindVertexArray(null);
    return { array, buffer };
  }

  /** Attributes with one value for each thing drawn, side by side in the buffer bound now */
  private attributesOfEach(program: IProgram, attributes: [string, number][]) {
    const stride = attributes.reduce((sum, [, size]) => sum + size * 4, 0);
    let from = 0;
    for (const [name, size] of attributes) {
      this.attribute(program, name, size, stride, from);
      this.gl.vertexAttribDivisor(this.gl.getAttribLocation(program.program, name), 1);
      from += size * 4;
    }
  }

  private attribute({ program }: IProgram, name: string, size: number, stride: number, from: number) {
    const { gl } = this;
    const at = gl.getAttribLocation(program, name);
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, size, gl.FLOAT, false, stride, from);
  }

  private filled(data: ArrayBufferView, kind = this.gl.ARRAY_BUFFER): WebGLBuffer {
    const { gl } = this;
    const buffer = this.made(gl.createBuffer());
    this.buffers.add(buffer);
    gl.bindBuffer(kind, buffer);
    gl.bufferData(kind, data, gl.STATIC_DRAW);
    return buffer;
  }

  /** `isGround`: seen from afar and at a low angle too, so with smaller copies of itself */
  private texture(picture: TexImageSource, isGround: boolean): WebGLTexture {
    const { gl } = this;
    const texture = this.made(gl.createTexture());
    this.upload(texture, picture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, isGround ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    if (isGround) {
      gl.generateMipmap(gl.TEXTURE_2D);
      const sharper = gl.getExtension("EXT_texture_filter_anisotropic");
      if (sharper) gl.texParameterf(gl.TEXTURE_2D, sharper.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    }
    return texture;
  }

  private upload(texture: WebGLTexture, picture: TexImageSource) {
    const { gl } = this;
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    // The real map's pictures are taken as numbers
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.BROWSER_DEFAULT_WEBGL);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, picture);
  }

  private made<T>(thing: T | null): T {
    if (thing === null) throw new Error("3D view: WebGL gave nothing");
    return thing;
  }
}
