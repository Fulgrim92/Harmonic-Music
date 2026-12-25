// The Impossible Garden: pale terraces at rose dusk, a second garden hanging
// upside down overhead, and gates that cannot be built. Same shape as
// realm-genesis.js.
import { SCN_ARCH, SCN_SHARD, SCN_TREE, SCN_TUFT } from '../game/scenery.js'
import { createMesh, addBox, addBlob, addFace, addTube } from './meshkit.js'

// Mesh parts, read by gar_mat: 0 stone, 1 hedge, 2 line of light, 3 a side of an
// impossible figure (glow 0, 0.5 or 1 = which of its three tones).
export const GARDEN_WGSL = /* wgsl */ `
// The three tones of the stone, as if three lights stood at right angles.
fn gar_tone(k: f32) -> vec3f {
  let a = u.glow.rgb * 0.34 + vec3f(0.3, 0.31, 0.26);
  let b = u.glow.rgb * vec3f(0.34, 0.24, 0.2) + vec3f(0.03, 0.02, 0.04);
  let c = u.top.rgb * vec3f(0.35, 0.8, 0.75) + vec3f(0.0, 0.03, 0.035);
  return mix(mix(c, b, sstep(0.2, 0.3, k)), a, sstep(0.7, 0.8, k));
}
// The bar of three right angles: which side is seen at p (0, 1, 2), or -1. r: the
// opening's inner radius, t: half a bar's width.
fn gar_tribar(p: vec2f, r: f32, t: f32) -> f32 {
  let d = vec3f(-p.y, 0.5 * p.y + 0.8660254 * p.x, 0.5 * p.y - 0.8660254 * p.x);
  for (var k = 0; k < 3; k++) {
    let a = d[k];
    let b = d[(k + 1) % 3];
    let c = d[(k + 2) % 3];
    if ((a > r && a < r + t && b < r + 2.0 * t && c < r) || (b > r + t && b < r + 2.0 * t && a < r + t && c < r + t)) { return f32(k); }
  }
  return -1.0;
}
// Squares of lawn and stone; soft where they are smaller than a pixel.
fn gar_check(X: f32, Z: f32, soft: f32) -> f32 {
  // Triangle waves, so that the corners stay corners.
  let a = abs(fract(X) * 2.0 - 1.0) - 0.5;
  let b = abs(fract(Z * 5.25) * 2.0 - 1.0) - 0.5;
  let s = sign(a * b) * min(abs(a), abs(b));
  return mix(0.5, sstep(-0.012 - soft * 0.4, 0.012 + soft * 0.4, s), clamp(1.0 - soft * 0.9, 0.0, 1.0));
}
fn gar_sky(x: f32, y: f32, detail: bool) -> vec3f {
  let aw = 0.35 + 0.65 * u.fx.x;
  var col = mix(fogColour(), u.top.rgb * 0.75, sstep(0.0, 0.36, y));
  col += u.glow.rgb * (exp(-y * 9.0) * 0.3 + exp(-length(vec2f(x, y - 0.05)) * 7.0) * 0.16) * aw;
  // A city of terraces far off, three rows deep, each roof catching the light.
  if (y < 0.15) {
    for (var i = 0; i < 3; i++) {
      let f = f32(i);
      let q = x * (15.0 + 7.0 * f) + 4.0 * f;
      let h = (0.13 - 0.04 * f) * floor(rand4(vec2f(floor(q) + 60.0, f + 3.0)).x * 5.0 + 0.5) * 0.2 + 0.006;
      let on = sstep(0.0008, -0.0008, y - h);
      let side = select(0.0, 0.5, fract(q) > 0.45);
      let c = mix(gar_tone(select(side, 1.0, y > h - 0.006)) * 0.8, fogColour(), 0.62 - 0.17 * f);
      // Here and there a window.
      let lamp = step(0.72, rand4(vec2f(floor(q * 5.0), floor(y * 95.0) + 30.0 * f)).x) * step(y, h - 0.012) * step(0.35, fract(q * 5.0)) * step(0.45, fract(y * 95.0));
      col = mix(col, c + u.glow.rgb * lamp * 0.35 * (0.4 + u.pulse), on * (1.0 - 0.7 * mist()));
    }
  }
  // The other garden: a lawn overhead that travels the opposite way.
  if (y > 0.1) {
    let w = 1.5 / y;
    let d = (w * 0.55 - 0.9) / 6.0;
    let X = x * 2.0 / u.aspect * w * 0.5;
    let Z = d * 2.2 - u.rw.w;
    let k = gar_check(X, Z, w * w * 0.012);
    var up = mix(gar_tone(0.0) * 0.55, gar_tone(1.0) * 0.42, k);
    // Hedges hang from it as dark rounds with a lit rim.
    let cell = vec2f(X * 1.0, Z * 5.25);
    let q = (fract(cell) - 0.5) * vec2f(1.0, 0.8);
    let hedge = step(0.55, rand4(floor(cell)).x) * step(1.0, abs(X));
    let e = length(q) - 0.27;
    up = mix(up, gar_tone(0.0) * 0.28 + u.glow.rgb * 0.18 * sstep(-0.09, 0.0, e), hedge * sstep(0.03, -0.03, e));
    col = mix(col, up * (0.7 + 0.35 * u.pulse), sstep(0.16, 0.44, y) * 0.8 * aw);
  }
  return col;
}
// The impossible figure on the horizon, turning once in a long while.
fn gar_landmark(col: vec3f, x: f32, y: f32) -> vec3f {
  let up = 0.34 * u.lm2.x - 0.06;
  let q = vec2f(x, y - up);
  if (dot(q, q) > 0.04) { return col; }
  let a = 0.35 * sin(u.time * 0.05);
  let p = vec2f(cos(a) * q.x + sin(a) * q.y, cos(a) * q.y - sin(a) * q.x);
  let k = gar_tribar(p, 0.031, 0.0145);
  let halo = u.glow.rgb * exp(-dot(q, q) * 150.0) * 0.14 * u.lm2.x;
  if (k < 0.0) { return col + halo; }
  // Light walks round it and comes back to where it was.
  let walk = 0.5 + 0.5 * cos(atan2(p.y, p.x) - u.time * 0.6);
  return mix(col + halo, gar_tone(k * 0.5) * (1.15 + 0.5 * walk * walk + 0.4 * u.pulse), min(1.0, u.lm2.x * 1.5));
}
fn gar_ground(g: Ground) -> vec4f {
  let w = 0.9 + 6.0 * g.d;
  let soft = w * w * 0.02;
  let ax = abs(g.X);
  let k = gar_check(g.X, g.Z, soft);
  // Stone squares on the way; lawn with clipped borders beside it.
  var c = mix(gar_tone(0.5) * 0.5, gar_tone(1.0) * 0.42, k);
  let grass = n2(vec2f(g.X * 19.0, g.Z * 210.0));
  var lawn = gar_tone(0.0) * (0.42 + 0.2 * mix(0.5, grass, g.near));
  let bed = abs(fract(g.Z * 5.25) - 0.5) + 0.35 * abs(fract(ax * 0.9) - 0.5);
  lawn = mix(lawn, gar_tone(0.0) * 0.22 + u.glow.rgb * 0.03, sstep(0.07 + soft * 0.2, 0.02, abs(bed - 0.42)) * exp(-w * 0.2));
  let off = sstep(1.02, 1.05 + w * 0.01, ax);
  c = mix(c, lawn, off);
  c += u.glow.rgb * sstep(0.03 + w * 0.006, 0.0, abs(ax - 1.035)) * (0.12 + 0.35 * u.pulse);
  // Dusk lies along the stones.
  c += u.glow.rgb * exp(-g.x * g.x * 30.0) * exp(g.y * 9.0) * 0.16;
  return vec4f(c, 0.2 * (1.0 - off));
}
fn gar_move(l: vec3f, part: f32, va: f32) -> vec3f {
  return l + vec3f(0.0, 0.04 * sin(u.time * 0.6 + va * 30.0) * step(2.0, l.y) * step(part, 2.5), 0.0);
}
fn gar_mat(m: Mat) -> vec3f {
  let wake = 0.45 + 0.55 * u.fx.x;
  let part = i32(m.part + 0.5);
  if (part == 2) { return (u.glow.rgb * 0.8 + chordTint(m.va) * 0.5) * (0.5 + 1.6 * u.pulse) * wake; }
  if (part == 3) { return gar_tone(m.glow) * (0.72 + 0.25 * u.pulse) * (0.6 + 0.4 * m.ao) * wake; }
  if (part == 1) {
    let leaf = n0_gar(m.p.xz * 23.0 + m.p.y * 17.0);
    return lit(m, vec3f(0.06, 0.2, 0.15) * (0.6 + 0.8 * leaf), 0.8) + gar_tone(0.0) * (0.35 + 0.45 * max(m.n.y, 0.0)) + u.glow.rgb * 0.05 * pow(1.0 - max(dot(m.n, m.v), 0.0), 3.0) * wake;
  }
  // Stone: a tone for tops, one for each kind of side.
  let side = select(0.0, 0.5, abs(m.n.x) > abs(m.n.z));
  let c = gar_tone(select(side, 1.0, m.n.y > 0.6)) * select(1.0, 0.55, m.n.y < -0.6);
  return c * (0.62 + 0.25 * m.ao + 0.16 * u.pulse) * wake + lit(m, vec3f(0.05), 0.7) * 0.5;
}
// A cheap hash for the hedges' leaves (meshes cannot read the noise table).
fn n0_gar(p: vec2f) -> f32 { return 0.5 + 0.25 * sin(p.x * 1.7 + 2.0 * sin(p.y)) + 0.25 * sin(p.y * 2.3 + 1.4 * sin(p.x * 1.3)); }
`

