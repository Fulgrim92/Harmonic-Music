// The Infinite Mind: horizon behind horizon, each a smaller copy of the last,
// with ribbons of light woven through one another. Same shape as realm-genesis.js.
import { SCN_ARCH, SCN_SHARD, SCN_TREE, SCN_TUFT } from '../game/scenery.js'
import { createMesh, addTube, addBlob, addFace } from './meshkit.js'

// Mesh parts, read by mnd_mat: 0 dark branch, 1 bud of light, 2 ribbon (glow =
// which voice: 0, 0.5 or 1), 3 facet of a self-similar crystal.
export const MIND_WGSL = /* wgsl */ `
// Each voice has the colour of one tone of the chord, over the realm's own light.
fn mnd_voice(k: f32) -> vec3f { return select(select(u.c2.rgb, u.c1.rgb, k < 0.75), u.c0.rgb, k < 0.25) * 0.65 + u.glow.rgb * 0.35; }
// A ridge made of triangles made of triangles.
fn mnd_ridge(x: f32, fine: bool) -> f32 {
  var h = 0.0;
  var s = 1.0;
  var q = x;
  let n = select(3, 5, fine);
  for (var i = 0; i < n; i++) {
    h += s * (1.0 - abs(fract(q) * 2.0 - 1.0));
    q = q * 2.0 + 0.37;
    s *= 0.46;
  }
  return h * 0.54;
}
fn mnd_sky(x: f32, y: f32, detail: bool) -> vec3f {
  let aw = 0.35 + 0.65 * u.fx.x;
  var col = mix(fogColour(), u.top.rgb * 0.45, sstep(0.0, 0.4, y));
  col += u.glow.rgb * exp(-length(vec2f(x * 0.9, y - 0.03)) * 8.0) * 0.28 * aw;
  if (detail && y > 0.1) {
    let sp = vec2f(x, y) * 52.0;
    let rn = rand4(floor(sp));
    let at = fract(sp) - 0.5 - 0.6 * (rn.yz - 0.5);
    col += vec3f(0.85, 0.8, 1.0) * step(0.66, rn.x) * exp(-dot(at, at) * 260.0) * (0.15 + 2.0 * p14(rn.w)) * sstep(0.1, 0.3, y);
  }
  // Three voices cross the sky; at each crossing another one is in front.
  if (y > 0.09 && y < 0.56) {
    var best = -2.0;
    var ink = vec3f(0.0);
    var cover = 0.0;
    for (var i = 0; i < 3; i++) {
      let f = f32(i);
      let ph = x * 9.0 + f * 2.0944 + u.time * 0.12;
      let mid = 0.31 + 0.07 * sin(ph) + 0.045 * sin(x * 4.0 - u.time * 0.07 + f);
      let wide = 0.017 + 0.007 * cos(ph * 2.0 + f);
      let e = (y - mid) / wide;
      let on = sstep(1.0, 0.86, abs(e));
      let z = cos(ph);
      col += mnd_voice(f * 0.5) * exp(-abs(e) * 1.1) * 0.05 * aw;
      if (on > 0.0 && z > best) {
        best = z;
        cover = on;
        // Threads along the ribbon; light travels in them.
        let th = 0.6 + 0.4 * cos(e * 9.0);
        ink = mnd_voice(f * 0.5) * th * (0.22 + 0.16 * z + 0.55 * p3(0.5 + 0.5 * sin(x * 14.0 - u.time * (0.8 + 0.3 * f) + f * 2.0)) + 0.35 * u.pulse);
      }
    }
    col = mix(col, ink, cover * 0.75 * aw);
  }
  // Four ranges, one inside the other.
  for (var i = 0; i < 4; i++) {
    let f = f32(i);
    let h = (0.125 - 0.029 * f) * mnd_ridge(x * (1.6 + 1.5 * f) + 0.31 * f + 0.17, detail) + 0.004;
    if (y < h + 0.004) {
      let c = mix(fogColour(), u.top.rgb * 0.14, 0.25 + 0.2 * f) + mnd_voice(f * 0.33) * exp(-max(h - y, 0.0) * 260.0) * (0.12 + 0.12 * u.pulse) * aw;
      col = mix(col, c, sstep(0.0012, -0.0012, y - h) * (1.0 - 0.7 * mist()));
    }
  }
  return col;
}
// A mountain of triangles in triangles, open so that the sky shows through.
fn mnd_landmark(col: vec3f, x: f32, y: f32) -> vec3f {
  let H = 0.27 * u.lm2.z;
  let v = 1.0 - y / max(H, 0.001);
  if (v < 0.0 || v > 1.0) { return col; }
  // Barycentric places in the big triangle, folded into its corners.
  let half = 0.105 * v;
  if (abs(x) > half + 0.004) { return col; }
  var b = vec3f(1.0 - v, 0.5 * v + x / 0.21, 0.5 * v - x / 0.21);
  var hole = 0.0;
  var edge = 1.0;
  var s = 1.0;
  for (var i = 0; i < 4; i++) {
    let m = max(b.x, max(b.y, b.z));
    edge = min(edge, abs(m - 0.5) * s);
    if (m < 0.5) { hole = 1.0; break; }
    b = select(b * 2.0, b * 2.0 - 1.0, b == vec3f(m));
    s *= 0.5;
  }
  let rim = min(edge, min(min(1.0 - v + 0.0, 1.0), max(half - abs(x), 0.0) * 4.0));
  let climb = p3(0.5 + 0.5 * sin(v * 9.0 + u.time * 0.9));
  let light = mnd_voice(fract(v * 1.4)) * exp(-rim * 60.0) * (0.16 + 0.5 * climb + 0.4 * u.pulse);
  return mix(col, mix(u.top.rgb * 0.16, fogColour(), 0.25), (1.0 - hole) * 0.9 * u.lm2.z) + light * u.lm2.z * 0.8;
}
// The floor is a weave: strands along the way over and under strands across it.
fn mnd_ground(g: Ground) -> vec4f {
  let w = 0.9 + 6.0 * g.d;
  let near = exp(-w * 0.28);
  let a = g.X * 4.0 + 0.45 * sin(g.Z * 9.0);
  let b = g.Z * 26.0 + 0.45 * sin(g.X * 3.0);
  let over = step(0.5, fract((floor(a) + floor(b)) * 0.5));
  let ea = abs(fract(a) - 0.5);
  let eb = abs(fract(b) - 0.5);
  let e = select(eb, ea, over > 0.5);
  let along = select(g.X * 5.0 + u.time * 0.6, g.Z * 30.0 - u.time * 0.9, over > 0.5);
  let strand = sstep(0.44, 0.38, e);
  let sheen = 0.5 + 0.5 * cos(e * 7.0);
  let id = rand4(vec2f(select(floor(b) + 40.0, floor(a), over > 0.5), over));
  let run = p14(0.5 + 0.5 * sin(along + id.y * 6.28));
  let lit0 = mnd_voice(id.x) * (0.035 + 0.35 * run + 0.12 * u.pulse) * sheen * (0.4 + 0.6 * u.fx.x);
  var c = mix(u.ground.rgb * 0.3, u.ground.rgb * (0.7 + 0.8 * sheen) + lit0, strand);
  c = mix(u.ground.rgb + mnd_voice(0.5) * 0.03, c, clamp(near * 1.7, 0.0, 1.0));
  c += u.glow.rgb * exp(-g.x * g.x * 40.0) * exp(g.y * 8.0) * 0.12;
  return vec4f(c, 0.35);
}
fn mnd_move(l: vec3f, part: f32, va: f32) -> vec3f {
  let b = 0.014 * l.y * l.y;
  return l + vec3f(b * sin(u.time * 0.6 + va * 21.0 + l.y), 0.0, b * cos(u.time * 0.5 + va * 13.0));
}
fn mnd_mat(m: Mat) -> vec3f {
  let wake = 0.35 + 0.65 * u.fx.x;
  let part = i32(m.part + 0.5);
  let fr = pow(1.0 - max(dot(m.n, m.v), 0.0), 3.0);
  if (part == 1) { return mnd_voice(fract(m.stage * 9.0 + m.va)) * (0.7 + 0.5 * max(dot(m.n, m.v), 0.0) + 1.2 * u.pulse) * wake; }
  if (part == 2) {
    let run = p14(0.5 + 0.5 * sin(m.p.x * 3.0 + m.p.y * 2.0 - u.time * (1.2 + m.glow) + m.glow * 5.0));
    return lit(m, vec3f(0.05, 0.05, 0.08), 0.25) + mnd_voice(m.glow) * (0.16 + 1.0 * run + 0.5 * u.pulse + 0.4 * fr) * wake;
  }
  if (part == 3) {
    let film = 0.5 + 0.5 * cos(6.2832 * (max(dot(m.n, m.v), 0.0) + m.va + vec3f(0.0, 0.3, 0.6)));
    return lit(m, vec3f(0.04, 0.04, 0.08), 0.15) + (mnd_voice(fract(m.va * 3.0)) * 0.5 + film * 0.12) * (0.12 + m.glow * (0.3 + 0.8 * u.pulse) + 0.6 * fr) * wake;
  }
  // Branches: thoughts run outward along them.
  let run = p14(0.5 + 0.5 * sin(m.p.y * 5.0 - u.time * 2.0 + m.va * 20.0));
  return lit(m, vec3f(0.035, 0.03, 0.06), 0.5) + mnd_voice(fract(m.va * 2.0)) * (m.glow * 0.4 + run * 0.7 * m.glow + 0.25 * fr) * wake;
}
`

