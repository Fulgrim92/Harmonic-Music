import { degreePc, degreeToMidi, diatonicQuality, resolveChord, mod } from './theory.js'
import { rngNext } from './rng.js'
import { TICKS_PER_BAR, PPQ } from './transport.js'

// Motif transformations on degree-space skeletons (design doc §5.2).
// A skeleton: { bars, tonicMidi, mode, chords: [spec], lead: [[t, d, deg, vel, alt]], transforms: [] }
// Chord spec: { bar, beat, deg, alt, q, inv } or { bar, beat, res: { pcs, bassPc, symbol } }.
// Every melodic change is followed by repairLead so strong beats stay consonant.

const HALF_BAR = TICKS_PER_BAR / 2
const LEAD_LO = 55
const LEAD_HI = 91

export function cloneSkeleton(sk) {
  return {
    ...sk,
    chords: sk.chords.map((c) => ({ ...c })),
    lead: sk.lead.map((n) => n.slice()),
    transforms: (sk.transforms || []).slice(),
  }
}

export function chordTick(c) {
  return c.bar * TICKS_PER_BAR + (c.beat || 0) * PPQ
}

export function resolved(sk, c) {
  return c.res || resolveChord(c, mod(sk.tonicMidi, 12), sk.mode)
}

export function chordIndexAt(sk, tick) {
  let idx = 0
  for (let i = 0; i < sk.chords.length; i++) if (chordTick(sk.chords[i]) <= tick) idx = i
  return idx
}

export function pcsAt(sk, tick) {
  return resolved(sk, sk.chords[chordIndexAt(sk, tick)]).pcs
}

function notePc(sk, n) {
  return degreePc(mod(sk.tonicMidi, 12), sk.mode, n[2], n[4] || 0)
}

function noteMidi(sk, n) {
  return degreeToMidi(sk.tonicMidi, sk.mode, n[2], n[4] || 0)
}

function pick(rng, items) {
  return items[Math.floor(rngNext(rng) * items.length) % items.length]
}

// Keep strong beats on chord tones (or prepared step-wise resolutions), fold
// big leaps and keep the line in range.
export function repairLead(sk) {
  const lead = sk.lead
  lead.sort((a, b) => a[0] - b[0])
  for (let i = 0; i < lead.length; i++) {
    const n = lead[i]
    const pcs = pcsAt(sk, n[0])
    if (n[0] % HALF_BAR === 0 && !pcs.includes(notePc(sk, n))) {
      const next = lead[i + 1]
      const resolves = next && next[0] - (n[0] + n[1]) <= PPQ / 2 && Math.abs(next[2] - n[2]) === 1 && pcsAt(sk, next[0]).includes(notePc(sk, next))
      if (!resolves) {
        for (const delta of [-1, 1, -2, 2, -3, 3]) {
          const cand = [n[0], n[1], n[2] + delta, n[3], 0]
          if (pcs.includes(notePc(sk, cand))) {
            n[2] += delta
            n[4] = 0
            break
          }
        }
      }
    }
    if (n[4] && !pcs.includes(notePc(sk, n))) n[4] = 0 // stray alterations fall back to the mode
    if (i > 0) {
      const leap = noteMidi(sk, n) - noteMidi(sk, lead[i - 1])
      if (leap > 12) n[2] -= 7
      else if (leap < -12) n[2] += 7
    }
    while (noteMidi(sk, n) > LEAD_HI) n[2] -= 7
    while (noteMidi(sk, n) < LEAD_LO) n[2] += 7
  }
  return sk
}

export function adaptQuality(q, mode, deg) {
  if (['maj7', 'dom7', 'min7', 'm7b5', 'maj9', 'dom9', 'min9', '7sus4'].includes(q)) return diatonicQuality(mode, deg, true)
  if (['add9', '69', '6'].includes(q) || ['madd9', 'm6'].includes(q)) {
    const t = diatonicQuality(mode, deg, false)
    return t === 'maj' ? 'add9' : t === 'min' ? 'madd9' : t
  }
  return diatonicQuality(mode, deg, false)
}

// ---- Transformations. Each mutates sk and returns true if it applied. ----

export function diminution(sk) {
  const out = []
  let changed = false
  const lead = sk.lead
  for (let i = 0; i < lead.length; i++) {
    const n = lead[i]
    const next = lead[i + 1]
    const inCadence = n[0] >= (sk.bars - 1) * TICKS_PER_BAR
    if (!inCadence && n[1] >= 960) {
      out.push([n[0], 480, n[2], n[3], n[4] || 0], [n[0] + 480, 240, n[2] + 1, n[3] - 10, 0], [n[0] + 720, n[1] - 720, n[2], n[3] - 4, n[4] || 0])
      changed = true
    } else if (!inCadence && n[1] >= 720 && next && Math.abs(next[2] - n[2]) >= 2) {
      out.push([n[0], n[1] - 240, n[2], n[3], n[4] || 0], [n[0] + n[1] - 240, 240, n[2] + Math.sign(next[2] - n[2]), n[3] - 10, 0])
      changed = true
    } else out.push(n)
  }
  sk.lead = out
  return changed
}

