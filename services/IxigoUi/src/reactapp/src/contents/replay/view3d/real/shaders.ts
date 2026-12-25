/** What the graphics card runs for the map's real walls (GLSL ES 3.00). The arithmetic of the materials follows the game's own, as ValveResourceFormat (MIT) reads it. */

import { EDGE } from "./cutFloors";

const HEAD = "#version 300 es\n";

export const WALLS_UNIFORMS = [
  "m", "sunMatrix", "least", "step", "lift",
  "coloursA", "coloursB", "coloursC", "reliefA", "reliefB", "reliefC", "matterA", "matterB", "matterC",
  "sharedOver", "lightAt", "lightFrom", "sunAt", "sunDepth", "ground", "around", "hasPicture", "skyExposure",
  "eye", "sunWay", "sunColour", "sky", "lightLow", "lightRange", "hasLight", "hasSun", "seconds", "exposure",
  "above", "mode", "me", "mainFloor", "open", "floors", "cut", "box", "area", "lows", "highs",
];

/** One material's constants, in fours of numbers (std140): the order materialBlock.ts fills them in */
const MATERIAL = `
  layout(std140) uniform Material {
    vec4 uvA[3];      // u' = a u + b v + c
    vec4 uvB[3];
    vec4 high[3];     // the height that is none, how much it counts, the seam's softness, 1 when there is a height, metal or glow
    vec4 edge[3];     // the seam's border: spread, softness, offset, how (0 to 3; -1 none)
    vec4 edgeTint[3]; // and whether only where the tint is taken
    vec4 edgeOn[3];   // how much of it below and above; the vertices' paint (0 where the tint is taken, 1, 2 not); 1 takes the object's tint
    vec4 sharedA;     // the shared picture's place, and how much it lightens
    vec4 sharedB;     // and darkens
    vec4 sharedOn;    // which layer, masked by which, 1 when there is one; 1 a layer laid on the world itself
    vec4 surface;     // how much of the object's tint, the opacity of a hole's edge, the opacity, metal
    vec4 glow;        // light of its own; 1 for leaves
    vec4 how;         // kind, layers, how they mix (0 heights, 1 a picture, 2 paint), tint (0 factor, 1 keeps the brightness)
    vec4 over;        // overlays: 0 by alpha, 1 twice, 2 a hard edge, 3 whole
  };`;

export const WALLS_VERTEX = `${HEAD}
  layout(location = 0) in vec4 place;
  layout(location = 1) in vec4 normal;
  layout(location = 2) in vec2 uv;
  layout(location = 3) in vec2 lit;
  layout(location = 4) in vec4 object;
  layout(location = 5) in vec4 tint;
  layout(location = 6) in vec2 uvShared;
  layout(location = 7) in vec4 paint;
  layout(location = 8) in vec4 blend;
  uniform mat4 m, sunMatrix; uniform vec3 least; uniform float step; uniform float lift;
  out vec3 world; out vec3 facing; out vec2 at; out vec2 atShared; out vec2 onLight; out vec3 its; out vec4 mixed; out vec4 painted; out vec3 inSun; out float cutAt;
  flat out float isLit; flat out vec3 tinted;
  void main() {
    world = least + place.xyz * step;
    cutAt = least.z + place.w * step;
    facing = normal.xyz;
    at = uv; atShared = uvShared;
    onLight = lit * (65535.0 / 65534.0);
    isLit = lit.x > 0.99999 ? 0.0 : 1.0;
    its = object.rgb; tinted = pow(tint.rgb, vec3(2.2)); mixed = blend;
    painted = vec4(paint.rgb * paint.rgb * 2.0, paint.a);
    vec4 s = sunMatrix * vec4(world, 1.0);
    inSun = s.xyz * 0.5 + 0.5;
    gl_Position = m * vec4(world.xy, world.z + lift, 1.0);
  }`;

