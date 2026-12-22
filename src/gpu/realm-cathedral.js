// Crystalline Cathedral: a nave of glass arches. Same shape as realm-genesis.js.
import { SCN_ARCH, SCN_SHARD, SCN_TUFT } from '../game/scenery.js'
import { createMesh, addTube, addCrystal } from './meshkit.js'

export const CATHEDRAL_WGSL = /* wgsl */ `
fn cat_sky(x: f32, y: f32, detail: bool) -> vec3f {
  return mix(fogColour(), u.top.rgb * 0.12, sstep(0.0, 0.5, y));
}
fn cat_landmark(col: vec3f, x: f32, y: f32) -> vec3f {
  let sw = 0.03 * (1.0 - y / (0.32 * max(u.lm.z, 0.01)));
  return mix(col, u.ground.rgb * 0.3, sstep(0.002, -0.002, abs(x) - sw) * u.lm.z);
}
fn cat_ground(g: Ground) -> vec4f {
  let gx = exp(-abs(fract(g.X * 1.25 + 0.5) - 0.5) * 60.0);
  let gz = exp(-abs(fract(g.Z * 5.0) - 0.5) * 60.0);
  return vec4f(u.ground.rgb * 0.4 + u.glow.rgb * max(gx, gz) * 0.08 * g.near, 0.6);
}
fn cat_move(l: vec3f, part: f32, va: f32) -> vec3f { return l; }
fn cat_mat(m: Mat) -> vec3f {
  return lit(m, vec3f(0.06, 0.05, 0.09), 0.25) + u.glow.rgb * m.glow * (1.0 + 1.5 * u.pulse);
}
`

export const CATHEDRAL_MESHES = [
  { kind: SCN_ARCH, variants: 1, build: () => {
    const m = createMesh()
    const path = []
    for (let k = 0; k <= 4; k++) path.push([-1.25, k * 0.325, 0])
    const am = Math.acos(0.35 / 1.6)
    for (let k = 1; k <= 8; k++) { const a = Math.PI - am * k / 8; path.push([0.35 + 1.6 * Math.cos(a), 1.3 + 1.6 * Math.sin(a), 0]) }
    for (const s of [1, -1]) addTube(m, path.map((p) => [p[0] * s, p[1], p[2]]), path.map(() => 0.07), 6, { glow: 0.05 })
    return m
  } },
  { kind: SCN_SHARD, variants: 1, build: () => { const m = createMesh(); addCrystal(m, [0, 0.05, 0], 2, 1.1, 0, 0.3, 6, [0, 0], {}, 0.6, 0.1); return m } },
  { kind: SCN_TUFT, variants: 1, build: () => { const m = createMesh(); for (let k = 0; k < 3; k++) addCrystal(m, [k * 0.22 - 0.22, 0, 0], 0.9 - k * 0.2, 0.6 - k * 0.15, 0.08, 0.09, 6, [(k - 1) * 0.25, 0], {}, 0.8, 0.05); return m } },
]
