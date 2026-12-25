// What a style looks like (design card docs/design-cards/style-look.md). The
// Pulse moves the world, the Band is what light is made of, the Colour grades
// it. Pure: reads the heard phrase, its tick and the drawn gates, and fills the
// numbers the shaders use (src/gpu/style.js). No clock, no allocation per frame.
import { CARD_KINDS, CARD_VALUES } from '../music/gates.js'
import { PPQ, TICKS_PER_BAR } from '../music/transport.js'
import { KIND_STYLE, HORIZON_CLIP_Y, perspective } from './world.js'

// Four looks: the one that plays (0) and up to three seen through gates. While a
// new style spreads, it is number 1. Each look is six vec4s:
//   circle  x, y, radius in screen heights from the middle, light on its edge
//   motion  phase of the wave, waves per depth unit, width, strength
//   stuff   lamps (Combo), lines (Machine), dusk (Extended), open air (Modal)
//   feel    light 0..1, strength of the late second wave, lift, sway
//   tone    a colour to give the picture's brightness, how much of its own colour stays
//   shade   what bright parts get on top of that colour, light in the dark
const LOOKS_N = 4
const LOOK_FLOATS = 24
export const SKY_RINGS = 12
const RINGS_AT = LOOKS_N * LOOK_FLOATS
const EXTRA_AT = RINGS_AT + SKY_RINGS * 4 // rings, how far the newest is still away, picture height in pixels, other looks on screen
export const STYLE_FLOATS = EXTRA_AT + 4

const RING_BIRTH = 3 // seconds a new sky ring takes to its place
const CALM_MOTION = 0.25 // of the movement, for people who ask for less

const FULL_TURN = Math.PI * 2
const mod1 = (x) => x - Math.floor(x)
const since = (beat, at, every) => mod1((beat - at) / every) * every

// The movement of a pulse at a beat of the phrase. score: the light of the
// sounding notes, 0..1. Writes motion and feel at out[o..], and returns nothing.
// Every wave reaches the player on its beat, and all periods fit in four bars.
export function pulseLook(pulse, beat, score, calm, out, o) {
  let phase = 0, waves = 1, width = 0.1, strength = 0, light = score, late = 0, lift = 0, sway = 0
  if (pulse === 'drift') {
    // No beat: a slow tide over two bars.
    phase = beat / 8; waves = 0.5; width = 0.45; strength = 0.3; sway = 0.07
    light = 0.3 * score + 0.3 + 0.22 * Math.sin((FULL_TURN * beat) / 8)
  } else if (pulse === 'swing') {
    // Two and four, each with its late answer.
    phase = (beat - 1) / 2; width = 0.03; strength = 0.6; late = 0.6; lift = 0.025; sway = 0.03
    light = Math.max(0.5 * score, 0.75 * Math.exp(-3.5 * since(beat, 1, 2)), 0.45 * Math.exp(-3.5 * since(beat, 1 + 2 / 3, 2)))
  } else if (pulse === 'four') {
    phase = beat; waves = 2; width = 0.028; strength = 0.75; lift = 0.05
    light = Math.max(0.35 * score, 0.85 * Math.exp(-3.2 * since(beat, 0, 1)))
  } else if (pulse === 'half') {
    // One heavy swell to the bar, on three.
    phase = (beat - 2) / 4; width = 0.13; strength = 0.55; lift = 0.07
    light = Math.max(0.4 * score, 0.95 * Math.exp(-1.1 * since(beat, 2, 4)), 0.5 * Math.exp(-1.1 * since(beat, 0, 4)))
  }
  out[o] = mod1(phase)
  out[o + 1] = waves
  out[o + 2] = width
  out[o + 3] = strength
  out[o + 8] = light
  out[o + 9] = late
  out[o + 10] = lift * calm
  out[o + 11] = sway * calm
}

// The journey's own speed follows the pulse; the average stays 0.
function surge(pulse, beat) {
  if (pulse === 'four') return 0.5 * (Math.exp(-4 * mod1(beat)) - 0.2454)
  if (pulse === 'half') return 0.3 * Math.cos((FULL_TURN * (beat - 2)) / 4)
  if (pulse === 'swing') return 0.12 * Math.cos((FULL_TURN * (beat - 1)) / 2)
  if (pulse === 'drift') return 0.3 * Math.sin((FULL_TURN * beat) / 8)
  return 0
}

// A ring's colour: the band's, leaning to the harmony's. The fourth number is
// how many arcs it is broken into, by its pulse (0 = whole).
const RING_BAND = { orchestra: [1, 0.72, 0.4], combo: [1, 0.42, 0.34], machine: [0.35, 0.85, 1] }
const RING_LEAN = { romantic: [0, 0, 0, 0], extended: [0.62, 0.32, 1, 0.45], modal: [0.75, 1, 0.85, 0.45] }
const RING_ARCS = { straight: 0, drift: 1, swing: 3, four: 4, half: 2 }
export function ringTint(cards, out, o) {
  const a = RING_BAND[cards.band]
  const b = RING_LEAN[cards.dialect]
  for (let c = 0; c < 3; c++) out[o + c] = a[c] + (b[c] - a[c]) * b[3]
  out[o + 3] = RING_ARCS[cards.pulse]
}

