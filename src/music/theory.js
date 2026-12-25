// Scales, chord qualities, spelling and voice-leading. Pure and deterministic.

export const MODES = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11],
}
export const MODE_NAMES = Object.keys(MODES)

// Intervals above the root, in semitones.
export const QUALITIES = {
  maj: [0, 4, 7], min: [0, 3, 7], dim: [0, 3, 6], aug: [0, 4, 8],
  sus2: [0, 2, 7], sus4: [0, 5, 7],
  maj7: [0, 4, 7, 11], dom7: [0, 4, 7, 10], min7: [0, 3, 7, 10], m7b5: [0, 3, 6, 10],
  '7sus4': [0, 5, 7, 10],
  add9: [0, 4, 7, 14], madd9: [0, 3, 7, 14],
  6: [0, 4, 7, 9], m6: [0, 3, 7, 9], 69: [0, 4, 7, 9, 14],
  maj9: [0, 4, 7, 11, 14], dom9: [0, 4, 7, 10, 14], min9: [0, 3, 7, 10, 14],
}
const SUFFIX = {
  maj: '', min: 'm', dim: 'dim', aug: '+', sus2: 'sus2', sus4: 'sus4',
  maj7: 'maj7', dom7: '7', min7: 'm7', m7b5: 'm7b5', '7sus4': '7sus4',
  add9: 'add9', madd9: 'm(add9)', 6: '6', m6: 'm6', 69: '6/9',
  maj9: 'maj9', dom9: '9', min9: 'm9',
}
const SHARP_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
const FLAT_NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B']
const FLAT_MAJOR_PCS = [5, 10, 3, 8, 1, 6]
const RELATIVE_MAJOR_OFFSET = { major: 0, minor: 3, dorian: -2, lydian: -5 }

export function mod(n, m) {
  return ((n % m) + m) % m
}

export function degreeToMidi(tonicMidi, mode, degree, alter = 0) {
  return tonicMidi + 12 * Math.floor(degree / 7) + MODES[mode][mod(degree, 7)] + alter
}

export function degreePc(tonicPc, mode, degree, alter = 0) {
  return mod(tonicPc + MODES[mode][mod(degree, 7)] + alter, 12)
}

export function scalePcs(tonicPc, mode) {
  return MODES[mode].map((i) => mod(tonicPc + i, 12))
}

export function isDiatonic(pc, tonicPc, mode) {
  return MODES[mode].includes(mod(pc - tonicPc, 12))
}

export function usesFlats(tonicPc, mode) {
  return FLAT_MAJOR_PCS.includes(mod(tonicPc + RELATIVE_MAJOR_OFFSET[mode], 12))
}

export function pcName(pc, flats) {
  return (flats ? FLAT_NAMES : SHARP_NAMES)[mod(pc, 12)]
}

// Diatonic seventh or triad quality on a scale degree.
export function diatonicQuality(mode, degree, seventh) {
  const s = MODES[mode]
  const at = (d) => s[mod(d, 7)] + 12 * Math.floor(d / 7)
  const root = at(degree)
  const third = at(degree + 2) - root
  const fifth = at(degree + 4) - root
  if (!seventh) {
    if (third === 4) return fifth === 8 ? 'aug' : 'maj'
    return fifth === 6 ? 'dim' : 'min'
  }
  const sev = at(degree + 6) - root
  if (third === 4) return sev === 11 ? 'maj7' : 'dom7'
  return fifth === 6 ? 'm7b5' : 'min7'
}

// Resolves a chord spec {deg, alt, q, inv} in a key into pitch classes
// (root first), a bass pitch class and a symbol.
export function resolveChord(spec, tonicPc, mode) {
  const rootPc = degreePc(tonicPc, mode, spec.deg, spec.alt || 0)
  const ints = QUALITIES[spec.q]
  if (!ints) throw new Error(`Unknown chord quality "${spec.q}"`)
  const pcs = ints.map((i) => mod(rootPc + i, 12))
  const inv = spec.inv || 0
  const bassPc = pcs[inv % pcs.length]
  const flats = usesFlats(tonicPc, mode) || (spec.alt || 0) < 0
  const symbol = pcName(rootPc, flats) + SUFFIX[spec.q] + (inv ? '/' + pcName(bassPc, flats) : '')
  return { rootPc, pcs: Array.from(new Set(pcs)), bassPc, symbol, q: spec.q }
}

const NOTE_PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }

