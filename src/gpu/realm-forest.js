// Living Forest: a bioluminescent night forest on a glowing river. Same shape as
// realm-genesis.js.
import { SCN_TREE, SCN_TUFT } from '../game/scenery.js'
import { createRng, rngNext } from '../music/rng.js'
import { createMesh, addTube, addBlob, addFace } from './meshkit.js'

// Mesh parts, read by for_mat: 0 bark, 1 leaf, 2 lantern pod, 3 blade or frond,
// 4 mushroom cap, 5 mushroom stem.
export const FOREST_WGSL = /* wgsl */ `
// One tree line on the horizon: its height at x (crowns, with finer twigs on request).
fn for_line(x: f32, s: f32, fine: bool) -> f32 {
  var h = 0.6 * n1(x * 7.0 + s) + 0.4 * n1(x * 19.0 + s * 3.0);
  if (fine) { h += 0.16 * n1(x * 75.0 + s); }
  return h;
}
fn for_sky(x: f32, y: f32, detail: bool) -> vec3f {
  let aw = u.fx.x;
  let fogC = fogColour();
  var col = mix(fogC, u.top.rgb * 0.16, sstep(0.0, 0.4, y));
  // Aurora: two folded curtains, each a soft lower hem with rays rising from it.
  let auK = sstep(0.25, 0.7, aw) * (0.6 + 0.6 * u.pulse);
  // Nothing of it reaches below y = 0.1.
  for (var i = select(2, 0, auK > 0.0 && y > 0.1); i < 2; i++) {
    let s = f32(i);
    let fold = x * (3.2 + 1.7 * s) + 0.7 * sin(x * 5.0 + u.time * 0.09 + s * 2.0);
    let hem = 0.2 + 0.13 * s + 0.045 * sin(fold * 1.6 + u.time * 0.11 + s * 4.0);
    let up = y - hem;
    let ray = 0.35 + 0.65 * n1(fold * 13.0 + u.time * 0.12 + s * 9.0);
    let body = sstep(-0.05, 0.03, up) * exp(-max(up, 0.0) * (9.0 - 4.0 * ray)) * ray;
    let hue = mix(u.glow.rgb, vec3f(0.35, 0.25, 0.95), sstep(0.0, 0.22, up));
    col += hue * body * (0.24 - 0.07 * s) * auK;
  }
  // A big soft moon, low enough for the crowns to cross it.
  let mp = vec2f(x + 0.12, y - 0.33);
  let md = length(mp);
  var face = 1.0;
  if (detail && md < 0.031) { face = 0.35 + 0.75 * n2(mp * 60.0 + 3.0); }
  let moonC = vec3f(0.75, 1.0, 0.95);
  // Its reflection (detail off) has a soft edge, so ripples smear it instead of tearing it.
  let disc = select(0.5 * sstep(0.042, 0.012, md), sstep(0.031, 0.0298, md), detail);
  col += moonC * (disc * 0.6 * face + exp(-md * 20.0) * 0.09) * (0.25 + 0.75 * aw);
  if (detail && y > 0.1) {
    let sc = vec2f(x, y) * 34.0;
    let ic = floor(sc);
    let jit = vec2f(h1(ic.x * 1.7 + ic.y * 57.3), h1(ic.x * 41.9 + ic.y * 2.3));
    let sp = fract(sc) - 0.15 - 0.7 * jit;
    let sr = fract(jit.x * 17.0 + jit.y * 5.0);
    col += moonC * step(0.62, sr) * exp(-dot(sp, sp) * 700.0) * (0.1 + 1.2 * pow(fract(sr * 9.0), 6.0)) * (0.7 + 0.3 * sin(u.time * 1.3 + sr * 900.0)) * sstep(0.1, 0.35, y) * sstep(0.05, 0.08, md);
  }
  // Tree lines, paler with distance, with mist lying between them.
  let hf = 0.055 + 0.06 * for_line(x, 3.0, false);
  let hn = 0.012 + 0.075 * for_line(x * 0.8, 17.0, detail);
  col = mix(col, mix(fogC, u.ground.rgb * 0.4, 0.45), sstep(0.002, -0.002, y - hf) * (1.0 - 0.7 * mist()));
  col += fogC * 0.55 * exp(-y * 34.0);
  col = mix(col, mix(u.ground.rgb * 0.35, fogC, exp(-y * 55.0)), sstep(0.0015, -0.0015, y - hn) * (1.0 - 0.7 * mist()));
  return col;
}
// The world tree: a flared trunk under a tiered crown hung with lights.
fn for_landmark(col: vec3f, x: f32, y: f32) -> vec3f {
  let ty = y + (1.0 - u.lm.y) * 0.4;
  let wind = 0.005 * sin(ty * 26.0);
  let tx = abs(x - wind);
  // Trunk: flared at the foot, opening like a vase into boughs under the crown.
  let vase = max(ty - 0.11, 0.0);
  let tw = 0.013 + 0.0013 / (0.03 + max(ty, 0.0)) + 1.3 * vase * vase;
  var d = max(tx - tw, ty - 0.33);
  let split = sstep(0.2, 0.28, ty) * 0.36;
  d = max(d, split * tw - abs(abs(tx / tw - 0.45) - 0.27) * tw * 1.6 - 0.0005);
  // Crown: a wide umbrella with a ragged top and hanging strands.
  let rag = 0.02 * n1(x * 34.0 + 2.0) + 0.012 * n1(x * 95.0 + 5.0);
  let strand = 0.035 * pow(n1(x * 130.0 + 9.0), 3.0);
  // A broad dome over a clear trunk, so it reads as a tree and not as a hill.
  let x2 = x * x;
  let crown = max(ty - (0.43 - 1000.0 * x2 * x2 - rag), (0.335 - 3.0 * x2 - strand) - ty);
  let body = min(d, crown);
  let k = sstep(0.0015, -0.0015, body) * step(0.0, ty) * min(1.0, u.lm.y * 3.0);
  let halo = u.glow.rgb * exp(-max(body, 0.0) * 32.0) * 0.09 * u.lm.y * step(0.0, ty);
  if (k <= 0.0) { return col + halo; }
  // Upper foliage catches the moon, undersides stay dark.
  let leafy = n2(vec2f(x * 60.0, ty * 95.0));
  var c = mix(u.ground.rgb * 0.5, fogColour(), 0.12 + 0.2 * leafy * sstep(-0.05, 0.0, crown) * sstep(0.27, 0.42, ty));
  c += u.glow.rgb * 0.05 * exp(-abs(ty - 0.32 + 3.0 * x * x) * 26.0) * (1.0 + u.pulse);
  // Light runs up the trunk and gathers in the crown.
  let run = 0.5 + 0.5 * sin(ty * 60.0 - u.time * 1.5);
  c += u.glow.rgb * (0.7 * exp(-tx * 420.0) * sstep(0.27, 0.1, ty) + 0.3 * exp(-abs(tx - tw * 0.93) * 260.0) * sstep(0.27, 0.2, ty)) * (0.2 + 0.4 * run + 0.6 * u.pulse);
  let cell = vec2f(x * 80.0, ty * 80.0 + 0.5 * h1(floor(x * 80.0)));
  let ic = floor(cell);
  let r = h1(ic.x * 3.1 + ic.y * 47.7);
  let q = fract(cell) - 0.3 - 0.4 * vec2f(h1(ic.y + ic.x * 9.0), fract(r * 13.0));
  c += mix(u.glow.rgb, vec3f(0.35, 0.45, 1.0), fract(r * 29.0)) * step(0.72, r) * exp(-dot(q, q) * 45.0) * sstep(0.0, -0.015, crown) * (0.5 + 0.9 * u.pulse);
  return mix(col + halo, c, k);
}
fn for_ground(g: Ground) -> vec4f {
  let detail = u.lm.w > 0.5;
  let rx = 0.42 * sin(g.Z * 2.3) + 0.2 * sin(g.Z * 5.1 + 1.3);
  let wob = 0.03 * sin(g.Z * 37.0) + 0.02 * sin(g.Z * 91.0);
  let off = g.X - rx;
  let rd = abs(off) - 0.5 - wob;
  let water = sstep(0.012, -0.012, rd);
  // Moss: soft mounds, brighter where it is damp near the water.
  var tex = n2(vec2f(g.X * 5.0, g.Z * 60.0));
  if (detail) { tex = 0.55 * tex + 0.45 * mix(0.5, n2(vec2f(g.X * 23.0, g.Z * 290.0)), g.near); }
  var land = u.ground.rgb * (0.25 + 1.6 * tex * tex) + u.glow.rgb * 0.022 * tex * exp(-max(rd, 0.0) * 5.0);
  // Spores: sparse points of light in the moss, waking with the world.
  if (detail) {
    let cell = vec2f(g.X * 7.0, g.Z * 95.0);
    let r = h2(floor(cell));
    let q = fract(cell) - vec2f(0.3 + 0.4 * r, 0.5);
    let tw = 0.5 + 0.5 * sin(u.time * 1.4 + r * 700.0);
    land += mix(u.glow.rgb, vec3f(0.3, 0.45, 1.0), fract(r * 31.0)) * step(0.86, r) * exp(-dot(q, q) * 90.0) * (0.15 + 0.7 * tw * tw + 0.8 * u.pulse) * g.near * sstep(0.2, 0.6, u.fx.x);
  }
  // Water: the sky upside down, drawn out by ripples, with lines of light in the current.
  let rip = 0.012 * sin(g.Z * 160.0 + u.time * 1.6 + g.X * 5.0) + 0.008 * sin(g.Z * 310.0 - u.time * 1.1 - g.X * 9.0);
  var wat = vec3f(0.0);
  if (water > 0.0) { wat = for_sky(g.x + rip * 0.6, abs(-g.y + rip * g.near) + 0.002, false) * 0.55; }
  let along = g.Z * 26.0 + u.time * 0.5;
  let flow = pow(0.5 + 0.5 * sin(off * 26.0 + 2.2 * sin(along) + sin(along * 2.3 + off * 6.0)), 14.0);
  wat += u.glow.rgb * flow * (0.05 + 0.16 * u.pulse) * g.near * (0.4 + 0.6 * sin(along * 0.7) * sin(along * 0.7));
  let edge = exp(-abs(rd) * 26.0);
  let c = mix(land, wat, water) + u.glow.rgb * edge * (0.14 + 0.3 * u.pulse) * (0.25 + 0.75 * g.near) * (0.5 + 0.5 * u.fx.x);
  return vec4f(c, water * 0.8);
}
fn for_move(l: vec3f, part: f32, va: f32) -> vec3f {
  let t = u.time;
  var o = l;
  let sway = 0.012 * l.y * l.y;
  o.x += sin(t * 0.7 + va * 6.0) * sway;
  o.z += cos(t * 0.55 + va * 9.0) * sway;
  if (part > 0.5 && part < 2.5) {
    // Leaves flutter; pods swing on their threads.
    o.x += 0.018 * sin(t * 1.9 + l.z * 9.0 + l.y * 7.0);
    o.y += 0.012 * sin(t * 2.3 + l.x * 11.0 + va * 5.0);
  } else if (part > 2.5 && part < 3.5) {
    o.x += 0.07 * l.y * l.y * sin(t * 1.1 + l.x * 5.0 + va * 12.0);
  }
  return o;
}
fn for_mat(m: Mat) -> vec3f {
  let glow = u.glow.rgb;
  let part = i32(m.part + 0.5);
  let wake = 0.3 + 0.7 * u.fx.x;
  if (part == 0) {
    // Bark with veins of light; a pulse climbs them from the roots.
    let a = atan2(m.p.z, m.p.x);
    let ridge = 0.5 + 0.5 * sin(a * 9.0 + m.p.y * 5.0 + 2.0 * sin(m.p.y * 3.0));
    var c = lit(m, vec3f(0.028, 0.04, 0.042) * (0.45 + 0.9 * ridge), 0.75);
    let line = abs(sin(a * 1.5 + 1.3 * sin(m.p.y * 2.6 + m.va * 6.0) + m.p.y * 0.9));
    let vein = exp(-line * 13.0) * sstep(2.6, 0.6, m.p.y);
    let climb = pow(0.5 + 0.5 * sin(m.p.y * 3.2 - u.time * 1.5 + m.va * 20.0), 3.0);
    c += glow * vein * (0.2 + 1.1 * climb + 0.9 * u.pulse) * wake;
    return c + glow * m.glow * (0.3 + 0.8 * u.pulse) * wake;
  }
  // The stage differs per cluster, so it doubles as a random number.
  let rnd = fract(m.stage * 47.0 + m.va * 3.0);
  if (part == 1) {
    let tint = mix(mix(glow, vec3f(0.1, 0.55, 0.9), rnd), vec3f(0.35, 0.9, 0.3), step(0.8, rnd) * 0.6);
    // Leaves let the backlight through, and take the player's light in their own colour.
    let through = pow(max(dot(-m.v, normalize(vec3f(0.12, 0.3, 1.0))), 0.0), 2.0) * (0.4 + 0.6 * abs(m.n.z));
    let toP = vec3f(u.pl.x * 0.85 * u.aspect, u.pl.y * 0.75 - 0.05, 0.9) - m.q;
    let near = u.pl.z / (0.3 + dot(toP, toP));
    return tint * (0.026 + 0.045 * max(m.n.y, 0.0) + 0.2 * through + 0.12 * near + m.glow * (0.5 + 0.9 * u.pulse)) * wake;
  }
  if (part == 2) {
    let tint = mix(mix(glow, vec3f(0.2, 0.4, 1.0), step(0.4, rnd)), vec3f(1.0, 0.28, 0.45), step(0.75, rnd));
    let core = 0.35 + 0.65 * abs(dot(m.n, m.v));
    return tint * m.glow * core * (1.3 + 0.35 * sin(u.time * 1.3 + rnd * 30.0) + 1.7 * u.pulse) * wake;
  }
  if (part == 3) { return lit(m, vec3f(0.02, 0.06, 0.045), 0.6) + glow * m.glow * (0.6 + 1.2 * u.pulse) * wake; }
  let cap = mix(vec3f(0.25, 0.55, 1.0), vec3f(0.75, 0.35, 0.9), m.va);
  if (part == 4) { return lit(m, vec3f(0.04, 0.05, 0.08), 0.35) + cap * m.glow * (0.9 + 1.4 * u.pulse) * wake; }
  return lit(m, vec3f(0.08, 0.1, 0.1), 0.6) + cap * m.glow * (0.5 + 0.8 * u.pulse) * wake;
}
`

