// WebGPU renderer: a small field pass, then one render pass with up to four draws.
//   0. Field (own pass, own small target): the colour field's flow values at
//      low resolution (design card docs/design-cards/lean-colour.md).
//   1. Sky: full-screen triangle; realm colours, ridges, fog, the ground plane,
//      and the colour field made from the field pass.
//   2. Scenery: instanced, alpha-blended realm places (trees, arches, shards...).
//   3. Sprites: instanced quads for the world's beings, melody motes and the
//      conductor; additive glow with a distinct shape per kind.
//   4. Grade (optional): score-driven flash, vignette and dim.
// The projection matches src/game/world.js project(). Every GPU object is
// created once; per frame only the uniform and instance buffers are written.

import { HORIZON_CLIP_Y } from '../game/world.js'
import { SCN_FLOATS } from '../game/scenery.js'
import { bakeNoise, toHalfArray, NOISE_SIZE } from './noisetex.js'

export const MAX_SPRITES = 192
export const SPRITE_FLOATS = 12
export const MAX_SCENERY = 96
export const SKY_FLOATS = 40
export const MAX_STARS = 48
export const GRADE_FLOATS = 8

// Shared by the sky and scenery shaders (96 bytes): time, pulse, aspect,
// energy; sky top, horizon glow, ground colours; realm weights
// (genesis, forest, cathedral) and the travelled distance in w; landmark
// weights (the current realm's, plus the next realm's when a journey nears)
// and, in lm.w, the sky detail of the quality level (1 full, 0 low); fx:
// awakening (0 mist .. 1 radiant), the journey rush (src/game/awakening.js) and
// the ?off= feature bits for the sky (1 colour field, 2 place);
// c0..c2: the sounding chord's colours, abstraction in c0.w (src/game/synesthesia.js).
const U_WGSL = /* wgsl */ `
struct U { time: f32, pulse: f32, aspect: f32, energy: f32, top: vec4f, glow: vec4f, ground: vec4f, rw: vec4f, lm: vec4f, fx: vec4f, c0: vec4f, c1: vec4f, c2: vec4f }
@group(0) @binding(0) var<uniform> u: U;
fn h1(n: f32) -> f32 { return fract(sin(n * 127.1) * 43758.5453); }
fn h2(p: vec2f) -> f32 { return fract(sin(dot(p, vec2f(127.1, 311.7))) * 43758.5453); }
fn n1(x: f32) -> f32 { let i = floor(x); let f = fract(x); return mix(h1(i), h1(i + 1.0), f * f * (3.0 - 2.0 * f)); }
fn sstep(a: f32, b: f32, x: f32) -> f32 { let t = clamp((x - a) / (b - a), 0.0, 1.0); return t * t * (3.0 - 2.0 * t); }
fn fogColour() -> vec3f { return u.top.rgb * 1.5 + u.glow.rgb * 0.2; }
fn tone(c: vec3f) -> vec3f { return pow(c / (1.0 + c), vec3f(1.0 / 2.2)); }
fn n2(p: vec2f) -> f32 {
  let i = floor(p);
  let f = fract(p);
  let w = f * f * (3.0 - 2.0 * f);
  return mix(mix(h2(i), h2(i + vec2f(1.0, 0.0)), w.x), mix(h2(i + vec2f(0.0, 1.0)), h2(i + vec2f(1.0, 1.0)), w.x), w.y);
}
// Chord colour for a piece of scenery, picked by its variant.
fn chordTint(va: f32) -> vec3f { return select(select(u.c2.rgb, u.c1.rgb, va < 0.66), u.c0.rgb, va < 0.33); }
// Mist of an unawakened world: 1 at the start, 0 once it has bloomed.
fn mist() -> f32 { return 1.0 - sstep(0.12, 0.6, u.fx.x); }
`

