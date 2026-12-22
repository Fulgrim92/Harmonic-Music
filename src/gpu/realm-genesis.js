// Genesis: first light over a black mirror sea. Sky, ground, landmark, meshes and
// material. Every realm file has the same five WGSL functions; see
// docs/design-cards/luminous-depth.md.
import { SCN_FILAMENT, SCN_TUFT } from '../game/scenery.js'
import { createMesh, addTube, addBlob, MESH_FLOATS } from './meshkit.js'

export const GENESIS_WGSL = /* wgsl */ `
const GEN_SUN = vec2f(0.105, 0.004);
// Dawn without its details; also what the water mirrors.
fn gen_dawn(x: f32, y: f32) -> vec3f {
  let aw = 0.3 + 0.7 * u.fx.x;
  let q = vec2f(x, y) - GEN_SUN;
  let sd = length(q);
  // Night above, a cool band, then peach that gathers around the sun.
  var col = mix(fogColour(), u.top.rgb * vec3f(0.16, 0.2, 0.28), sstep(-0.02, 0.46, y));
  col += u.glow.rgb * (exp(-y * 7.5) * exp(-abs(q.x) * 1.5) * vec3f(0.68, 0.45, 0.24) + exp(-sd * 13.0) * 0.32) * aw;
  // The sun: a crisp disc, deeper in colour toward the water.
  let disc = sstep(0.0555, 0.0535, sd);
  let sunC = mix(u.glow.rgb * vec3f(1.5, 0.8, 0.5), vec3f(1.7, 1.12, 0.6), sstep(0.0, 0.06, y));
  return mix(col, sunC * (0.75 + 0.25 * u.pulse), disc * aw);
}
// Two ranges of hills in the haze: x = the far one's height, y = the near one's.
fn gen_hills(x: f32) -> vec2f {
  let a = n1(x * 5.0 + 3.1);
  let far = 0.012 + 0.05 * a * a + 0.007 * n1(x * 23.0);
  let near = 0.034 * sstep(0.03, 0.5, abs(x + 0.05)) * (0.5 + n1(x * 9.0 + 40.0));
  return vec2f(far, near);
}
// Sky colour (linear) at x (screen heights from the centre) and y (screen heights above the horizon, > 0).
fn gen_sky(x: f32, y: f32, detail: bool) -> vec3f {
  var col = gen_dawn(x, y);
  let aw = u.fx.x;
  // Thin strata, lit from below by the dawn.
  let lit0 = u.glow.rgb * exp(-abs(x - GEN_SUN.x) * 1.8) * exp(-y * 3.6);
  let band = sstep(0.04, 0.1, y) * sstep(0.42, 0.2, y);
  var strata = 0.0;
  if (band > 0.0) { strata = sstep(0.52, 0.85, n2(vec2f(x * 2.6 + u.time * 0.006, y * 34.0 + x * 2.0))) * band; }
  col = mix(col, u.top.rgb * 0.22 + lit0 * 0.75, strata * 0.6);
  if (detail && y > 0.12) {
    let cell = vec2f(x, y) * 62.0;
    let id = floor(cell);
    let h = h2(id);
    let at = fract(cell) - vec2f(0.12 + 0.76 * fract(h * 57.0), 0.12 + 0.76 * fract(h * 91.0));
    let star = step(0.8, h) * exp(-dot(at, at) * 420.0) * (0.55 + 0.45 * sin(u.time * (0.6 + 2.0 * fract(h * 31.0)) + h * 90.0));
    col += vec3f(0.75, 0.86, 1.0) * star * (0.6 + 2.2 * fract(h * 13.0)) * sstep(0.12, 0.4, y) * (1.0 - strata) * (0.4 + 0.6 * aw);
  }
  // The hills: hazy far, dark near, their crests catching the light.
  let hills = gen_hills(x);
  let warm = u.glow.rgb * exp(-abs(x - GEN_SUN.x) * 7.0) * (0.3 + 0.7 * aw);
  let farC = mix(u.top.rgb * 0.3, fogColour(), 0.42) + warm * (0.05 + 0.28 * exp(-max(hills.x - y, 0.0) * 420.0));
  col = mix(col, farC, sstep(0.001, -0.001, y - hills.x) * (1.0 - 0.75 * mist()));
  let nearC = mix(u.top.rgb * 0.12, fogColour(), 0.16) + warm * 0.12 * exp(-max(hills.y - y, 0.0) * 500.0);
  return mix(col, nearC, sstep(0.001, -0.001, y - hills.y) * (1.0 - 0.8 * mist()));
}
// The realm's landmark on the horizon, risen by u.lm (also seen from the realm before it).
fn gen_landmark(col: vec3f, x: f32, y: f32) -> vec3f {
  // A needle of light, thinning as it climbs, with a faint veil and a foot of glow.
  let top = 0.44 * u.lm.x + 0.001;
  let up = clamp(1.0 - y / top, 0.0, 1.0);
  let ax = abs(x + 0.052);
  let core = exp(-ax * mix(1400.0, 420.0, up)) * up;
  let veil = exp(-ax * 60.0) * up * up * (0.75 + 0.25 * sin(y * 90.0 - u.time * 1.3));
  let foot = exp(-ax * 45.0 - y * 70.0);
  return col + (u.glow.rgb * 0.7 + vec3f(0.3)) * (core * (1.1 + 0.9 * u.pulse) + veil * 0.09 + foot * 0.25) * u.lm.x;
}
// Ground: rgb light, a = how much of the mirrored world shows through (0..1).
fn gen_ground(g: Ground) -> vec4f {
  // Long flat ripples: broad swell and fine wind lines, calmer in the distance.
  let sw = n2(vec2f(g.X * 3.0 + u.time * 0.1, g.Z * 58.0 - u.time * 0.3)) - 0.5;
  let fine = n2(vec2f(g.X * 11.0 - u.time * 0.2, g.Z * 230.0 + u.time * 0.7)) - 0.5;
  let rip = (sw * 0.7 + fine * 0.6 * g.near) * min(-g.y, 0.16);
  let ry = max(-g.y + rip * 0.55, 0.001);
  let rx = g.x + rip * 0.12;
  var sky = gen_dawn(rx, ry);
  let hills = gen_hills(rx);
  sky = mix(sky, mix(u.top.rgb * 0.2, fogColour(), 0.35), sstep(0.004, -0.004, ry - max(hills.x, hills.y)) * (1.0 - 0.75 * mist()));
  // Grazing water mirrors everything, at the feet one looks into the deep.
  let fres = mix(0.2, 0.92, exp(g.y * 6.5));
  // The sun's path: glints on the ripples that face it, widening toward the player.
  let px = (g.x - GEN_SUN.x * (1.0 + g.y * 0.9)) / (0.022 + 0.2 * -g.y);
  let path = exp(-px * px) * exp(g.y * 3.2);
  let glint = sstep(0.1, 0.5, sw * 0.55 + fine * 0.95);
  let sun = u.glow.rgb * path * (0.07 + 1.5 * glint) * (0.25 + 0.75 * u.fx.x) * (0.75 + 0.5 * u.pulse);
  return vec4f(sky * fres + u.ground.rgb * 0.25 + sun, mix(0.42, 0.62, fres));
}
fn gen_move(l: vec3f, part: f32, va: f32) -> vec3f {
  if (part < 0.5) { return l; }
  // Stems bow slowly as if under water; what they carry goes with them.
  let b = l.y * l.y * 0.022;
  var o = l + vec3f(b * sin(u.time * 0.7 + va * 40.0), 0.0, b * cos(u.time * 0.53 + va * 23.0));
  if (part > 2.5) { o.y += 0.05 * sin(u.time * 0.9 + va * 17.0 + part * 2.0); }
  return o;
}
fn gen_mat(m: Mat) -> vec3f {
  let fr = pow(1.0 - max(dot(m.n, m.v), 0.0), 3.0);
  if (m.part < 0.5) {
    // Wet stone: near black, with the dawn along its edge.
    return lit(m, vec3f(0.018, 0.02, 0.03), 0.12) + (u.glow.rgb * 0.5 + u.top.rgb) * fr * 0.7;
  }
  let breath = 0.75 + 0.25 * sin(u.time * 1.4 + m.va * 30.0 - m.p.y * 1.5) + 0.9 * u.pulse;
  let tint = mix(u.glow.rgb, vec3f(1.0, 0.86, 0.72), 0.25 + 0.5 * m.glow);
  if (m.part < 1.5) {
    // The stalk: dark glass with light rising inside it.
    let rise = exp(-abs(fract(m.p.y * 0.22 - u.time * 0.12 + m.va) - 0.5) * 14.0);
    return lit(m, vec3f(0.05, 0.045, 0.06), 0.3) + tint * (m.glow * 0.6 * breath + rise * 0.8 * u.fx.x);
  }
  if (m.part < 2.5) {
    // Petals: thin, lit through from behind, brightest at their rims.
    let thru = 0.35 + 0.65 * abs(dot(m.n, vec3f(0.1, 0.25, 0.96)));
    return tint * (m.glow * m.glow * 1.7 * breath + 0.16 * thru) + u.glow.rgb * fr * 0.35;
  }
  return tint * (0.5 + 1.4 * m.glow) * breath;
}
`

