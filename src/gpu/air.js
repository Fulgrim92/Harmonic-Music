// Light in the air: dust and fireflies, additive sprites in the scenery's perspective.
import { U_WGSL } from './common.js'

export const AIR_WGSL = U_WGSL + /* wgsl */ `
struct VO { @builtin(position) p: vec4f, @location(0) lp: vec2f, @location(1) @interpolate(flat) k: vec4f, @location(2) @interpolate(flat) d: f32 }

@vertex fn vs(@builtin(vertex_index) vi: u32, @location(0) pos: vec4f, @location(1) ext: vec4f, @location(2) misc: vec4f) -> VO {
  var corners = array<vec2f, 6>(vec2f(-1.0, -1.0), vec2f(1.0, -1.0), vec2f(-1.0, 1.0), vec2f(-1.0, 1.0), vec2f(1.0, -1.0), vec2f(1.0, 1.0));
  let c = corners[vi];
  let w = 0.9 + 6.0 * pos.z;
  let persp = 1.0 / w;
  let kind = i32(ext.z + 0.5);
  var bx = pos.x;
  var by = pos.y;
  if (kind == 6) {
    // Fireflies wander.
    bx += 0.06 * sin(u.time * 0.6 + misc.x * 11.0);
    by += 0.08 * sin(u.time * 0.9 + misc.x * 17.0);
  }
  // Combo: the dust becomes lamps out of focus.
  let s = pos.w * persp * 0.75 * 2.0 * select(1.0, 1.0 + 3.0 * u.st[2].x, kind == 4);
  let at = vec2f(bx * persp * 0.85 + leanAt(persp), HORIZON + (by * 0.75 - 0.05) * persp);
  var off = c * s;
  if (kind == 4 && u.fx.y > 0.01) {
    // Journey rush: dust stretches into streaks pointing away from the horizon.
    let dir = normalize(vec2f((at.x - u.fx.w) * u.aspect, at.y - HORIZON) + vec2f(0.0001, 0.0));
    off += dir * dot(off, dir) * 6.0 * u.fx.y;
  }
  var o: VO;
  o.p = vec4f((at.x + off.x / u.aspect) * w, (at.y + off.y) * w, 0.15, w);
  o.lp = c * 2.0;
  o.k = vec4f(ext.z, ext.w, misc.x, misc.y);
  o.d = pos.z;
  return o;
}

@fragment fn fs(v: VO) -> @location(0) vec4f {
  let r2 = dot(v.lp, v.lp);
  let t = u.time;
  var e = vec3f(0.0);
  if (i32(v.k.x + 0.5) == 6) {
    // Firefly: warm, blinking, unlike the melody's lights.
    let blink = pow(0.5 + 0.5 * sin(t * 1.7 + v.k.z * 40.0), 3.0);
    e = vec3f(1.0, 0.6, 0.15) * (exp(-r2 * 26.0) * 5.0 + exp(-r2 * 3.0) * 0.07) * (0.1 + 0.9 * blink);
  } else {
    e = (u.glow.rgb + vec3f(0.1)) * (exp(-r2 * 14.0) + 0.06 * exp(-r2 * 2.5)) * (0.55 + 0.45 * sin(t * 1.3 + v.k.z * 40.0)) * (0.8 + 2.0 * u.fx.y);
    let r = sqrt(r2);
    if (u.st[2].x > 0.0) { e = mix(e, vec3f(1.0, 0.5, 0.17) * (0.3 * sstep(1.25, 1.1, r) + 0.35 * exp(-abs(r - 1.12) * 14.0)), u.st[2].x); }
    // Machine: short upright strokes.
    if (u.st[2].y > 0.0) { e = mix(e, vec3f(0.4, 1.0, 1.2) * 1.4 * exp(-abs(v.lp.x) * 9.0) * sstep(1.2, 1.0, abs(v.lp.y)), u.st[2].y); }
  }
  e = mix(e, chordTint(v.k.z) * lum(e) * 1.6, u.c0.w * 0.7) * (0.8 + 0.6 * u.pulse);
  let edge = 1.0 - smoothstep(0.7, 1.0, sqrt(r2) * 0.5);
  return vec4f(e * edge * v.k.w * (1.0 - 0.8 * fogAt(v.d)), 0.0);
}
`