const SKY_WGSL = U_WGSL + /* wgsl */ `
struct VO { @builtin(position) pos: vec4f, @location(0) uv: vec2f }
const TUNNEL_FACES = 6.0;
// The low-resolution colour field (f, g) from the field pass, and its sampler.
@group(0) @binding(1) var fieldTex: texture_2d<f32>;
@group(0) @binding(2) var fieldSamp: sampler;

@vertex fn vs(@builtin(vertex_index) i: u32) -> VO {
  var p = array<vec2f, 3>(vec2f(-1.0, -1.0), vec2f(3.0, -1.0), vec2f(-1.0, 3.0));
  var o: VO;
  o.pos = vec4f(p[i], 0.0, 1.0);
  o.uv = p[i] * 0.5 + 0.5;
  return o;
}

// Horizon silhouette height (uv units above the horizon) for a ridge layer:
// far = 1 is the distant range, far = 0 the nearer one. Shaped per realm.
// Each realm's shape is computed only while that realm is visible (uniform
// branches: every pixel takes the same path, so they cost nothing).
fn ridge(x: f32, far: f32) -> f32 {
  var h = 0.0;
  if (u.rw.x > 0.001) {
    h += (0.01 + 0.016 * n1(x * 1.3 + far * 7.0) + 0.005 * n1(x * 4.0 + far * 3.0)) * u.rw.x;
  }
  if (u.rw.y > 0.001) {
    h += (0.016 + 0.03 * n1(x * 2.2 + far * 11.0) + 0.01 * n1(x * 19.0 + far * 5.0)) * u.rw.y;
  }
  if (u.rw.z > 0.001) {
    let sp = fract(x * (4.0 + far * 3.0) + far * 0.37);
    h += (0.012 + 0.01 * n1(x * 1.7 + far * 5.0) + 0.07 * pow(max(0.0, 1.0 - abs(sp - 0.5) * 3.5), 3.0) * step(0.45, n1(x * 2.5 + far * 9.0))) * u.rw.z;
  }
  return h * (0.75 + 0.55 * far);
}

// Synesthetic colour field: the sounding chord's three colours in distinct
// zones, with marbled contour lines and bright veins where the flows meet. The
// flow values f, g come from the low-resolution field pass (FIELD_WGSL); the
// zones and lines are made here per screen pixel, so the lines stay sharp.
fn fieldColour(fg: vec2f) -> vec3f {
  let f = fg.x;
  let g = fg.y;
  var c = mix(u.c0.rgb, u.c1.rgb, sstep(0.46, 0.54, f));
  c = mix(c, u.c2.rgb, sstep(0.5, 0.58, g));
  let lines = pow(0.5 + 0.5 * sin(f * 26.0 + g * 9.0 - u.time * 0.5), 10.0);
  let vein = exp(-abs(f - g) * 25.0);
  return c * (0.12 + (0.7 + 0.6 * u.pulse) * lines + 0.35 * vein + 0.08 * u.energy);
}

// The place: realm sky, ridges, landmarks and ground. Skipped entirely once the
// colour field has replaced it (fs below).
fn place(uv: vec2f, x: f32, y: f32, fogC: vec3f, detail: bool) -> vec3f {
  let aw = u.fx.x;
  var col = mix(u.top.rgb * 1.6, u.top.rgb * 0.35, clamp(y * 1.7, 0.0, 1.0));
  // Distant light sources drifting above the horizon.
  let n = sin(x * 23.0 + u.time * 0.05) * sin(y * 31.0) * sin(x * 7.0 - y * 13.0);
  col += u.glow.rgb * smoothstep(0.985, 1.0, n) * 0.6 * clamp(y * 4.0, 0.0, 1.0) * sstep(0.18, 0.45, aw);
  if (y >= 0.0) {
    if (detail) {
      // Light shafts fanning up from the horizon glow; they swell with the music.
      let ang = atan2(y + 0.03, x);
      let shafts = pow(n1(ang * 14.0 + u.time * 0.04), 4.0) * exp(-length(vec2f(x, y)) * 2.2) * (0.45 * u.rw.x + 0.15 * u.rw.y + 0.4 * u.rw.z) * (0.6 + 0.7 * u.pulse);
      col += u.glow.rgb * shafts * 0.5 * sstep(0.35, 0.75, aw);
    }
    if (u.rw.x > 0.001) {
      // Genesis: a soft, low sun.
      let sd = length(vec2f(x - 0.1 * min(u.aspect, 1.0), y - 0.02));
      col += (u.glow.rgb * 1.1 + vec3f(0.2)) * u.rw.x * (sstep(0.045, 0.03, sd) * 0.4 + exp(-sd * 12.0) * 0.2 * (0.5 + 0.5 * aw));
    }
    if (u.rw.y > 0.001) {
      // Forest: slow aurora curtains hanging from a drifting band.
      let band = 0.3 + 0.05 * sin(x * 1.9 + u.time * 0.07) + 0.025 * sin(x * 5.3 - u.time * 0.11);
      let hang = select(exp(-(y - band) * 60.0), exp(-(band - y) * 9.0), y < band);
      var stripes = 0.75;
      if (detail) { stripes = 0.55 + 0.45 * sin(x * 23.0 + n1(x * 4.0 + u.time * 0.05) * 6.0); }
      col += u.glow.rgb * vec3f(0.8, 1.15, 0.9) * hang * stripes * (0.7 + 0.3 * sin(u.time * 0.2 + x)) * 0.2 * u.rw.y * sstep(0.03, 0.14, y) * sstep(0.3, 0.7, aw);
    }
    if (u.rw.z > 0.001) {
      // Cathedral: a huge, slowly turning ring of stars, a rose window in the sky.
      let rc = vec2f(x, y - 0.33);
      let rr = length(rc);
      let R1 = 0.12 + 0.1 * min(u.aspect, 1.0);
      var ring = exp(-abs(rr - R1) * 500.0) * 0.12 + exp(-abs(rr - R1 * 0.55) * 500.0) * 0.08;
      if (detail) {
        for (var j = 0; j < 2; j++) {
          let rad = select(R1, R1 * 0.55, j == 1);
          let cnt = select(24.0, 12.0, j == 1);
          let turn = select(0.015, -0.025, j == 1) * u.time;
          let cell = (atan2(rc.y, rc.x) + turn) / 6.2832 * cnt;
          let arc = (fract(cell) - 0.5) * 6.2832 * rad / cnt;
          let dd = length(vec2f(arc, rr - rad));
          ring += exp(-dd * dd * 40000.0) * (0.7 + 0.3 * sin(u.time * 1.5 + floor(cell) * 2.1));
        }
      }
      col += (u.glow.rgb + vec3f(0.2)) * ring * 0.6 * u.rw.z * sstep(0.4, 0.85, aw);
    }
    let rf = ridge(x, 1.0);
    let rn = ridge(x, 0.0);
    col = mix(col, mix(fogC, u.ground.rgb, 0.3) + u.glow.rgb * 0.3 * exp(-max(rf - y, 0.0) * 140.0), sstep(0.0015, -0.0015, y - rf) * (1.0 - 0.85 * mist()));
    // Landmarks on the horizon. The next realm's rises before the journey.
    let silC = mix(fogC, u.ground.rgb, 0.65);
    if (u.lm.x > 0.001) {
      let beam = exp(-abs(x) * 50.0) * (1.0 - smoothstep(0.0, 0.42 * u.lm.x + 0.001, y)) * u.lm.x;
      col += (u.glow.rgb + vec3f(0.2)) * beam * 0.55;
    }
    if (u.lm.y > 0.001) {
      let ty = y + (1.0 - u.lm.y) * 0.3;
      let trunk = step(0.0, ty) * step(ty, 0.13) * sstep(0.002, -0.002, abs(x) - (0.008 + 0.04 * max(0.0, 0.03 - ty)));
      let cq = vec2f(x / 0.15, (ty - 0.17) / 0.07);
      let canopy = sstep(1.03, 0.97, length(cq) + 0.12 * n1(atan2(cq.y, cq.x) * 5.0 + 3.0));
      let tree = max(trunk, canopy) * u.lm.y;
      let lcell = vec2f(x * 110.0, ty * 110.0);
      let lantern = step(0.9, h2(floor(lcell))) * sstep(0.32, 0.05, length(fract(lcell) - 0.5)) * canopy * u.lm.y;
      col = mix(col, silC, tree) + u.glow.rgb * lantern * (0.3 + 0.4 * u.pulse);
    }
    if (u.lm.z > 0.001) {
      let sy = y + (1.0 - u.lm.z) * 0.34;
      let sw = 0.03 * (1.0 - sy / 0.32);
      let side = 0.016 * (1.0 - sy / 0.17);
      let spireD = min(abs(x) - sw, abs(abs(x) - 0.06) - side);
      let spire = step(0.0, sy) * sstep(0.002, -0.002, spireD) * u.lm.z;
      col = mix(col, silC, spire) + u.glow.rgb * exp(-abs(spireD) * 300.0) * step(0.0, sy) * step(sy, 0.32) * 0.25 * u.lm.z;
    }
    col = mix(col, mix(fogC, u.ground.rgb, 0.68) + u.glow.rgb * 0.2 * exp(-max(rn - y, 0.0) * 220.0), sstep(0.0015, -0.0015, y - rn));
    col += fogC * (0.25 + 0.35 * mist()) * exp(-y * (40.0 - 28.0 * mist()));
  } else {
    // The ground plane (y = -1 in the world), in the beings' perspective.
    let p = -2.5 * y;
    let dd = (1.0 / p - 0.9) / 6.0;
    let X = (uv.x * 2.0 - 1.0) / (p * 0.85);
    let Z = dd + u.rw.w;
    let fogK = 1.0 - exp(-max(dd, 0.0) * (0.9 + 2.6 * mist()));
    let near = 1.0 - smoothstep(0.3, 1.6, dd);
    var g = vec3f(0.0);
    if (u.rw.x > 0.001) {
      // Genesis: pale luminous dunes with glitter.
      let dune = 0.5 + 0.5 * sin(Z * 7.0 + sin(X * 0.9 + Z) * 1.8);
      var glit = 0.0;
      if (detail) {
        let cell = vec2f(X * 26.0, Z * 55.0);
        glit = sstep(0.2, 0.55, aw) * step(0.986, h2(floor(cell))) * sstep(0.3, 0.0, length(fract(cell) - 0.5)) * (0.5 + 0.5 * sin(u.time * 3.0 + X * 40.0));
      }
      g += (u.ground.rgb * (1.5 + 0.8 * dune) + u.glow.rgb * (0.05 * dune + 0.35 * glit * near)) * u.rw.x;
    }
    if (u.rw.y > 0.001) {
      // Forest: moss and a glowing river winding toward the horizon.
      let rx = 0.5 * sin(Z * 2.3) + 0.22 * sin(Z * 5.1 + 1.3);
      let rd = abs(X - rx);
      let water = sstep(0.3, 0.24, rd);
      let flow = 0.5 + 0.5 * sin(Z * 45.0 + u.time * 2.5 + sin(X * 9.0) * 2.0);
      let moss = u.ground.rgb * (0.55 + 0.6 * n1(X * 3.0 + Z * 5.0));
      let bank = exp(-abs(rd - 0.27) * 40.0) * near;
      g += (mix(moss, u.glow.rgb * (0.22 + 0.18 * flow * near) + u.top.rgb * 0.8, water) + u.glow.rgb * bank * 0.22) * u.rw.y;
    }
    if (u.rw.z > 0.001) {
      // Cathedral: a polished floor of tiles that reflects the glow, a lit nave.
      let gx = exp(-abs(fract(X * 1.25 + 0.5) - 0.5) * 30.0);
      let gz = exp(-abs(fract(Z * 5.0) - 0.5) * 30.0);
      g += (u.ground.rgb * 1.3 + u.glow.rgb * ((gx + gz) * 0.1 * near + exp(-X * X * 3.0) * 0.1 + 0.12 * exp(y * 10.0))) * u.rw.z;
    }
    g = mix(g, fogC, fogK);
    col = g + fogC * 0.25 * exp(y * 30.0);
  }
  return col;
}

@fragment fn fs(v: VO) -> @location(0) vec4f {
  let x = (v.uv.x - 0.5) * u.aspect;
  let y = v.uv.y - 0.42;
  let fogC = fogColour();
  // Quality level (src/game/quality.js): 0 drops the finest sky detail.
  let detail = u.lm.w > 0.5;
  let ab = u.c0.w;
  let off = u32(u.fx.z); // ?off= feature switches: 1 colour field, 2 place
  // Replace, don't layer: as abstraction completes, the place gives way to a
  // plain gradient, and above 0.97 it is not computed at all.
  var placeK = 1.0 - sstep(0.85, 0.97, ab);
  if ((off & 2u) != 0u) { placeK = 0.0; }
  var base = mix(u.top.rgb * 1.6, u.top.rgb * 0.35, clamp(y * 1.7, 0.0, 1.0));
  // The far part of the play space (src/game/world.js project()), where the
  // beings first appear: preq is the nearest perspective at which this pixel
  // is still inside |x|, |y| <= 1; small values are deep in the distance.
  let preq = max(2.0 * abs(x) / (0.85 * u.aspect), max(y / 0.35, -y / 0.4));
  var laneK = sstep(0.45, 0.2, preq);
  if (y < 0.0) {
    let p = -2.5 * y;
    let dd = (1.0 / p - 0.9) / 6.0;
    base = mix(u.ground.rgb * 1.3, fogC, 1.0 - exp(-max(dd, 0.0) * (0.9 + 2.6 * mist()))) + fogC * 0.25 * exp(y * 30.0);
    // The play lanes on the ground (|X| < 1.05 in the world), where the beings arrive.
    let X = (v.uv.x * 2.0 - 1.0) / (p * 0.85);
    laneK = max(laneK, sstep(1.3, 0.9, abs(X)));
  }
  var col = base;
  if (placeK > 0.001) { col = mix(base, place(v.uv, x, y, fogC, detail), placeK); }
  // The journey rush: light streaks out of the horizon toward the viewer.
  let rush = u.fx.y;
  if (rush > 0.01 && y >= 0.0) {
    let ra = atan2(y + 0.02, x);
    col += u.glow.rgb * rush * pow(n1(ra * 60.0 + u.time * 0.3), 6.0) * exp(-length(vec2f(x, y)) * 1.5) * 0.5;
  }
  // Abstraction: the place dissolves into a kaleidoscope tunnel of the
  // harmony's colours around the viewer (docs/design-cards/flow-and-tunnel.md).
  // Six flat walls converge on the vanishing point where the beings come from;
  // the chord's colours flow along them, mirrored at every face, and a mesh of
  // light outlines them. The field pass computed the flow per wall position
  // (half a face across, depth along); the lanes stay darker so the beings read.
  if (ab > 0.01 && (off & 1u) == 0u) {
    let ang = atan2(y, x) + u.time * 0.03 + u.c2.w * 0.3;
    let a = fract(ang * (TUNNEL_FACES / 6.2831853)) - 0.5;
    let th = a * (6.2831853 / TUNNEL_FACES);
    let r = max(length(vec2f(x, y)), 1e-4);
    // Depth of the wall seen through this pixel; the walls breathe with onsets.
    let z = 0.16 * (1.0 + 0.06 * u.pulse) / (r * cos(th));
    let s = tan(th) / tan(3.14159265 / TUNNEL_FACES);
    let fg = textureSampleLevel(fieldTex, fieldSamp, vec2f(abs(s), z / (z + 3.0)), 0.0).rg;
    let fog = exp(-z * 0.09);
    let flow = u.c1.w;
    let kiai = 1.0 + 0.6 * flow * u.pulse;
    let fc = fieldColour(fg) * (0.3 + 0.7 * fog) * select(0.75, 1.0, y >= 0.0) * (1.0 - 0.4 * laneK) * kiai;
    col = mix(col, fc + col * 0.25 * (1.0 - ab), ab * 0.92);
    // The mesh: rings stream toward the viewer with the journey, lines run along
    // each face, the corners glow. Anti-aliased by their screen-space width.
    let rp = z * 1.25 + u.rw.w * 12.0;
    let rd = abs(fract(rp + 0.5) - 0.5);
    let ring = 1.0 - sstep(0.0, fwidth(rp) * 2.5 + 1e-4, rd);
    let lp = s * 2.0;
    let ld = abs(fract(lp + 0.5) - 0.5);
    let lw = fwidth(lp) * 2.5 + 1e-4;
    let lines = 1.0 - sstep(0.0, lw, ld);
    let corner = 1.0 - sstep(0.0, lw * 1.5, 1.0 - abs(s));
    let meshK = sstep(0.4, 0.85, ab) * fog * (1.0 - 0.5 * laneK);
    let meshC = mix(u.c1.rgb, u.c2.rgb, abs(s)) * (ring * (0.35 + 1.1 * u.pulse) * (1.0 + flow) + lines * 0.25 + corner * 0.5);
    col += meshC * meshK;
    // The heart of the tunnel glows where everything comes from.
    col += u.glow.rgb * exp(-r * 14.0) * ab * (0.5 + 0.5 * u.pulse);
  }
  // Horizon glow follows the music.
  let glow = exp(-abs(y) * 9.0) * (0.4 + 0.6 * u.pulse + 0.25 * u.energy + 0.8 * rush);
  col += u.glow.rgb * glow * 0.45;
  // A whisper of noise removes banding in the gradients on phone screens.
  var dither = 0.0;
  if (detail) { dither = (h2(v.pos.xy) - 0.5) / 255.0; }
  return vec4f(tone(col) + dither, 1.0);
}
`

