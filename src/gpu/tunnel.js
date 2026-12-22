// The kaleidoscope tunnel of the harmony's colours (docs/design-cards/flow-and-tunnel.md):
// the low-resolution field pass, and the part of the sky shader that reads it.
import { U_WGSL } from './common.js'

// Field pass: the colour field's two flow values on the kaleidoscope tunnel's
// walls, at low resolution: across half a face (every face mirrors it) and along
// the depth. The sky maps each pixel onto the walls and reads it. Noise comes
// from the baked texture (src/gpu/noisetex.js).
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


// Part of the sky shader, which declares fieldTex and fieldSamp.
export const TUNNEL_WGSL = /* wgsl */ `
const TUNNEL_FACES = 6.0;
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


// Lays the tunnel over col. x, y: screen heights from the vanishing point; laneK:
// 1 where the beings arrive and must stand out; ab: abstraction 0..1.
fn tunnel(base: vec3f, x: f32, y: f32, laneK: f32, ab: f32) -> vec3f {
  var col = base;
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
  return col;
}
`