// A leaf: a bent rhombus from its stalk along d, w wide.
function forestLeaf(m, p, d, side, w, o, glow) {
  const mid = [p[0] + d[0] * 0.45, p[1] + d[1] * 0.45, p[2] + d[2] * 0.45]
  const tip = [p[0] + d[0], p[1] + d[1] - 0.25 * w, p[2] + d[2]]
  addFace(m, [p, [mid[0] + side[0] * w, mid[1] + side[1] * w, mid[2] + side[2] * w], tip, [mid[0] - side[0] * w, mid[1] - side[1] * w, mid[2] - side[2] * w]], o, [glow * 0.2, glow * 0.5, glow, glow * 0.5])
}

// A drooping lantern pod on its thread.
function forestPod(m, p, len, s, o) {
  const c = [p[0], p[1] - len, p[2]]
  addFace(m, [[p[0] - 0.004, p[1], p[2]], [p[0] + 0.004, p[1], p[2]], c], o, [0.02, 0.02, 0.15])
  const at = (k) => [c[0] + s * Math.cos(k * Math.PI / 2), c[1] - s * 1.1, c[2] + s * Math.sin(k * Math.PI / 2)]
  for (let k = 0; k < 4; k++) {
    addFace(m, [c, at(k + 1), at(k)], o, [0.25, 0.8, 0.8])
    addFace(m, [[c[0], c[1] - s * 3, c[2]], at(k), at(k + 1)], o, [1, 0.8, 0.8])
  }
}

