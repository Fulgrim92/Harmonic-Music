// Crystalline Cathedral: a crystal nave at night, lit from the far end. Same
// shape as realm-genesis.js. Mesh part ids: 0 crystal stone, 1 light line,
// 2 stained glass, 3 clear crystal.
import { SCN_ARCH, SCN_SHARD, SCN_TUFT } from '../game/scenery.js'
import { createMesh, addTube, addCrystal, addFace } from './meshkit.js'

export const CATHEDRAL_WGSL = /* wgsl */ `
// The light behind the far end of the nave, also seen in the floor.
fn cat_far(x: f32, y: f32) -> vec3f {
  let r = length(vec2f(x * 1.5, y * 0.8 - 0.03));
  return u.glow.rgb * (exp(-r * 16.0) * 1.1 + exp(-r * 6.0) * 0.1) * (0.75 + 0.4 * u.pulse) * (0.35 + 0.65 * u.fx.x);
}
fn cat_sky(x: f32, y: f32, detail: bool) -> vec3f {
  let aw = u.fx.x;
  var col = mix(fogColour() * 0.8, u.top.rgb * vec3f(0.16, 0.14, 0.2), sstep(0.0, 0.34, y)) + cat_far(x, y);
  let wake = sstep(0.3, 0.8, aw);
  if (detail && y > 0.03) {
    // Stars: few bright, many faint.
    let sp = vec2f(x, y) * 42.0;
    let id = floor(sp);
    let h = h2(id);
    let at = fract(sp) - 0.5 - 0.6 * (vec2f(h2(id + 7.3), h2(id + 3.1)) - 0.5);
    let tw = 0.65 + 0.35 * sin(u.time * (0.6 + h * 2.0) + h * 40.0);
    col += (u.glow.rgb * 0.5 + vec3f(0.5)) * exp(-dot(at, at) * 260.0) * step(0.62, h) * (0.15 + 2.6 * pow(h, 14.0)) * tw * sstep(0.03, 0.22, y);
  }
  if (detail && wake > 0.0) {
    // Shafts fanning from the far light.
    let ang = atan2(y + 0.03, x);
    col += u.glow.rgb * pow(n1(ang * 11.0 + u.time * 0.035), 3.0) * exp(-length(vec2f(x, y)) * 3.6) * (0.35 + 0.35 * u.pulse) * wake;
  }
  // A huge, slowly turning rose window of stars.
  let rc = vec2f(x, y - 0.36);
  let rr = length(rc);
  let R = 0.1 + 0.1 * min(u.aspect, 1.0);
  var ring = exp(-abs(rr - R) * 420.0) * 0.12 + exp(-abs(rr - R * 0.56) * 420.0) * 0.08;
  if (detail && rr < R * 1.3) {
    let a = atan2(rc.y, rc.x);
    // Petals between the rings.
    let petal = R * (0.56 + 0.44 * abs(sin((a + 0.015 * u.time) * 6.0)));
    ring += exp(-abs(rr - petal) * 300.0) * 0.1;
    for (var j = 0; j < 2; j++) {
      let rad = select(R, R * 0.56, j == 1);
      let cnt = select(24.0, 12.0, j == 1);
      let cell = (a + select(0.015, -0.025, j == 1) * u.time) / 6.2832 * cnt;
      let dd = vec2f((fract(cell) - 0.5) * 6.2832 * rad / cnt, rr - rad);
      ring += exp(-dot(dd, dd) * 60000.0) * (1.6 + 0.8 * sin(u.time * 1.5 + floor(cell) * 2.1));
    }
  }
  return col + (u.glow.rgb * 0.8 + vec3f(0.2)) * ring * 0.8 * wake;
}
// A cluster of spires against the far light, with lit lancet windows.
fn cat_landmark(col: vec3f, x: f32, y: f32) -> vec3f {
  let sy = y + (1.0 - u.lm.z) * 0.3;
  let ax = abs(x);
  if (ax > 0.12 || sy > 0.3) { return col; }
  let main = ax - 0.021 * (1.0 - sy / 0.25);
  let s1 = abs(ax - 0.036) - 0.011 * (1.0 - sy / 0.15);
  let s2 = abs(ax - 0.062) - 0.009 * (1.0 - sy / 0.095);
  let hall = max(ax - 0.074, sy - 0.03);
  let d = min(min(main, s1), min(s2, hall));
  var c = col + u.glow.rgb * exp(-abs(d) * 500.0) * 0.5 * u.lm.z * sstep(0.27, 0.2, sy);
  c = mix(c, fogColour() * 0.22, sstep(0.0012, -0.0012, d));
  let wc = vec2f(fract(x * 80.0 + 0.5) - 0.5, fract(sy * 34.0) - 0.45);
  let win = sstep(0.26, 0.1, abs(wc.x) + max(abs(wc.y) - 0.22, 0.0)) * step(d, -0.003) * step(0.35, h2(floor(vec2f(x * 80.0 + 0.5, sy * 34.0))));
  return c + (u.glow.rgb + vec3f(0.3, 0.15, 0.0)) * win * (0.7 + 0.8 * u.pulse);
}
// Dark polished marble with inlaid lines of light.
fn cat_ground(g: Ground) -> vec4f {
  let w = 0.9 + 6.0 * g.d;
  let ax = abs(g.X);
  let px = w * 0.006;
  let pz = w * w * 0.0006;
  let row = abs(fract(g.Z / 0.19) - 0.5) * 0.19;
  // Two rails beside the lane, a cross line at each bay, diamonds outside.
  var line = sstep(0.008 + px, 0.004, abs(ax - 1.08)) + 0.5 * sstep(0.005 + px, 0.002, abs(ax - 1.0));
  line += 0.45 * sstep(0.0015 + pz, 0.0005, row) * step(ax, 1.0);
  let dia = abs(ax - 0.5) / 0.42 + row / 0.07;
  line += 0.35 * sstep(0.02 + px * 3.0 + pz * 14.0, 0.008, abs(dia - 1.0)) * step(ax, 1.0);
  let q = vec2f(g.X * 2.4, g.Z * 11.0);
  let cloud = n2(q + 1.7 * n2(q * 0.7));
  let vein = pow(1.0 - abs(cloud * 2.0 - 1.0), 14.0) * g.near;
  let tile = 0.75 + 0.25 * step(1.0, dia);
  var c = u.ground.rgb * (0.12 + 0.35 * cloud) * tile + (u.top.rgb + u.glow.rgb * 0.15) * vein * 0.12;
  c += u.glow.rgb * line * (0.07 + 0.2 * u.pulse) * (0.3 + 0.7 * g.near);
  // The far light lies long on the polish.
  c += cat_far(g.x, -g.y * 0.6) * 0.45;
  return vec4f(c, 0.5 + 0.3 * tile * (1.0 - g.near));
}
fn cat_move(l: vec3f, part: f32, va: f32) -> vec3f { return l; }
fn cat_mat(m: Mat) -> vec3f {
  let nv = max(dot(m.n, m.v), 0.0);
  let fres = 0.04 + 0.96 * pow(1.0 - nv, 4.0);
  // Thin film: the hue shifts with the angle and slowly along the surface.
  let film = 0.5 + 0.5 * cos(6.2832 * (nv * 1.1 + m.p.y * 0.17 + m.va + vec3f(0.0, 0.28, 0.6)));
  // What the facet mirrors: the light at the far end, the night above.
  let r = reflect(-m.v, m.n);
  let env = u.top.rgb * (0.5 + 1.1 * max(r.y, 0.0)) + u.glow.rgb * (0.9 * pow(max(r.z, 0.0), 6.0) + 0.25 * pow(max(-r.z, 0.0), 10.0));
  let beat = 0.35 + 1.5 * u.pulse;
  if (m.part > 1.5 && m.part < 2.5) {
    // Stained glass, lit from behind by the far light; each pane one tone.
    let tone = chordTint(fract(m.glow * 3.7 + m.va));
    let grainy = 0.7 + 0.3 * sin(m.p.x * 21.0 + sin(m.p.y * 17.0) * 2.0);
    return (tone * 0.85 + u.glow.rgb * 0.15) * grainy * (0.45 + 0.7 * u.pulse) * (0.4 + 0.6 * m.glow) + env * fres * 0.4;
  }
  let clear = step(2.5, m.part);
  var c = lit(m, mix(vec3f(0.045, 0.036, 0.085), vec3f(0.05, 0.07, 0.12), clear), 0.3 - 0.15 * clear);
  c += env * mix(vec3f(1.0), 0.45 + 1.1 * film, 0.7) * (fres * 0.9 + 0.07 + 0.1 * clear);
  // Light held inside the crystal, strongest where one looks straight in.
  let inner = mix(u.glow.rgb, u.top.rgb * 4.0 + film * 0.35, 0.45);
  c += inner * nv * nv * (0.014 + 0.1 * clear * m.glow) * (0.6 + 0.8 * u.pulse) * (0.5 + film);
  if (m.part > 0.5 && m.part < 1.5) { c += (u.glow.rgb * 0.8 + chordTint(m.va) * 0.35) * m.glow * beat; }
  c += u.glow.rgb * clear * pow(m.glow, 5.0) * beat * 0.5;
  return c;
}
`

