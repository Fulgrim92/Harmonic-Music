// WGSL shared by every world shader (design card docs/design-cards/luminous-depth.md).
// All colours are linear light; src/gpu/post.js turns them into the picture.
import { HORIZON_CLIP_Y } from '../game/world.js'

export const SKY_FLOATS = 44

// U (176 bytes), filled by main.js: time, pulse, aspect, energy; sky top, horizon
// glow, ground colours; realm weights (genesis, forest, cathedral) and the
// travelled distance in w; landmark weights (the current realm's, plus the next
// realm's when a journey nears) and, in lm.w, the sky detail of the quality level
// (1 full, 0 low); fx: awakening (0 mist .. 1 radiant), the journey rush
// (src/game/awakening.js), the ?off= bits for the sky (1 colour field, 2 place),
// and the horizon's sideways lean in clip units; c0..c2: the sounding chord's
// colours, abstraction in c0.w (src/game/synesthesia.js), the streak in c1.w, the
// player's x in c2.w; pl: the conductor's position on the player plane (x, y),
// its light 0..1, and the turn's peak 0..1 in w.
export const U_WGSL = /* wgsl */ `
struct U { time: f32, pulse: f32, aspect: f32, energy: f32, top: vec4f, glow: vec4f, ground: vec4f, rw: vec4f, lm: vec4f, fx: vec4f, c0: vec4f, c1: vec4f, c2: vec4f, pl: vec4f }
@group(0) @binding(0) var<uniform> u: U;
const HORIZON: f32 = ${HORIZON_CLIP_Y};
fn h1(n: f32) -> f32 { return fract(sin(n * 127.1) * 43758.5453); }
fn h2(p: vec2f) -> f32 { return fract(sin(dot(p, vec2f(127.1, 311.7))) * 43758.5453); }
fn n1(x: f32) -> f32 { let i = floor(x); let f = fract(x); return mix(h1(i), h1(i + 1.0), f * f * (3.0 - 2.0 * f)); }
fn n2(p: vec2f) -> f32 {
  let i = floor(p);
  let f = fract(p);
  let w = f * f * (3.0 - 2.0 * f);
  return mix(mix(h2(i), h2(i + vec2f(1.0, 0.0)), w.x), mix(h2(i + vec2f(0.0, 1.0)), h2(i + vec2f(1.0, 1.0)), w.x), w.y);
}
fn sstep(a: f32, b: f32, x: f32) -> f32 { let t = clamp((x - a) / (b - a), 0.0, 1.0); return t * t * (3.0 - 2.0 * t); }
fn lum(c: vec3f) -> f32 { return dot(c, vec3f(0.3, 0.59, 0.11)); }
// Mist of an unawakened world: 1 at the start, 0 once it has bloomed.
fn mist() -> f32 { return 1.0 - sstep(0.12, 0.6, u.fx.x); }
// The air at the horizon. Skies, grounds and meshes all fade to exactly this.
fn fogColour() -> vec3f { return u.top.rgb * 0.7 + u.glow.rgb * (0.1 + 0.05 * u.pulse) + vec3f(0.05) * mist(); }
// Fog amount at world depth d (0 = player, 1 = where the beings appear).
fn fogAt(d: f32) -> f32 { let k = max(d, 0.0) * (0.75 + 2.4 * mist()); return 1.0 - exp(-k * k - 0.35 * k); }
// Chord colour for a piece of scenery, picked by its variant.
fn chordTint(va: f32) -> vec3f { return select(select(u.c2.rgb, u.c1.rgb, va < 0.66), u.c0.rgb, va < 0.33); }
// The horizon leans with the steering; the player's own plane stays put.
fn leanAt(persp: f32) -> f32 { return u.fx.w * (1.0 - 0.9 * persp); }
`