export function sequence(sk, rng) {
  const k = pick(rng, [1, -1, 2])
  const from = TICKS_PER_BAR
  const to = 3 * TICKS_PER_BAR
  for (const n of sk.lead) if (n[0] >= from && n[0] < to) { n[2] += k; n[4] = 0 }
  for (const c of sk.chords) {
    const t = chordTick(c)
    if (t >= from && t < to && !c.res) {
      c.deg = mod(c.deg + k, 7)
      c.alt = 0
      c.q = adaptQuality(c.q, sk.mode, c.deg)
      c.inv = 0
    }
  }
  sk.seq = k
  return true
}

export function inversion(sk) {
  const motifEnd = 2 * TICKS_PER_BAR
  const notes = sk.lead.filter((n) => n[0] < motifEnd)
  if (notes.length < 3) return false
  const axis = notes[0][2]
  const before = notes.reduce((a, n) => a + n[2], 0) / notes.length
  for (const n of notes) { n[2] = 2 * axis - n[2]; n[4] = 0 }
  const after = notes.reduce((a, n) => a + n[2], 0) / notes.length
  const shift = Math.round((before - after) / 7) * 7
  for (const n of notes) n[2] += shift
  return true
}

export function fragmentation(sk, rng) {
  const frag = sk.lead.filter((n) => n[0] < TICKS_PER_BAR)
  if (frag.length < 2) return false
  const steps = pick(rng, [[1, 2], [-1, -2], [2, 4], [1, 3]])
  const cadence = sk.lead.filter((n) => n[0] >= 3 * TICKS_PER_BAR)
  const lead = frag.map((n) => n.slice())
  const first = sk.chords.find((c) => chordTick(c) === 0)
  const chords = [{ ...first, bar: 0, beat: 0 }]
  steps.forEach((s, i) => {
    const bar = i + 1
    for (const n of frag) lead.push([n[0] + bar * TICKS_PER_BAR, n[1], n[2] + s, n[3] + 2 * bar, 0])
    if (!first.res) {
      const deg = mod(first.deg + s, 7)
      chords.push({ bar, beat: 0, deg, alt: 0, q: adaptQuality(first.q, sk.mode, deg) })
    }
  })
  for (const c of sk.chords) if (chordTick(c) >= 3 * TICKS_PER_BAR) chords.push({ ...c })
  sk.lead = lead.concat(cadence)
  sk.chords = chords
  return true
}

const BORROWED = {
  major: [{ deg: 3, alt: 0, q: 'm6' }, { deg: 5, alt: -1, q: 'maj7' }, { deg: 6, alt: -1, q: 'maj' }],
  minor: [{ deg: 3, alt: 0, q: 'dom7' }, { deg: 4, alt: 0, q: 'dom7' }],
  dorian: [{ deg: 5, alt: -1, q: 'maj7' }, { deg: 4, alt: 0, q: 'dom7' }],
  lydian: [{ deg: 6, alt: -1, q: 'maj7' }, { deg: 4, alt: 0, q: 'dom7' }],
}