// Field pass: the colour field's two flow values on the kaleidoscope tunnel's
// walls, at low resolution: across half a face (every face mirrors it) and along
// the depth. The sky maps each pixel onto the walls and reads it. Noise comes
// from the baked texture (src/gpu/noisetex.js).
const FIELD_WGSL = U_WGSL + /* wgsl */ `
@group(0) @binding(1) var noiseTex: texture_2d<f32>;
@group(0) @binding(2) var noiseSamp: sampler;
struct FO { @builtin(position) pos: vec4f, @location(0) uv: vec2f }

@vertex fn vs(@builtin(vertex_index) i: u32) -> FO {
  var p = array<vec2f, 3>(vec2f(-1.0, -1.0), vec2f(3.0, -1.0), vec2f(-1.0, 3.0));
  var o: FO;
  o.pos = vec4f(p[i], 0.0, 1.0);
  o.uv = p[i] * 0.5 + 0.5;
  return o;
}

// Value noise at lattice position p; the baked texture tiles every 32 cells.
fn nt(p: vec2f) -> f32 { return textureSampleLevel(noiseTex, noiseSamp, p / 32.0, 0.0).r; }

@fragment fn fs(v: FO) -> @location(0) vec4f {
  let t = u.time;
  // This texel's wall point: across half a tunnel face (mirrored), and depth
  // (texture v = z / (z + 3)), streaming toward the viewer with the journey.
  let tv = min(1.0 - v.uv.y, 0.95);
  let z = 3.0 * tv / (1.0 - tv);
  let q = vec2f(v.uv.x * 1.1, z * 1.4 + u.rw.w * 10.0);
  var f = 0.0;
  var g = 0.0;
  if (u.lm.w > 0.5) {
    let w1 = vec2f(nt(q * 0.9 + vec2f(0.0, t * 0.07)), nt(q * 0.9 + vec2f(5.2, -t * 0.06)));
    f = nt(q * 1.3 + w1 * 2.4 + vec2f(t * 0.04, 0.0));
    g = nt(q * 1.9 - w1 * 1.8 + vec2f(1.7, t * 0.05));
  } else {
    f = nt(q * 1.3 + vec2f(t * 0.04, 0.0));
    g = nt(q * 1.9 + vec2f(1.7, t * 0.05));
  }
  return vec4f(f, g, 0.0, 1.0);
}
`

