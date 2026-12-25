// The world's beings, melody motes, the conductor and the player's stars:
// additive light sprites with a distinct shape per kind (src/game/world.js).
// MIRROR draws them again under the ground, as their reflection.

export const SPRITE_WGSL = /* wgsl */ `
struct G { aspect: f32, time: f32, horizon: f32, lean: f32, lamps: f32, lines: f32 }
override MIRROR: bool = false;
override STYLED: bool = true;
fn sstep(a: f32, b: f32, x: f32) -> f32 { let t = clamp((x - a) / (b - a), 0.0, 1.0); return t * t * (3.0 - 2.0 * t); }
@group(0) @binding(0) var<uniform> g: G;
// A crisp line at radius c with a half width of about h.
fn ringLine(x: f32, c: f32, h: f32) -> f32 { let d = (x - c) / h; return exp(-d * d); }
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
  // Only the style gates use the last field; the others get their size in it.
  if (misc.x < 10.5 || misc.x > 11.5) { o.misc.w = pos.w; }
  return o;
}

@fragment fn fs(v: VO) -> @location(0) vec4f {
  let uv = v.uv;
  let r = length(uv);
  // The corners of the quad are empty (the last lines fade out by here).
  if (r >= 1.6) { return vec4f(0.0); }
  let k = i32(v.misc.x + 0.5);
  let t = g.time;
  var a = 0.0;
  if (k == 0) {
    // Foundation: a dense, heavy orb, shaded round, with a slow breathing ring.
    let q = r / 0.42;
    let ball = sstep(1.04, 0.94, q);
    let nz = sqrt(max(1.0 - q * q, 0.0));
    a = ball * (0.22 + 0.9 * pow(max(dot(vec3f(uv / 0.42, nz), vec3f(-0.42, 0.57, 0.7)), 0.0), 3.0) + 0.5 * pow(1.0 - nz, 2.0)) + 0.1 * exp(-r * r * 4.0);
    a += 0.7 * ringLine(r, 0.75 + 0.06 * sin(t * 2.4), 0.022) + 0.12 * exp(-abs(r - 0.75) * 12.0);
  } else if (k == 1) {
    // Texture: a crystal of four shaded facets, turning in the light.
    let m = abs(uv.x) / 0.52 + abs(uv.y) / 0.86;
    let body = sstep(1.03, 0.97, m);
    let turn = 0.16 * sin(t * 0.9);
    let left = uv.x < turn * (1.0 - abs(uv.y) / 0.86);
    let facet = select(select(0.12, 0.3, uv.y > 0.0), select(0.45, 0.85, uv.y > 0.0), left);
    a = body * facet + 0.7 * ringLine(m, 0.98, 0.035) + 0.12 * exp(-m * m * 1.6);
    a += body * 0.5 * (exp(-abs(uv.x - turn * (1.0 - abs(uv.y) / 0.86)) * 70.0) + exp(-abs(uv.y) * 80.0) * 0.6);
  } else if (k == 2) {
    // Ornament: a twinkling star, sharp in the middle.
    let spike = exp(-abs(uv.x * uv.y) * 220.0) * exp(-r * 2.6);
    let diag = exp(-abs(abs(uv.x) - abs(uv.y)) * 45.0) * exp(-r * 5.0);
    a = exp(-r * r * 90.0) * 1.4 + 0.12 * exp(-r * 4.0) + (0.8 + 0.2 * sin(t * 5.0)) * spike + 0.4 * diag;
  } else if (k == 3) {
    // Gate: a turning ring with beads of light on it.
    let an = atan2(uv.y, uv.x);
    a = ringLine(r, 0.8, 0.02) * (0.75 + 0.25 * sin(an * 6.0 + t * 2.0)) + 0.35 * ringLine(r, 0.9, 0.01);
    a += 0.16 * exp(-abs(r - 0.8) * 9.0) + 0.9 * exp(-pow((r - 0.8) * 22.0, 2.0)) * pow(0.5 + 0.5 * cos(an * 6.0 + t * 0.8), 30.0) + 0.05 * exp(-r * r * 2.0);
  } else if (k == 4) {
    // Melody mote: a bright seed.
    a = 1.3 * exp(-r * r * 34.0) + 0.16 * exp(-r * 3.6);
  } else if (k == 5) {
    // Conductor: a small sun, a thin corona and fine turning rays.
    let an = atan2(uv.y, uv.x);
    a = 1.75 * exp(-pow(r / 0.125, 4.0)) + 0.4 * exp(-r * 7.0) + 0.3 * ringLine(r, 0.4, 0.014);
    a += 0.2 * exp(-r * 3.6) * pow(0.5 + 0.5 * cos(an * 8.0 + t * 0.35), 12.0);
  } else if (k == 6) {
    // Spark of a chosen being.
    a = 1.2 * exp(-r * r * 40.0) + 0.2 * exp(-r * 4.0);
  } else if (k == 7) {
    // Ripple of a touched note.
    a = 0.6 * ringLine(r, 1.0, 0.025) + 0.16 * exp(-abs(r - 1.0) * 12.0);
  } else if (k == 8) {
    // The conductor's trail and the beads of the paths.
    a = exp(-r * r * 20.0) * 0.8 + 0.1 * exp(-r * r * 3.0);
  } else if (k == 12) {
    // A ring of a sweep: hollow, filled with light once touched (misc.y).
    a = 0.9 * ringLine(r, 0.7, 0.05) + 0.2 * exp(-abs(r - 0.7) * 9.0) + v.misc.y * 1.3 * exp(-r * r * 8.0);
  } else if (k == 13) {
    // The dim being: a broken, hollow ring that sinks inward.
    let sink = fract(t * 0.4);
    a = (0.8 * ringLine(r, 0.8 + 0.05 * sin(t * 1.6), 0.035) + 0.15 * exp(-abs(r - 0.8) * 9.0)) * sstep(-0.1, 0.5, sin(atan2(uv.y, uv.x) * 3.0 + t * 0.5)) + 0.5 * ringLine(r, 0.8 * (1.0 - sink), 0.025) * (1.0 - sink) * sink * 3.0;
  } else if (k == 11) {
    // A style gate: the frame of a window onto its style (src/gpu/style.js), so
    // the sign of its card sits on the frame. misc.z is the bar's phase, misc.w
    // the sign (kind of card * 8 + card).
    let sign = i32(v.misc.w + 0.5);
    let card = sign % 8;
    let an = atan2(uv.x, uv.y) / 6.2831853;
    a = 0.8 * ringLine(r, 1.0, 0.018) + 0.14 * exp(-abs(r - 1.0) * 11.0);
    if (sign < 8) {
      // Pulse: the bar as a circle, a bead on each stroke, lit as it sounds.
      if (card == 1) { a += 0.6 * exp(-abs(r - 1.12 - 0.08 * sin((v.misc.z + an) * 6.2832)) * 16.0); }
      for (var i = 0; i < 8; i++) {
        let off = i % 2 == 1;
        var big = 0.9;
        if (card == 1 || (card == 0 && off)) { continue; }
        if (card == 2 && (i == 1 || i == 5)) { continue; }
        if (card == 3) { big = select(1.3, 0.6, off); }
        if (card == 4) { big = select(0.5, 1.5, i == 0 || i == 4); }
        let late = select(0.0, select(0.0, select(0.02, 0.042, card == 2), card == 2 || card == 4), off);
        let at = f32(i) / 8.0 + late;
        let q = uv - vec2f(sin(at * 6.2832), cos(at * 6.2832));
        a += big * (0.7 + 1.4 * exp(-fract(v.misc.z - at) * 9.0)) * (exp(-dot(q, q) * 150.0) + 0.14 * exp(-dot(q, q) * 20.0));
      }
    } else if (sign < 16) {
      if (card == 0) {
        // Orchestra: a soft wreath of light.
        a += (0.5 + 0.2 * sin(an * 18.85 + t * 0.6)) * exp(-pow((r - 1.04) * 8.0, 2.0));
      } else if (card == 1) {
        // Combo: a string of lamps.
        let q = vec2f((abs(fract(an * 12.0) - 0.5)) * 0.52, r - 1.0);
        a += 1.1 * exp(-dot(q, q) * 280.0) + 0.16 * exp(-dot(q, q) * 30.0);
      } else {
        // Machine: a second thin frame and even strokes between them.
        a += 0.9 * ringLine(r, 1.16, 0.012) + 0.7 * exp(-abs(fract(an * 24.0) - 0.5) * 26.0) * sstep(0.99, 1.01, r) * sstep(1.17, 1.15, r);
      }
    } else {
      // Colour: petals around the frame, as many as the chord has voices.
      let petals = select(select(4.0, 5.0, card == 1), 3.0, card == 0);
      let edge = 1.02 + 0.3 * abs(sin(an * 3.14159265 * petals));
      a += 0.8 * ringLine(r, edge, 0.025) + 0.14 * exp(-abs(r - edge) * 12.0);
    }
  } else if (k == 10) {
    // A waiting orchestra section: a soft core in a double ring that breathes
    // in as its cue nears (misc.y = how near).
    a = 0.8 * exp(-r * r * 26.0) + 0.1 * exp(-r * 3.0) + (ringLine(r, 0.8, 0.03) + 0.15 * exp(-abs(r - 0.8) * 9.0)) * (0.5 + 0.5 * v.misc.y) + 0.6 * ringLine(r, 1.15, 0.025) * v.misc.y;
  } else if (k == 14) {
    // The light of a full ring: a risen sun with long turning rays, and rings
    // of light that keep arriving in its middle. It invites; nothing else looks like it.
    let an = atan2(uv.y, uv.x);
    let come = 1.0 - fract(t * 0.35);
    let rays = pow(0.5 + 0.5 * cos(an * 12.0 + t * 0.25), 6.0) * 0.6 + pow(0.5 + 0.5 * cos(an * 7.0 - t * 0.17), 14.0);
    a = 1.9 * exp(-pow(r / 0.17, 4.0)) + 0.5 * exp(-r * 5.0) + 0.55 * rays * exp(-r * 2.6) * sstep(0.12, 0.3, r);
    a += 0.55 * ringLine(r, 0.46, 0.012) + 0.6 * ringLine(r, 0.3 + 0.95 * come, 0.018) * (1.0 - come) * sstep(1.0, 0.85, come) * 2.0;
  } else if (k == 15) {
    // A segment of the turn's ring: a glass bar along the ring (misc.z = its
    // angle), a dark outline until it fills with light (misc.y).
    let on = v.misc.y;
    let c = cos(v.misc.z);
    let s = sin(v.misc.z) * select(1.0, -1.0, MIRROR);
    let p = vec2f(abs(uv.x * c - uv.y * s), uv.x * s + uv.y * c) * (0.09 + 0.07 * on);
    let q = max(p - vec2f(0.1, 0.0), vec2f(0.0));
    let d = length(vec2f(q.x, p.y));
    a = ringLine(d, 0.022, 0.006) * (0.55 + 0.5 * on) + on * (1.25 * exp(-d * d * 7000.0) + 0.2 * exp(-d * 38.0));
  } else {
    // A star the player made: a point with a faint cross; while flying, a comet.
    let cross = exp(-abs(uv.x) * 30.0) * exp(-abs(uv.y) * 3.0) + exp(-abs(uv.y) * 30.0) * exp(-abs(uv.x) * 3.0);
    a = exp(-r * r * 70.0) * 1.4 + 0.1 * exp(-r * 4.0) + 0.3 * cross * (1.0 - v.misc.y) + v.misc.y * 0.6 * exp(-r * r * 3.0);
  }
  // The band's light. The shapes stay: they say what a being is.
  if (STYLED && g.lamps > 0.0 && (k < 3 || k == 4 || k == 6 || k == 8 || k == 9)) {
    // Lamps in haze: a small warm core in a wide soft glow.
    a = mix(a, a * select(0.8, 0.55, k < 3) + 0.7 * exp(-r * r * 60.0) + 0.17 * exp(-r * r * 2.6), g.lamps);
  }
  if (STYLED && g.lines > 0.0) {
    // Thin sharp lines: outlines instead of bodies, dots with corners.
    var b = a;
    if (k == 0) { b = ringLine(r, 0.42, 0.02) + 0.6 * ringLine(r, 0.75, 0.014) + 0.55 * sstep(0.42, 0.4, r) * exp(-abs(fract(uv.y * 9.0) - 0.5) * 14.0); }
    if (k == 1) { b = ringLine(abs(uv.x) / 0.52 + abs(uv.y) / 0.86, 0.98, 0.03) + 0.6 * sstep(0.98, 0.96, abs(uv.x) / 0.52 + abs(uv.y) / 0.86) * (exp(-abs(uv.x) * 60.0) + exp(-abs(uv.y) * 60.0)); }
    if (k == 2) { b = (exp(-abs(uv.x) * 45.0) + exp(-abs(uv.y) * 45.0)) * sstep(0.95, 0.85, r) + ringLine(abs(uv.x) + abs(uv.y), 0.35, 0.025); }
    if (k == 4 || k == 6) { b = 1.4 * sstep(0.3, 0.24, max(abs(uv.x), abs(uv.y))); }
    if (k == 8 || k == 9) { b = 1.1 * exp(-abs(uv.x) * 14.0) * sstep(0.5, 0.4, abs(uv.y)); }
    a = mix(a, b, g.lines);
  }
  if (k < 3) {
    // A chosen being opens and passes: its body thins to an outline, so it never whites out the view.
    let open = sstep(0.22, 0.42, v.misc.w);
    var line = ringLine(r, 0.75, 0.02);
    if (k == 1) { line = ringLine(abs(uv.x) / 0.52 + abs(uv.y) / 0.86, 0.98, 0.03); }
    a = mix(a, a * 0.08 + line * 0.5, open);
  }
  // Highlight: the being the conductor is reaching for (or a held conductor).
  if (k != 9 && k != 10 && k != 15) { a += v.misc.y * 0.6 * ringLine(r, 1.15 + 0.04 * sin(t * 6.0), 0.028); }
  a *= sstep(1.6, 1.25, r);
  // Linear light: cores well above white, so only they bloom; the hottest part whitens.
  let tint = pow(v.col.rgb, vec3f(2.0));
  let hot = max(a - 0.9, 0.0);
  return vec4f((tint * a * 1.9 + vec3f(1.2) * hot * hot) * v.col.a * select(1.0, 0.45, MIRROR), 0.0);
}
`
