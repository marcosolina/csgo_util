/**
 * What the graphics card runs for each kind of thing in the 3D view (GLSL ES 3.00): where its corners go, and the
 * colour of each of its pixels. `m` is the camera's matrix in all of them. Colours come out multiplied by their
 * opacity, but the bodies'.
 */
interface IShaders {
  vertex: string;
  fragment: string;
  uniforms: string[];
}

const HEAD = "#version 300 es\n";
// A phone's graphics card has half the digits for `mediump`, too few for the game's seconds and for a place on a large picture
const FRAGMENT_HEAD = `${HEAD}precision highp float;\n`;

/** The ground with the map's picture laid on it from above, a little lighter than the picture; `place` is the picture's left and top, and one over its sides */
export const GROUND: IShaders = {
  uniforms: ["m", "lift", "place"],
  vertex: `${HEAD}
    in vec3 position; in float light;
    uniform mat4 m; uniform float lift; uniform vec4 place;
    out vec2 at; out float shade;
    void main() {
      at = vec2((position.x - place.x) * place.z, (place.y - position.y) * place.w);
      shade = light;
      gl_Position = m * vec4(position.xy, position.z + lift, 1.0);
    }`,
  fragment: `${FRAGMENT_HEAD}
    in vec2 at; in float shade;
    uniform sampler2D picture;
    out vec4 colour;
    void main() {
      vec4 c = texture(picture, at);
      colour = vec4(((c.rgb + 0.07 * (1.0 - c.a)) * 1.12 + 0.02) * shade, 1.0);
    }`,
};

/**
 * Bodies standing on the ground, all of one shape at once. For each: where its foot is and its height; the direction it
 * looks in, how much it is grown along its own directions (for its outline) and its angle as it falls backwards; its
 * colour and opacity; and 1 to be of one plain colour, 0 to be lit
 */
export const BODY: IShaders = {
  uniforms: ["m"],
  vertex: `${HEAD}
    in vec3 position; in vec3 faces;
    in vec4 stands; in vec4 turns; in vec4 tint; in float plain;
    uniform mat4 m;
    out vec3 facing; out vec4 its; flat out float isPlain;
    vec3 turned(vec3 v) {
      float c = cos(turns.w), s = sin(turns.w);
      v = vec3(v.x * c - v.z * s, v.y, v.x * s + v.z * c);
      return vec3(v.x * turns.x - v.y * turns.y, v.x * turns.y + v.y * turns.x, v.z);
    }
    void main() {
      facing = turned(faces);
      its = tint;
      isPlain = plain;
      gl_Position = m * vec4(stands.xyz + stands.w * turned(position + faces * turns.z), 1.0);
    }`,
  fragment: `${FRAGMENT_HEAD}
    in vec3 facing; in vec4 its; flat in float isPlain;
    out vec4 colour;
    void main() {
      float light = 0.5 + 0.62 * max(dot(normalize(facing), normalize(vec3(0.35, -0.45, 0.8))), 0.0);
      colour = vec4(its.rgb * mix(light, 1.0, isPlain), its.a);
    }`,
};

const PICTURE_FRAGMENT = `${FRAGMENT_HEAD}
    in vec2 at;
    uniform sampler2D picture; uniform float opacity;
    out vec4 colour;
    void main() {
      vec4 c = texture(picture, at);
      if (c.a < 0.01) discard;
      colour = c * opacity;
    }`;

/** A square picture lying on the ground, its bottom where a body looked: a chalk outline */
export const OUTLINE: IShaders = {
  uniforms: ["m", "middle", "looks", "size", "opacity"],
  vertex: `${HEAD}
    uniform mat4 m; uniform vec3 middle; uniform vec2 looks; uniform float size;
    out vec2 at;
    void main() {
      vec2 corner = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1));
      at = corner.yx;
      vec2 v = (corner - 0.5) * size;
      gl_Position = m * vec4(middle.xy + vec2(v.x * looks.x - v.y * looks.y, v.x * looks.y + v.y * looks.x), middle.z, 1.0);
    }`,
  fragment: PICTURE_FRAGMENT,
};

