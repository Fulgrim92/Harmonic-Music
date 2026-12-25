// The Singularity: a black sun with its ring of fire, bent stars, and a plain
// ruled with lines that all fall toward it. Same shape as realm-genesis.js.
import { SCN_ARCH, SCN_SHARD, SCN_TREE, SCN_TUFT } from '../game/scenery.js'
import { createRng, rngNext } from '../music/rng.js'
import { createMesh, addTube, addCrystal, addBlob } from './meshkit.js'

// Mesh parts, read by grv_mat: 0 black glass, 1 seam of ember, 2 orbit, 3 bead on an orbit.
export const SINGULARITY_WGSL = /* wgsl */ `
const GRV_AT = vec2f(0.0, 0.27);
const GRV_R: f32 = 0.066;
fn grv_ember(k: f32) -> vec3f { return mix(u.glow.rgb * vec3f(1.0, 0.45, 0.25), u.glow.rgb * 0.8 + vec3f(0.55, 0.4, 0.28), k); }
fn grv_sky(x: f32, y: f32, detail: bool) -> vec3f {
  let aw = 0.35 + 0.65 * u.fx.x;
  var col = mix(fogColour() * 0.9, u.top.rgb * 0.25, sstep(0.0, 0.24, y));
  col += grv_ember(0.0) * exp(-y * 20.0) * 0.12 * aw;
  // Light from behind the sun arrives bent around it.
  let q = vec2f(x, y) - GRV_AT;
  let r2 = max(dot(q, q), 0.0001);
  let p = q * (1.0 - 1.7 * GRV_R * GRV_R / r2);
  // Two arms of dust winding in.
  let r = sqrt(r2);
  let arm = n2(vec2f(atan2(q.y, q.x) * 0.955 + 2.2 * log(r) + u.time * 0.02, r * 9.0) * 2.0);
  col += (grv_ember(0.1) * 0.35 + u.top.rgb * 1.6) * arm * arm * arm * exp(-r * 4.5) * 0.45 * aw;
  if (detail && y > 0.02) {
    let sp = p * 46.0 + 80.0;
    let id = floor(sp);
    let rn = rand4(id);
    let at = fract(sp) - 0.5 - 0.6 * (rn.yz - 0.5);
    let st = step(0.55, rn.x) * exp(-dot(at, at) * 230.0) * (0.12 + 2.4 * p14(rn.w));
    col += mix(vec3f(0.7, 0.8, 1.0), vec3f(1.0, 0.75, 0.5), rn.z) * st * sstep(0.02, 0.12, y) * aw;
  }
  return col;
}
// The black sun: shadow, ring of light, and the disc in front of and above it.
fn grv_landmark(col: vec3f, x: f32, y: f32) -> vec3f {
  let k = u.lm2.y;
  let q = vec2f(x, y - GRV_AT.y + (1.0 - k) * 0.35);
  let r = length(q) / GRV_R;
  if (r > 5.0) { return col; }
  var c = mix(vec3f(0.0), col, sstep(0.97, 1.03, r));
  // The far side of the disc, lifted over the top (and faintly under the foot) by the bending.
  let swirl = 0.55 + 0.45 * sin(atan2(q.y, q.x) * 5.0 + u.time * 0.9 + r * 5.0);
  let hot = 0.75 + 0.7 * u.pulse;
  let doppler = 1.0 - 0.55 * clamp(q.x / GRV_R / 2.6, -1.0, 1.0);
  let lift = exp(-abs(r - 1.32) * 5.5) * step(1.0, r) * sstep(-0.9, 0.5, q.y / GRV_R + 0.2);
  c += grv_ember(0.55) * lift * (0.35 + 0.35 * swirl) * hot * doppler * k;
  c += grv_ember(1.0) * exp(-abs(r - 1.045) * 34.0) * 1.1 * hot * k;
  // The near side, seen almost on edge.
  let e = vec2f(q.x, q.y * 8.5 + 0.02 * q.x) / GRV_R;
  let er = length(e);
  let ring = sstep(1.25, 1.6, er) * sstep(3.9, 2.0, er);
  let lines = 0.6 + 0.4 * sin(er * 15.0 - u.time * 1.4) * sin(er * 6.3 + 1.0);
  let front = select(step(1.0, r), 1.0, q.y < 0.0);
  c += mix(grv_ember(0.0), grv_ember(1.0), sstep(3.2, 1.4, er)) * ring * lines * front * hot * doppler * k * 1.1;
  return c + grv_ember(0.1) * exp(-r * 1.1) * 0.16 * k * step(1.0, r);
}
fn grv_ground(g: Ground) -> vec4f {
  let w = 0.9 + 6.0 * g.d;
  // The rulings bend inward as they near the sun.
  let pull = 1.0 + 0.35 * sstep(0.1, 1.3, g.d);
  let X = g.X * pull;
  let dx = abs(fract(X * 1.6 + 0.5) - 0.5) / 1.6;
  let dz = abs(fract(g.Z * 9.0 + 0.1 * X * X) - 0.5) / 9.0;
  var line = sstep(0.006 + w * 0.0055, 0.0, dx) * 0.8;
  line += sstep(0.0012 + w * w * 0.0007, 0.0, dz) * 0.8 * exp(-w * 0.12);
  // Weight runs along them toward the horizon.
  let run = p3(0.5 + 0.5 * sin((g.Z - u.rw.w) * 20.0 - u.time * 2.2));
  let rough = n2(vec2f(g.X * 7.0, g.Z * 75.0));
  var c = u.ground.rgb * (0.4 + 0.9 * rough) + grv_ember(0.15) * line * (0.05 + 0.2 * run + 0.28 * u.pulse) * (0.35 + 0.65 * u.fx.x);
  // Cracks with ember in them, away from the way.
  let cr = abs(n2(vec2f(g.X * 2.2 + 9.0, g.Z * 21.0)) - 0.5);
  c += grv_ember(0.2) * sstep(0.018, 0.0, cr) * 0.35 * sstep(1.05, 1.5, abs(g.X)) * g.near * (0.5 + u.pulse);
  // The disc's light on the glass.
  c += grv_ember(0.3) * exp(-g.x * g.x * 60.0) * exp(g.y * 5.5) * (0.13 + 0.15 * u.pulse);
  return vec4f(c, 0.55 * (1.0 - 0.4 * rough));
}
fn grv_move(l: vec3f, part: f32, va: f32) -> vec3f {
  var o = l;
  // What floats, trembles with the bass.
  o.y += 0.03 * sin(u.time * 0.8 + va * 37.0) * step(0.4, l.y) + 0.02 * u.pulse * step(1.5, part);
  return o;
}
fn grv_mat(m: Mat) -> vec3f {
  let wake = 0.35 + 0.65 * u.fx.x;
  let part = i32(m.part + 0.5);
  if (part == 1) { return grv_ember(m.glow) * (0.5 + 1.8 * u.pulse) * wake; }
  if (part == 2) {
    let run = p3(0.5 + 0.5 * sin(m.p.x * 2.6 + m.p.y * 3.0 - u.time * 1.3 + m.va * 20.0));
    return lit(m, vec3f(0.03, 0.026, 0.03), 0.2) + grv_ember(0.4) * m.glow * (0.15 + 0.9 * run + 0.7 * u.pulse) * wake;
  }
  if (part == 3) { return grv_ember(0.9) * (0.9 + 1.4 * u.pulse) * wake; }
  let r = reflect(-m.v, m.n);
  let env = grv_ember(0.3) * pow(max(r.z, 0.0), 5.0) * 0.9 + u.top.rgb * 0.8 * max(r.y, 0.0);
  let fr = 0.06 + 0.94 * pow(1.0 - max(dot(m.n, m.v), 0.0), 4.0);
  return lit(m, vec3f(0.014, 0.012, 0.018), 0.16) + env * fr + grv_ember(0.0) * pow(m.glow, 3.0) * (0.12 + 0.35 * u.pulse) * wake;
}
`