// Scenery: alpha-blended (premultiplied) quads in world perspective, drawn far
// to near before the beings. Silhouettes are dark with rim light; emissive
// parts add light with zero alpha. Instance layout: see src/game/scenery.js.
const SCENERY_WGSL = U_WGSL + /* wgsl */ `
struct VO { @builtin(position) p: vec4f, @location(0) lp: vec2f, @location(1) k: vec4f, @location(2) m: vec4f }

@vertex fn vs(@builtin(vertex_index) vi: u32, @location(0) pos: vec4f, @location(1) ext: vec4f, @location(2) misc: vec4f) -> VO {
  var corners = array<vec2f, 6>(vec2f(-1.0, -1.0), vec2f(1.0, -1.0), vec2f(-1.0, 1.0), vec2f(-1.0, 1.0), vec2f(1.0, -1.0), vec2f(1.0, 1.0));
  let c = corners[vi];
  let persp = 1.0 / (0.9 + 6.0 * pos.z);
  let kind = i32(ext.z + 0.5);
  var bx = pos.x;
  var by = pos.y;
  if (kind == 6) {
    // Fireflies wander.
    bx += 0.06 * sin(u.time * 0.6 + misc.x * 11.0);
    by += 0.08 * sin(u.time * 0.9 + misc.x * 17.0);
  }
  let py = by + (c.y + 1.0) * ext.y * pos.w;
  var cx = bx * persp * 0.85;
  if (kind == 1) {
    // Arches span the nave in world units.
    cx = (bx + c.x * ext.x * pos.w) * persp * 0.85;
  } else {
    // Everything else keeps its own proportions on any screen.
    cx += c.x * ext.x * pos.w * persp * 0.75 / u.aspect;
  }
  var cy = ${HORIZON_CLIP_Y} + (py * 0.75 - 0.05) * persp;
  if (kind == 4 && u.fx.y > 0.01) {
    // Journey rush: air particles stretch into streaks pointing away from the horizon.
    let ccx = bx * persp * 0.85;
    let ccy = ${HORIZON_CLIP_Y} + ((by + ext.y * pos.w) * 0.75 - 0.05) * persp;
    var off = vec2f(cx - ccx, cy - ccy);
    let dir = normalize(vec2f(ccx * u.aspect, ccy - ${HORIZON_CLIP_Y}) + vec2f(0.0001, 0.0));
    let along = dot(vec2f(off.x * u.aspect, off.y), dir);
    off += vec2f(dir.x / u.aspect, dir.y) * along * 6.0 * u.fx.y;
    cx = ccx + off.x;
    cy = ccy + off.y;
  }
  var o: VO;
  o.p = vec4f(cx, cy, 0.0, 1.0);
  o.lp = vec2f(c.x * ext.x, (c.y + 1.0) * ext.y);
  o.k = vec4f(ext.z, ext.w, misc.x, misc.y);
  o.m = vec4f(pos.z, c.x, c.y, misc.z);
  return o;
}

fn seg(p: vec2f, a: vec2f, b: vec2f) -> f32 {
  let pa = p - a;
  let ba = b - a;
  return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0));
}

// Distance to a pointed (gothic) arch outline: pillars at +-w up to the
// springline hs, then two arcs of radius r meeting at the apex. q.x >= 0.
fn archD(q: vec2f, w: f32, hs: f32, r: f32) -> f32 {
  if (q.y < hs) { return abs(q.x - w); }
  return abs(length(q - vec2f(w - r, hs)) - r);
}

@fragment fn fs(v: VO) -> @location(0) vec4f {
  let p = v.lp;
  let kind = i32(v.k.x + 0.5);
  let g = v.k.y;
  let va = v.k.z;
  let t = u.time;
  let fogK = 1.0 - exp(-max(v.m.x, 0.0) * (0.8 + 2.4 * mist()));
  let sil = u.ground.rgb * 0.5;
  var a = 0.0; // silhouette coverage
  var e = vec3f(0.0); // emitted light
  if (kind == 0) {
    // Bioluminescent branching tree: trunk, up to three forks, lantern tips.
    var dm = seg(p, vec2f(0.0, 0.0), vec2f(0.0, 1.0)) - mix(0.1, 0.05, clamp(p.y, 0.0, 1.0));
    var tips: array<vec2f, 8>;
    var angs: array<f32, 8>;
    tips[0] = vec2f(0.0, 1.0);
    angs[0] = (va - 0.5) * 0.3;
    var n = 1u;
    var len = 0.8;
    var wid = 0.045;
    let levels = 1u + u32(clamp(g * 3.0, 0.0, 2.99));
    for (var l = 0u; l < 3u; l++) {
      if (l >= levels) { break; }
      var nt: array<vec2f, 8>;
      var na: array<f32, 8>;
      for (var i = 0u; i < 4u; i++) {
        if (i >= n) { break; }
        for (var s = 0u; s < 2u; s++) {
          let sg = select(-1.0, 1.0, s == 1u);
          let an = angs[i] + sg * (0.38 + 0.18 * sin(va * 17.0 + f32(i * 2u + s) * 2.3 + f32(l) * 1.7)) + 0.04 * sin(t * 0.8 + va * 6.0 + f32(l));
          let en = tips[i] + len * vec2f(sin(an), cos(an));
          dm = min(dm, seg(p, tips[i], en) - wid);
          nt[i * 2u + s] = en;
          na[i * 2u + s] = an;
        }
      }
      tips = nt;
      angs = na;
      n = n * 2u;
      len *= 0.7;
      wid *= 0.65;
    }
    var tip = 0.0;
    var halo = 0.0;
    for (var i = 0u; i < 8u; i++) {
      if (i >= n) { break; }
      let q = p - tips[i];
      let qq = dot(q, q);
      tip += exp(-qq * 160.0) * (0.6 + 0.4 * sin(t * 1.7 + f32(i) * 1.3 + va * 9.0));
      halo += exp(-qq * 7.0);
    }
    a = sstep(0.015, -0.015, dm);
    e = u.glow.rgb * (exp(-abs(dm) * 70.0) * 0.3 * smoothstep(0.6, 1.4, p.y) + halo * 0.06 * g) + (u.glow.rgb * 0.8 + vec3f(0.12)) * tip;
  } else if (kind == 1) {
    // Glass arch: pillars, then the pointed arch, then tracery and a rose window.
    let q = vec2f(abs(p.x), p.y);
    let ph = 1.3 * (0.55 + 1.35 * g);
    var dOut = 0.0;
    if (g < 0.34) {
      dOut = select(length(q - vec2f(1.25, ph)), abs(q.x - 1.25), q.y < ph);
    } else {
      dOut = archD(q, 1.25, 1.3, 1.6);
    }
    var frame = sstep(0.012, -0.012, dOut - 0.07);
    var edge = exp(-abs(dOut - 0.07) * 45.0);
    let inside = select(0.0, 1.0, q.x < 1.25 && (q.y < 1.3 || length(q - vec2f(-0.35, 1.3)) < 1.6));
    if (g >= 0.67) {
      let q2 = vec2f(abs(q.x - 0.62), q.y);
      let dIn = archD(q2, 0.5, 1.15, 0.64);
      frame = max(frame, sstep(0.01, -0.01, dIn - 0.03) * inside);
      edge += exp(-abs(dIn - 0.03) * 60.0) * inside * 0.6;
      let rq = p - vec2f(0.0, 2.28);
      let rr = length(rq);
      let petals = abs(sin(atan2(rq.y, rq.x) * 4.0)) * 0.12;
      let dRose = min(abs(rr - 0.32), abs(rr - 0.12 - petals));
      frame = max(frame, sstep(0.012, -0.012, dRose - 0.025));
      edge += exp(-abs(dRose - 0.025) * 60.0) * 0.8;
      e += (u.glow.rgb + u.top.rgb) * 0.3 * sstep(0.34, 0.2, rr);
    }
    let shimmer = 0.5 + 0.5 * sin(p.y * 7.0 + p.x * 4.0 - t * 0.6 + va * 6.0);
    a = frame * 0.88;
    // Far arches stack up in the middle of the view; their light fades with depth so the beings stay brightest.
    let depthDim = exp(-max(v.m.x, 0.0) * 1.8);
    e = e * depthDim + u.glow.rgb * edge * 0.5 * min(1.0, 0.4 + g) * depthDim + (u.glow.rgb * 0.6 + u.top.rgb) * inside * (1.0 - frame) * 0.08 * shimmer * g * depthDim;
  } else if (kind == 2) {
    // Hanging crystal shard: a turning rhombus with a bright central facet.
    let ang = (va - 0.5) * 0.6 + 0.1 * sin(t * 0.5 + va * 9.0);
    let cs = cos(ang);
    let sn = sin(ang);
    let q0 = p - vec2f(0.0, 1.05);
    let q = vec2f(cs * q0.x - sn * q0.y, sn * q0.x + cs * q0.y);
    let m = abs(q.x) / 0.3 + abs(q.y) / 1.0;
    a = sstep(1.02, 0.98, m) * 0.6;
    e = u.glow.rgb * (exp(-abs(m - 1.0) * 25.0) * 0.6 + exp(-abs(q.x) * 40.0) * max(0.0, 1.0 - m) * 0.8) + u.top.rgb * 0.3 * max(0.0, 1.0 - m);
  } else if (kind == 3) {
    // Genesis filament: a single tone unfolding upward into light.
    let topY = 1.6 + 2.6 * g;
    let off = 0.06 * sin(p.y * 2.5 - t * 1.2 + va * 6.0) * (p.y / 4.4);
    let dx = abs(p.x - off);
    let fade = sstep(topY, topY - 1.2, p.y);
    let bud = p - vec2f(off, topY);
    e = u.glow.rgb * ((exp(-dx * 70.0) * 0.6 + exp(-dx * 9.0) * 0.12) * fade + exp(-dot(bud, bud) * 40.0) * (0.8 + 0.2 * sin(t * 2.0 + va * 5.0)));
  } else if (kind == 5) {
    // Ground detail close by: reeds (forest), floor crystals (cathedral), pebbles (genesis).
    let realm = i32(v.m.w + 0.5);
    if (realm == 1) {
      var dm = 1000.0;
      var tipE = 0.0;
      for (var i = 0; i < 5; i++) {
        let fi = f32(i);
        let bx = (fi - 2.0) * 0.12 + 0.05 * sin(va * 13.0 + fi * 3.1);
        let h = 0.5 + 0.5 * fract(sin(va * 91.0 + fi * 7.7) * 43758.5);
        let bend = (0.22 + 0.15 * sin(fi * 2.0 + va * 5.0)) * select(-1.0, 1.0, fi >= 2.0) + 0.05 * sin(t * 1.1 + fi + va * 9.0);
        let yy = clamp(p.y / h, 0.0, 1.0);
        let d = select(1000.0, abs(p.x - (bx + bend * yy * yy * h)) - 0.03 * (1.0 - yy), p.y <= h);
        dm = min(dm, d);
        let tp = p - vec2f(bx + bend * h, h);
        tipE += exp(-dot(tp, tp) * 900.0);
      }
      a = sstep(0.01, -0.01, dm);
      e = u.glow.rgb * tipE * 0.6;
    } else if (realm == 2) {
      for (var i = 0; i < 3; i++) {
        let fi = f32(i);
        let h = 0.35 + 0.6 * fract(sin(va * 57.0 + fi * 5.3) * 43758.5);
        let q = p - vec2f((fi - 1.0) * 0.22, h * 0.5);
        let m = abs(q.x + q.y * 0.15 * (fi - 1.0)) / 0.075 + abs(q.y) / (h * 0.5);
        a = max(a, sstep(1.03, 0.97, m) * 0.55);
        e += u.glow.rgb * (exp(-abs(m - 1.0) * 18.0) * 0.4 + max(0.0, 1.0 - m) * 0.25);
      }
    } else {
      for (var i = 0; i < 3; i++) {
        let fi = f32(i);
        let m = length((p - vec2f((fi - 1.0) * 0.3 + 0.08 * sin(va * 9.0 + fi), 0.05)) / vec2f(0.11, 0.05));
        a = max(a, sstep(1.03, 0.97, m) * 0.7);
        e += (u.glow.rgb + vec3f(0.15)) * (exp(-abs(m - 1.0) * 10.0) * 0.25 + max(0.0, 1.0 - m) * 0.3);
      }
    }
  } else if (kind == 6) {
    // Firefly: warm, blinking, unlike the melody's lights.
    let r2 = dot(p, p);
    let blink = pow(0.5 + 0.5 * sin(t * 1.7 + va * 40.0), 3.0);
    e = vec3f(1.0, 0.82, 0.4) * (exp(-r2 * 12.0) * 0.9 + exp(-r2 * 2.5) * 0.12) * (0.2 + 0.8 * blink);
  } else {
    // Luminous dust.
    let r2 = dot(p, p);
    e = (u.glow.rgb + vec3f(0.3)) * exp(-r2 * 5.0) * (0.55 + 0.45 * sin(t * 1.3 + va * 40.0)) * (1.0 + 1.5 * u.fx.y);
  }
  // The world breathes with the music: light brightens on note onsets.
  e *= 0.8 + 0.6 * u.pulse;
  // Abstraction: bodies fade, and their light takes the chord's colours.
  let ab = u.c0.w;
  e = mix(e, chordTint(va) * dot(e, vec3f(0.3, 0.59, 0.11)) * 1.8, ab * 0.8);
  a *= 1.0 - 0.75 * ab;
  // Fade everything to zero at the quad border, so no glow is ever cut off square.
  let border = (1.0 - smoothstep(0.88, 1.0, abs(v.m.y))) * (1.0 - smoothstep(0.85, 1.0, v.m.z));
  let alpha = v.k.w * border;
  // Silhouettes use the sky's tone curve, so fogged ones melt into it. Light is
  // added linearly, like the beings: a gamma curve per layer would turn many faint
  // overlapping glows into white.
  let rgb = tone(sil * (1.0 - fogK) + fogColour() * fogK) * a + e * (1.0 - 0.7 * fogK);
  return vec4f(rgb * alpha, a * alpha);
}
`