// Turns the picture by `a` toward light of the colour dark (bright parts: light).
function tint(d, o, a, dark, light, lift) {
  for (let c = 0; c < 3; c++) {
    d[o + c] += (dark[c] - d[o + c]) * a
    d[o + 4 + c] += (light[c] - dark[c] - d[o + 4 + c]) * a
  }
  d[o + 3] *= 1 - a
  d[o + 7] += (lift - d[o + 7]) * a
}
const LAMP = [1.45, 0.82, 0.4] // warm, the darks lifted: lamps in haze
const LINE = [0.5, 1, 1.25] // cold
const DUSK = [[0.8, 0.55, 2], [1.55, 0.72, 0.85]] // violet in the dark, rose in the light
const rootTint = [0, 0, 0] // open air: almost one colour, that of the chord's root
const plain = () => ({ pulse: 'straight', band: 'orchestra', dialect: 'romantic' })
function copyCards(to, from) {
  let same = true
  for (const k of CARD_KINDS) {
    const v = CARD_VALUES[k].includes(from[k]) ? from[k] : CARD_VALUES[k][0]
    if (to[k] !== v) same = false
    to[k] = v
  }
  return same
}

export function createStyleView({ calm = false } = {}) {
  return {
    calm: calm ? CALM_MOTION : 1,
    data: new Float32Array(STYLE_FLOATS),
    now: plain(), next: plain(), seen: plain(), // seen: scratch for a gate's cards
    lastIndex: -1, spreading: false, fromX: 0, fromY: 0, fromR: 0,
    // The gates last drawn: x, y, radius and sign (kind * 8 + card).
    gates: new Float32Array(12), gateCount: 0,
    rings: 0, ringAge: RING_BIRTH,
    // For the script side: the picture's light, extra speed, sideways lilt, and
    // what the beings are made of (lamps, lines).
    plain: true, light: 0, surge: 0, lilt: 0, lamps: 0, lines: 0,
  }
}

function writeLook(v, i, cards, beat, score, x, y, r, edge) {
  const d = v.data
  const o = i * LOOK_FLOATS
  d[o] = x
  d[o + 1] = y
  d[o + 2] = r
  d[o + 3] = edge
  pulseLook(cards.pulse, beat, score, v.calm, d, o + 4)
  d[o + 8] = cards.band === 'combo' ? 1 : 0
  d[o + 9] = cards.band === 'machine' ? 1 : 0
  d[o + 10] = cards.dialect === 'extended' ? 1 : 0
  d[o + 11] = cards.dialect === 'modal' ? 1 : 0
  d.fill(0, o + 16, o + 24)
  d[o + 19] = 1
  if (d[o + 8]) tint(d, o + 16, 0.55, LAMP, LAMP, 0.012)
  if (d[o + 9]) tint(d, o + 16, 0.6, LINE, LINE, 0)
  if (d[o + 10]) tint(d, o + 16, 0.6, DUSK[0], DUSK[1], 0)
  if (d[o + 11]) tint(d, o + 16, 0.6, rootTint, rootTint, 0.012)
}

// Where the drawn gates stand on the screen, from the sprites themselves.
function readGates(v, sprites, count, lean, aspect) {
  let n = 0
  for (let i = 0; i < count && n < 3; i++) {
    const o = i * 12
    if (sprites[o + 8] !== KIND_STYLE) continue
    const p = perspective(sprites[o + 2])
    const g = n * 4
    v.gates[g] = (sprites[o] * p * 0.85 + lean * (1 - 0.9 * p)) * 0.5 * aspect
    v.gates[g + 1] = (HORIZON_CLIP_Y + (sprites[o + 1] * 0.75 - 0.05) * p) * 0.5
    // The window opens and closes with the gate's own light.
    v.gates[g + 2] = sprites[o + 3] * p * 0.5 * Math.min(1, sprites[o + 7] * 1.5)
    v.gates[g + 3] = sprites[o + 11]
    n++
  }
  // The last ones stay known: a new style spreads from where its gate stood.
  if (n > 0) v.gateCount = n
  return n
}