// Three strands plaited over the way.
function mindBraid(v) {
  const m = createMesh()
  const n = 40
  for (let s = 0; s < 3; s++) {
    const path = Array.from({ length: n + 1 }, (_, k) => {
      const t = k / n
      const a = Math.PI * t
      const p = (s * 2 * Math.PI) / 3 + t * (v ? 8 : 6) * Math.PI
      const r = 0.14 * Math.cos(p)
      return [(1.4 + r) * Math.cos(a), 0.02 + (2.25 + r * 1.3) * Math.pow(Math.sin(a), 0.72), 0.2 * Math.sin(p)]
    })
    addTube(m, path, path.map(() => 0.042), 5, { part: 2, glow: s * 0.5 })
  }
  return m
}

// A tree whose every branch is the whole tree again, smaller.
function mindTree(v) {
  const m = createMesh()
  const spread = [0.55, 0.75, 0.42][v]
  const arms = [3, 2, 3][v]
  const depth = arms === 2 ? 4 : 3
  const grow = (p, d, side, len, r, level) => {
    const q = [p[0] + d[0] * len, p[1] + d[1] * len, p[2] + d[2] * len]
    const o = { stage: level === 0 ? -1 : 0.06 + 0.15 * level, pivot: p }
    addTube(m, [p, [(p[0] + q[0]) / 2 + side[0] * len * 0.05, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2 + side[2] * len * 0.05], q], [r, r * 0.8, r * 0.66], level < 2 ? 6 : 4, o, { glows: [level, level + 0.5, level + 1].map((g) => g / (depth + 1)) })
    if (level === depth) { addBlob(m, q, [0.045, 0.045, 0.045], ...(arms === 2 ? [4, 6] : [3, 5]), { ...o, part: 1, glow: 1 }); return }
    const cross = [d[1] * side[2] - d[2] * side[1], d[2] * side[0] - d[0] * side[2], d[0] * side[1] - d[1] * side[0]]
    for (let k = 0; k < arms; k++) {
      const a = (k / arms) * 2 * Math.PI + level * 0.9
      const out = [0, 1, 2].map((i) => side[i] * Math.cos(a) + cross[i] * Math.sin(a))
      const nd = [0, 1, 2].map((i) => d[i] * Math.cos(spread) + out[i] * Math.sin(spread))
      const dot = out[0] * nd[0] + out[1] * nd[1] + out[2] * nd[2]
      const ns = [0, 1, 2].map((i) => out[i] - nd[i] * dot)
      const l = Math.hypot(...ns)
      grow(q, nd, ns.map((c) => c / l), len * 0.66, r * 0.62, level + 1)
    }
  }
  grow([0, 0, 0], [0, 1, 0], [1, 0, 0], 0.8, 0.06, 0)
  return m
}