// Grade: one full-screen pass after everything else, with fixed-function
// blending result = src.rgb + dst * src.a. The alpha darkens (vignette, dim);
// the colour adds a flash. It needs no texture read and no extra target.
const GRADE_WGSL = /* wgsl */ `
struct K { aspect: f32, flash: f32, vignette: f32, dim: f32, flashCol: vec4f }
@group(0) @binding(0) var<uniform> k: K;
struct VO { @builtin(position) pos: vec4f, @location(0) uv: vec2f }

@vertex fn vs(@builtin(vertex_index) i: u32) -> VO {
  var p = array<vec2f, 3>(vec2f(-1.0, -1.0), vec2f(3.0, -1.0), vec2f(-1.0, 3.0));
  var o: VO;
  o.pos = vec4f(p[i], 0.0, 1.0);
  o.uv = p[i] * 0.5 + 0.5;
  return o;
}

@fragment fn fs(v: VO) -> @location(0) vec4f {
  let q = (v.uv - vec2f(0.5, 0.45)) * vec2f(min(k.aspect, 1.0), 1.0) * 2.0;
  let r = length(q);
  let keep = k.dim * (1.0 - k.vignette * smoothstep(0.35, 1.25, r));
  let add = k.flashCol.rgb * k.flash * (1.0 - 0.5 * smoothstep(0.0, 1.2, r));
  return vec4f(add, keep);
}
`