/** Light as it is seen: the game's own curve, then as a screen shows it */
const SHOWN = `
  vec3 shown(vec3 light) {
    vec3 x = light * exposure * 0.6;
    x = x * (15.8 * x + 2.12) / (x * (1.2 * x + 5.92) + 1.9);
    x = clamp(x, 0.0, 1.0);
    return mix(x * 12.92, 1.055 * pow(x, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, x));
  }
  vec3 lightOf(vec3 v) { return exp2(v * lightRange + lightLow) - exp2(lightLow); }
  /** The sky's light where one looks */
  vec3 skyAt(vec3 w) {
    // The seam behind has no smaller picture to jump to
    if (hasPicture > 0.5) return lightOf(textureLod(around, vec2(0.5 - atan(w.y, w.x) / 6.2831853, acos(clamp(w.z, -1.0, 1.0)) / 3.14159265), 0.0).rgb);
    return mix(sky * 0.9 + 0.35, sky * 0.7, sqrt(max(0.0, w.z)));
  }`;

export const WALLS_FRAGMENT = `${HEAD}
  precision highp float; precision highp int; precision highp sampler2DShadow;
  in vec3 world; in vec3 facing; in vec2 at; in vec2 atShared; in vec2 onLight; in vec3 its; in vec4 mixed; in vec4 painted; in vec3 inSun; in float cutAt;
  flat in float isLit; flat in vec3 tinted;
  uniform sampler2D coloursA, coloursB, coloursC, reliefA, reliefB, reliefC, matterA, matterB, matterC, sharedOver, lightAt, lightFrom, sunAt, around;
  uniform sampler2DShadow sunDepth;
  uniform highp sampler2D ground;
  uniform vec3 eye, sunWay, sunColour, sky;
  uniform float lightLow, lightRange, hasLight, hasSun, seconds, exposure, hasPicture, skyExposure;
  ${MATERIAL}
  // From above: mode 0 draws the floor "me" of those pulled apart, 1 the whole map open at the floor "open"
  uniform int above, mode, me, mainFloor, open, floors;
  uniform float cut; uniform vec4 box, area, lows, highs;
  out vec4 colour;
  ${SHOWN}

  const vec3 GREY = vec3(0.2125, 0.7154, 0.0721);
  float sat(float v) { return clamp(v, 0.0, 1.0); }
  float awayOf(ivec2 q, int i) {
    float v = texelFetch(ground, clamp(q, ivec2(0), textureSize(ground, 0) - 1), 0)[i];
    return v < -1e5 ? 1.0 : fract(v);
  }
  /** The height a floor is cut by; less than -1e5 where it has ended, by the distance in the heights' fractions (cutFloors.ts) */
  float groundOf(int i, vec2 p) {
    ivec2 size = textureSize(ground, 0);
    vec2 q = (p - area.xy) / area.zw * vec2(size) - 0.5;
    float here = texelFetch(ground, clamp(ivec2(floor(q + 0.5)), ivec2(0), size - 1), 0)[i];
    if (here < -1e5) return here;
    if (fract(here) > ${(EDGE * 0.5).toFixed(3)}) {
      ivec2 a = ivec2(floor(q));
      vec2 s = q - vec2(a);
      float away = mix(mix(awayOf(a, i), awayOf(a + ivec2(1, 0), i), s.x), mix(awayOf(a + ivec2(0, 1), i), awayOf(a + ivec2(1, 1), i), s.x), s.y);
      if (away > ${EDGE.toFixed(3)}) return -1e6;
    }
    return floor(here);
  }

  /** Whether the cut from above takes this away. Of the floors: "lows" to "highs" are the heights each takes within "box" */
  bool isCut() {
    // A small object goes with its foot; what it stands on can be a little over the floor
    float z = cutAt < world.z - 0.5 ? min(world.z, cutAt + 1.0) : world.z;
    bool within = floors > 1 && world.x >= box.x - 40.0 && world.x <= box.z + 40.0 && world.y >= box.y - 40.0 && world.y <= box.w + 40.0;
    float g = -1e6;
    if (mode == 0) {
      if (me != mainFloor && !within) return true;
      if (within && (z < lows[me] || z > highs[me])) return true;
      g = groundOf(me, world.xy);
      return g < -1e5 || z > g + cut || (me != mainFloor && z < g - 80.0);
    }
    if (within) {
      for (int i = open; i >= 0; i--) { g = groundOf(i, world.xy); if (g > -1e5) break; }
      if (open < floors - 1 && z > highs[open]) return true;
      if (g < -1e5) g = groundOf(mainFloor, world.xy);
    } else g = groundOf(mainFloor, world.xy);
    return g < -1e5 || z > g + cut;
  }

  struct Layer { vec3 colour; float alpha; float taken; vec2 bent; float rough; float shade; float height; float metal; float glow; };

  /** Tints a colour and keeps how light it is, as far as the tint allows */
  vec3 tintedBy(vec3 c, vec3 tint, float amount) {
    vec3 way = normalize(max(tint, vec3(0.001)));
    float grey = dot(c, GREY);
    float most = 3.0 * grey * max(tint.r, max(tint.g, tint.b));
    return clamp(mix(c, way * min(grey / dot(way, GREY), most), amount), 0.0, 1.0);
  }

  /** Where a layer that is laid on the world itself has its picture: seen along the axis the surface faces most */
  vec2 onWorld(vec2 often) {
    vec3 n = abs(facing), p = world * vec3(-1.0, 1.0, -1.0) / 64.0;
    vec2 q = n.x >= n.y && n.x >= n.z ? p.yz : n.y > n.z ? p.xz : p.xy;
    return q * often;
  }

  Layer layer(sampler2D colours, sampler2D relief, sampler2D matter, int i) {
    vec2 uv = uvA[i].w > 0.5 ? onWorld(uvA[i].xy) : vec2(dot(uvA[i].xyz, vec3(at, 1.0)), dot(uvB[i].xyz, vec3(at, 1.0)));
    vec4 c = texture(colours, uv), r = texture(relief, uv), m = high[i].w > 0.5 ? texture(matter, uv) : vec4(0.5, surface.w, 1.0, 1.0);
    Layer l;
    l.colour = c.rgb; l.alpha = c.a;
    l.taken = how.x < 0.5 ? c.a : 1.0;
    l.bent = r.xy * 2.0 - 1.0; l.rough = r.z; l.shade = r.w;
    l.height = m.x; l.metal = max(m.y, high[i].w > 0.5 ? 0.0 : surface.w); l.glow = m.z;
    if (edgeOn[i].w > 0.5) {
      if (how.w > 0.5) l.colour = tintedBy(l.colour, tinted, surface.x * (1.0 - min(tinted.r, min(tinted.g, tinted.b))) * l.taken);
      else l.colour *= mix(vec3(1.0), tinted, surface.x * l.taken);
    }
    return l;
  }

  /** Two layers' heights against each other: which is above the other where, by how much the upper one is painted there */
  struct Seam { float below, belowScale, belowOffset, belowZero, belowHeight, above, aboveScale, aboveOffset, weight, soft; };

  float raised(float bz, float bs, float az, float as_, float soft, float share) { return mix(-bz * bs - (1.0 - az) * as_ - soft, (1.0 - bz) * bs + az * as_, share); }

  Seam seam(float h1, float h2, float share, float paintSoft) {
    Seam s;
    s.soft = clamp(paintSoft + high[1].z, 1e-4, 1.0);
    s.belowZero = high[0].x; s.below = h1 - s.belowZero; s.belowScale = high[0].y + s.soft; s.belowOffset = 0.0; s.belowHeight = s.below * s.belowScale;
    s.above = h2 - high[1].x; s.aboveScale = high[1].y - s.soft; if (s.aboveScale == 0.0) s.aboveScale = 1e-4;
    s.aboveOffset = raised(s.belowZero, s.belowScale, high[1].x, high[1].y + s.soft, s.soft, share);
    float up = s.above * s.aboveScale + s.aboveOffset, most = max(s.belowHeight, up);
    vec2 w = max(vec2(s.belowHeight, up) - most + s.soft, 0.0);
    s.weight = sat(w.y / (w.x + 1e-4 + w.y));
    return s;
  }

  Seam seamAbove(Seam l, float h3, float share, float paintSoft) {
    Seam s;
    s.soft = clamp(paintSoft + high[2].z, 1e-4, 1.0);
    float second = l.above * l.aboveScale;
    s.belowHeight = l.weight > 0.05 ? mix(l.belowHeight, second, l.weight) : l.belowHeight;
    s.above = h3 - high[2].x; s.aboveScale = high[2].y - s.soft; if (s.aboveScale == 0.0) s.aboveScale = 1e-4;
    s.aboveOffset = raised(l.belowZero, l.belowScale, high[2].x, high[2].y + s.soft, s.soft, share);
    float up = s.above * s.aboveScale + s.aboveOffset;
    vec3 w = max(vec3(l.belowHeight, second + l.aboveOffset, up) - max(s.belowHeight, up) + s.soft, 0.0);
    s.weight = sat(w.z / (w.x + 1e-4 + w.y + w.z));
    s.below = mix(l.below, l.above, l.weight); s.belowScale = mix(l.belowScale, l.aboveScale, l.weight);
    s.belowOffset = l.weight > 0.05 ? l.aboveOffset * l.weight : 0.0; s.belowZero = l.belowZero;
    return s;
  }

  /** The border along a seam, on both its sides */
  void border(inout vec3 lower, inout vec3 upper, Seam s, int i, float share, float taken) {
    if (edge[i].w < -0.5 || share <= 0.0 || share >= 1.0) return;
    float middle = sat(share * 10.0) * sat((1.0 - share) * 10.0), soft = edge[i].y;
    float below = s.below * (s.belowScale + soft) + s.belowOffset, up = s.above * (s.aboveScale - soft) + s.aboveOffset - soft;
    float upGrown = up + (edge[i].x + edge[i].z) * middle, belowGrown = below + (edge[i].x - edge[i].z) * middle, shift = s.soft + soft;
    vec2 a = max(vec2(below, upGrown) - max(below, upGrown) + shift, 0.0), b = max(vec2(belowGrown, up) - max(belowGrown, up) + shift, 0.0);
    float amount = a.y / (a.x + 0.001 + a.y) * ((b.x + 0.001) / (b.x + 0.001 + b.y));
    vec2 on = clamp(edgeOn[i].xy, 0.0, 1.0) * amount;
    float mask = edgeTint[i].w > 0.5 ? taken : 1.0;
    vec3 tint = edgeTint[i].rgb;
    if (edge[i].w > 2.5) { lower = mix(lower, tintedBy(lower, tint, mask), on.x); upper = mix(upper, tintedBy(upper, tint, mask), on.y); }
    else if (edge[i].w > 0.5 && edge[i].w < 1.5) { lower = mix(lower, tint, on.x * mask); upper = mix(upper, tint, on.y * mask); }
    else { if (edge[i].w > 1.5) tint *= 2.0; lower *= mix(vec3(1.0), tint, on.x * mask); upper *= mix(vec3(1.0), tint, on.y * mask); }
  }

  Layer over_(Layer a, Layer b, float w) {
    a.colour = mix(a.colour, b.colour, w); a.alpha = mix(a.alpha, b.alpha, w); a.bent = mix(a.bent, b.bent, w); a.rough = mix(a.rough, b.rough, w);
    a.shade = mix(a.shade, b.shade, w); a.metal = mix(a.metal, b.metal, w); a.glow = mix(a.glow, b.glow, w);
    return a;
  }

  float paintOn(int i, float taken) { return edgeOn[i].z < 0.5 ? taken : edgeOn[i].z < 1.5 ? 1.0 : 0.0; }
  float sharedOf(int i, float taken) {
    float n = float(i + 1);
    return (sharedOn.x < 0.5 || abs(sharedOn.x - n) < 0.5 ? 1.0 : 0.0) * (sharedOn.y < 0.5 || abs(sharedOn.y - n) < 0.5 ? taken : 1.0);
  }

  float wave(vec2 p) { return sin(p.x) * 0.5 + sin(p.x * 0.6 + p.y * 1.1 + 1.3) * 0.35 + sin(p.y * 1.7 - p.x * 0.4 + 4.0) * 0.25; }

  void main() {
    if (above == 1 && isCut()) discard;
    int kind = int(how.x + 0.5), layers = int(how.y + 0.5);
    vec3 n = normalize(facing);
    bool isBack = !gl_FrontFacing;
    if (isBack && above == 1 && kind == 0) { colour = vec4(0.115, 0.115, 0.13, 1.0); return; }
    if (isBack) n = -n;
    vec3 towards = normalize(eye - world);

    Layer l = layer(coloursA, reliefA, matterA, 0);
    if (kind == 1 && l.alpha < surface.y) discard;
    vec3 shares = vec3(1.0, 0.0, 0.0), taken = vec3(l.taken, 0.0, 0.0);
    if (layers > 1) {
      Layer second = layer(coloursB, reliefB, matterB, 1);
      taken.y = second.taken;
      float share = sat(mixed.x);
      Seam s;
      if (how.z < 0.5) { s = seam(l.height, second.height, share, mixed.w); border(l.colour, second.colour, s, 1, share, mix(taken.x, taken.y, s.weight)); }
      else s.weight = how.z < 1.5 ? smoothstep(max(0.0, second.height - high[1].z), min(1.0, second.height + high[1].z), share) : share;
      l = over_(l, second, s.weight);
      shares = vec3(1.0 - s.weight, s.weight, 0.0);
      if (layers > 2) {
        Layer third = layer(coloursC, reliefC, matterC, 2);
        taken.z = third.taken;
        float share3 = sat(mixed.y);
        Seam s3 = seamAbove(s, third.height, share3, mixed.w);
        border(l.colour, third.colour, s3, 2, share3, taken.z);
        l = over_(l, third, s3.weight);
        shares = vec3(shares.xy * (1.0 - s3.weight), s3.weight);
      }
    }
    vec3 base = l.colour;
    if (sharedOn.z > 0.5) {
      vec3 o = texture(sharedOver, vec2(dot(sharedA.xyz, vec3(atShared, 1.0)), dot(sharedB.xyz, vec3(atShared, 1.0)))).rgb * 2.0 - 1.0;
      float bright = sharedA.w, dark = sharedB.w;
      vec3 f = max(vec3(0.0), 1.0 + (1.0 - pow(max(1.0 - max(vec3(0.0), o), 1e-9), vec3(bright))) * bright + (pow(max(1.0 + min(vec3(0.0), o), 1e-9), vec3(dark)) - 1.0) * dark);
      base *= mix(vec3(1.0), f, dot(shares, vec3(sharedOf(0, taken.x), sharedOf(1, taken.y), sharedOf(2, taken.z))));
    }
    base *= mix(vec3(1.0), painted.rgb, sat(dot(shares, vec3(paintOn(0, taken.x), paintOn(1, taken.y), paintOn(2, taken.z)))));
    if (kind == 2 && over.x > 0.5 && over.x < 1.5) {
      // Lightens and darkens what is there: twice this times that
      vec3 factor = pow(max(pow(l.colour, vec3(1.0 / 2.2)) * 2.0, 1e-4), vec3(1.0 / 2.2));
      colour = vec4(0.5 * mix(vec3(1.0), factor, l.alpha * painted.a * surface.z), 1.0);
      return;
    }

    // The surface's own axes, from how its picture lies on it
    vec3 px = dFdx(world), py = dFdy(world);
    vec2 ux = dFdx(at), uy = dFdy(at);
    float turned = ux.x * uy.y - ux.y * uy.x < 0.0 ? -1.0 : 1.0;
    vec3 t = (px * uy.y - py * ux.y) * turned, b = (py * ux.x - px * uy.x) * turned;
    t = normalize(t - n * dot(n, t) + 1e-9); b = normalize(b - n * dot(n, b) + 1e-9);
    vec3 bent = vec3(l.bent, sqrt(max(0.05, 1.0 - dot(l.bent, l.bent))));
    vec3 fine = normalize(t * bent.x + b * bent.y + n * bent.z);
    float rough = clamp(l.rough, 0.06, 1.0), metal = l.metal;

    if (kind == 3) {
      float s = seconds;
      vec2 q = world.xy * 0.035;
      vec2 slope = vec2(wave(q + vec2(s * 0.7, s * 0.4)) - wave(q + vec2(s * 0.7 + 0.35, s * 0.4)), wave(q + vec2(s * 0.7, s * 0.4)) - wave(q + vec2(s * 0.7, s * 0.4 + 0.35)));
      slope += 0.5 * vec2(wave(q * 3.1 + vec2(-s, s * 0.6)) - wave(q * 3.1 + vec2(-s + 0.4, s * 0.6)), wave(q * 3.1 + vec2(-s, s * 0.6)) - wave(q * 3.1 + vec2(-s, s * 0.6 + 0.4)));
      fine = normalize(vec3(slope * 0.16, 1.0));
      base = glow.rgb * 0.05 + vec3(0.006, 0.026, 0.031);
      rough = 0.08; metal = 0.0; bent = vec3(0.0, 0.0, 1.0);
    }

    vec3 falls; float inTheSun;
    if (isLit > 0.5 && hasLight > 0.5) {
      vec3 all = lightOf(texture(lightAt, onLight).rgb);
      vec3 from = texture(lightFrom, onLight).rgb;
      vec3 way = vec3(from.xy * 2.0 - 1.0, 0.0);
      way.z = sqrt(max(0.0, 1.0 - dot(way.xy, way.xy)));
      // The part that comes from one side falls more on what is turned to it
      vec3 round_ = all * sat(from.z);
      falls = max(0.0, dot(way, bent)) * (all - round_) / max(way.z, 0.12) + round_;
      falls = min(falls, all * 3.0);
      inTheSun = texture(sunAt, onLight).r;
    } else {
      falls = lightOf(its);
      falls *= 0.82 + 0.18 * dot(fine, n) + 0.12 * (fine.z - n.z);
      inTheSun = 1.0;
      if (hasSun > 0.5 && all(greaterThan(inSun, vec3(0.0))) && all(lessThan(inSun, vec3(1.0)))) {
        inTheSun = 0.0;
        for (int i = 0; i < 9; i++) inTheSun += texture(sunDepth, inSun + vec3((vec2(float(i % 3), float(i / 3)) - 1.0) / 4096.0, -0.0009)) / 9.0;
      }
    }
    falls *= l.shade;
    float slope = dot(fine, sunWay);
    float facingSun = max(0.0, slope) * step(0.0, dot(n, sunWay));
    vec3 sunHere = sunColour * inTheSun;
    vec3 light = falls + sunHere * facingSun;
    // Leaves let some of the sun through
    if (glow.w > 0.5) light += sunHere * (0.22 + 0.35 * max(0.0, -slope));

    // What shines: the sun, and the sky or the room mirrored, more at a slant
    vec3 halfway = normalize(sunWay + towards);
    float a2 = pow(rough, 4.0);
    float nh = max(0.0, dot(fine, halfway));
    float d = nh * nh * (a2 - 1.0) + 1.0;
    float nv = max(0.05, dot(fine, towards));
    vec3 f0 = mix(vec3(0.04), base, metal);
    vec3 fresnel = f0 + (1.0 - f0) * pow(1.0 - max(0.0, dot(halfway, towards)), 5.0);
    vec3 shine = sunHere * facingSun * fresnel * min(8.0, a2 / (3.1416 * d * d)) * 0.25 / mix(1.0, nv, 0.5);
    vec3 mirrored = reflect(-towards, fine);
    float brightness = dot(falls, vec3(0.3, 0.5, 0.2));
    vec3 room = mix(vec3(brightness), falls, 0.6) * mix(0.55, 1.15, smoothstep(-0.4, 0.8, mirrored.z));
    if (kind == 3) room = skyAt(normalize(vec3(mirrored.xy, abs(mirrored.z) + 0.03))) * (skyExposure / exposure) * 0.8;
    vec3 slant = f0 + (max(vec3(1.0 - rough), f0) - f0) * pow(1.0 - nv, 5.0);
    shine += room * slant * (1.0 - rough * 0.75);

    // There is no picture of the room for metal to mirror: it keeps some colour of its own
    vec3 out_ = base * light * (1.0 - metal * 0.8) + shine;
    if (kind != 3) out_ += base * glow.rgb * l.glow;
    float seen = 1.0;
    if (kind == 2) {
      float a = l.alpha * painted.a;
      seen = (over.x > 2.5 ? 1.0 : over.x > 1.5 ? smoothstep(surface.y - 0.12, surface.y + 0.12, a) : a) * surface.z;
    } else if (kind == 3) seen = above == 1 ? 0.75 : mix(0.78, 0.97, pow(1.0 - nv, 3.0));
    else if (kind == 4) {
      // Dust on the glass, and what it mirrors; the rest goes through
      float dust = sat(l.alpha * painted.a), mirrors = 0.04 + 0.96 * pow(1.0 - nv, 5.0);
      seen = 1.0 - (1.0 - mirrors) * (1.0 - dust * 0.9) * mix(1.0, 0.85, 0.5);
      colour = vec4(shown((base * light * dust + room * mirrors + shine * 0.5) / max(seen, 0.05)) * seen, seen);
      return;
    }
    colour = vec4(shown(out_) * seen, seen);
  }`;