// One vertex whose folded place (pivot) is given apart from its unfolded one.
function genesisVertex(m, p, n, folded, stage, glow, part) {
  const l = Math.hypot(n[0], n[1], n[2]) || 1
  m.v.push(p[0], p[1], p[2], stage, n[0] / l, n[1] / l, n[2] / l, glow, folded[0], folded[1], folded[2], part)
  return m.v.length / MESH_FLOATS - 1
}

const GENESIS_STEM = 3.5 // height of a grown stalk
const GENESIS_BUD = 0.46 // share of it that a young one has
const GENESIS_OPEN = 0.2 // growth at which stalk and flower unfold together

// A slender stalk with a slight curve; the young one is the same, shorter.
function genesisStalk(m) {
  const path = []
  const radii = []
  const glows = []
  for (let k = 0; k <= 14; k++) {
    const t = k / 14
    path.push([0.1 * Math.sin(t * Math.PI), t * GENESIS_STEM, 0])
    radii.push(0.034 * (1 - 0.72 * t) + 0.03 * Math.exp(-t * 18))
    glows.push(0.05 + 0.75 * t * t * t)
  }
  addTube(m, path, radii, 6, { part: 1, stage: GENESIS_OPEN }, { glows })
  for (let o = 0; o < m.v.length; o += MESH_FLOATS) {
    m.v[o + 8] = m.v[o]
    m.v[o + 9] = m.v[o + 1] * GENESIS_BUD
    m.v[o + 10] = m.v[o + 2]
  }
}