// info, tick: the heard phrase's info (or null) and the tick in it; score: the
// light of its notes; sprites, count: what world.writeInstances drew; lean: the
// horizon's; aspect, height: of the picture;
// chord, at: where the colour of the chord's root stands. dt in seconds.
export function updateStyleView(v, dt, info, tick, score, sprites, count, lean, aspect, height, chord, at) {
  const beat = tick / PPQ
  const d = v.data
  const rootLight = Math.max(0.35, 0.3 * chord[at] + 0.59 * chord[at + 1] + 0.11 * chord[at + 2])
  for (let c = 0; c < 3; c++) rootTint[c] = 0.37 + (0.78 * chord[at + c]) / rootLight
  const drawn = readGates(v, sprites, count, lean, aspect)
  v.ringAge = Math.min(RING_BIRTH, v.ringAge + dt)
  if (info !== null && info.index !== v.lastIndex) {
    const first = v.lastIndex < 0
    v.lastIndex = info.index
    if (v.spreading) copyCards(v.now, v.next)
    v.spreading = !copyCards(v.next, info) || CARD_KINDS.some((k) => v.next[k] !== v.now[k])
    if (first) { copyCards(v.now, v.next); v.spreading = false }
    if (v.spreading) {
      // From the gate that was flown through, or from the horizon.
      v.fromX = lean * 0.5 * aspect
      v.fromY = HORIZON_CLIP_Y * 0.5
      v.fromR = 0
      for (let g = 0; g < v.gateCount * 4; g += 4) {
        const kind = CARD_KINDS[v.gates[g + 3] >> 3]
        if (v.next[kind] === v.now[kind] || v.next[kind] !== CARD_VALUES[kind][v.gates[g + 3] & 7]) continue
        v.fromX = v.gates[g]
        v.fromY = v.gates[g + 1]
        v.fromR = v.gates[g + 2]
      }
    }
    if (drawn === 0) v.gateCount = 0
    // The rest after a finished turn hangs its ring in the sky.
    if (!first && String(info.slot)[0] === 'C') {
      const keep = Math.min(v.rings, SKY_RINGS - 1)
      d.copyWithin(RINGS_AT + 4, RINGS_AT, RINGS_AT + keep * 4)
      ringTint(v.next, d, RINGS_AT)
      v.rings = keep + 1
      v.ringAge = 0
    }
  }
  // The new look grows over the transition bar.
  const s = v.spreading ? tick / TICKS_PER_BAR : 0
  if (s >= 1) {
    copyCards(v.now, v.next)
    v.spreading = false
  }
  writeLook(v, 0, v.now, beat, score, 0, 0, 0, 0)
  let others = 0
  if (v.spreading) {
    others = 1
    const all = Math.hypot(0.5 * aspect + Math.abs(v.fromX), 0.5 + Math.abs(v.fromY)) + 0.05
    writeLook(v, 1, v.next, beat, score, v.fromX, v.fromY, v.fromR + (all - v.fromR) * s ** 1.7, 1 - s)
  } else {
    for (let g = 0; g < drawn; g++) {
      copyCards(v.seen, v.now)
      const kind = CARD_KINDS[v.gates[g * 4 + 3] >> 3]
      v.seen[kind] = CARD_VALUES[kind][v.gates[g * 4 + 3] & 7]
      writeLook(v, ++others, v.seen, beat, score, v.gates[g * 4], v.gates[g * 4 + 1], v.gates[g * 4 + 2], 0)
    }
  }
  // Looks that are not on the screen have no size.
  for (let i = others + 1; i < LOOKS_N; i++) d[i * LOOK_FLOATS + 2] = -9
  // What cannot change from pixel to pixel hands over in the middle of the bar.
  const k = v.spreading ? s : 0
  const cards = k > 0.5 ? v.next : v.now
  const amount = v.spreading ? Math.abs(1 - 2 * k) : 1
  if (k > 0.5) d.copyWithin(4, LOOK_FLOATS + 4, LOOK_FLOATS + 6), (d[14] = d[LOOK_FLOATS + 14]), (d[15] = d[LOOK_FLOATS + 15])
  d[14] *= amount
  d[15] *= amount
  v.light = d[12] + ((v.spreading ? d[LOOK_FLOATS + 12] : 0) - (v.spreading ? d[12] : 0)) * k
  d[12] = v.light
  v.surge = surge(cards.pulse, beat) * amount * v.calm
  v.lilt = cards.pulse === 'swing' ? 0.022 * Math.sin((FULL_TURN * (beat - 1)) / 4) * amount * v.calm : 0
  v.lamps = d[8] + (v.spreading ? (d[LOOK_FLOATS + 8] - d[8]) * k : 0)
  v.lines = d[9] + (v.spreading ? (d[LOOK_FLOATS + 9] - d[9]) * k : 0)
  const age = 1 - v.ringAge / RING_BIRTH
  d[EXTRA_AT] = v.rings
  d[EXTRA_AT + 1] = age * age
  d[EXTRA_AT + 2] = height
  d[EXTRA_AT + 3] = others
  // Nothing to draw but the plain light (the shaders then leave all of it out).
  v.plain = others === 0 && v.rings === 0 && d[7] === 0 && d[8] + d[9] + d[10] + d[11] === 0
}