const SPRITE_WGSL = /* wgsl */ `
struct G { aspect: f32, time: f32, horizon: f32, pad: f32 }
fn sstep(a: f32, b: f32, x: f32) -> f32 { let t = clamp((x - a) / (b - a), 0.0, 1.0); return t * t * (3.0 - 2.0 * t); }
@group(0) @binding(0) var<uniform> g: G;
struct VO { @builtin(position) p: vec4f, @location(0) uv: vec2f, @location(1) col: vec4f, @location(2) misc: vec4f }

@vertex fn vs(@builtin(vertex_index) vi: u32, @location(0) pos: vec4f, @location(1) col: vec4f, @location(2) misc: vec4f) -> VO {
  var corners = array<vec2f, 6>(vec2f(-1.0, -1.0), vec2f(1.0, -1.0), vec2f(-1.0, 1.0), vec2f(-1.0, 1.0), vec2f(1.0, -1.0), vec2f(1.0, 1.0));
  let c = corners[vi];
  let persp = 1.0 / (0.9 + 6.0 * pos.z);
  let cx = pos.x * persp * 0.85;
  let cy = g.horizon + (pos.y * 0.75 - 0.05) * persp;
  let s = pos.w * persp * 1.6;
  var o: VO;
  o.p = vec4f(cx + c.x * s / g.aspect, cy + c.y * s, 0.0, 1.0);
  o.uv = c * 1.6;
  o.col = col;
  o.misc = misc;
  return o;
}

@fragment fn fs(v: VO) -> @location(0) vec4f {
  let uv = v.uv;
  let r = length(uv);
  let k = i32(v.misc.x + 0.5);
  let t = g.time;
  var a = 0.0;
  if (k == 0) {
    // Foundation: a dense, heavy orb with a slow breathing ring.
    a = exp(-r * r * 5.0) + 0.55 * exp(-abs(r - 0.75 - 0.08 * sin(t * 2.4)) * 16.0);
  } else if (k == 1) {
    // Texture: a faceted crystal.
    let m = abs(uv.x) * 0.9 + abs(uv.y) * 0.6;
    a = exp(-m * m * 7.0) + 0.6 * exp(-abs(m - 0.62) * 22.0) + 0.3 * exp(-abs(uv.x) * 28.0) * exp(-abs(uv.y) * 1.6);
  } else if (k == 2) {
    // Ornament: a twinkling star.
    let spike = exp(-abs(uv.x * uv.y) * 60.0) * exp(-r * 1.5);
    let diag = exp(-abs(abs(uv.x) - abs(uv.y)) * 25.0) * exp(-r * 3.0);
    a = exp(-r * r * 9.0) + (0.8 + 0.2 * sin(t * 9.0)) * spike + 0.4 * diag;
  } else if (k == 3) {
    // Gate: a turning ring.
    a = exp(-abs(r - 0.8) * 18.0) * (0.75 + 0.25 * sin(atan2(uv.y, uv.x) * 6.0 + t * 2.0)) + 0.12 * exp(-r * r * 2.0);
  } else if (k == 4) {
    // Melody mote.
    a = exp(-r * r * 12.0) + 0.25 * exp(-r * 4.0);
  } else if (k == 5) {
    // Conductor.
    a = 1.4 * exp(-r * r * 18.0) + 0.35 * exp(-r * 2.5);
  } else if (k == 6) {
    // Spark of a chosen being.
    a = exp(-r * r * 14.0) + 0.4 * exp(-r * 3.5);
  } else if (k == 7) {
    // Ripple of a touched note.
    a = exp(-abs(r - 1.0) * 14.0) * 0.9;
  } else if (k == 8) {
    // The conductor's trail.
    a = exp(-r * r * 8.0) * 0.6;
  } else if (k == 12) {
    // A ring of a sweep: hollow, filled with light once touched (misc.y).
    a = exp(-abs(r - 0.7) * 13.0) * 0.8 + v.misc.y * 1.3 * exp(-r * r * 6.0);
  } else if (k == 13) {
    // The dim being: a broken, hollow ring that sinks inward.
    a = exp(-abs(r - 0.8 - 0.06 * sin(t * 1.6)) * 15.0) * sstep(-0.1, 0.5, sin(atan2(uv.y, uv.x) * 3.0 + t * 0.5)) * 0.8 + 0.35 * exp(-abs(r - 0.8 * (1.0 - fract(t * 0.4))) * 16.0) * (1.0 - fract(t * 0.4));
  } else if (k == 11) {
    // A style gate: a ring with the sign of its card. misc.z is the bar's
    // phase, misc.w the sign (kind of card * 8 + card).
    let sign = i32(v.misc.w + 0.5);
    let card = sign % 8;
    a = exp(-abs(r - 1.0) * 20.0) * 0.9 + 0.1 * exp(-r * r * 1.5);
    if (sign < 8) {
      // Pulse: the bar as a circle, a bead on each stroke, lit as it sounds.
      if (card == 1) { a += 0.5 * exp(-abs(r - 0.45 - 0.12 * sin(v.misc.z * 6.2832)) * 7.0); }
      for (var i = 0; i < 8; i++) {
        let off = i % 2 == 1;
        var big = 0.7;
        if (card == 1 || (card == 0 && off)) { continue; }
        if (card == 2 && (i == 1 || i == 5)) { continue; }
        if (card == 3) { big = select(1.1, 0.5, off); }
        if (card == 4) { big = select(0.4, 1.2, i == 0 || i == 4); }
        let late = select(0.0, select(0.0, select(0.02, 0.042, card == 2), card == 2 || card == 4), off);
        let at = f32(i) / 8.0 + late;
        let p = 0.62 * vec2f(sin(at * 6.2832), cos(at * 6.2832));
        let lit = exp(-fract(v.misc.z - at) * 9.0);
        let q = uv - p;
        a += big * (0.6 + 1.2 * lit) * exp(-dot(q, q) * 90.0);
      }
    } else if (sign < 16) {
      if (card == 0) {
        // Orchestra: soft bodies of light.
        for (var i = 0; i < 3; i++) {
          let q = uv - 0.32 * vec2f(sin(f32(i) * 2.094 + t * 0.3), cos(f32(i) * 2.094 + t * 0.3));
          a += 0.45 * exp(-dot(q, q) * 9.0);
        }
      } else if (card == 1) {
        // Combo: small lamps in haze.
        for (var i = 0; i < 5; i++) {
          let q = uv - vec2f((f32(i) - 2.0) * 0.28, 0.16 * sin(f32(i) * 2.4 + 0.6));
          a += exp(-dot(q, q) * 160.0) + 0.16 * exp(-dot(q, q) * 14.0);
        }
      } else {
        // Machine: thin sharp lines.
        a += select(0.0, 0.8, r < 0.9) * (exp(-abs(fract(uv.y * 3.0 + 0.5) - 0.5) * 34.0) + 0.5 * exp(-abs(uv.x) * 60.0));
      }
    } else {
      // Colour: petals, as many as the chord has voices.
      let petals = select(select(4.0, 5.0, card == 1), 3.0, card == 0);
      let edge = 0.62 * (0.45 + 0.55 * abs(cos(0.5 * petals * atan2(uv.x, uv.y))));
      a += exp(-abs(r - edge) * 24.0) * 0.8 + 0.25 * exp(-r * r * 8.0);
    }
  } else if (k == 10) {
    // A waiting orchestra section: a soft core in a double ring that breathes
    // in as its cue nears (misc.y = how near).
    a = 0.7 * exp(-r * r * 10.0) + exp(-abs(r - 0.8) * 16.0) * (0.5 + 0.5 * v.misc.y) + 0.5 * exp(-abs(r - 1.15) * 20.0) * v.misc.y;
  } else {
    // A star the player made: a point with a faint cross; while flying, a comet.
    let cross = exp(-abs(uv.x) * 30.0) * exp(-abs(uv.y) * 3.0) + exp(-abs(uv.y) * 30.0) * exp(-abs(uv.x) * 3.0);
    a = exp(-r * r * 30.0) * 1.3 + 0.25 * exp(-r * 4.0) + 0.35 * cross * (1.0 - v.misc.y) + v.misc.y * 0.6 * exp(-r * r * 3.0);
  }
  // Highlight: the being the conductor is reaching for (or a held conductor).
  if (k != 9 && k != 10) { a += v.misc.y * 0.8 * exp(-abs(r - 1.15 - 0.05 * sin(t * 8.0)) * 14.0); }
  a *= sstep(1.6, 1.25, r);
  return vec4f(v.col.rgb * a * v.col.a, 0.0);
}
`