// Pointed arch, per side s: pillars at |x| = CAT_W up to CAT_Y, then an arc of
// radius CAT_R that meets its mirror image at the apex.
const CAT_W = 1.25
const CAT_Y = 1.3
const CAT_R = 1.6
const CAT_BAY = 1.52 // distance to the next arch, in shape units

function catArc(s, r, steps, from = 0) {
  const c = CAT_W - CAT_R
  const end = Math.PI / 2 - Math.asin(-c / r)
  return Array.from({ length: steps + 1 }, (_, k) => {
    const a = from + (end - from) * k / steps
    return [s * (c + r * Math.cos(a)), CAT_Y + r * Math.sin(a)]
  })
}

// Sweeps an open profile [outward, z, glow line?] along the arch with crisp edges.
function catMoulding(m, s, profile, steps, o) {
  const lines = profile.map((p) => catArc(s, CAT_R + p[0], steps))
  for (let e = 0; e + 1 < profile.length; e++) {
    const lit = profile[e][2] || 0
    const q = lit ? { ...o, part: 1, glow: lit } : o
    for (let k = 0; k < steps; k++) {
      const at = (j, i) => [lines[j][i][0], lines[j][i][1], profile[j][1]]
      addFace(m, [at(e, k), at(e + 1, k), at(e + 1, k + 1), at(e, k + 1)], q)
    }
  }
}