// The gate: three bars, each in front of the next and behind the one before.
function gardenTribar(m, r, t, base) {
  const n = [[0, -1], [Math.sqrt(3) / 2, 0.5], [-Math.sqrt(3) / 2, 0.5]]
  const y0 = base + r + 2 * t
  for (let k = 0; k < 3; k++) {
    // a, b: distances toward side k and the next; the third makes them sum to 0.
    const at = (a, b) => {
      const c = -a - b
      const x = [0, 1].map((i) => (2 / 3) * (a * n[k][i] + b * n[(k + 1) % 3][i] + c * n[(k + 2) % 3][i]))
      return [x[0], y0 + x[1], 0]
    }
    const o = { part: 3, glow: k * 0.5 }
    addFace(m, [at(r, -2 * r), at(r + t, -2 * r - t), at(r + t, r + t), at(r, r + t)], o)
    addFace(m, [at(-2 * r - 2 * t, r + t), at(-2 * r - 3 * t, r + 2 * t), at(r + t, r + 2 * t), at(r + t, r + t)], o)
  }
}

// The same with four bars around a doorway: the inner half of each bar runs on
// into the outer half of the next, so no corner agrees with the one after it.
function gardenDoor(m, w, h, t) {
  const cy = 2 * t + h / 2
  const dirs = [[0, -1], [1, 0], [0, 1], [-1, 0]]
  const half = [h / 2, w, h / 2, w]
  for (let k = 0; k < 4; k++) {
    const n = dirs[k]
    const q = dirs[(k + 1) % 4]
    const [H, W] = [half[k], half[(k + 1) % 4]]
    const at = (a, b) => [n[0] * (H + a) + q[0] * (W + b), cy + n[1] * (H + a) + q[1] * (W + b), 0]
    const o = { part: 3, glow: [1, 0.5, 0, 0.5][k] }
    addFace(m, [at(0, -2 * W), at(t, -2 * W - t), at(t, t), at(0, t)], o)
    addFace(m, [at(-2 * H - t, t), at(-2 * H - 2 * t, 2 * t), at(t, 2 * t), at(t, t)], o)
  }
}