export async function createRenderer(canvas) {
  if (!('gpu' in navigator)) throw new Error('navigator.gpu missing: this browser does not expose WebGPU')
  const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' })
  if (!adapter) throw new Error('requestAdapter() returned null: WebGPU blocked or unsupported on this GPU/driver')
  const info = adapter.info || {}
  // GPU timestamps, where offered, let ?bench=1 measure each pass's GPU time.
  const canTime = adapter.features.has('timestamp-query')
  const device = await adapter.requestDevice({ requiredFeatures: canTime ? ['timestamp-query'] : [] })
  const context = canvas.getContext('webgpu')
  const format = navigator.gpu.getPreferredCanvasFormat()
  context.configure({ device, format, alphaMode: 'opaque' })

  const skyModule = device.createShaderModule({ code: SKY_WGSL })
  const sceneryModule = device.createShaderModule({ code: SCENERY_WGSL })
  const spriteModule = device.createShaderModule({ code: SPRITE_WGSL })
  const gradeModule = device.createShaderModule({ code: GRADE_WGSL })
  const fieldModule = device.createShaderModule({ code: FIELD_WGSL })
  const instanceLayout = (stride) => [{
    arrayStride: stride * 4,
    stepMode: 'instance',
    attributes: [
      { shaderLocation: 0, offset: 0, format: 'float32x4' },
      { shaderLocation: 1, offset: 16, format: 'float32x4' },
      { shaderLocation: 2, offset: 32, format: 'float32x4' },
    ],
  }]
  const [sky, scenery, sprites, grade, field] = await Promise.all([
    device.createRenderPipelineAsync({
      layout: 'auto',
      vertex: { module: skyModule, entryPoint: 'vs' },
      fragment: { module: skyModule, entryPoint: 'fs', targets: [{ format }] },
      primitive: { topology: 'triangle-list' },
    }),
    device.createRenderPipelineAsync({
      layout: 'auto',
      vertex: { module: sceneryModule, entryPoint: 'vs', buffers: instanceLayout(SCN_FLOATS) },
      fragment: {
        module: sceneryModule,
        entryPoint: 'fs',
        targets: [{ format, blend: { color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' }, alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' } } }],
      },
      primitive: { topology: 'triangle-list' },
    }),
    device.createRenderPipelineAsync({
      layout: 'auto',
      vertex: { module: spriteModule, entryPoint: 'vs', buffers: instanceLayout(SPRITE_FLOATS) },
      fragment: {
        module: spriteModule,
        entryPoint: 'fs',
        targets: [{ format, blend: { color: { srcFactor: 'one', dstFactor: 'one', operation: 'add' }, alpha: { srcFactor: 'one', dstFactor: 'one', operation: 'add' } } }],
      },
      primitive: { topology: 'triangle-list' },
    }),
    device.createRenderPipelineAsync({
      layout: 'auto',
      vertex: { module: gradeModule, entryPoint: 'vs' },
      fragment: {
        module: gradeModule,
        entryPoint: 'fs',
        targets: [{ format, blend: { color: { srcFactor: 'one', dstFactor: 'src-alpha', operation: 'add' }, alpha: { srcFactor: 'zero', dstFactor: 'one', operation: 'add' } } }],
      },
      primitive: { topology: 'triangle-list' },
    }),
    device.createRenderPipelineAsync({
      layout: 'auto',
      vertex: { module: fieldModule, entryPoint: 'vs' },
      fragment: { module: fieldModule, entryPoint: 'fs', targets: [{ format: 'rg16float' }] },
      primitive: { topology: 'triangle-list' },
    }),
  ])
  // Baked noise, computed once (r16float: filterable, precise enough for the contour lines).
  const noiseTex = device.createTexture({ size: [NOISE_SIZE, NOISE_SIZE], format: 'r16float', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST })
  device.queue.writeTexture({ texture: noiseTex }, toHalfArray(bakeNoise(1)), { bytesPerRow: NOISE_SIZE * 2 }, [NOISE_SIZE, NOISE_SIZE])
  const repeatSamp = device.createSampler({ magFilter: 'linear', minFilter: 'linear', addressModeU: 'repeat', addressModeV: 'repeat' })
  const clampSamp = device.createSampler({ magFilter: 'linear', minFilter: 'linear' })
  const gradeUniforms = device.createBuffer({ size: GRADE_FLOATS * 4, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST })
  const skyUniforms = device.createBuffer({ size: SKY_FLOATS * 4, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST })
  const sceneryInstances = device.createBuffer({ size: MAX_SCENERY * SCN_FLOATS * 4, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST })
  const spriteUniforms = device.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST })
  const instances = device.createBuffer({ size: MAX_SPRITES * SPRITE_FLOATS * 4, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST })
  const starInstances = device.createBuffer({ size: MAX_STARS * SPRITE_FLOATS * 4, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST })
  const attachment = { view: null, clearValue: { r: 0, g: 0, b: 0, a: 1 }, loadOp: 'clear', storeOp: 'store' }
  const fieldAttachment = { view: null, clearValue: { r: 0, g: 0, b: 0, a: 1 }, loadOp: 'clear', storeOp: 'store' }
  let timing = null
  if (canTime) {
    // Timestamps 0, 1: field pass; 2, 3: main pass. Read back only while timing.enabled.
    const querySet = device.createQuerySet({ type: 'timestamp', count: 4 })
    timing = {
      enabled: false, pending: false, seq: 0, fieldMs: 0, mainMs: 0, fieldRan: false, querySet,
      resolve: device.createBuffer({ size: 32, usage: GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC }),
      read: device.createBuffer({ size: 32, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST }),
      fieldWrites: { querySet, beginningOfPassWriteIndex: 0, endOfPassWriteIndex: 1 },
      mainWrites: { querySet, beginningOfPassWriteIndex: 2, endOfPassWriteIndex: 3 },
    }
  }
  const skyBindFor = (view) => device.createBindGroup({ layout: sky.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: skyUniforms } }, { binding: 1, resource: view }, { binding: 2, resource: clampSamp }] })
  // A 1x1 stand-in until the first field pass has a target of the canvas's size.
  const fieldStub = device.createTexture({ size: [1, 1], format: 'rg16float', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.RENDER_ATTACHMENT })
  return {
    device, context, sky, scenery, sprites, grade, field, skyUniforms, spriteUniforms, gradeUniforms, instances, sceneryInstances, starInstances,
    fieldTex: null, fieldW: 0, fieldH: 0, fieldAttachment, skyBindFor, timing,
    fieldBind: device.createBindGroup({ layout: field.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: skyUniforms } }, { binding: 1, resource: noiseTex.createView() }, { binding: 2, resource: repeatSamp }] }),
    fieldPassDesc: { colorAttachments: [fieldAttachment] },
    fieldPassTimed: { colorAttachments: [fieldAttachment], timestampWrites: timing !== null ? timing.fieldWrites : undefined },
    passTimed: { colorAttachments: [attachment], timestampWrites: timing !== null ? timing.mainWrites : undefined },
    gradeBind: device.createBindGroup({ layout: grade.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: gradeUniforms } }] }),
    skyBind: skyBindFor(fieldStub.createView()),
    sceneryBind: device.createBindGroup({ layout: scenery.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: skyUniforms } }] }),
    spriteBind: device.createBindGroup({ layout: sprites.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: spriteUniforms } }] }),
    attachment, passDesc: { colorAttachments: [attachment] },
    spriteGlobals: new Float32Array([1, 0, HORIZON_CLIP_Y, 0]),
    info: {
      adapter: [info.vendor, info.architecture, info.device, info.description].filter(Boolean).join(' / ') || 'not reported',
      features: ['timestamp-query', 'shader-f16'].filter((f) => adapter.features.has(f)).join(', ') || 'none of interest',
      maxTex: adapter.limits.maxTextureDimension2D,
    },
  }
}