// Substitutes chords that still support the melody's strong beats.
export function reharmonize(sk, rng, { color = false } = {}) {
  const tonicPc = mod(sk.tonicMidi, 12)
  const cands = []
  for (let deg = 0; deg < 7; deg++) {
    const tri = diatonicQuality(sk.mode, deg, false)
    const sev = diatonicQuality(sk.mode, deg, true)
    if (tri === 'dim') { cands.push({ deg, alt: 0, q: 'm7b5' }); continue }
    cands.push({ deg, alt: 0, q: tri }, { deg, alt: 0, q: sev })
    if (color) cands.push({ deg, alt: 0, q: tri === 'maj' ? (sev === 'maj7' ? 'maj9' : 'add9') : 'min9' })
  }
  for (const b of BORROWED[sk.mode]) cands.push({ ...b, borrowed: true })
  let changed = false
  for (let i = 0; i < sk.chords.length; i++) {
    const c = sk.chords[i]
    if (c.res) continue
    const isLast = i === sk.chords.length - 1
    if (isLast && c.deg === 0) continue // keep the final tonic arrival
    if (rngNext(rng) > 0.65) continue
    const start = chordTick(c)
    const end = i + 1 < sk.chords.length ? chordTick(sk.chords[i + 1]) : sk.bars * TICKS_PER_BAR
    const strong = []
    const weak = []
    for (const n of sk.lead) {
      if (n[0] < start || n[0] >= end) continue
      ;(n[0] % HALF_BAR === 0 ? strong : weak).push(notePc(sk, n))
    }
    const orig = resolveChord(c, tonicPc, sk.mode).pcs
    const prev = i > 0 && !sk.chords[i - 1].res ? sk.chords[i - 1] : null
    let best = null
    let bestScore = -Infinity
    for (const cand of cands) {
      const pcs = resolveChord(cand, tonicPc, sk.mode).pcs
      let score = 0
      for (const pc of strong) score += pcs.includes(pc) ? 3 : -5
      for (const pc of weak) score += pcs.includes(pc) ? 0.5 : 0
      const shared = pcs.filter((pc) => orig.includes(pc)).length
      score += shared >= 2 ? 2 : -1
      if (cand.deg === c.deg && (cand.alt || 0) === (c.alt || 0)) score -= 4
      if (prev && cand.deg === prev.deg && (cand.alt || 0) === (prev.alt || 0)) score -= 4 // no repeated chord
      if (prev) {
        const motion = mod(cand.deg - prev.deg, 7)
        if (motion === 3) score += 1.5 // falling fifth
        else if (motion === 1 || motion === 6) score += 0.5
      }
      if (cand.borrowed) score += color ? 0.5 : -1
      score += rngNext(rng) * 0.6
      if (score > bestScore) { bestScore = score; best = cand }
    }
    if (best && bestScore > 0) {
      sk.chords[i] = { bar: c.bar, beat: c.beat || 0, deg: best.deg, alt: best.alt || 0, q: best.q }
      changed = true
    }
  }
  return changed
}

// The earlier theme over new harmony (design doc §9): the melody keeps every
// note, and every chord but the last tonic changes its root to another that
// carries the melody's strong notes. No random draws.
export function newHarmony(sk) {
  const tonicPc = mod(sk.tonicMidi, 12)
  const pcsOf = (c) => resolveChord(c, tonicPc, sk.mode).pcs
  const cands = []
  for (let deg = 0; deg < 7; deg++) {
    const triad = diatonicQuality(sk.mode, deg, false)
    if (triad !== 'dim') cands.push({ deg, alt: 0, q: triad }, { deg, alt: 0, q: diatonicQuality(sk.mode, deg, true) })
  }
  for (const b of BORROWED[sk.mode]) cands.push({ ...b, borrowed: true })
  const last = sk.chords.length - 1
  let borrowed = false
  let changed = 0
  for (let i = 0; i <= last; i++) {
    const c = sk.chords[i]
    if (c.res || (i === last && c.deg === 0)) continue
    const start = chordTick(c)
    const end = i < last ? chordTick(sk.chords[i + 1]) : sk.bars * TICKS_PER_BAR
    const heard = sk.lead.filter((n) => n[0] < end && n[0] + n[1] > start)
    const strong = heard.filter((n) => n[0] >= start && n[0] % HALF_BAR === 0).map((n) => notePc(sk, n))
    const prev = i > 0 ? sk.chords[i - 1] : null
    const home = i + 1 === last && sk.chords[last].deg === 0
    let best = null
    let bestScore = -Infinity
    for (const cand of cands) {
      if ((cand.deg === c.deg && cand.alt === (c.alt || 0)) || (prev && cand.deg === prev.deg && cand.alt === (prev.alt || 0))) continue
      if (home && cand.deg === 0) continue // the last chord is the arrival
      if (cand.borrowed && borrowed) continue
      const pcs = pcsOf(cand)
      if (!strong.every((pc) => pcs.includes(pc))) continue
      let score = pcs.length > 3 ? 0.4 : 0
      // The other notes count by how long they sound over the chord.
      for (const n of heard) score += (pcs.includes(notePc(sk, n)) ? 1 : -1) * Math.min(2, (Math.min(end, n[0] + n[1]) - Math.max(start, n[0])) / PPQ)
      if (prev && !prev.res) {
        const motion = mod(cand.deg - prev.deg, 7)
        if (motion === 3) score += 1
        else if (motion === 1 || motion === 6) score += 0.5
      }
      if (home && (cand.deg === 4 || cand.deg === 3)) score += 1.5
      if (cand.borrowed) score += 0.75
      if (score > bestScore) { bestScore = score; best = cand }
    }
    if (best === null) continue
    if (best.borrowed) borrowed = true
    sk.chords[i] = { bar: c.bar, beat: c.beat || 0, deg: best.deg, alt: best.alt, q: best.q, inv: 0 }
    changed++
  }
  return changed >= 2
}