// A ring of petals: closed as a bud, open as a cup. reach, lift: the open tip.
function genesisPetals(m, count, turn, reach, lift, width, curl) {
  const top = GENESIS_STEM
  const low = top * GENESIS_BUD
  const rows = 6
  for (let k = 0; k < count; k++) {
    const a = turn + (k / count) * 2 * Math.PI
    const out = [Math.cos(a), Math.sin(a)]
    const at = (t, s, open) => {
      const w = (open ? width : width * 0.55) * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.75) * 0.97 + 0.03), 0.9) * s
      const r = open ? 0.03 + reach * Math.pow(t, 1.15) : 0.02 + 0.13 * Math.sin(Math.PI * t)
      const h = open ? lift * Math.sin(t * Math.PI * curl) + 0.1 * s * s * t : 0.62 * t
      return [out[0] * r - out[1] * w, (open ? top : low) + h, out[1] * r + out[0] * w]
    }
    const ids = []
    for (let j = 0; j <= rows; j++) {
      const t = j / rows
      for (let s = -1; s <= 1; s++) {
        const p = at(t, s, true)
        const e = 0.02
        const du = at(Math.min(1, t + e), s, true).map((c, i) => c - at(Math.max(0, t - e), s, true)[i])
        const n = [-out[0] * du[1], Math.max(0.05, out[0] * du[0] + out[1] * du[2]), -out[1] * du[1]]
        ids.push(genesisVertex(m, p, n, at(t, s, false), GENESIS_OPEN, 0.12 + 0.6 * t * t + 0.2 * Math.abs(s), 2))
      }
    }
    for (let j = 0; j < rows; j++) {
      for (let s = 0; s < 2; s++) {
        const i = j * 3 + s
        m.i.push(ids[i], ids[i + 1], ids[i + 3], ids[i + 1], ids[i + 4], ids[i + 3])
      }
    }
  }
}