// Octahedra at the corners of octahedra.
function mindOcta(m, c, r, level, o) {
  const dirs = [[1, 0, 0], [0, 0, 1], [-1, 0, 0], [0, 0, -1]]
  if (level === 0) {
    for (let k = 0; k < 4; k++) for (const s of [1, -1]) {
      const a = dirs[k]
      const b = dirs[(k + 1) % 4]
      const pa = [c[0] + a[0] * r, c[1], c[2] + a[2] * r]
      const pb = [c[0] + b[0] * r, c[1], c[2] + b[2] * r]
      const tip = [c[0], c[1] + s * r, c[2]]
      addFace(m, s > 0 ? [pa, tip, pb] : [pb, tip, pa], o, [0.2, 1, 0.2])
    }
    return
  }
  for (const d of [...dirs, [0, 1, 0], [0, -1, 0]]) mindOcta(m, [c[0] + (d[0] * r) / 2, c[1] + (d[1] * r) / 2, c[2] + (d[2] * r) / 2], r / 2, level - 1, o)
}

export const MIND_MESHES = [
  { kind: SCN_ARCH, variants: 2, build: mindBraid },
  { kind: SCN_TREE, variants: 3, build: mindTree },
  { kind: SCN_SHARD, variants: 2, build: (v) => { const m = createMesh(); mindOcta(m, [0, 1, 0], v ? 0.5 : 0.62, 2 - v, { part: 3 }); return m } },
  { kind: SCN_TUFT, variants: 2, build: (v) => {
    const m = createMesh()
    mindOcta(m, [0, 0.2, 0], 0.42, 1, { part: 3 })
    if (v) mindOcta(m, [0.45, 0.1, 0.15], 0.22, 1, { part: 3 })
    return m
  } },
]