export function registerShift(sk) {
  const mean = sk.lead.reduce((a, n) => a + noteMidi(sk, n), 0) / Math.max(1, sk.lead.length)
  const k = mean < 70 ? 7 : -7
  for (const n of sk.lead) n[2] += k
  return true
}

export function breath(sk, rng) {
  const bar = pick(rng, [1, 2])
  const before = sk.lead.length
  sk.lead = sk.lead.filter((n) => n[0] < bar * TICKS_PER_BAR || n[0] >= (bar + 1) * TICKS_PER_BAR)
  if (sk.lead.length === before) return false
  // Let the note before the gap ring into it.
  const prev = sk.lead.filter((n) => n[0] < bar * TICKS_PER_BAR).pop()
  if (prev) prev[1] = Math.min(prev[1] + HALF_BAR, (bar + 1) * TICKS_PER_BAR - prev[0])
  return true
}

export function displacement(sk) {
  const lead = sk.lead
  let changed = false
  for (let i = 0; i < lead.length; i++) {
    const n = lead[i]
    if (n[0] >= 2 * TICKS_PER_BAR || n[0] === 0) continue
    const next = lead[i + 1]
    const start = n[0] + 240
    const limit = next ? next[0] - start : n[1]
    if (limit < 180) continue
    n[0] = start
    n[1] = Math.min(n[1], limit)
    changed = true
  }
  return changed
}

export function augmentation(sk) {
  const frag = sk.lead.filter((n) => n[0] < TICKS_PER_BAR)
  if (frag.length < 2) return false
  const rest = sk.lead.filter((n) => n[0] >= 2 * TICKS_PER_BAR)
  sk.lead = frag.map((n) => [n[0] * 2, n[1] * 2, n[2], n[3], n[4] || 0]).concat(rest)
  return true
}

// Bass-driven harmonic motion: whole-bar chords move to their first inversion
// on beat 3, so the bass walks while the harmony keeps its function.
export function harmonicRhythm(sk) {
  let changed = false
  const out = []
  for (let i = 0; i < sk.chords.length; i++) {
    const c = sk.chords[i]
    out.push(c)
    const start = chordTick(c)
    const stop = i + 1 < sk.chords.length ? chordTick(sk.chords[i + 1]) : sk.bars * TICKS_PER_BAR
    const lastBar = c.bar === sk.bars - 1
    if (c.res || lastBar || stop - start < TICKS_PER_BAR || (c.beat || 0) !== 0) continue
    out.push({ ...c, beat: 2, inv: 1 })
    changed = true
  }
  sk.chords = out
  return changed
}

// Baroque Fortspinnung (Vivaldi, Bach): development harmony falls by fifths
// through bars 1-2, each chord a diatonic seventh; the melody is then repaired.
export function circleOfFifths(sk) {
  const first = sk.chords.find((c) => chordTick(c) === 0)
  if (!first || first.res) return false
  const keep = sk.chords.filter((c) => c.bar === 0 || c.bar >= 3)
  const chain = [1, 2].map((k) => {
    const deg = mod(first.deg + 3 * k, 7)
    return { bar: k, beat: 0, deg, alt: 0, q: diatonicQuality(sk.mode, deg, true), inv: 0 }
  })
  sk.chords = keep.filter((c) => c.bar === 0).concat(chain, keep.filter((c) => c.bar >= 3))
  return true
}

// Beethoven's liquidation (Schoenberg's term): the motif is worn down to its
// head, which repeats and climbs toward the cadence in bars 1-2.
export function liquidation(sk) {
  const head = sk.lead.filter((n) => n[0] < TICKS_PER_BAR).slice(0, 2)
  if (head.length < 2) return false
  const rest = sk.lead.filter((n) => n[0] < TICKS_PER_BAR || n[0] >= 3 * TICKS_PER_BAR)
  const added = []
  for (let k = 0; k < 4; k++) {
    const t = TICKS_PER_BAR + k * (TICKS_PER_BAR / 2)
    added.push([t, PPQ, head[0][2] + k, Math.min(127, head[0][3] + 3 * k), 0], [t + PPQ, PPQ, head[1][2] + k, Math.min(127, head[1][3] + 3 * k), 0])
  }
  sk.lead = rest.concat(added).sort((a, b) => a[0] - b[0])
  return true
}

export const TRANSFORMS = {
  diminution, sequence, inversion, fragmentation, reharmonize, register: registerShift, breath, displacement, augmentation, harmonicRhythm,
  circleOfFifths, liquidation, newHarmony,
}

export function applyTransform(sk, name, rng, opts) {
  const fn = TRANSFORMS[name]
  if (!fn) throw new Error(`Unknown transform ${name}`)
  const ok = fn(sk, rng, opts)
  if (ok) {
    sk.transforms.push(name)
    repairLead(sk)
  }
  return ok
}
