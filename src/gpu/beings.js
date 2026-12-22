// The world's beings, melody motes, the conductor and the player's stars:
// additive light sprites with a distinct shape per kind (src/game/world.js).
// MIRROR draws them again under the ground, as their reflection.

export const SPRITE_WGSL = /* wgsl */ `
struct G { aspect: f32, time: f32, horizon: f32, lean: f32 }
override MIRROR: bool = false;
fn sstep(a: f32, b: f32, x: f32) -> f32 { let t = clamp((x - a) / (b - a), 0.0, 1.0); return t * t * (3.0 - 2.0 * t); }
@group(0) @binding(0) var<uniform> g: G;
struct VO { @builtin(position) p: vec4f, @location(0) uv: vec2f, @location(1) col: vec4f, @location(2) misc: vec4f }

@vertex fn vs(@builtin(vertex_index) vi: u32, @location(0) pos: vec4f, @location(1) col: vec4f, @location(2) misc: vec4f) -> VO {
  var corners = array<vec2f, 6>(vec2f(-1.0, -1.0), vec2f(1.0, -1.0), vec2f(-1.0, 1.0), vec2f(-1.0, 1.0), vec2f(1.0, -1.0), vec2f(1.0, 1.0));
  let c = corners[vi];
  let persp = 1.0 / (0.9 + 6.0 * pos.z);
  let y = select(pos.y, -2.0 - pos.y, MIRROR);
  let cx = pos.x * persp * 0.85 + g.lean * (1.0 - 0.9 * persp);
  let cy = g.horizon + (y * 0.75 - 0.05) * persp;
  let s = pos.w * persp * 1.6;
  var o: VO;
  o.p = vec4f(cx + c.x * s / g.aspect, cy + c.y * s, 0.0, 1.0);
  o.uv = c * 1.6;
  o.col = col;
  o.misc = misc;
  return o;
}

@fragment fn fs(v: VO) -> @location(0) vec4f {
  let uv = v.uv;
  let r = length(uv);
  let k = i32(v.misc.x + 0.5);
  let t = g.time;
  var a = 0.0;
  if (k == 0) {
    // Foundation: a dense, heavy orb with a slow breathing ring.
    a = exp(-r * r * 5.0) + 0.55 * exp(-abs(r - 0.75 - 0.08 * sin(t * 2.4)) * 16.0);
  } else if (k == 1) {
    // Texture: a faceted crystal.
    let m = abs(uv.x) * 0.9 + abs(uv.y) * 0.6;
    a = exp(-m * m * 7.0) + 0.6 * exp(-abs(m - 0.62) * 22.0) + 0.3 * exp(-abs(uv.x) * 28.0) * exp(-abs(uv.y) * 1.6);
  } else if (k == 2) {
    // Ornament: a twinkling star.
    let spike = exp(-abs(uv.x * uv.y) * 60.0) * exp(-r * 1.5);
    let diag = exp(-abs(abs(uv.x) - abs(uv.y)) * 25.0) * exp(-r * 3.0);
    a = exp(-r * r * 9.0) + (0.8 + 0.2 * sin(t * 9.0)) * spike + 0.4 * diag;
  } else if (k == 3) {
    // Gate: a turning ring.
    a = exp(-abs(r - 0.8) * 18.0) * (0.75 + 0.25 * sin(atan2(uv.y, uv.x) * 6.0 + t * 2.0)) + 0.12 * exp(-r * r * 2.0);
  } else if (k == 4) {
    // Melody mote.
    a = exp(-r * r * 12.0) + 0.25 * exp(-r * 4.0);
  } else if (k == 5) {
    // Conductor.
    a = 1.4 * exp(-r * r * 18.0) + 0.35 * exp(-r * 2.5);
  } else if (k == 6) {
    // Spark of a chosen being.
    a = exp(-r * r * 14.0) + 0.4 * exp(-r * 3.5);
  } else if (k == 7) {
    // Ripple of a touched note.
    a = exp(-abs(r - 1.0) * 14.0) * 0.9;
  } else if (k == 8) {
    // The conductor's trail.
    a = exp(-r * r * 8.0) * 0.6;
  } else if (k == 12) {
    // A ring of a sweep: hollow, filled with light once touched (misc.y).
    a = exp(-abs(r - 0.7) * 13.0) * 0.8 + v.misc.y * 1.3 * exp(-r * r * 6.0);
  } else if (k == 13) {
    // The dim being: a broken, hollow ring that sinks inward.
    a = exp(-abs(r - 0.8 - 0.06 * sin(t * 1.6)) * 15.0) * sstep(-0.1, 0.5, sin(atan2(uv.y, uv.x) * 3.0 + t * 0.5)) * 0.8 + 0.35 * exp(-abs(r - 0.8 * (1.0 - fract(t * 0.4))) * 16.0) * (1.0 - fract(t * 0.4));
  } else if (k == 11) {
    // A style gate: a ring with the sign of its card. misc.z is the bar's
    // phase, misc.w the sign (kind of card * 8 + card).
    let sign = i32(v.misc.w + 0.5);
    let card = sign % 8;
    a = exp(-abs(r - 1.0) * 20.0) * 0.9 + 0.1 * exp(-r * r * 1.5);
    if (sign < 8) {
      // Pulse: the bar as a circle, a bead on each stroke, lit as it sounds.
      if (card == 1) { a += 0.5 * exp(-abs(r - 0.45 - 0.12 * sin(v.misc.z * 6.2832)) * 7.0); }
      for (var i = 0; i < 8; i++) {
        let off = i % 2 == 1;
        var big = 0.7;
        if (card == 1 || (card == 0 && off)) { continue; }
        if (card == 2 && (i == 1 || i == 5)) { continue; }
        if (card == 3) { big = select(1.1, 0.5, off); }
        if (card == 4) { big = select(0.4, 1.2, i == 0 || i == 4); }
        let late = select(0.0, select(0.0, select(0.02, 0.042, card == 2), card == 2 || card == 4), off);
        let at = f32(i) / 8.0 + late;
        let p = 0.62 * vec2f(sin(at * 6.2832), cos(at * 6.2832));
        let lit = exp(-fract(v.misc.z - at) * 9.0);
        let q = uv - p;
        a += big * (0.6 + 1.2 * lit) * exp(-dot(q, q) * 90.0);
      }
    } else if (sign < 16) {
      if (card == 0) {
        // Orchestra: soft bodies of light.
        for (var i = 0; i < 3; i++) {
          let q = uv - 0.32 * vec2f(sin(f32(i) * 2.094 + t * 0.3), cos(f32(i) * 2.094 + t * 0.3));
          a += 0.45 * exp(-dot(q, q) * 9.0);
        }
      } else if (card == 1) {
        // Combo: small lamps in haze.
        for (var i = 0; i < 5; i++) {
          let q = uv - vec2f((f32(i) - 2.0) * 0.28, 0.16 * sin(f32(i) * 2.4 + 0.6));
          a += exp(-dot(q, q) * 160.0) + 0.16 * exp(-dot(q, q) * 14.0);
        }
      } else {
        // Machine: thin sharp lines.
        a += select(0.0, 0.8, r < 0.9) * (exp(-abs(fract(uv.y * 3.0 + 0.5) - 0.5) * 34.0) + 0.5 * exp(-abs(uv.x) * 60.0));
      }
    } else {
      // Colour: petals, as many as the chord has voices.
      let petals = select(select(4.0, 5.0, card == 1), 3.0, card == 0);
      let edge = 0.62 * (0.45 + 0.55 * abs(cos(0.5 * petals * atan2(uv.x, uv.y))));
      a += exp(-abs(r - edge) * 24.0) * 0.8 + 0.25 * exp(-r * r * 8.0);
    }
  } else if (k == 10) {
    // A waiting orchestra section: a soft core in a double ring that breathes
    // in as its cue nears (misc.y = how near).
    a = 0.7 * exp(-r * r * 10.0) + exp(-abs(r - 0.8) * 16.0) * (0.5 + 0.5 * v.misc.y) + 0.5 * exp(-abs(r - 1.15) * 20.0) * v.misc.y;
  } else {
    // A star the player made: a point with a faint cross; while flying, a comet.
    let cross = exp(-abs(uv.x) * 30.0) * exp(-abs(uv.y) * 3.0) + exp(-abs(uv.y) * 30.0) * exp(-abs(uv.x) * 3.0);
    a = exp(-r * r * 30.0) * 1.3 + 0.25 * exp(-r * 4.0) + 0.35 * cross * (1.0 - v.misc.y) + v.misc.y * 0.6 * exp(-r * r * 3.0);
  }
  // Highlight: the being the conductor is reaching for (or a held conductor).
  if (k != 9 && k != 10) { a += v.misc.y * 0.8 * exp(-abs(r - 1.15 - 0.05 * sin(t * 8.0)) * 14.0); }
  a *= sstep(1.6, 1.25, r);
  return vec4f(pow(v.col.rgb, vec3f(2.0)) * pow(a, 1.6) * v.col.a * select(2.2, 1.2, MIRROR), 0.0);
}
`