// The root of a chord symbol. A plan's chord pitches are sorted, so the lowest
// of them is not the root.
export function symbolRoot(symbol) {
  const shift = symbol[1] === '#' ? 1 : symbol[1] === 'b' ? 11 : 0
  return (NOTE_PC[symbol[0]] + shift) % 12
}

// Nearest MIDI pitch to `midi` whose pitch class is in pcs. Ties go downward.
export function nearestPcPitch(midi, pcs) {
  for (let d = 0; d <= 6; d++) {
    if (pcs.includes(mod(midi - d, 12))) return midi - d
    if (pcs.includes(mod(midi + d, 12))) return midi + d
  }
  return midi
}

// Lowest pitch of pitch class pc that is >= lo.
export function pcAtOrAbove(pc, lo) {
  return lo + mod(pc - lo, 12)
}

// Chooses a voicing for the given pitch classes inside [lo, hi] that moves as
// little as possible from prev, avoids low-register clusters and keeps
// spacing open but connected. Deterministic. Not for hot paths.
// penalty(v), when given, adds a cost for a candidate voicing (e.g. parallel fifths).
export function voiceChord(pcs, prev, { lo = 52, hi = 79, maxVoices = 4, omitPc = -1, penalty = null } = {}) {
  let use = pcs.filter((pc) => pc !== omitPc)
  if (use.length > maxVoices) {
    // Drop the perfect fifth first, then the root.
    const fifth = mod(pcs[0] + 7, 12)
    if (use.includes(fifth)) use = use.filter((pc) => pc !== fifth)
  }
  if (use.length > maxVoices) use = use.filter((pc) => pc !== pcs[0])
  use = use.slice(0, maxVoices)
  const options = use.map((pc) => {
    const out = []
    for (let m = pcAtOrAbove(pc, lo); m <= hi; m += 12) out.push(m)
    return out
  })
  const center = (lo + hi) / 2
  let best = null
  let bestCost = Infinity
  const pick = new Array(use.length)
  const walk = (i) => {
    if (i === use.length) {
      const v = pick.slice().sort((a, b) => a - b)
      for (let k = 1; k < v.length; k++) {
        const gap = v[k] - v[k - 1]
        if (gap === 0) return
        if (v[k - 1] < 55 && gap < 3) return
        if (gap > 12) return
      }
      if (v[v.length - 1] - v[0] > 24) return
      let cost = 0
      if (prev && prev.length) {
        for (const n of v) {
          let m = Infinity
          for (const p of prev) m = Math.min(m, Math.abs(n - p))
          cost += m
        }
        const pt = prev[prev.length - 1]
        cost += 0.5 * Math.abs(v[v.length - 1] - pt) // keep the top voice smooth
      } else {
        const mean = v.reduce((a, b) => a + b, 0) / v.length
        cost += Math.abs(mean - center)
      }
      cost += 0.01 * (v[v.length - 1] - v[0]) // mild preference for closer voicings
      if (penalty) cost += penalty(v)
      if (cost < bestCost - 1e-9 || (Math.abs(cost - bestCost) < 1e-9 && best && lexLess(v, best))) {
        bestCost = cost
        best = v
      }
      return
    }
    for (const m of options[i]) {
      pick[i] = m
      walk(i + 1)
    }
  }
  walk(0)
  if (best) return best
  // Fallback: close position stacked upward from lo.
  const v = []
  let floor = Math.max(lo, 55)
  for (const pc of use) {
    const m = pcAtOrAbove(pc, floor)
    v.push(m)
    floor = m + 1
  }
  return v.sort((a, b) => a - b)
}

function lexLess(a, b) {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] < b[i]
  return false
}

// Counts parallel perfect fifths and octaves (including compound intervals)
// between voices of two consecutive sonorities, voices matched by height.
// Both voices must move, in the same direction, into the same perfect interval.
export function parallelPerfects(a, b) {
  if (!a || !b || a.length !== b.length) return 0
  let count = 0
  for (let i = 0; i < a.length; i++) {
    for (let j = i + 1; j < a.length; j++) {
      const before = mod(a[j] - a[i], 12)
      const after = mod(b[j] - b[i], 12)
      if (before !== after || (after !== 0 && after !== 7)) continue
      const mi = b[i] - a[i]
      const mj = b[j] - a[j]
      if (mi !== 0 && mj !== 0 && Math.sign(mi) === Math.sign(mj)) count++
    }
  }
  return count
}