/** The sky, on a box round the eye that is behind everything */
export const SKY_VERTEX = `${HEAD}
  uniform mat4 m; uniform vec3 eye;
  out vec3 way;
  const int CORNERS[36] = int[36](0, 1, 3, 0, 3, 2, 4, 6, 7, 4, 7, 5, 0, 4, 5, 0, 5, 1, 2, 3, 7, 2, 7, 6, 0, 2, 6, 0, 6, 4, 1, 5, 7, 1, 7, 3);
  void main() {
    int c = CORNERS[gl_VertexID];
    way = vec3(float(c & 1), float((c >> 1) & 1), float((c >> 2) & 1)) * 2.0 - 1.0;
    vec4 p = m * vec4(eye + way * 1000.0, 1.0);
    gl_Position = vec4(p.xy, p.w * 0.999999, p.w);
  }`;

export const SKY_FRAGMENT = `${HEAD}
  precision highp float;
  in vec3 way;
  uniform sampler2D around; uniform float lightLow, lightRange, exposure, hasPicture; uniform vec3 sky;
  out vec4 colour;
  ${SHOWN}
  void main() {
    vec3 w = normalize(way);
    colour = vec4(shown(skyAt(w)), 1.0);
  }`;

/** The map as the sun sees it: only how far its surfaces are */
export const SHADOW_VERTEX = `${HEAD}
  layout(location = 0) in vec4 place;
  layout(location = 2) in vec2 uv;
  uniform mat4 m; uniform vec3 least; uniform float step; uniform vec3 uvA, uvB;
  out vec2 at;
  void main() {
    at = vec2(dot(uvA, vec3(uv, 1.0)), dot(uvB, vec3(uv, 1.0)));
    vec3 world = least + place.xyz * step;
    gl_Position = m * vec4(world.xy, world.z + 0.0, 1.0);
  }`;

export const SHADOW_FRAGMENT = `${HEAD}
  precision highp float;
  in vec2 at; uniform sampler2D colours; uniform float cutoff;
  void main() { if (cutoff > 0.0 && texture(colours, at).a < cutoff) discard; }`;
