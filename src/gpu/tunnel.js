// The kaleidoscope tunnel of the harmony's colours (docs/design-cards/flow-and-tunnel.md,
// luminous-depth.md): six walls of dark glass lit by the chord. Two parts: the
// low-resolution field pass, and the part of the sky shader that reads it.
import { U_WGSL } from './common.js'

// Field pass: two flow values on the tunnel's walls, at low resolution: across
// half a face (every face mirrors it) and along the depth. The sky maps each
// pixel onto the walls and reads it. Noise comes from the baked texture
// (src/gpu/noisetex.js): 4 lookups, 2 at low detail.
export const FIELD_WGSL = U_WGSL + /* wgsl */ `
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
  // (texture v = z / (z + 1), most of it for the near walls), streaming toward the viewer with the journey.
  let tv = min(1.0 - v.uv.y, 0.95);
  let z = tv / (1.0 - tv);
  // Stretched along the flight, so the light hangs in long folds.
  let q = vec2f(v.uv.x * 1.5, z * 1.3 + u.rw.w * 12.5);
  var w1 = vec2f(0.5);
  if (u.lm.w > 0.5) {
    w1 = vec2f(nt(q * vec2f(0.8, 0.9) + vec2f(0.0, t * 0.06)), nt(q * vec2f(0.9, 0.7) + vec2f(5.2, -t * 0.05)));
  }
  let f = nt(q * vec2f(1.0, 0.8) + w1 * 1.9 + vec2f(t * 0.05, 0.0));
  let g = nt(q * vec2f(1.3, 0.9) - w1.yx * 1.6 + vec2f(9.7, t * 0.04));
  return vec4f(f, g, 0.0, 1.0);
}
`

