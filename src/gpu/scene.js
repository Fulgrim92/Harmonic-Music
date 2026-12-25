// The sky-and-ground shader and the mesh shader, assembled from the realm files.
import { U_WGSL, U_SKY_WGSL } from './common.js'
import { MESH_RANGE } from './meshkit.js'
import { GENESIS_WGSL, GENESIS_MESHES } from './realm-genesis.js'
import { FOREST_WGSL, FOREST_MESHES } from './realm-forest.js'
import { CATHEDRAL_WGSL, CATHEDRAL_MESHES } from './realm-cathedral.js'
import { GARDEN_WGSL, GARDEN_MESHES } from './realm-garden.js'
import { SINGULARITY_WGSL, SINGULARITY_MESHES } from './realm-singularity.js'
import { MIND_WGSL, MIND_MESHES } from './realm-mind.js'
import { TRANSCENDENCE_WGSL, TRANSCENDENCE_MESHES } from './realm-transcendence.js'
import { TUNNEL_WGSL } from './tunnel.js'
import { STYLE_WGSL } from './style.js'

// In the order of REALMS (src/game/scenery.js).
export const REALM_ART = [
  { prefix: 'gen', wgsl: GENESIS_WGSL, meshes: GENESIS_MESHES },
  { prefix: 'for', wgsl: FOREST_WGSL, meshes: FOREST_MESHES },
  { prefix: 'cat', wgsl: CATHEDRAL_WGSL, meshes: CATHEDRAL_MESHES },
  { prefix: 'gar', wgsl: GARDEN_WGSL, meshes: GARDEN_MESHES },
  { prefix: 'grv', wgsl: SINGULARITY_WGSL, meshes: SINGULARITY_MESHES },
  { prefix: 'mnd', wgsl: MIND_WGSL, meshes: MIND_MESHES },
  { prefix: 'tra', wgsl: TRANSCENDENCE_WGSL, meshes: TRANSCENDENCE_MESHES },
]

// The sky shader exists three times, so that a phone never compiles or carries
// worlds it does not show: with the first three, the later four, and all (for
// the ways between the two groups).
export const SKY_EARLY = 1
export const SKY_LATE = 2
export const SKY_ALL = 3

// What the realm functions receive, and the shared lighting.
const REALM_API_WGSL = /* wgsl */ `
// A ground point. X, Z: world units (Z moves with the travel); d: depth (0 player,
// 1 where beings appear); near: 1 close by .. 0 far; x, y: as for the sky (y < 0).
struct Ground { X: f32, Z: f32, d: f32, near: f32, x: f32, y: f32 }
// A mesh point. p: in the shape's own units; n: normal and v: toward the eye, both
// in view space (x right, y up, z away); q: view-space position; ao: 0 at the foot
// .. 1 above; glow, part, stage: from the mesh; growth, va (variant), kind: the piece.
struct Mat { p: vec3f, n: vec3f, v: vec3f, q: vec3f, ao: f32, glow: f32, part: f32, stage: f32, growth: f32, va: f32, kind: i32, d: f32 }
// Light from the horizon (things are backlit), the sky, and the player's own light.
fn lit(m: Mat, albedo: vec3f, rough: f32) -> vec3f {
  let sun = normalize(vec3f(0.12, 0.3, 1.0));
  let sunC = (u.glow.rgb * (1.6 + 1.0 * u.pulse) + vec3f(1.6, 1.1, 0.5) * u.pl.w) * (0.35 + 0.65 * u.fx.x);
  let shine = mix(120.0, 6.0, rough);
  var c = albedo * (sunC * max(dot(m.n, sun), 0.0) + (u.top.rgb * 1.5 + u.glow.rgb * 0.15) * (0.5 + 0.5 * m.n.y));
  c += sunC * pow(max(dot(m.n, normalize(sun + m.v)), 0.0), shine) * (1.0 - rough) * 0.6;
  // Backlight wraps around the silhouette.
  let rim = pow(1.0 - max(dot(m.n, m.v), 0.0), 3.0);
  c += sunC * rim * (0.35 + 0.65 * max(dot(-m.v, sun), 0.0)) * 0.35;
  let toP = vec3f(u.pl.x * 0.85 * u.aspect, u.pl.y * 0.75 - 0.05, 0.9) - m.q;
  let d2 = dot(toP, toP);
  let lp = toP / sqrt(d2 + 0.0001);
  let pc = (u.glow.rgb * 0.5 + vec3f(0.5)) * u.pl.z / (0.12 + d2);
  c += pc * (albedo * max(dot(m.n, lp), 0.0) + vec3f(0.25) * (1.0 - rough) * pow(max(dot(m.n, normalize(lp + m.v)), 0.0), shine));
  return c * (0.35 + 0.65 * m.ao);
}
`