function buildForestTree(variant) {
  const m = createMesh()
  const rng = createRng(7100 + variant * 31)
  const rnd = (a = 0, b = 1) => a + (b - a) * rngNext(rng)
  const boughs = [3, 4, 3, 4][variant]
  const H = [1.75, 1.45, 1.95, 1.6][variant]
  // Trunk: a slow S with a flared foot.
  const bend = rnd(0, 6.28)
  const at = (t) => { const b = 0.13 * Math.sin(t * 3.4 + variant); return [b * Math.cos(bend) * t, t * H, b * Math.sin(bend) * t] }
  const path = []
  const radii = []
  for (const t of [0, 0.06, 0.16, 0.38, 0.65, 1]) { path.push(at(t)); radii.push(0.075 * (1 - 0.35 * t) + 0.09 * Math.exp(-t * 15)) }
  addTube(m, path, radii, 7)
  const roots = 5
  for (let k = 0; k < roots; k++) {
    const a = (k / roots) * 6.283 + rnd(-0.3, 0.3)
    const r = rnd(0.3, 0.46)
    const c = Math.cos(a)
    const s = Math.sin(a)
    addTube(m, [[c * 0.05, 0.3, s * 0.05], [c * 0.16, 0.09, s * 0.16], [c * r, -0.03, s * r]], [0.045, 0.05, 0.012], 4)
  }
  // Boughs curve out and up, then droop; twigs carry the leaves and pods.
  const crown = (p, stage) => {
    const o = { stage, pivot: p, part: 1 }
    for (let k = 0; k < 20; k++) {
      const a = rnd(0, 6.283)
      const el = rnd(-0.5, 0.9)
      const d = [Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el)]
      const r = rnd(0.02, 0.2)
      const L = rnd(0.07, 0.115)
      const q = [p[0] + d[0] * r * 1.3, p[1] + d[1] * r, p[2] + d[2] * r * 1.3]
      forestLeaf(m, q, [d[0] * L, d[1] * L - 0.03, d[2] * L], [-Math.sin(a), rnd(-0.4, 0.4), Math.cos(a)], rnd(0.022, 0.04), o, rnd() < 0.3 ? rnd(0.5, 0.9) : rnd(0.03, 0.2))
    }
  }
  for (let b = 0; b < boughs; b++) {
    const a = (b / boughs) * 6.283 + rnd(-0.35, 0.35) + variant
    const root = at(b === 0 ? 1 : rnd(0.72, 0.98))
    const reach = rnd(0.55, 0.85)
    const lift = rnd(0.55, 0.95)
    const st = 0.02 + 0.05 * b
    const c = Math.cos(a)
    const s = Math.sin(a)
    const tw = rnd(-0.5, 0.5)
    const pt = (t) => { const r = reach * t; const w = tw * t * t * 0.5; return [root[0] + (c - s * w) * r, root[1] + lift * (1.5 * t - 0.65 * t * t), root[2] + (s + c * w) * r] }
    addTube(m, [pt(0), pt(0.3), pt(0.65), pt(1)], [0.05, 0.036, 0.022, 0.01], 5, { stage: st })
    for (let k = 0; k < 2; k++) {
      const p0 = pt(0.45 + 0.25 * k)
      const a2 = a + (k ? -1 : 1) * rnd(0.6, 1.1)
      const L = rnd(0.3, 0.48)
      const p1 = [p0[0] + Math.cos(a2) * L * 0.55, p0[1] + 0.2, p0[2] + Math.sin(a2) * L * 0.55]
      const p2 = [p0[0] + Math.cos(a2) * L, p0[1] + rnd(0.2, 0.36), p0[2] + Math.sin(a2) * L]
      addTube(m, [p0, p1, p2], [0.02, 0.013, 0.005], 3, { stage: 0.2 + 0.03 * b })
      crown(p2, 0.34 + 0.031 * b + 0.13 * k + 0.011)
      forestPod(m, p1, rnd(0.12, 0.42), rnd(0.022, 0.034), { stage: 0.5 + 0.017 * b + 0.05 * k, pivot: p1, part: 2 })
    }
    crown(pt(1), 0.3 + 0.047 * b)
    crown(pt(0.72), 0.42 + 0.023 * b)
    for (let k = 0; k < 2; k++) forestPod(m, pt(0.6 + 0.35 * k), rnd(0.15, 0.6), rnd(0.024, 0.04), { stage: 0.48 + 0.037 * b + 0.03 * k, pivot: pt(0.6 + 0.35 * k), part: 2 })
  }
  return m
}