// Part of the sky shader, which declares fieldTex and fieldSamp.
export const TUNNEL_WGSL = /* wgsl */ `
const TUNNEL_FACES = 6.0;
// Silk: fibres of light running along the flight, gathered where the flow f is
// high. as1 holds them to the wall, so they sway but never close into loops.
fn silk(f: f32, as1: f32, n: f32, fine: f32) -> f32 {
  let body = sstep(0.42, 0.9, f);
  let c1 = 0.5 + 0.5 * cos((as1 * n + f * 2.2) * 6.2831853);
  let c5 = c1 * c1 * c1 * c1 * c1;
  // The band's light: silk, a wide soft glow of lamps, or hair-thin lines.
  var fibre = c5 * c5;
  var veil = 0.3;
  if (STYLED) {
    let st = sStuff();
    fibre = mix(mix(fibre, 0.55 * c1, st.x), 1.7 * fibre * fibre * fibre, st.y);
    veil -= 0.2 * st.y;
  }
  return body * (veil + fine * 1.1 * fibre) + 0.03 * f;
}
// Lays the tunnel over base. x, y: screen heights from the vanishing point; laneK:
// 1 where the beings arrive and must stand out; ab: abstraction 0..1. At low
// abstraction only faint veils show, high in the air; the glass closes in later.
fn tunnel(base: vec3f, x: f32, y: f32, laneK: f32, ab: f32, px: f32) -> vec3f {
  let ang = atan2(y, x) + u.time * 0.03 + u.c2.w * 0.3;
  let a = fract(ang * (TUNNEL_FACES / 6.2831853)) - 0.5;
  let th = a * (6.2831853 / TUNNEL_FACES);
  let r = max(length(vec2f(x, y)), 1e-4);
  // Depth of the wall seen through this pixel; the walls breathe with onsets.
  let apothem = r * cos(th);
  let z = 0.16 * (1.0 + 0.04 * u.pulse) / apothem;
  let s = tan(th) / tan(3.14159265 / TUNNEL_FACES);
  let as1 = abs(s);
  let glass = sstep(0.35, 0.92, ab);
  // Panes: three across a face, their ribs streaming with the journey.
  let rp = z * 1.9 + u.rw.w * 18.3;
  let lp = as1 * 1.5 + 0.5;
  let pane = vec2f(floor(lp), floor(rp));
  let rnd = rand4(pane);
  let ph = rnd.x;
  // Every pane bends the light behind it a little differently.
  let fp = vec2f(fract(lp), fract(rp)) - 0.5;
  let bend = (rnd.xy - 0.5) * 0.3 * glass;
  let zb = max(z * (1.0 + bend.y * 0.6), 0.0);
  let fg = textureSampleLevel(fieldTex, fieldSamp, vec2f(as1 * 0.96 + bend.x, zb / (zb + 1.0)), 0.0).rg;
  // The silk, one per tone of the chord; the third shows between the others.
  let fine = glass * exp(-z * 0.5);
  let v0 = silk(fg.x, as1, 5.0, fine);
  let v1 = silk(fg.y, as1, 7.0, fine);
  let v2 = silk(1.05 - 0.55 * (fg.x + fg.y), as1, 4.0, fine) * 0.7;
  // Deeper than the chord's display colours, so the bright folds keep their hue.
  let k0 = u.c0.rgb * u.c0.rgb;
  let k1 = u.c1.rgb * u.c1.rgb;
  let k2 = u.c2.rgb * u.c2.rgb;
  let cloth = k0 * v0 + k1 * v1 + k2 * v2;
  let fog = exp(-z * 0.2);
  let flow = u.c1.w;
  let calm = 1.0 - 0.72 * laneK;
  // Low abstraction: aurora in the upper air. High: all around.
  let air = mix(sstep(0.06, 0.4, y), 1.0, glass);
  var light = cloth * mix(0.32, 0.38 + 0.2 * u.pulse, glass) * mix(1.0, sstep(0.1, 0.8, z), 0.6 * glass) * fog * air * calm;
  if (glass > 0.001) {
    let tint = mix(mix(k0, k1, ph), k2, 0.35 * as1);
    // Dark glass: a faint body colour, a sheen across each pane, and single
    // panes that take the music's onsets.
    let chosen = sstep(0.72, 1.0, rnd.z);
    let sheen = sstep(-0.55, 0.6, fp.x * (ph - 0.3) * 1.6 + fp.y * 0.8);
    var wall = (u.top.rgb + tint * 0.1) * (0.08 + 0.3 * sheen);
    // A lit pane glows from its rim inward, never as a flat tile.
    let rim = max(abs(fp.x), abs(fp.y)) * 2.0;
    wall += tint * chosen * (0.04 + 0.4 * u.pulse) * (0.12 + 0.88 * rim * rim * rim) * (0.3 + 0.7 * sheen);
    // Ribs: thin, anti-aliased by their width on screen.
    let rd = abs(fract(rp + 0.5) - 0.5);
    let rw = z * px / apothem * 2.4 + 1e-4;
    let ring = (1.0 - sstep(0.0, rw * 1.4, rd)) + 0.18 * exp(-rd * 22.0);
    let ld = abs(fract(lp + 0.5) - 0.5);
    let lw = min(3.6 * px / r, 0.12);
    let line = 1.0 - sstep(0.0, lw, ld);
    let edge = (1.0 - sstep(0.0, lw * 1.6, 1.0 - as1)) + 0.22 * exp(-(1.0 - as1) * 16.0);
    let far = 1.0 - sstep(0.25, 0.7, rw);
    wall += mix(k1, k2, as1) * ring * far * (0.16 + 0.55 * u.pulse) * (1.0 + 0.6 * flow);
    wall += tint * line * 0.12 + mix(k0, k2, 0.5) * edge * (0.1 + 0.12 * u.pulse);
    // The pulse's wave runs along the walls.
    if (STYLED && sMotion().w > 0.0) { wall += mix(k1, k2, as1) * styleWave(z * 0.3) * 0.7; }
    light += wall * glass * fog * calm;
  }
  var col = base * (1.0 - 0.95 * glass) + light * (1.0 + 0.35 * flow * u.pulse) * sstep(0.0, 0.15, ab);
  // The heart, where everything comes from: a small lit opening.
  let heart = mix(u.glow.rgb, (u.c0.rgb + u.c1.rgb + u.c2.rgb) * 0.33, 0.5);
  col += heart * (exp(-r * 26.0) * 0.5 + exp(-r * 9.0) * 0.05) * glass * (0.7 + 0.3 * u.pulse);
  return col;
}
`