// A turned, faceted column: profile [radius, y] rings around (x, z).
function catTurned(m, x, z, profile, sides, o, wide = 1) {
  const at = (r, y, s) => {
    const a = ((s + 0.5) / sides) * 2 * Math.PI
    return [x + r * wide * Math.cos(a), y, z + r * Math.sin(a)]
  }
  for (let k = 0; k + 1 < profile.length; k++) {
    for (let s = 0; s < sides; s++) {
      const [r0, y0] = profile[k]
      const [r1, y1] = profile[k + 1]
      addFace(m, [at(r0, y0, s), at(r1, y1, s), at(r1, y1, s + 1), at(r0, y0, s + 1)], o)
    }
  }
}

function catArchMesh(rose) {
  const m = createMesh()
  for (const s of [1, -1]) {
    const x = s * CAT_W
    // Clustered pier: plinth, core, capital, and slender shafts with a line of light.
    catTurned(m, x, 0, [[0.21, 0], [0.21, 0.1], [0.16, 0.14], [0.17, 0.19], [0.1, 0.25], [0.095, 1.08], [0.13, 1.13], [0.11, 1.17], [0.19, 1.3]], 8, {}, 1.15)
    for (const [dx, dz] of [[-0.12, -0.07], [-0.12, 0.07], [0.02, -0.14]]) {
      catTurned(m, x + s * dx, dz, [[0.045, 0.19], [0.032, 0.25], [0.03, 1.12], [0.05, 1.17]], 4, {}, 1.2)
    }
    addFace(m, [[x - s * 0.15, 0.27, -0.012], [x - s * 0.15, 1.1, -0.012], [x - s * 0.15, 1.1, 0.012], [x - s * 0.15, 0.27, 0.012]], { part: 1, glow: 0.7 })
    addFace(m, [[x - s * 0.115, 0.27, -0.085], [x - s * 0.115, 1.1, -0.085], [x - s * 0.09, 1.1, -0.1], [x - s * 0.09, 0.27, -0.1]], { part: 1, glow: 0.7 })
    // The arch: stepped mouldings, one of them a line of light.
    catMoulding(m, s, [[0.12, -0.1], [0.03, -0.13], [0.01, -0.09], [-0.012, -0.09, 0.6], [-0.024, -0.082], [-0.05, -0.06], [-0.09, 0], [-0.05, 0.08], [0.1, 0.1]], 9, {})
    // Vault ribs reach back over the player's path to the arch before this one.
    const top = CAT_Y + 1.52
    const rib = Array.from({ length: 13 }, (_, k) => {
      const a = (k / 12) * Math.PI
      return [s * CAT_W * Math.cos(a), CAT_Y + (top - CAT_Y) * Math.sin(a), -CAT_BAY * k / 12]
    })
    addTube(m, rib, rib.map(() => 0.032), 4, { stage: 0.3, pivot: [x, CAT_Y, 0] })
    if (rose) {
      // Cusped lancet between the arch and the rose.
      const cusp = [[1.02, 1.6], [0.93, 1.86], [0.72, 1.98], [0.55, 1.84], [0.3, 1.72], [0, 1.63]].map((p) => [s * p[0], p[1], 0])
      addTube(m, cusp, [0.02, 0.03, 0.034, 0.03, 0.03, 0.03], 4, { stage: 0.35, pivot: [s * 1.1, 1.7, 0] })
    }
  }
  addTube(m, [[0, 2.84, 0], [0, 2.84, -CAT_BAY]], [0.035, 0.035], 4, { stage: 0.3, pivot: [0, 2.84, 0] })
  // Keystone crystal.
  addCrystal(m, [0, 2.46 + (rose ? 0.22 : 0), 0], 0.34, 0.24, 0, 0.055, 6, [0, 0], { part: 3 }, 0.3, 1)
  if (!rose) return m
  const c = [0, 2.17]
  const RX = 0.6
  const RY = 0.44
  const on = (f, a, z = 0) => [c[0] + RX * f * Math.cos(a), c[1] + RY * f * Math.sin(a), z]
  const hub = (stage) => ({ stage, pivot: [c[0], c[1], 0] })
  const ring = (n, f) => Array.from({ length: n }, (_, k) => on(f, (k / n) * 2 * Math.PI))
  addTube(m, ring(16, 1), Array(16).fill(0.038), 4, hub(0.45), { closed: true })
  addTube(m, ring(16, 0.9), Array(16).fill(0.01), 3, { ...hub(0.45), part: 1, glow: 0.8 }, { closed: true })
  addTube(m, ring(8, 0.34), Array(8).fill(0.02), 3, hub(0.5), { closed: true })
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * 2 * Math.PI
    const b = a + Math.PI / 4
    addTube(m, [on(0.34, a), on(0.97, a)], [0.016, 0.022], 3, hub(0.5))
    // One petal pane and one small inner pane per eighth.
    const mid = a + Math.PI / 8
    addFace(m, [on(0.38, mid, 0.02), on(0.68, a + 0.1, 0.02), on(0.88, mid - 0.16, 0.02), on(0.9, mid + 0.16, 0.02), on(0.68, b - 0.1, 0.02)], { ...hub(0.65), part: 2, glow: k % 2 ? 0.55 : 0.8 })
    addFace(m, [on(0, 0, 0.02), on(0.32, a, 0.02), on(0.32, b, 0.02)], { ...hub(0.6), part: 2, glow: 1 })
  }
  return m
}