// Ground plants: 0 a fern, 1 reeds with lit heads, 2 a ring of mushrooms.
function buildForestTuft(variant) {
  const m = createMesh()
  const rng = createRng(8200 + variant)
  const rnd = (a = 0, b = 1) => a + (b - a) * rngNext(rng)
  if (variant === 0) {
    for (let f = 0; f < 7; f++) {
      const a = f * 0.9 + rnd(-0.2, 0.2)
      const L = rnd(0.7, 1.05)
      const c = Math.cos(a)
      const s = Math.sin(a)
      const pt = (t) => [c * L * t * 0.85, L * (1.35 * t - 0.95 * t * t), s * L * t * 0.85]
      for (let k = 0; k < 7; k++) {
        const t = 0.12 + k * 0.125
        const p = pt(t)
        const w = 0.26 * L * (1 - t) + 0.03
        for (const sd of [1, -1]) forestLeaf(m, p, [(-s * sd + c * 0.7) * w, 0.03, (c * sd + s * 0.7) * w], [c, 0.2, s], 0.035, { part: 3 }, 0.12 + 0.35 * t)
      }
      addTube(m, [pt(0), pt(0.5), pt(1)], [0.014, 0.01, 0.002], 3, { part: 3 }, { glows: [0, 0.1, 0.6] })
    }
  } else if (variant === 1) {
    for (let k = 0; k < 11; k++) {
      const x = rnd(-0.35, 0.35)
      const z = rnd(-0.3, 0.3)
      const h = rnd(0.7, 1.5)
      const lx = x * 0.8 + rnd(-0.12, 0.12)
      const top = [x + lx, h, z * 1.6]
      addTube(m, [[x, 0, z], [x + lx * 0.3, h * 0.55, z * 1.2], top], [0.02, 0.014, 0.004], 3, { part: 3 }, { glows: [0, 0.04, 0.3] })
      if (k % 2 === 0) addBlob(m, [top[0], top[1] + 0.05, top[2]], [0.022, 0.09, 0.022], 4, 5, { part: 3, glow: 1 })
    }
  } else {
    for (let k = 0; k < 6; k++) {
      const a = k * 1.15
      const r = k === 0 ? 0 : rnd(0.2, 0.42)
      const h = k === 0 ? 0.62 : rnd(0.18, 0.45)
      const w = h * 0.42 + 0.04
      const x = Math.cos(a) * r
      const z = Math.sin(a) * r
      const top = [x * 1.15, h, z * 1.15]
      addTube(m, [[x, 0, z], top], [0.035, 0.022], 5, { part: 5 }, { glows: [0.05, 0.6] })
      // Cap: a dome whose rim glows most.
      addTube(m, [[top[0], h - w * 0.15, top[2]], [top[0], h + w * 0.2, top[2]], [top[0], h + w * 0.5, top[2]], [top[0], h + w * 0.62, top[2]]], [w, w * 0.88, w * 0.5, 0.004], 9, { part: 4 }, { glows: [1, 0.35, 0.12, 0.06] })
    }
  }
  return m
}

export const FOREST_MESHES = [
  { kind: SCN_TREE, variants: 4, build: buildForestTree },
  { kind: SCN_TUFT, variants: 3, build: buildForestTuft },
]
