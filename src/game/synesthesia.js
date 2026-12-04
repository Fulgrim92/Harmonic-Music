// Synesthesia (design card docs/design-cards/synesthesia.md): the colours of
// the sounding harmony, and how abstract the picture is. Pure: reads the heard
// phrase's chord timeline at the heard tick; no clock, no allocation per update.

const SYN_FOLLOW = 9 // per second: a chord change flows in about a third of a second
const SYN_SAT = 0.85

// Pitch class to hue (0..1) around the circle of fifths: C red, G orange,
// D yellow ... related keys have related colours.
export function pcHue(pc) {
  return (((pc * 7) % 12) + 12) % 12 / 12
}

// HSV to RGB into out[o..o+2].
function hueChannel(n, h, s, v) {
  const x = (n + h * 6) % 6
  return v - v * s * Math.max(0, Math.min(1, Math.min(x, 4 - x)))
}
export function hueRgb(h, s, v, out, o) {
  out[o] = hueChannel(5, h, s, v)
  out[o + 1] = hueChannel(3, h, s, v)
  out[o + 2] = hueChannel(1, h, s, v)
}

export function createSynesthesia() {
  const s = { colours: new Float32Array(9), target: new Float32Array(9), chordTick: -1, compiled: null, abstract: 0.15 }
  // Before the first chord: C major's tones.
  hueRgb(pcHue(0), SYN_SAT, 1, s.target, 0)
  hueRgb(pcHue(4), SYN_SAT, 1, s.target, 3)
  hueRgb(pcHue(7), SYN_SAT, 1, s.target, 6)
  s.colours.set(s.target)
  return s
}

// dt: seconds. compiled: the heard phrase or null. tick: the heard tick in it.
// awake: awakening 0..1. fixed: 0..1 pins the abstraction (?abstract=), else -1.
export function updateSynesthesia(s, dt, compiled, tick, awake, fixed = -1) {
  if (compiled !== null && compiled.chordTimeline && compiled.chordTimeline.length > 0) {
    const tl = compiled.chordTimeline
    let c = 0
    for (let i = 1; i < tl.length; i++) {
      if (tl[i].tick <= tick) c = i
      else break
    }
    if (compiled !== s.compiled || tl[c].tick !== s.chordTick) {
      s.compiled = compiled
      s.chordTick = tl[c].tick
      const pcs = tl[c].pcs
      const n = pcs.length
      for (let k = 0; k < 3; k++) hueRgb(pcHue(pcs[k % n]), SYN_SAT, 1, s.target, k * 3)
    }
  }
  const f = 1 - Math.exp(-SYN_FOLLOW * Math.max(0, dt))
  for (let i = 0; i < 9; i++) s.colours[i] += (s.target[i] - s.colours[i]) * f
  if (fixed >= 0) s.abstract = Math.min(1, fixed)
  else {
    const x = Math.max(0, Math.min(1, (awake - 0.3) / 0.65))
    s.abstract = 0.15 + 0.85 * x * x * (3 - 2 * x)
  }
}
