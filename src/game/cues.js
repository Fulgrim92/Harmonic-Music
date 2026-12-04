// Score-driven visual cues (design card docs/design-cards/score-driven-cues.md).
// Pure and deterministic: reads the heard phrase's technique and emotion and
// its position, and turns them into a few smoothed picture parameters. No DOM,
// no wall clock, no allocation per update.
//
// Outputs (fields of the cues object):
//   light    multiplier on the realm glow (sky, ground, scenery)
//   hue      hue rotation of the realm colours, radians
//   warm     0..1 blend of the glow toward gold
//   flash    0..1 additive flash of the glow colour (grade pass)
//   vignette 0..1 darkening toward the edges (grade pass)
//   dim      0.55..1 overall multiplier (grade pass)

const EMOTION_FRAME = {
  // [vignette, dim]
  serene: [0.15, 1], wonder: [0.08, 1], mystery: [0.35, 0.9],
  tension: [0.3, 0.95], triumph: [0.04, 1], melancholy: [0.45, 0.82],
}
const FLASH_PEAK = 0.35
const FLASH_DECAY = 2.2 // per second
const LIFT_HUE = 0.45
const HUE_RETURN = 0.25 // per second, after the lift phrase
const FOLLOW = 2.5 // per second, general smoothing

export function createCues() {
  return {
    light: 1, hue: 0, warm: 0, flash: 0, vignette: 0.15, dim: 1,
    lastIndex: -1, phraseStart: 0, technique: null, lastT: -1, liftSign: 1,
  }
}

function approach(v, target, rate, dt) {
  return v + (target - v) * (1 - Math.exp(-rate * dt))
}

function ramp(a, b, x) {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

// t: heard time in seconds. info: the heard phrase's info or null.
// progress: 0..1 through that phrase. bars: its length in bars.
export function updateCues(c, t, info, progress, bars) {
  const dt = c.lastT < 0 ? 0 : Math.max(0, Math.min(0.1, t - c.lastT))
  c.lastT = t
  if (info && info.index !== c.lastIndex) {
    c.lastIndex = info.index
    c.phraseStart = t
    c.technique = info.technique || null
    if (c.technique === 'hit') c.flash = FLASH_PEAK
    if (c.technique === 'lift') c.liftSign = (info.index & 1) ? -1 : 1
    if (c.technique === 'drop') { c.dim = 0.55; c.vignette = 0.5 }
  }
  const tech = info ? c.technique : null
  const frame = EMOTION_FRAME[info && info.emotion] || EMOTION_FRAME.serene
  const p = info ? Math.max(0, Math.min(1, progress)) : 0
  const since = t - c.phraseStart

  // Light: riser builds over the last bar and a half; lift swells briefly; pedal throbs on beats.
  let light = 1
  let vig = frame[0]
  let dim = frame[1]
  if (tech === 'riser') {
    const r = ramp(1 - 1.5 / Math.max(1, bars), 1, p)
    light += 0.6 * r
    vig += 0.3 * r
  } else if (tech === 'lift') {
    light += 0.25 * Math.exp(-since * 1.2)
  } else if (tech === 'pedal') {
    const beat = p * bars * 4
    const f = beat - Math.floor(beat)
    light += 0.12 * (1 - f) * (1 - f) * (1 - f)
  } else if (tech === 'drop') {
    // Recover across the phrase from the subito.
    dim = 0.55 + (dim - 0.55) * ramp(0, 0.9, p)
    vig = 0.5 + (vig - 0.5) * ramp(0, 0.9, p)
  }
  // Light follows quickly (riser and pedal are already smooth in score time).
  c.light = tech === 'pedal' || tech === 'riser' ? light : approach(c.light, light, FOLLOW * 2, dt)
  c.vignette = tech === 'drop' ? vig : approach(c.vignette, vig, FOLLOW, dt)
  c.dim = tech === 'drop' ? dim : approach(c.dim, dim, FOLLOW, dt)
  c.hue = tech === 'lift' ? approach(c.hue, LIFT_HUE * c.liftSign, 3, dt) : approach(c.hue, 0, HUE_RETURN, dt)
  c.warm = tech === 'amen' ? Math.max(c.warm, 0.6 * ramp(0.4, 1, p)) : approach(c.warm, 0, 0.3, dt)
  c.flash *= Math.exp(-FLASH_DECAY * dt)
}