/** A picture laid over squares of the ground: a fire, its scorch mark */
export const DECAL: IShaders = {
  uniforms: ["m", "lift", "opacity"],
  vertex: `${HEAD}
    in vec3 position; in vec2 place;
    uniform mat4 m; uniform float lift;
    out vec2 at;
    void main() {
      at = place;
      gl_Position = m * vec4(position.xy, position.z + lift, 1.0);
    }`,
  fragment: PICTURE_FRAGMENT,
};

/** A ball of smoke turned to the eye, lit from its top left as the flat view's puffs. For each: its middle and radius, how light and how opaque it is */
export const PUFF: IShaders = {
  uniforms: ["m", "right", "up"],
  vertex: `${HEAD}
    in vec4 ball; in vec2 look;
    uniform mat4 m; uniform vec3 right; uniform vec3 up;
    out vec2 at; out vec2 its;
    void main() {
      at = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1)) * 2.0 - 1.0;
      its = look;
      gl_Position = m * vec4(ball.xyz + (right * at.x + up * at.y) * ball.w, 1.0);
    }`,
  fragment: `${FRAGMENT_HEAD}
    in vec2 at; in vec2 its;
    out vec4 colour;
    void main() {
      float opacity = (1.0 - smoothstep(0.74, 1.0, length(at))) * its.y;
      if (opacity < 0.01) discard;
      float dim = clamp(length(at - vec2(-0.32, 0.42)) / 1.35, 0.0, 1.0);
      colour = vec4(mix(vec3(1.0), vec3(0.66, 0.68, 0.72), dim * (0.45 + 0.55 * dim)) * its.x * opacity, opacity);
    }`,
};

/** A flame standing on the ground, turned to the eye, licking with the replay's time. For each: its foot and width; its height, its own phase and how opaque it is */
export const FLAME: IShaders = {
  uniforms: ["m", "right", "up", "seconds"],
  vertex: `${HEAD}
    in vec4 foot; in vec3 look;
    uniform mat4 m; uniform vec3 right; uniform vec3 up;
    out vec2 at; out vec2 its;
    void main() {
      at = vec2(float(gl_VertexID & 1) * 2.0 - 1.0, float(gl_VertexID >> 1));
      its = look.yz;
      vec3 upright = normalize(vec3(0.0, 0.0, 1.0) + up * 0.6);
      gl_Position = m * vec4(foot.xyz + right * (at.x * foot.w * 0.5) + upright * (at.y * look.x), 1.0);
    }`,
  fragment: `${FRAGMENT_HEAD}
    in vec2 at; in vec2 its;
    uniform float seconds;
    out vec4 colour;
    void main() {
      float y = at.y, phase = its.x * 6.283;
      float x = at.x + (sin(y * 4.0 - seconds * 9.0 + phase) * 0.22 + sin(y * 9.0 - seconds * 15.0 + phase * 3.0) * 0.1) * y;
      float tall = 0.82 + 0.18 * sin(seconds * 11.0 + phase * 5.0);
      float wide = pow(max(0.0, 1.0 - y / tall), 0.75) * (0.35 + 0.65 * smoothstep(0.0, 0.22, y));
      float inside = wide > 0.0 ? 1.0 - abs(x) / wide : 0.0;
      if (inside <= 0.0) discard;
      float opacity = smoothstep(0.0, 0.55, inside) * smoothstep(0.0, 0.18, y) * its.y;
      vec3 c = mix(vec3(0.86, 0.2, 0.03), vec3(1.0, 0.62, 0.14), smoothstep(0.1, 0.6, inside));
      c = mix(c, vec3(1.0, 0.93, 0.62), smoothstep(0.55, 1.0, inside) * (1.0 - y));
      // Half added to what is behind it: flames over each other grow brighter
      colour = vec4(c * opacity * 0.85, opacity * 0.45);
    }`,
};