// Orbits broken open where the way passes under them.
function singularityOrbits(v) {
  const m = createMesh()
  const rng = createRng(9300 + v)
  const rnd = (a, b) => a + (b - a) * rngNext(rng)
  for (let k = 0; k < 3; k++) {
    const r = 1.45 + 0.24 * k
    const from = -0.2 + rnd(0, 0.5) + (v ? 0.5 : 0)
    const to = Math.PI * (k === 1 ? 1.05 : 0.8) + rnd(0, 0.4)
    const tilt = (k - 1) * 0.5 + rnd(-0.12, 0.12)
    const at = (a) => [r * Math.cos(a), Math.max(0.03, 0.75 + r * Math.sin(a) * 1.02), tilt * r * Math.sin(a) + 0.15 * Math.cos(a)]
    const n = 30
    const path = Array.from({ length: n + 1 }, (_, i) => at(from + ((to - from) * i) / n))
    const o = { part: 2, stage: 0.05 + 0.18 * k, pivot: at((from + to) / 2) }
    addTube(m, path, path.map((_, i) => 0.012 + 0.026 * Math.sin((Math.PI * i) / n)), 5, o, { glows: path.map((_, i) => 0.25 + 0.75 * (i / n)) })
    for (let b = 0; b < 2; b++) addBlob(m, at(from + (to - from) * rnd(0.2, 0.95)), [0.05, 0.05, 0.05].map((x) => x * rnd(0.7, 1.4)), 5, 8, { ...o, part: 3, glow: 1 })
  }
  return m
}