// Stairs climbing around a square tower; dir -1 hangs the whole thing upside down.
function gardenStairs(m, cx, cz, r, turns, rise, dir, y0, stage) {
  const per = 5 // steps along one side
  const n = turns * 4 * per
  const s = (2 * r) / per
  for (let k = 0; k < n; k++) {
    const side = Math.floor(k / per) % 4
    const along = -r + s * ((k % per) + 0.5)
    const out = r + s / 2
    const [x, z] = [[along, -out], [out, along], [-along, out], [-out, -along]][side]
    const y = (k + 1) * rise
    const o = stage ? { stage: 0.12 + (0.56 * k) / n, pivot: [cx, y0 + dir * y, cz] } : {}
    addBox(m, [cx + x, y0 + dir * (y - rise), cz + z], [s / 2, rise, s / 2], o)
    // Every few steps one is lit.
    if (k % 7 === 3) addBox(m, [cx + x, y0 + dir * (y + 0.008), cz + z], [s * 0.36, 0.01, s * 0.36], { ...o, part: 2, glow: 1 })
  }
  return n * rise
}

function gardenTower(v) {
  const m = createMesh()
  const r = [0.2, 0.26, 0.17][v]
  const turns = [3, 2, 4][v]
  const rise = 0.036
  const h = turns * 20 * rise
  addBox(m, [0, h / 2, 0], [r, h / 2, r])
  gardenStairs(m, 0, 0, r, turns, rise, 1, 0, true)
  // A small pavilion on top, with a sphere of light in it.
  addBox(m, [0, h + 0.03, 0], [r * 1.25, 0.03, r * 1.25])
  for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) addBox(m, [x * r, h + 0.24, z * r], [0.022, 0.2, 0.022])
  addBox(m, [0, h + 0.46, 0], [r * 1.25, 0.025, r * 1.25])
  addBlob(m, [0, h + 0.2, 0], [0.075, 0.075, 0.075], 6, 9, { part: 2, glow: 1 })
  if (v === 1) addBlob(m, [0, h + 0.58, 0], [0.13, 0.12, 0.13], 6, 10, { part: 1 })
  return m
}

