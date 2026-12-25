import { SHADOW_FRAGMENT, SHADOW_VERTEX, SKY_FRAGMENT, SKY_VERTEX, WALLS_FRAGMENT, WALLS_VERTEX } from "./shaders";

/** How often to ask whether the programs are ready, in milliseconds */
const ASK_AGAIN_MS = 30;

/**
 * What the graphics card runs to draw a real map. Getting them ready takes it a second or more the first time: begun while
 * the map's files still come, and not asked for before it is done, which would make the page wait.
 */
export class RealPrograms {
  readonly walls: WebGLProgram;
  readonly depth: WebGLProgram;
  readonly sky: WebGLProgram;

  constructor(private readonly gl: WebGL2RenderingContext) {
    this.walls = this.begun(WALLS_VERTEX, WALLS_FRAGMENT);
    this.depth = this.begun(SHADOW_VERTEX, SHADOW_FRAGMENT);
    this.sky = this.begun(SKY_VERTEX, SKY_FRAGMENT);
  }

  /** Waits for them, for as long as somebody does; throws when the graphics card cannot run one */
  async ready(isWanted: () => boolean): Promise<void> {
    const { gl } = this;
    const beside = gl.getExtension("KHR_parallel_shader_compile") as { COMPLETION_STATUS_KHR: number } | null;
    while (beside && isWanted() && this.all.some((program) => gl.getProgramParameter(program, beside.COMPLETION_STATUS_KHR) === false)) {
      await new Promise((done) => window.setTimeout(done, ASK_AGAIN_MS));
    }
    if (isWanted()) this.check();
  }

  dispose() {
    this.all.forEach((program) => this.gl.deleteProgram(program));
  }

  private get all(): WebGLProgram[] {
    return [this.walls, this.depth, this.sky];
  }

  private check() {
    const { gl } = this;
    for (const program of this.all) {
      if (gl.getProgramParameter(program, gl.LINK_STATUS)) continue;
      const logs = (gl.getAttachedShaders(program) ?? []).map((shader) => gl.getShaderInfoLog(shader)).join("\n");
      throw new Error(`Real map: ${gl.getProgramInfoLog(program)}\n${logs}`);
    }
  }

  private begun(vertex: string, fragment: string): WebGLProgram {
    const { gl } = this;
    const program = gl.createProgram();
    if (!program) throw new Error("Real map: the graphics card gave no program");
    [[gl.VERTEX_SHADER, vertex] as const, [gl.FRAGMENT_SHADER, fragment] as const].forEach(([type, source]) => {
      const shader = gl.createShader(type);
      if (!shader) throw new Error("Real map: the graphics card gave no shader");
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    });
    gl.linkProgram(program);
    return program;
  }
}