export const SKY_WGSL = U_SKY_WGSL + STYLE_WGSL + REALM_API_WGSL + /* wgsl */ `
struct VO { @builtin(position) pos: vec4f, @location(0) uv: vec2f, @location(1) @interpolate(flat) air: vec4f }
// The low-resolution colour field (f, g) from the field pass, and its sampler.
@group(0) @binding(1) var fieldTex: texture_2d<f32>;
@group(0) @binding(2) var fieldSamp: sampler;
@vertex fn vs(@builtin(vertex_index) i: u32) -> VO {
  var p = array<vec2f, 3>(vec2f(-1.0, -1.0), vec2f(3.0, -1.0), vec2f(-1.0, 3.0));
  var o: VO;
  o.pos = vec4f(p[i], 0.0, 1.0);
  o.uv = p[i] * 0.5 + 0.5;
  o.air = vec4f(fogNow(), mistNow());
  return o;
}
` + GENESIS_WGSL + FOREST_WGSL + CATHEDRAL_WGSL + GARDEN_WGSL + SINGULARITY_WGSL + MIND_WGSL + TRANSCENDENCE_WGSL + TUNNEL_WGSL + /* wgsl */ `
override WORLDS: u32 = 3u;
// rgb: light; a: 1 covers the mirrored world drawn before, less lets it through.
@fragment fn fs(v: VO) -> @location(0) vec4f {
  fogV = v.air.rgb;
  mistV = v.air.w;
  if (STYLED) { styleAt(v.pos.xy); }
  let px = fwidth(v.uv.y); // one pixel in screen heights
  let y = v.uv.y - 0.42;
  let persp = max(-2.5 * y, 0.0);
  // Sideways position, with the horizon's lean taken out.
  let cx = v.uv.x * 2.0 - 1.0 - leanAt(persp);
  let x = cx * 0.5 * u.aspect;
  let fogC = fogColour();
  // Quality level (src/game/quality.js): 0 drops the finest detail.
  let detail = u.lm.w > 0.5;
  let ab = u.c0.w;
  let off = u32(u.fx.z); // ?off= feature switches: 1 colour field, 2 place
  // Replace, don't layer: once the tunnel is complete the place is not computed.
  var placeK = 1.0 - sstep(0.85, 0.97, ab);
  if ((off & 2u) != 0u) { placeK = 0.0; }
  var base = mix(fogC, u.top.rgb * 0.12, sstep(0.0, 0.5, y));
  // Where the beings first appear (deep in the play space), and the lanes on the ground.
  let preq = max(2.0 * abs(x) / (0.85 * u.aspect), max(y / 0.35, -y / 0.4));
  var laneK = sstep(0.45, 0.2, preq);
  var mirror = 0.0;
  var col = base;
  if (y < 0.0) {
    let d = (1.0 / persp - 0.9) / 6.0;
    var g: Ground;
    g.X = cx / (persp * 0.85);
    g.Z = d + u.rw.w;
    g.d = d;
    g.near = 1.0 - smoothstep(0.2, 1.3, d);
    g.x = x;
    g.y = y;
    let fog = fogAt(d);
    base = mix(u.ground.rgb * 0.5, fogC, fog);
    col = base;
    laneK = max(laneK, sstep(1.3, 0.9, abs(g.X)));
    if (placeK > 0.001) {
      var s = vec4f(0.0);
      if ((WORLDS & 1u) != 0u) {
        if (u.rw.x > 0.001) { s += gen_ground(g) * u.rw.x; }
        if (u.rw.y > 0.001) { s += for_ground(g) * u.rw.y; }
        if (u.rw.z > 0.001) { s += cat_ground(g) * u.rw.z; }
      }
      if ((WORLDS & 2u) != 0u) {
        if (u.rw2.x > 0.001) { s += gar_ground(g) * u.rw2.x; }
        if (u.rw2.y > 0.001) { s += grv_ground(g) * u.rw2.y; }
        if (u.rw2.z > 0.001) { s += mnd_ground(g) * u.rw2.z; }
        if (u.rw2.w > 0.001) { s += tra_ground(g) * u.rw2.w; }
      }
      col = mix(base, mix(s.rgb, fogC, fog), placeK);
      mirror = s.a * (1.0 - fog) * placeK * (1.0 - 0.8 * ab);
    }
    if (STYLED) { col += styleGround(g.X, g.Z, d, persp, px) * (1.0 - ab); }
  } else if (placeK > 0.001) {
    var s = vec3f(0.0);
    if ((WORLDS & 1u) != 0u) {
      if (u.rw.x > 0.001) { s += gen_sky(x, y, detail) * u.rw.x; }
      if (u.rw.y > 0.001) { s += for_sky(x, y, detail) * u.rw.y; }
      if (u.rw.z > 0.001) { s += cat_sky(x, y, detail) * u.rw.z; }
    }
    if ((WORLDS & 2u) != 0u) {
      if (u.rw2.x > 0.001) { s += gar_sky(x, y, detail) * u.rw2.x; }
      if (u.rw2.y > 0.001) { s += grv_sky(x, y, detail) * u.rw2.y; }
      if (u.rw2.z > 0.001) { s += mnd_sky(x, y, detail) * u.rw2.z; }
      if (u.rw2.w > 0.001) { s += tra_sky(x, y, detail) * u.rw2.w; }
    }
    if ((WORLDS & 1u) != 0u) {
      if (u.lm.x > 0.001) { s = gen_landmark(s, x, y); }
      if (u.lm.y > 0.001) { s = for_landmark(s, x, y); }
      if (u.lm.z > 0.001) { s = cat_landmark(s, x, y); }
    }
    if ((WORLDS & 2u) != 0u) {
      if (u.lm2.x > 0.001) { s = gar_landmark(s, x, y); }
      if (u.lm2.y > 0.001) { s = grv_landmark(s, x, y); }
      if (u.lm2.z > 0.001) { s = mnd_landmark(s, x, y); }
      if (u.lm2.w > 0.001) { s = tra_landmark(s, x, y); }
    }
    col = mix(base, mix(s, fogC, exp(-y * mix(60.0, 9.0, mist()))), placeK);
  }
  // The journey rush: light streaks out of the horizon toward the viewer.
  let rush = u.fx.y;
  if (rush > 0.01 && y >= 0.0) {
    col += u.glow.rgb * rush * pow(n1(atan2(y + 0.02, x) * 60.0 + u.time * 0.3), 6.0) * exp(-length(vec2f(x, y)) * 1.5);
  }
  // Before the glass closes in, only the upper air has any of it.
  if (ab > 0.01 && (off & 1u) == 0u && (ab > 0.35 || y > 0.06)) { col = tunnel(col, x, y, laneK, ab, px); }
  // The peak: the horizon opens, and long gold rays turn slowly over the whole sky.
  let peak = u.pl.w;
  if (peak > 0.003) {
    let an = atan2(y, x);
    let r = length(vec2f(x, y));
    let rays = pow(n1((an + u.time * 0.05) * 9.0), 2.0) * 0.7 + p3(n1((an - u.time * 0.03) * 21.0 + 40.0)) * 0.5;
    let gold = mix(vec3f(1.0, 0.62, 0.22), u.glow.rgb, 0.35);
    col += gold * peak * (rays * exp(-r * 2.2) * select(0.35, 1.0, y >= 0.0) * (0.5 + 0.3 * u.pulse) * (1.0 - 0.75 * laneK) + 0.28 * exp(-r * 11.0));
  }
  // Horizon glow follows the music.
  col += u.glow.rgb * exp(-abs(y) * 16.0 - x * x * 5.0) * (0.05 + 0.2 * u.pulse + 0.06 * u.energy + 0.5 * rush) * (1.0 - 0.6 * ab);
  if (STYLED) {
    col = styleGrade(col, 0.0, 0.0);
    // The sky's rings keep the colours of their own turns.
    if (u.sx.x > 0.5 && y > 0.25) { col += skyRings(x, y, px); }
  }
  return vec4f(col, 1.0 - mirror);
}
`