export const CATHEDRAL_MESHES = [
  { kind: SCN_ARCH, variants: 3, build: (v) => catArchMesh(v !== 1) },
  // A hanging cluster: one long double-ended crystal among smaller ones.
  { kind: SCN_SHARD, variants: 2, build: (v) => {
    const m = createMesh()
    addCrystal(m, [0, 0, 0], 2, 1.45, 0, 0.2, 6, [0, 0], { part: 3 }, 0.3, 0.95)
    const n = 3 + v * 2
    for (let k = 0; k < n; k++) {
      const a = (k / n) * 2 * Math.PI + v
      const h = 0.75 + 0.3 * Math.sin(k * 2.7 + v)
      addCrystal(m, [0.24 * Math.cos(a), 1.85 - h, 0.24 * Math.sin(a)], h, h * 0.75, 0, 0.085, 5, [-0.1 * Math.cos(a), -0.1 * Math.sin(a)], { part: 3 }, 0.2, 0.85)
    }
    addTube(m, [[0, 1.95, 0], [0, 6, 0]], [0.012, 0.006], 3)
    return m
  } },
  // Crystals growing from the floor, leaning out from one root.
  { kind: SCN_TUFT, variants: 2, build: (v) => {
    const m = createMesh()
    addCrystal(m, [0, 0, 0], 1.25 - 0.25 * v, 0.95 - 0.2 * v, 0.13, 0.15, 6, [0.06, 0], { part: 3 }, 0.9, 0.1)
    for (let k = 0; k < 7; k++) {
      const a = k * 2.4 + v
      const h = 0.3 + 0.5 * Math.abs(Math.sin(k * 1.9 + v * 2 + 0.6))
      const r = 0.05 + 0.05 * h
      addCrystal(m, [0.16 * Math.cos(a), 0, 0.16 * Math.sin(a)], h, h * 0.72, r * 0.85, r, 5, [0.5 * Math.cos(a), 0.5 * Math.sin(a)], { part: 3, ...(k > 3 ? { stage: 0.2 + 0.1 * (k - 4), pivot: [0, 0, 0] } : {}) }, 0.8, 0.05)
    }
    return m
  } },
]
