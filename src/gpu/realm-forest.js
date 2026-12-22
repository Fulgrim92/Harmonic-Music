// Living Forest: bioluminescent trees along a river. Same shape as realm-genesis.js.
import { SCN_TREE, SCN_TUFT } from '../game/scenery.js'
import { createMesh, addTube, addBlob } from './meshkit.js'

export const FOREST_WGSL = /* wgsl */ `
fn for_sky(x: f32, y: f32, detail: bool) -> vec3f {
  var col = mix(fogColour(), u.top.rgb * 0.15, sstep(0.0, 0.45, y));
  let band = 0.3 + 0.05 * sin(x * 1.9 + u.time * 0.07);
  let hang = select(exp(-(y - band) * 60.0), exp(-(band - y) * 9.0), y < band);
  col += u.glow.rgb * hang * (0.6 + 0.4 * sin(x * 23.0 + n1(x * 4.0 + u.time * 0.05) * 6.0)) * 0.15 * sstep(0.3, 0.7, u.fx.x);
  return col;
}
fn for_landmark(col: vec3f, x: f32, y: f32) -> vec3f {
  let d = length(vec2f(x / 0.15, (y - 0.17 * u.lm.y) / 0.07));
  return mix(col, u.ground.rgb * 0.3, sstep(1.03, 0.97, d) * u.lm.y);
}
fn for_ground(g: Ground) -> vec4f {
  let rx = 0.5 * sin(g.Z * 2.3) + 0.22 * sin(g.Z * 5.1 + 1.3);
  let water = sstep(0.32, 0.26, abs(g.X - rx));
  let moss = u.ground.rgb * (0.3 + 0.6 * n2(vec2f(g.X * 6.0, g.Z * 20.0)));
  return vec4f(mix(moss, for_sky(g.x, -g.y, false) * 0.5, water), water * 0.6);
}
fn for_move(l: vec3f, part: f32, va: f32) -> vec3f {
  return l + vec3f(sin(u.time * 0.8 + va * 6.0 + l.y) * 0.02 * l.y, 0.0, 0.0);
}
fn for_mat(m: Mat) -> vec3f {
  return lit(m, vec3f(0.03, 0.035, 0.03), 0.8) + u.glow.rgb * m.glow * (1.5 + 1.5 * u.pulse);
}
`

export const FOREST_MESHES = [
  { kind: SCN_TREE, variants: 2, build: (n) => {
    const m = createMesh()
    const grow = (p, a, b, len, r, lv) => {
      const e = [p[0] + len * Math.sin(a) * Math.cos(b), p[1] + len * Math.cos(a), p[2] + len * Math.sin(a) * Math.sin(b)]
      addTube(m, [p, e], [r, r * 0.65], lv ? 4 : 7, { stage: lv ? lv * 0.25 - 0.25 : -1 })
      if (lv === 3) { addBlob(m, e, [0.07, 0.07, 0.07], 4, 5, { stage: 0.6, glow: 1 }); return }
      for (let k = 0; k < 2; k++) grow(e, a * 0.5 + 0.45 + 0.1 * Math.sin(n * 7 + k), b + 1.2 + k * Math.PI + lv, len * 0.72, r * 0.62, lv + 1)
    }
    grow([0, 0, 0], 0.05, n, 1.0, 0.1, 0)
    return m
  } },
  { kind: SCN_TUFT, variants: 1, build: () => {
    const m = createMesh()
    for (let k = 0; k < 6; k++) addTube(m, [[k * 0.1 - 0.25, 0, 0], [k * 0.14 - 0.35, 0.8, 0.1]], [0.03, 0.004], 3, {}, { glows: [0, 0.6] })
    return m
  } },
]
