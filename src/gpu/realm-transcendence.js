// Transcendence: a sea of clouds in full gold light, everything in its place.
// The flowers of Genesis stand here grown. Same shape as realm-genesis.js.
import { SCN_ARCH, SCN_FILAMENT, SCN_TUFT } from '../game/scenery.js'
import { createMesh, addTube, addBlob, MESH_FLOATS } from './meshkit.js'
import { GENESIS_MESHES } from './realm-genesis.js'

// Mesh parts, read by tra_mat: 1 stalk, 2 petal, 3 and 4 hoops (all as in Genesis),
// 5 gold ring, 6 lamp.
export const TRANSCENDENCE_WGSL = /* wgsl */ `
const TRA_SUN = vec2f(0.0, 0.085);
const TRA_R: f32 = 0.078;
fn tra_gold(k: f32) -> vec3f { return mix(u.glow.rgb * vec3f(1.0, 0.62, 0.3), u.glow.rgb * 0.6 + vec3f(0.45, 0.36, 0.22), k); }
fn tra_light(x: f32, y: f32) -> vec3f {
  let aw = 0.4 + 0.6 * u.fx.x;
  let q = vec2f(x, y) - TRA_SUN;
  let r = length(q);
  var col = mix(fogColour() * 0.9, u.top.rgb * 0.62, sstep(0.0, 0.5, y));
  col += tra_gold(0.1) * (exp(-r * 7.0) * 0.42 + exp(-y * 12.0) * 0.16) * aw;
  return col;
}
fn tra_sky(x: f32, y: f32, detail: bool) -> vec3f {
  let aw = 0.4 + 0.6 * u.fx.x;
  var col = tra_light(x, y);
  let q = vec2f(abs(x), y - TRA_SUN.y);
  let r = length(q);
  let an = atan2(q.x, q.y);
  // Ordered rays, the same on both sides, breathing in turn.
  let ray = pow(0.5 + 0.5 * cos(an * 28.0), 5.0) * (0.6 + 0.4 * sin(u.time * 0.35 + floor(an * 4.4564 + 0.5) * 2.4));
  col += tra_gold(0.4) * ray * exp(-r * 4.2) * sstep(TRA_R, 0.16, r) * (0.22 + 0.2 * u.pulse) * aw;
  // Rings of the way that was travelled, one for each world.
  for (var i = 1; i < 8; i++) {
    let R = TRA_R + 0.052 * f32(i) + 0.003 * sin(u.time * 0.5 - f32(i) * 0.8);
    let e = abs(r - R);
    col += mix(tra_gold(0.6), chordTint(fract(f32(i) * 0.37)), 0.3) * (exp(-e * 900.0) * 0.28 + exp(-e * 90.0) * 0.03) * (0.5 + 0.8 * u.pulse) * (1.0 - 0.09 * f32(i)) * aw;
  }
  // Long clouds, lit from below.
  if (detail && y < 0.3) {
    let c = sstep(0.55, 0.9, n2(vec2f(x * 3.0 + u.time * 0.005, y * 42.0))) * sstep(0.0, 0.04, y) * sstep(0.3, 0.12, y);
    col = mix(col, tra_gold(0.25) * 0.42 + u.top.rgb * 0.3, c * 0.45);
  }
  return col;
}
// The sun of the end, with seven lights around it.
fn tra_landmark(col: vec3f, x: f32, y: f32) -> vec3f {
  let k = u.lm2.w;
  let q = vec2f(x, y - TRA_SUN.y + (1.0 - k) * 0.2);
  let r = length(q);
  if (r > 0.22) { return col; }
  let R = TRA_R * (0.55 + 0.45 * k);
  let disc = sstep(R + 0.001, R - 0.001, r);
  var c = mix(col, tra_gold(0.55 + 0.4 * sstep(-R, R, q.y)) * (1.15 + 0.3 * u.pulse), disc);
  c += tra_gold(1.0) * exp(-abs(r - R) * 200.0) * 0.35 * k;
  // Seven, evenly set: the middle one stands at the top.
  let a = atan2(q.x, q.y) / 6.2832 * 7.0;
  let id = floor(a + 0.5);
  let arc = vec2f((a - id) * 6.2832 / 7.0 * r, r - R * 1.62);
  let on = 0.55 + 0.45 * sin(u.time * 0.8 + id * 0.9);
  c += tra_gold(1.0) * (exp(-dot(arc, arc) * 30000.0) * 2.0 + exp(-length(arc) * 90.0) * 0.18) * (0.6 + 0.5 * on + 0.6 * u.pulse) * k;
  return c;
}
// Clouds as far as one can see, with the light lying along their tops.
fn tra_ground(g: Ground) -> vec4f {
  let q = vec2f(g.X * 1.5, g.Z * 15.0);
  let a = n2(q + vec2f(u.time * 0.02, 0.0));
  let b = n2(q * 2.7 + vec2f(-u.time * 0.03, a * 1.6));
  let h = a * 0.65 + b * 0.35;
  let up = n2(q + vec2f(u.time * 0.02, 0.22)) * 0.65 + b * 0.35;
  // A second, smaller billow on top.
  let puff = n2(q * 6.1 + vec2f(b * 1.3, u.time * 0.04));
  // Crests face the sun, hollows are deep and cool.
  let face = clamp((h - up) * 3.2 + 0.4 + (puff - 0.5) * 0.5 * g.near, 0.0, 1.0);
  var c = mix(u.top.rgb * vec3f(0.5, 0.42, 0.5) + tra_gold(0.0) * 0.03, tra_gold(0.25) * 0.6, face * (0.25 + 0.75 * h));
  c += tra_gold(0.8) * p3(face) * h * 0.24 * (0.6 + 0.6 * u.pulse) * (0.4 + 0.6 * u.fx.x);
  // Between them, still water that holds the sky.
  let lake = sstep(0.42, 0.3, h) * sstep(1.4, 0.9, abs(g.X));
  c = mix(c, tra_light(g.x, -g.y) * 0.7, lake * 0.8);
  c += tra_gold(0.6) * exp(-g.x * g.x * 38.0) * exp(g.y * 4.5) * (0.13 + 0.14 * u.pulse);
  return vec4f(c, 0.55 * lake);
}
fn tra_move(l: vec3f, part: f32, va: f32) -> vec3f {
  if (part > 4.5) { return l + vec3f(0.0, 0.03 * sin(u.time * 0.6 + va * 20.0) * step(5.5, part), 0.0); }
  let b = l.y * l.y * 0.018;
  return l + vec3f(b * sin(u.time * 0.55 + va * 40.0), 0.0, b * cos(u.time * 0.45 + va * 23.0));
}
fn tra_mat(m: Mat) -> vec3f {
  let wake = 0.45 + 0.55 * u.fx.x;
  let fr = pow(1.0 - max(dot(m.n, m.v), 0.0), 3.0);
  let beat = 0.7 + 0.9 * u.pulse;
  if (m.part > 5.5) { return tra_gold(1.0) * (0.75 + 0.5 * max(dot(m.n, m.v), 0.0)) * beat * wake; }
  if (m.part > 4.5) {
    // Brushed gold: it mirrors the light ahead and the sky above.
    let r = reflect(-m.v, m.n);
    let env = tra_gold(0.5) * (0.25 + 1.3 * pow(max(r.z, 0.0), 4.0)) + u.top.rgb * max(r.y, 0.0);
    return env * vec3f(1.0, 0.8, 0.5) * (0.45 + 0.5 * fr) + tra_gold(0.3) * m.glow * beat * 0.5 * wake;
  }
  if (m.part < 1.5) {
    let rise = exp(-abs(fract(m.p.y * 0.22 - u.time * 0.12 + m.va) - 0.5) * 14.0);
    return lit(m, vec3f(0.12, 0.1, 0.08), 0.35) + tra_gold(0.6) * (m.glow * 0.45 * beat + rise * 0.6) * wake;
  }
  if (m.part < 2.5) {
    // Petals: white, with the sun behind them.
    let thru = 0.35 + 0.65 * abs(dot(m.n, vec3f(0.0, 0.25, 0.97)));
    return (tra_gold(0.9) * (0.2 * thru + m.glow * m.glow * 1.2 * beat) + chordTint(m.va) * 0.12 * m.glow) * wake + tra_gold(0.5) * fr * 0.4;
  }
  return tra_gold(0.8) * (0.4 + m.glow) * beat * wake;
}
`