// A hoop around the flower that opens out of its middle late in the growth.
function genesisHoop(m, y, r, tilt, stage, part) {
  const path = []
  for (let k = 0; k < 28; k++) {
    const a = (k / 28) * 2 * Math.PI
    path.push([r * Math.cos(a), y + tilt * r * Math.cos(a + 0.7), r * Math.sin(a)])
  }
  addTube(m, path, path.map(() => 0.011), 4, { part, stage, glow: 0.45, pivot: [0, y, 0] }, { closed: true })
}

export const GENESIS_MESHES = [
  { kind: SCN_FILAMENT, variants: 3, build: (n) => {
    const m = createMesh()
    genesisStalk(m)
    if (n === 0) {
      // A water lily on a stalk.
      genesisPetals(m, 7, 0, 0.72, 0.42, 0.17, 0.62)
      genesisPetals(m, 5, 0.5, 0.42, 0.6, 0.14, 0.52)
    } else if (n === 1) {
      // A narrow bell with two hoops hovering around it.
      genesisPetals(m, 6, 0.3, 0.34, 0.78, 0.15, 0.5)
      genesisHoop(m, GENESIS_STEM + 0.42, 0.62, 0.22, 0.45, 3)
      genesisHoop(m, GENESIS_STEM + 0.42, 0.88, -0.3, 0.65, 4)
    } else {
      // A spray of stamens, each with a bead of light.
      for (let k = 0; k < 13; k++) {
        const up = 1 - (k + 0.5) / 13 * 1.05
        const a = k * 2.39996
        const s = Math.sqrt(Math.max(0, 1 - up * up))
        const tip = [0.68 * s * Math.cos(a), GENESIS_STEM + 0.1 + 0.68 * up, 0.68 * s * Math.sin(a)]
        const root = [0, GENESIS_STEM, 0]
        const o = { part: 1, stage: GENESIS_OPEN, pivot: [0, GENESIS_STEM * GENESIS_BUD, 0] }
        addTube(m, [root, tip.map((c, i) => root[i] + (c - root[i]) * 0.5 + (i === 1 ? 0.06 : 0)), tip], [0.008, 0.007, 0.005], 3, o, { glows: [0.5, 0.2, 0.7] })
        addBlob(m, tip, [0.036, 0.036, 0.036], 4, 6, { ...o, part: 2, glow: 1.1 })
      }
    }
    // The heart of the flower.
    addBlob(m, [0, GENESIS_STEM + 0.06, 0], [0.06, 0.08, 0.06], 5, 7, { part: 2, glow: 1.15, stage: GENESIS_OPEN, pivot: [0, GENESIS_STEM * GENESIS_BUD + 0.2, 0] })
    return m
  } },
  { kind: SCN_TUFT, variants: 2, build: (n) => {
    // Smooth stones, half in the water.
    const m = createMesh()
    const stones = n === 0 ? [[-0.12, 0, 0.4, 0.2, 0.3], [0.36, 0.1, 0.2, 0.11, 0.17]] : [[0, 0, 0.3, 0.34, 0.26], [-0.36, -0.12, 0.2, 0.12, 0.22], [0.33, 0.16, 0.13, 0.07, 0.12]]
    stones.forEach((s, k) => addBlob(m, [s[0], s[3] * 0.25, s[1]], [s[2], s[3], s[4]], 8, 12, {}, (d) => 1 + 0.08 * Math.sin(d[0] * 3 + k * 2 + n) + 0.06 * Math.cos(d[2] * 4 + k)))
    return m
  } },
]