// Slabs of black glass, leaning together, with a seam of ember in the tallest.
function singularityMonolith(v) {
  const m = createMesh()
  const n = 3 + v
  for (let k = 0; k < n; k++) {
    const a = k * 2.2 + v
    const r = k === 0 ? 0 : 0.26
    const h = k === 0 ? 2.2 : 0.8 + 0.5 * Math.abs(Math.sin(k * 2.1 + v))
    const lean = k === 0 ? [0.1, 0.05] : [-0.16 * Math.cos(a), -0.16 * Math.sin(a)]
    addCrystal(m, [r * Math.cos(a), 0, r * Math.sin(a)], h, h * 0.9, 0.15 - 0.02 * k, 0.09, 4, lean, k > 1 ? { stage: 0.15 * k, pivot: [r * Math.cos(a), 0, r * Math.sin(a)] } : {}, 0.95, 0.05)
    if (k === 0) for (const s of [-1, 1]) addTube(m, [[s * 0.1, 0.1, -s * 0.1], [0.11 + s * 0.085, 1.1, 0.055 - s * 0.085], [0.2 + s * 0.07, 1.95, 0.1 - s * 0.07]], [0.014, 0.012, 0.005], 3, { part: 1 }, { glows: [0.1, 0.5, 1] })
  }
  return m
}

export const SINGULARITY_MESHES = [
  { kind: SCN_ARCH, variants: 2, build: singularityOrbits },
  { kind: SCN_TREE, variants: 3, build: singularityMonolith },
  // Rocks held in the air around a spark.
  { kind: SCN_SHARD, variants: 2, build: (v) => {
    const m = createMesh()
    addBlob(m, [0, 1, 0], [0.07, 0.07, 0.07], 5, 8, { part: 3, glow: 1 })
    for (let k = 0; k < 7; k++) {
      const a = k * 2.4 + v
      const r = 0.24 + 0.05 * k
      const s = 0.07 + 0.09 * Math.abs(Math.sin(k * 1.7 + v))
      addBlob(m, [r * Math.cos(a), 1 + 0.35 * Math.sin(k * 2.9 + v), r * Math.sin(a)], [s, s * 1.3, s * 0.8], 3, 5, {}, (d) => 1 + 0.3 * Math.sin(d[0] * 5 + k) * Math.cos(d[1] * 4 + k))
    }
    return m
  } },
  // Splinters standing in the plain.
  { kind: SCN_TUFT, variants: 2, build: (v) => {
    const m = createMesh()
    for (let k = 0; k < 6; k++) {
      const a = k * 2.4 + v * 1.3
      const h = 0.3 + 0.6 * Math.abs(Math.sin(k * 1.9 + v + 0.7))
      addCrystal(m, [0.17 * Math.cos(a), 0, 0.17 * Math.sin(a)], h, h * 0.4, 0.05, 0.045, 3, [0.3 * Math.cos(a), 0.3 * Math.sin(a)], {}, 1, 0)
    }
    return m
  } },
]