export const TRANSCENDENCE_MESHES = [
  // Two rings over the way, one within the other, with a lamp at the crown.
  { kind: SCN_ARCH, variants: 2, build: (v) => {
    const m = createMesh()
    const hoop = (rx, ry, z, thick, sides, o) => {
      const n = 36
      const path = Array.from({ length: n + 1 }, (_, k) => { const a = Math.PI * (k / n); return [rx * Math.cos(a), 0.01 + ry * Math.pow(Math.sin(a), 0.85), z] })
      addTube(m, path, path.map(() => thick), sides, o, { glows: path.map((_, k) => 0.15 + 0.85 * Math.pow(Math.sin((Math.PI * k) / n), 3)) })
    }
    hoop(1.38, 2.35, 0, 0.034, 6, { part: 5 })
    hoop(1.24, 2.18, 0.05, 0.012, 4, { part: 5 })
    if (v) hoop(1.55, 2.55, -0.05, 0.014, 4, { part: 5, stage: 0.4, pivot: [0, 2.4, 0] })
    addBlob(m, [0, 2.56, 0], [0.07, 0.09, 0.07], 6, 9, { part: 6, glow: 1 })
    for (let k = 0; k < 7; k++) {
      const a = Math.PI * (0.2 + 0.1 * k)
      addBlob(m, [1.24 * Math.cos(a), 0.01 + 2.18 * Math.pow(Math.sin(a), 0.85) - 0.09, 0.05], [0.026, 0.036, 0.026], 4, 6, { part: 6, glow: 1, stage: 0.2 + 0.07 * k, pivot: [1.24 * Math.cos(a), 2.18 * Math.pow(Math.sin(a), 0.85), 0.05] })
    }
    return m
  } },
  // The flowers of the first world, fully open.
  { kind: SCN_FILAMENT, variants: 3, build: (v) => {
    const m = GENESIS_MESHES[0].build(v)
    for (let o = 3; o < m.v.length; o += MESH_FLOATS) m.v[o] = -1
    return m
  } },
  // Lamps on low stems, in threes.
  { kind: SCN_TUFT, variants: 2, build: (v) => {
    const m = createMesh()
    for (let k = 0; k < 3; k++) {
      const a = k * 2.0944 + v
      const h = 0.5 + 0.22 * k
      const p = [0.16 * Math.cos(a), h, 0.16 * Math.sin(a)]
      addTube(m, [[p[0] * 0.5, 0, p[2] * 0.5], [p[0], h * 0.6, p[2]], p], [0.014, 0.01, 0.006], 4, { part: 1 }, { glows: [0, 0.1, 0.6] })
      addBlob(m, [p[0], h + 0.07, p[2]], [0.055, 0.08, 0.055], 6, 8, { part: 6, glow: 1 })
    }
    return m
  } },
]