// skyData: Float32Array(SKY_FLOATS), the U struct above.
// starData/starCount: the player's stars (sprite layout), drawn behind the scenery.
// gradeData: Float32Array(8) [aspect, flash, vignette, dim, flash rgb_], or null to skip the pass.
export function drawFrame(r, skyData, sceneryData, sceneryCount, instanceData, count, aspect, time, gradeData, starData = null, starCount = 0) {
  const q = r.device.queue
  q.writeBuffer(r.skyUniforms, 0, skyData)
  if (gradeData !== null) q.writeBuffer(r.gradeUniforms, 0, gradeData)
  if (sceneryCount > 0) q.writeBuffer(r.sceneryInstances, 0, sceneryData, 0, sceneryCount * SCN_FLOATS)
  r.spriteGlobals[0] = aspect
  r.spriteGlobals[1] = time
  q.writeBuffer(r.spriteUniforms, 0, r.spriteGlobals)
  if (count > 0) q.writeBuffer(r.instances, 0, instanceData, 0, count * SPRITE_FLOATS)
  if (starCount > 0) q.writeBuffer(r.starInstances, 0, starData, 0, starCount * SPRITE_FLOATS)
  r.attachment.view = r.context.getCurrentTexture().createView()
  const enc = r.device.createCommandEncoder()
  const tm = r.timing !== null && r.timing.enabled && !r.timing.pending ? r.timing : null
  // Field pass, unless the field is invisible (abstraction 0) or switched off.
  const fieldOn = skyData[31] > 0.01 && (skyData[26] & 1) === 0
  if (fieldOn) {
    const canvas = r.context.canvas
    const fw = Math.max(8, Math.ceil(canvas.width / 4))
    const fh = Math.max(8, Math.ceil(canvas.height * 0.34))
    if (fw !== r.fieldW || fh !== r.fieldH) {
      // Only when the canvas size changes (rotation, graphics rung).
      if (r.fieldTex !== null) r.fieldTex.destroy()
      r.fieldTex = r.device.createTexture({ size: [fw, fh], format: 'rg16float', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.RENDER_ATTACHMENT })
      r.fieldW = fw
      r.fieldH = fh
      const view = r.fieldTex.createView()
      r.fieldAttachment.view = view
      r.skyBind = r.skyBindFor(view)
    }
    const fp = enc.beginRenderPass(tm !== null ? r.fieldPassTimed : r.fieldPassDesc)
    fp.setPipeline(r.field)
    fp.setBindGroup(0, r.fieldBind)
    fp.draw(3)
    fp.end()
  }
  if (tm !== null) tm.fieldRan = fieldOn
  const pass = enc.beginRenderPass(tm !== null ? r.passTimed : r.passDesc)
  pass.setPipeline(r.sky)
  pass.setBindGroup(0, r.skyBind)
  pass.draw(3)
  if (starCount > 0) {
    pass.setPipeline(r.sprites)
    pass.setBindGroup(0, r.spriteBind)
    pass.setVertexBuffer(0, r.starInstances)
    pass.draw(6, starCount)
  }
  if (sceneryCount > 0) {
    pass.setPipeline(r.scenery)
    pass.setBindGroup(0, r.sceneryBind)
    pass.setVertexBuffer(0, r.sceneryInstances)
    pass.draw(6, sceneryCount)
  }
  if (count > 0) {
    pass.setPipeline(r.sprites)
    pass.setBindGroup(0, r.spriteBind)
    pass.setVertexBuffer(0, r.instances)
    pass.draw(6, count)
  }
  if (gradeData !== null) {
    pass.setPipeline(r.grade)
    pass.setBindGroup(0, r.gradeBind)
    pass.draw(3)
  }
  pass.end()
  if (tm !== null) {
    enc.resolveQuerySet(tm.querySet, 0, 4, tm.resolve, 0)
    enc.copyBufferToBuffer(tm.resolve, 0, tm.read, 0, 32)
  }
  q.submit([enc.finish()])
  if (tm !== null) readTiming(tm)
}

// Reads the last frame's timestamps back (bench only: this allocates a promise).
function readTiming(tm) {
  tm.pending = true
  const ran = tm.fieldRan
  tm.read.mapAsync(GPUMapMode.READ).then(() => {
    const ts = new BigInt64Array(tm.read.getMappedRange())
    tm.fieldMs = ran ? Number(ts[1] - ts[0]) / 1e6 : 0
    tm.mainMs = Number(ts[3] - ts[2]) / 1e6
    tm.read.unmap()
    tm.seq++
    tm.pending = false
  }).catch(() => { tm.pending = false })
}
