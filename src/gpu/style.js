// How a style looks (docs/design-cards/style-look.md): the shader side of
// src/game/styleview.js. A pixel belongs to the look that plays, or to the one
// whose circle it lies in: a gate is a window, and a new style spreads from it.
// Everything costs next to nothing while the plain style plays without gates.

// The end of U (src/gpu/common.js): the looks, the sky rings, and in sx how many
// rings, how far the newest is still away, the picture's height in pixels and
// how many looks besides the playing one are on the screen.
export const STYLE_FIELDS = 'st: array<vec4f, 24>, sr: array<vec4f, 12>, sx: vec4f'

// Needs U and its helpers. Call styleAt once per pixel before the others.
export const STYLE_WGSL = /* wgsl */ `
// False while only the plain style plays: the shader is then built without any of this.
override STYLED: bool = true;
var<private> sLook: u32 = 0u; // where this pixel's look starts in u.st
var<private> sEdge: f32 = 0.0;
fn sMotion() -> vec4f { return u.st[sLook + 1u]; }
fn sStuff() -> vec4f { return u.st[sLook + 2u]; } // lamps, lines, dusk, open air
fn sFeel() -> vec4f { return u.st[sLook + 3u]; }
fn styleAt(at: vec2f) {
  if (u.sx.w > 0.5) {
    let p = vec2f(at.x / u.sx.z - 0.5 * u.aspect, 0.5 - at.y / u.sx.z);
    let d1 = length(p - u.st[6].xy) - u.st[6].z;
    let d2 = length(p - u.st[12].xy) - u.st[12].z;
    let d3 = length(p - u.st[18].xy) - u.st[18].z;
    sLook = select(select(select(0u, 18u, d3 < 0.0), 12u, d2 < 0.0), 6u, d1 < 0.0);
    // Only a spreading look has a bright edge, and it is the first.
    sEdge = u.st[6].w * (exp(-abs(d1) * 220.0) + 0.3 * exp(-abs(d1) * 30.0));
  }
}
// The pulse's wave at depth d: a front that comes toward the player.
fn styleWave(d: f32) -> f32 {
  let mo = sMotion();
  let ph = fract(mo.x + d * mo.y);
  let ph2 = fract(ph + 0.6667);
  let q = min(vec2f(ph, ph2), 1.0 - vec2f(ph, ph2)) / (mo.y * mo.z * 2.0);
  let w = max(1.0 - q * q, vec2f(0.0));
  return mo.w * (w.x * w.x + sFeel().y * w.y * w.y);
}
// On the ground: the wave as a ring around the player, and the Machine's grid.
// X, d: the ground point; persp: its scale; px: one pixel in screen heights.
fn styleGround(X: f32, Z: f32, d: f32, persp: f32, px: f32) -> vec3f {
  let st = sStuff();
  var c = vec3f(0.0);
  let far = 1.0 / (1.0 + d * d * 4.0);
  if (sMotion().w > 0.0) { c = (u.glow.rgb * 0.5 + u.c0.rgb * 0.35) * (styleWave(d + 0.05 * X * X) * far); }
  if (st.y > 0.0) {
    // One line in pixels on the ground: far lines fade instead of flickering.
    let wide = vec2f(px * 3.84 / (u.aspect * persp), px * 0.67 / (persp * persp));
    let off = abs(fract(vec2f(X * 2.0, Z * 5.0) + 0.5) - 0.5) * vec2f(0.5, 0.2);
    let g = clamp(1.0 - off / wide, vec2f(0.0), vec2f(1.0)) * clamp(1.4 - wide * vec2f(5.5, 13.0), vec2f(0.0), vec2f(1.0));
    c += (vec3f(0.05, 0.16, 0.2) + u.c1.rgb * 0.1) * ((g.x + g.y) * st.y * (0.6 + 1.6 * sFeel().x) * far);
  }
  return c;
}
// The light of the finished picture in this look (the numbers come ready mixed
// from styleview.js). solid: 1 on things, 0 on sky and ground; rim: how much the
// surface turns away.
fn styleGrade(c0: vec3f, solid: f32, rim: f32) -> vec3f {
  let tone = u.st[sLook + 4u];
  let shade = u.st[sLook + 5u];
  let l = lum(c0);
  var c = c0 * tone.w + l * (tone.rgb + shade.rgb * min(l * 2.5, 1.0)) + vec3f(shade.w);
  // Lines: bodies go dark, their outlines stay.
  let lines = sStuff().y * solid;
  if (lines > 0.0) { c = c * (1.0 - 0.3 * lines) + lines * clamp((rim - 0.45) * 3.0, 0.0, 1.0) * (u.c1.rgb * 0.5 + vec3f(0.1, 0.4, 0.5)) * (0.5 + 0.9 * sFeel().x); }
  // Another look keeps its own time, and a spreading one has a bright edge.
  if (u.sx.w > 0.5) { c = c * (1.0 + 0.6 * (sFeel().x - u.pulse)) + (u.glow.rgb * 0.6 + vec3f(0.35)) * sEdge; }
  return c;
}
// Things lift as the wave passes under them, or sway with the tide. l: a point
// of the thing, its foot at 0; d: its depth.
fn styleMove(l: vec3f, d: f32) -> vec3f {
  if (u.st[3].z + u.st[3].w == 0.0) { return l; }
  let ph = fract(u.st[1].x + d * u.st[1].y);
  let up = u.st[3].z * exp(-ph * 4.0) * min(ph * 12.0, 1.0);
  return vec3f(l.x + u.st[3].w * l.y * sin(ph * 6.2831853), l.y * (1.0 + up), l.z);
}
// One thin ring for each finished turn, nested high in the sky, the newest
// widest and nearest. The cost is the same for one ring or twelve.
fn skyRings(x: f32, y: f32, px: f32) -> vec3f {
  let r0 = length(vec2f(x, (y - 0.42) * 2.9));
  let e = vec2f(x, (y - 0.42 + 0.12 * (0.2 - r0)) * 2.9);
  let r = length(e);
  let f = (0.21 - r) / 0.0155 + u.sx.y;
  let i = floor(f + 0.5);
  if (i < 0.0 || i >= u.sx.x) { return vec3f(0.0); }
  let ring = u.sr[u32(i)];
  let off = abs(f - i) * 0.0155;
  let slope = length(vec2f(e.x, e.y * 2.9)) / max(r, 1e-4);
  var a = 1.0 - sstep(0.4, 1.7, off / (px * slope)) + 0.12 * exp(-off * 420.0);
  if (ring.w > 0.5) { a *= sstep(-0.35, 0.1, cos(ring.w * (atan2(e.y, e.x) + u.time * 0.06))); }
  // The newest arrives bright from outside; the oldest are the faintest.
  let age = select(1.0 - 0.06 * i, 1.0 - u.sx.y + 2.0 * u.sx.y * (1.0 - u.sx.y) * 2.0, i < 0.5);
  return ring.rgb * a * age * 0.36;
}
`