// A piece of architecture adrift, with stairs above and stairs below.
function gardenIsland(v) {
  const m = createMesh()
  addBox(m, [0, 1, 0], [0.34, 0.12, 0.34])
  addBox(m, [0, 1.3, 0], [0.15, 0.2, 0.15])
  addBox(m, [0, 0.7, 0], [0.15, 0.2, 0.15])
  gardenStairs(m, 0, 0, 0.15, 1, 0.02, 1, 1.12, false)
  gardenStairs(m, 0, 0, 0.15, 1, 0.02, -1, 0.88, false)
  if (v === 0) { addBlob(m, [0, 1.66, 0], [0.17, 0.17, 0.17], 6, 10, { part: 1 }); addBlob(m, [0, 0.34, 0], [0.17, 0.17, 0.17], 6, 10, { part: 1 }) }
  else addTube(m, [[0, 1.5, 0], [0, 1.95, 0]], [0.13, 0.004], 4, { part: 0 })
  return m
}

// Clipped hedges in tubs: a ball, a spiral cone, a stack of three.
function gardenTopiary(v) {
  const m = createMesh()
  addBox(m, [0, 0.09, 0], [0.17, 0.09, 0.17])
  if (v === 0) {
    addTube(m, [[0, 0.15, 0], [0, 0.5, 0]], [0.03, 0.025], 5)
    addBlob(m, [0, 0.72, 0], [0.27, 0.27, 0.27], 8, 12, { part: 1 })
  } else if (v === 1) {
    addTube(m, [[0, 0.16, 0], [0, 1.3, 0]], [0.16, 0.02], 8, { part: 1 })
    const path = Array.from({ length: 26 }, (_, k) => { const t = k / 25; const a = t * 19; const q = 0.2 * (1 - t) + 0.03; return [q * Math.cos(a), 0.2 + 1.05 * t, q * Math.sin(a)] })
    addTube(m, path, path.map((_, k) => 0.105 * (1 - k / 32)), 5, { part: 1 })
  } else {
    addTube(m, [[0, 0.15, 0], [0, 1.1, 0]], [0.03, 0.02], 5)
    for (const [y, r] of [[0.4, 0.25], [0.8, 0.18], [1.12, 0.12]]) addBlob(m, [0, y, 0], [r, r * 0.8, r], 6, 10, { part: 1 })
  }
  return m
}

export const GARDEN_MESHES = [
  { kind: SCN_ARCH, variants: 3, build: (v) => {
    const m = createMesh()
    if (v === 1) gardenTribar(m, 1.12, 0.17, 0)
    else gardenDoor(m, 1.18, 2.1, 0.15)
    return m
  } },
  { kind: SCN_TREE, variants: 3, build: gardenTower },
  { kind: SCN_SHARD, variants: 2, build: gardenIsland },
  { kind: SCN_TUFT, variants: 3, build: gardenTopiary },
]
