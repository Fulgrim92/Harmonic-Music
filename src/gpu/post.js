// The picture after the world: bloom and the final grade. The world is drawn in
// linear HDR; a chain of half-size steps spreads its light, and one full-screen
// pass combines, tone-maps and grades it (flash, vignette, dim, grain).

export const BLOOM_LEVELS = 5
export const POST_FLOATS = 12

const POST_VS = /* wgsl */ `
struct VO { @builtin(position) pos: vec4f, @location(0) uv: vec2f }
@vertex fn vs(@builtin(vertex_index) i: u32) -> VO {
  var p = array<vec2f, 3>(vec2f(-1.0, -1.0), vec2f(3.0, -1.0), vec2f(-1.0, 3.0));
  var o: VO;
  o.pos = vec4f(p[i], 0.0, 1.0);
  o.uv = vec2f(p[i].x * 0.5 + 0.5, 0.5 - p[i].y * 0.5);
  return o;
}
`

// Down: five taps. The first step also tames single very bright pixels, which
// would otherwise flicker, and lets dim light pass only weakly.
export const BLOOM_DOWN_WGSL = POST_VS + /* wgsl */ `
override FIRST: bool = false;
@group(0) @binding(0) var src: texture_2d<f32>;
@group(0) @binding(1) var smp: sampler;
fn tap(uv: vec2f) -> vec3f {
  var c = textureSampleLevel(src, smp, uv, 0.0).rgb;
  if (FIRST) {
    let l = max(c.r, max(c.g, c.b));
    c = min(c, vec3f(24.0)) * smoothstep(0.1, 1.1, l) / (1.0 + 0.15 * l);
  }
  return c;
}
@fragment fn fs(v: VO) -> @location(0) vec4f {
  let px = 1.0 / vec2f(textureDimensions(src));
  let c = tap(v.uv) * 4.0 + tap(v.uv + px) + tap(v.uv - px) + tap(v.uv + vec2f(px.x, -px.y)) + tap(v.uv + vec2f(-px.x, px.y));
  return vec4f(c * 0.125, 1.0);
}
`

// Up: a small tent, added onto the next larger step.
export const BLOOM_UP_WGSL = POST_VS + /* wgsl */ `
@group(0) @binding(0) var src: texture_2d<f32>;
@group(0) @binding(1) var smp: sampler;
@fragment fn fs(v: VO) -> @location(0) vec4f {
  let h = 0.5 / vec2f(textureDimensions(src));
  var c = textureSampleLevel(src, smp, v.uv + vec2f(-h.x * 2.0, 0.0), 0.0).rgb + textureSampleLevel(src, smp, v.uv + vec2f(h.x * 2.0, 0.0), 0.0).rgb;
  c += textureSampleLevel(src, smp, v.uv + vec2f(0.0, h.y * 2.0), 0.0).rgb + textureSampleLevel(src, smp, v.uv + vec2f(0.0, -h.y * 2.0), 0.0).rgb;
  c += 2.0 * (textureSampleLevel(src, smp, v.uv + h, 0.0).rgb + textureSampleLevel(src, smp, v.uv - h, 0.0).rgb);
  c += 2.0 * (textureSampleLevel(src, smp, v.uv + vec2f(h.x, -h.y), 0.0).rgb + textureSampleLevel(src, smp, v.uv + vec2f(-h.x, h.y), 0.0).rgb);
  return vec4f(c / 12.0, 1.0);
}
`

export const COMPOSITE_WGSL = POST_VS + /* wgsl */ `
struct K { aspect: f32, flash: f32, vignette: f32, dim: f32, flashCol: vec3f, time: f32, bloom: f32, exposure: f32, grain: f32, smoothing: f32 }
@group(0) @binding(0) var<uniform> k: K;
@group(0) @binding(1) var world: texture_2d<f32>;
@group(0) @binding(2) var bloomTex: texture_2d<f32>;
@group(0) @binding(3) var smp: sampler;
const LUMA = vec3f(0.3, 0.59, 0.11);
// Filmic curve (Narkowicz's ACES fit): deep darks, a soft shoulder.
fn film(x: vec3f) -> vec3f { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), vec3f(0.0), vec3f(1.0)); }
// Edge smoothing for the rungs drawn with one sample (after FXAA by T. Lottes):
// where neighbours differ strongly, blend along the edge. Works on compressed
// light, so a bright pixel cannot smear over its neighbours.
fn tapWorld(uv: vec2f) -> vec3f {
  let c = textureSampleLevel(world, smp, uv, 0.0).rgb;
  return c / (1.0 + dot(c, LUMA));
}
fn smoothed(uv: vec2f) -> vec3f {
  let px = 1.0 / vec2f(textureDimensions(world));
  let c = tapWorld(uv);
  let m = dot(c, LUMA);
  let nw = dot(tapWorld(uv - px), LUMA);
  let se = dot(tapWorld(uv + px), LUMA);
  let ne = dot(tapWorld(uv + vec2f(px.x, -px.y)), LUMA);
  let sw = dot(tapWorld(uv + vec2f(-px.x, px.y)), LUMA);
  let lo = min(m, min(min(nw, ne), min(sw, se)));
  let hi = max(m, max(max(nw, ne), max(sw, se)));
  var o = c;
  if (hi - lo > max(0.03, hi * 0.14)) {
    var dir = vec2f(sw + se - nw - ne, nw + sw - ne - se);
    dir = clamp(dir / (min(abs(dir.x), abs(dir.y)) + max((nw + ne + sw + se) * 0.03, 0.008)), vec2f(-6.0), vec2f(6.0)) * px;
    let near = 0.5 * (tapWorld(uv - dir / 6.0) + tapWorld(uv + dir / 6.0));
    let wide = 0.5 * near + 0.25 * (tapWorld(uv - dir * 0.5) + tapWorld(uv + dir * 0.5));
    let l = dot(wide, LUMA);
    o = select(wide, near, l < lo || l > hi);
  }
  return o / max(1.0 - dot(o, LUMA), 1e-3);
}
@fragment fn fs(v: VO) -> @location(0) vec4f {
  var c: vec3f;
  if (k.smoothing > 0.5) { c = smoothed(v.uv); } else { c = textureSampleLevel(world, smp, v.uv, 0.0).rgb; }
  c += textureSampleLevel(bloomTex, smp, v.uv, 0.0).rgb * k.bloom;
  let q = (v.uv - vec2f(0.5, 0.55)) * vec2f(min(k.aspect, 1.0), 1.0) * 2.0;
  let r = length(q);
  c *= k.exposure * k.dim * (1.0 - (0.28 + 0.72 * k.vignette) * smoothstep(0.35, 1.3, r));
  c += k.flashCol * k.flash * 0.6 * (1.0 - 0.5 * smoothstep(0.0, 1.2, r));
  // Very bright colours drift to white instead of clipping to a flat primary.
  let l = dot(c, LUMA);
  c = mix(c, vec3f(l), 0.35 * smoothstep(1.0, 8.0, l));
  c = pow(film(c), vec3f(1.0 / 2.2));
  // Fine grain also removes banding in the dark gradients.
  let n = fract(sin(dot(v.pos.xy + fract(k.time) * 61.0, vec2f(12.9898, 78.233))) * 43758.5453) - 0.5;
  return vec4f(c + n * (k.grain * (1.0 - 0.6 * l) + 1.0 / 255.0), 1.0);
}
`
