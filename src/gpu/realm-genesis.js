// Genesis: a quiet, open horizon. Sky, ground, landmark, meshes and material.
// Every realm file has the same five WGSL functions; see docs/design-cards/luminous-depth.md.
import { SCN_FILAMENT, SCN_TUFT } from '../game/scenery.js'
import { createMesh, addTube, addBlob } from './meshkit.js'

export const GENESIS_WGSL = /* wgsl */ `
// Sky colour (linear) at x (screen heights from the centre) and y (screen heights above the horizon, > 0).
fn gen_sky(x: f32, y: f32, detail: bool) -> vec3f {
  let aw = u.fx.x;
  var col = mix(fogColour(), u.top.rgb * 0.12, sstep(0.0, 0.5, y));
  let sd = length(vec2f(x - 0.06, y - 0.05));
  col += u.glow.rgb * (sstep(0.047, 0.044, sd) * 3.0 + exp(-sd * 9.0) * 0.5) * (0.3 + 0.7 * aw);
  return col;
}
// The realm's landmark on the horizon, risen by u.lm (also seen from the realm before it).
fn gen_landmark(col: vec3f, x: f32, y: f32) -> vec3f {
  let beam = exp(-abs(x) * 90.0) * (1.0 - smoothstep(0.0, 0.42 * u.lm.x + 0.001, y));
  return col + u.glow.rgb * beam * 1.5 * u.lm.x;
}
// Ground: rgb light, a = how much of the mirrored world shows through (0..1).
fn gen_ground(g: Ground) -> vec4f {
  let rip = (n1(g.Z * 40.0 + u.time * 0.7) - 0.5) * 0.02 * g.near;
  let sky = gen_sky(g.x, -g.y + rip, false);
  return vec4f(sky * 0.35 + u.ground.rgb * 0.3, 0.5);
}
fn gen_move(l: vec3f, part: f32, va: f32) -> vec3f {
  return l + vec3f(0.05 * sin(l.y * 2.5 - u.time * 1.2 + va * 6.0) * l.y * 0.25, 0.0, 0.0) * part;
}
fn gen_mat(m: Mat) -> vec3f {
  return lit(m, vec3f(0.05, 0.05, 0.07), 0.35) + u.glow.rgb * m.glow * (1.5 + 1.5 * u.pulse);
}
`

export const GENESIS_MESHES = [
  { kind: SCN_FILAMENT, variants: 1, build: () => {
    const m = createMesh()
    const path = []
    const radii = []
    const glows = []
    for (let k = 0; k <= 12; k++) { path.push([0, k * 0.33, 0]); radii.push(0.035 * (1 - k / 14)); glows.push(0.2 + 0.8 * k / 12) }
    addTube(m, path, radii, 6, { part: 1 }, { glows })
    return m
  } },
  { kind: SCN_TUFT, variants: 1, build: () => {
    const m = createMesh()
    addBlob(m, [0, 0.03, 0], [0.4, 0.18, 0.3], 5, 8, { glow: 0.02 })
    return m
  } },
]
