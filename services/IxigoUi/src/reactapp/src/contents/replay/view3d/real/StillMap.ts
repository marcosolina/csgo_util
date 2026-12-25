/** While nothing else of the picture changes the water's waves go on so often, in milliseconds: from above they are faint */
const WAVES_MS = 66;

/** A triangle over the whole canvas */
const VERTEX = `#version 300 es
  void main() { gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4.0 - 1.0, 0.0, 1.0); }`;
const FRAGMENT = `#version 300 es
  precision highp float;
  uniform highp sampler2D colours, depths;
  out vec4 colour;
  void main() {
    ivec2 at = ivec2(gl_FragCoord.xy);
    colour = vec4(texelFetch(colours, at, 0).rgb, 1.0);
    gl_FragDepth = texelFetch(depths, at, 0).r;
  }`;

/** A program that draws one triangle over the whole canvas, its colours by `fragment` */
export const wholeCanvas = (gl: WebGL2RenderingContext, fragment: string): WebGLProgram => {
  const program = gl.createProgram();
  if (!program) throw new Error("Real map: the graphics card gave no program");
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const shader = gl.createShader(type);
    if (!shader) throw new Error("Real map: the graphics card gave no shader");
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(`Real map: ${gl.getProgramInfoLog(program)}`);
  return program;
};

/** What a picture of the map is of: the same key, the same picture */
export interface IStill {
  key: string;
  /** The time the water's waves are at; null without water */
  waves: number | null;
}

/**
 * The map's walls seen from above are millions of triangles, and stand still while the players move: they are drawn once,
 * with how far away they are, and laid on the canvas at each frame, until the view of them changes.
 */
export class StillMap {
  /** The last picture asked for was drawn at once, as while the hand turns the map */
  isMoving = false;
  private key = "";
  private kept = "";
  private keptWaves: number | null = null;
  private keptAt = 0;
  private program: WebGLProgram | null = null;
  private many: WebGLFramebuffer | null = null;
  private one: WebGLFramebuffer | null = null;
  private readonly buffers: WebGLRenderbuffer[] = [];
  private readonly textures: WebGLTexture[] = [];
  private size = [0, 0];

  constructor(private readonly gl: WebGL2RenderingContext) {}

  /** Puts the map on the cleared canvas; `render` draws it where it is told. A view seen for the first time can be another one at the next frame: it is kept from the second on */
  draw({ key, waves }: IStill, render: () => void) {
    const { gl } = this;
    // In the canvas's own pixels: on a screen of another scale it has others, though the page has not
    key = `${key}|${gl.drawingBufferWidth}|${gl.drawingBufferHeight}`;
    this.isMoving = key !== this.key;
    this.key = key;
    if (this.isMoving) {
      render();
      return;
    }
    const isOld = waves !== this.keptWaves && performance.now() - this.keptAt >= WAVES_MS;
    if (this.kept !== key || isOld) {
      this.keep(render);
      this.kept = key;
      this.keptWaves = waves;
      this.keptAt = performance.now();
    }
    this.show();
  }

  dispose() {
    this.letGo();
    this.gl.deleteProgram(this.program);
    this.program = null;
  }

  private keep(render: () => void) {
    const { gl } = this;
    const [width, height] = [gl.drawingBufferWidth, gl.drawingBufferHeight];
    if (this.size[0] !== width || this.size[1] !== height) this.make(width, height);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.many);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    render();
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.many);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.one);
    gl.blitFramebuffer(0, 0, width, height, 0, 0, width, height, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST);
    gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  private show() {
    const { gl } = this;
    this.program ??= this.made();
    gl.useProgram(this.program);
    gl.bindVertexArray(null);
    this.textures.forEach((texture, unit) => {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, texture);
    });
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.ALWAYS);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.depthFunc(gl.LEQUAL);
    // They are drawn into again: never while they are read from
    for (const unit of [1, 0]) {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, null);
    }
  }

  /** What is drawn into, its edges as smooth as the canvas's own, and what that becomes */
  private make(width: number, height: number) {
    const { gl } = this;
    this.letGo();
    const samples = gl.getParameter(gl.SAMPLES) as number;
    this.many = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.many);
    for (const [format, place] of [[gl.RGBA8, gl.COLOR_ATTACHMENT0], [gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]]) {
      const buffer = gl.createRenderbuffer();
      if (!buffer) throw new Error("Real map: the graphics card gave nothing");
      this.buffers.push(buffer);
      gl.bindRenderbuffer(gl.RENDERBUFFER, buffer);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, format, width, height);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, place, gl.RENDERBUFFER, buffer);
    }
    gl.bindRenderbuffer(gl.RENDERBUFFER, null);
    this.one = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.one);
    gl.activeTexture(gl.TEXTURE0);
    for (const [format, place] of [[gl.RGBA8, gl.COLOR_ATTACHMENT0], [gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]]) {
      const texture = gl.createTexture();
      if (!texture) throw new Error("Real map: the graphics card gave nothing");
      this.textures.push(texture);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texStorage2D(gl.TEXTURE_2D, 1, format, width, height);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, place, gl.TEXTURE_2D, texture, 0);
    }
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.size = [width, height];
  }

  private letGo() {
    const { gl } = this;
    this.buffers.splice(0).forEach((buffer) => gl.deleteRenderbuffer(buffer));
    this.textures.splice(0).forEach((texture) => gl.deleteTexture(texture));
    [this.many, this.one].forEach((frame) => gl.deleteFramebuffer(frame));
    this.many = this.one = null;
    this.size = [0, 0];
    this.kept = "";
  }

  private made(): WebGLProgram {
    const { gl } = this;
    const program = wholeCanvas(gl, FRAGMENT);
    gl.useProgram(program);
    ["colours", "depths"].forEach((name, unit) => gl.uniform1i(gl.getUniformLocation(program, name), unit));
    return program;
  }
}
