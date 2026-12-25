// WGSL shared by every world shader (design card docs/design-cards/luminous-depth.md).
// All colours are linear light; src/gpu/post.js turns them into the picture.
import { HORIZON_CLIP_Y } from '../game/world.js'
import { LATTICE_SIZE } from './noisetex.js'
import { STYLE_FLOATS } from '../game/styleview.js'
import { STYLE_FIELDS } from './style.js'

// The style's numbers (src/game/styleview.js) always come last.
export const STYLE_AT = 52
export const SKY_FLOATS = STYLE_AT + STYLE_FLOATS

// U, filled by main.js: time, pulse, aspect, energy; sky top, horizon
// glow, ground colours; realm weights (genesis, forest, cathedral) and the
// travelled distance in w; landmark weights (the current realm's, plus the next
// realm's when a journey nears) and, in lm.w, the sky detail of the quality level
// (1 full, 0 low); fx: awakening (0 mist .. 1 radiant), the journey rush
// (src/game/awakening.js), the ?off= bits for the sky (1 colour field, 2 place),
// and the horizon's sideways lean in clip units; c0..c2: the sounding chord's
// colours, abstraction in c0.w (src/game/synesthesia.js), the streak in c1.w, the
// player's x in c2.w; pl: the conductor's position on the player plane (x, y),
// its light 0..1, and the turn's peak 0..1 in w; rw2 and lm2: the realm and
// landmark weights of the later worlds (garden, singularity, mind, transcendence).
const BASE_WGSL = /* wgsl */ `
struct U { time: f32, pulse: f32, aspect: f32, energy: f32, top: vec4f, glow: vec4f, ground: vec4f, rw: vec4f, lm: vec4f, fx: vec4f, c0: vec4f, c1: vec4f, c2: vec4f, pl: vec4f, rw2: vec4f, lm2: vec4f, ${STYLE_FIELDS} }
@group(0) @binding(0) var<uniform> u: U;
const HORIZON: f32 = ${HORIZON_CLIP_Y};
// Random numbers come from a baked table (src/gpu/noisetex.js); only the sky binds it.
@group(0) @binding(3) var latTex: texture_2d<f32>;
@group(0) @binding(4) var latSamp: sampler;
// Four random numbers for a cell (whole numbers), smooth noise along a line and over a plane.
fn rand4(cell: vec2f) -> vec4f { return textureLoad(latTex, vec2i(cell) & vec2i(${LATTICE_SIZE - 1}), 0); }
fn n2(p: vec2f) -> f32 {
  let f = fract(p);
  return textureSampleLevel(latTex, latSamp, (floor(p) + f * f * (3.0 - 2.0 * f) + 0.5) / ${LATTICE_SIZE}.0, 0.0).r;
}
fn n1(x: f32) -> f32 { return n2(vec2f(x, 0.0)); }
// Whole powers without the logarithm.
fn p3(x: f32) -> f32 { return x * x * x; }
fn p14(x: f32) -> f32 { let a = x * x * x; let b = a * a * x; return b * b; }
fn sstep(a: f32, b: f32, x: f32) -> f32 { let t = clamp((x - a) / (b - a), 0.0, 1.0); return t * t * (3.0 - 2.0 * t); }
fn lum(c: vec3f) -> f32 { return dot(c, vec3f(0.3, 0.59, 0.11)); }
// Fog amount at world depth d (0 = player, 1 = where the beings appear).
fn fogAt(d: f32) -> f32 { let k = max(d, 0.0) * (0.75 + 2.4 * mist()); return 1.0 - exp(-k * k - 0.35 * k); }
// Chord colour for a piece of scenery, picked by its variant.
fn chordTint(va: f32) -> vec3f { return select(select(u.c2.rgb, u.c1.rgb, va < 0.66), u.c0.rgb, va < 0.33); }
// The horizon leans with the steering; the player's own plane stays put.
fn leanAt(persp: f32) -> f32 { return u.fx.w * (1.0 - 0.9 * persp); }
// Mist of an unawakened world: 1 at the start, 0 once it has bloomed.
fn mistNow() -> f32 { return 1.0 - sstep(0.12, 0.6, u.fx.x); }
// The air at the horizon. Skies, grounds and meshes all fade to exactly this.
fn fogNow() -> vec3f { return u.top.rgb * 0.7 + u.glow.rgb * (0.1 + 0.05 * u.pulse) + vec3f(0.05) * mistNow(); }
`

// mist() and fogColour() are the same for the whole picture. The sky, which asks
// for them several times per pixel, gets them once per frame from its vertex stage.
export const U_WGSL = BASE_WGSL + /* wgsl */ `
fn mist() -> f32 { return mistNow(); }
fn fogColour() -> vec3f { return fogNow(); }
`
export const U_SKY_WGSL = BASE_WGSL + /* wgsl */ `
var<private> mistV: f32;
var<private> fogV: vec3f;
fn mist() -> f32 { return mistV; }
fn fogColour() -> vec3f { return fogV; }
`