// One mesh shader per realm. Instance layout: src/game/scenery.js writeScenery();
// vertex layout: src/gpu/meshkit.js.
export function meshWgsl(art) {
  return U_WGSL + STYLE_WGSL + REALM_API_WGSL + art.wgsl + /* wgsl */ `
override MIRROR: bool = false;
struct MO {
  @builtin(position) pos: vec4f, @location(0) p: vec3f, @location(1) n: vec3f, @location(2) q: vec3f,
  @location(3) k: vec4f, @location(4) @interpolate(flat) inst: vec4f, @location(5) @interpolate(flat) fade: vec2f,
}
@vertex fn vs(@location(0) pos: vec4f, @location(1) ext: vec4f, @location(2) misc: vec4f, @location(3) vp0: vec4f, @location(4) vn0: vec4f, @location(5) piv0: vec4f) -> MO {
  let vp = vp0 * ${MESH_RANGE}.0;
  let vn = vn0 * ${MESH_RANGE}.0;
  let piv = piv0 * ${MESH_RANGE}.0;
  let kind = i32(ext.z + 0.5);
  let va = misc.x;
  var grow = 1.0;
  if (vp.w >= 0.0) { grow = sstep(vp.w, vp.w + 0.3, ext.w); }
  var l = ${art.prefix}_move(mix(piv.xyz, vp.xyz, grow), piv.w, va);
  if (STYLED) { l = styleMove(l, pos.z); }
  var n = vn.xyz;
  var sx = 0.75 / u.aspect;
  if (kind == 1) {
    // Arches span the nave in world units and stay square to the path.
    sx = 0.85;
  } else {
    let a = va * 6.2832;
    let c = cos(a);
    let s = sin(a);
    l = vec3f(c * l.x + s * l.z, l.y, c * l.z - s * l.x);
    n = vec3f(c * n.x + s * n.z, n.y, c * n.z - s * n.x);
    // Far to the side, the wide view would stretch things: hold their proportions.
    let wc = 0.9 + 6.0 * max(pos.z, 0.0);
    sx *= wc / length(vec2f(wc, pos.x * 0.85 * u.aspect));
  }
  let w = 0.9 + 6.0 * pos.z + l.z * pos.w * 0.75;
  var Y = pos.y + l.y * pos.w;
  if (MIRROR) { Y = -2.0 - Y; }
  let vx = pos.x * 0.85 + l.x * pos.w * sx;
  let vy = Y * 0.75 - 0.05;
  var o: MO;
  // Reversed depth: near / w, so far things keep their precision.
  o.pos = vec4f(vx + u.fx.w * (w - 0.9), HORIZON * w + vy, 0.15, w);
  o.p = vp.xyz;
  o.n = n;
  // Lighting is done for the real side, also in the reflection.
  o.q = vec3f(vx * u.aspect, (pos.y + l.y * pos.w) * 0.75 - 0.05, w);
  o.k = vec4f(vn.w, piv.w, vp.w, sstep(-0.1, 0.35, Y * select(1.0, -1.0, MIRROR) + select(1.0, -1.0, MIRROR)));
  o.inst = vec4f(ext.w, va, ext.z, pos.z);
  // New pieces come out of the fog; near ones pass by at full strength.
  o.fade = vec2f(select(1.0, misc.y, pos.z > 0.5), grow);
  return o;
}
@fragment fn fs(v: MO, @builtin(front_facing) front: bool) -> @location(0) vec4f {
  var m: Mat;
  m.p = v.p;
  m.v = normalize(-v.q);
  m.n = normalize(v.n);
  if (dot(m.n, m.v) < 0.0) { m.n = -m.n; }
  m.q = v.q;
  m.ao = v.k.w;
  m.glow = v.k.x;
  m.part = v.k.y;
  m.stage = v.k.z;
  m.growth = v.inst.x;
  m.va = v.inst.y;
  m.kind = i32(v.inst.z + 0.5);
  m.d = max((v.q.z - 0.9) / 6.0, 0.0);
  var c = ${art.prefix}_mat(m);
  // Abstraction: bodies turn into dark shapes edged in the chord's colours.
  let ab = u.c0.w;
  let rim = pow(1.0 - abs(dot(m.n, m.v)), 2.5);
  c = mix(c, c * 0.35 + chordTint(m.va) * (lum(c) * 0.8 + rim * (0.7 + 1.2 * u.pulse)), ab);
  c = mix(c, fogColour(), max(fogAt(m.d), 1.0 - v.fade.x));
  if (STYLED) {
    styleAt(v.pos.xy);
    c = styleGrade(c, 1.0 - fogAt(m.d), rim);
  }
  return vec4f(c, 1.0);
}
`
}
