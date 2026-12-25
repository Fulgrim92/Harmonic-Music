import { MODE_NAMES, isDiatonic, mod } from './theory.js'
import { PATCHES, ROLES, ARTICULATIONS } from '../shared/ids.js'
import { TICKS_PER_BAR, PPQ } from './transport.js'

// Score contract validation (design doc §6.2). Every plan, authored, generated
// or proposed by a remote model, goes through validatePhrase before it can be
// compiled. Input is untrusted data: nothing here evaluates strings.

export const SCORE_VERSION = 1
export const LIMITS = {
  maxJsonBytes: 65536,
  maxBars: 16,
  maxTracks: 25, // 16 until the Pulse cards added up to five drum tracks; one more for a band handing over, two for a strike and a breath
  maxNotesPerTrack: 256,
  maxTotalNotes: 1600,
  maxChords: 64,
  maxChordPitches: 6,
  maxTrackPolyphony: 8,
  maxTotalPolyphony: 44,
  maxNotesPerBarPerTrack: 32,
  maxDynamics: 64, // 32 until the machine's pad dipped on every beat
  bpm: [50, 160],
}
export const FORM_ROLES = ['intro', 'question', 'answer', 'contrast', 'development', 'variation', 'reprise', 'cadence', 'connective', 'transition']
const ROLE_RANGES = { lead: [55, 100], counter: [40, 88], pad: [40, 88], arp: [40, 108], bass: [26, 62], accent: [36, 100], inner: [36, 91], perc: [24, 100] }
const STRONG_TOLERANCE = 24 // ticks; humanization never moves an onset further
const ID_RE = /^[a-z0-9][a-z0-9_-]{0,31}$/
const TOP_KEYS = ['version', 'stateRevision', 'startBar', 'bars', 'ppq', 'meter', 'bpm', 'tonicMidi', 'mode', 'motifId', 'formRole', 'tension', 'chords', 'tracks', 'transition', 'meta', 'ritardando', 'space']
const REQUIRED = ['version', 'stateRevision', 'startBar', 'bars', 'ppq', 'meter', 'bpm', 'tonicMidi', 'mode', 'motifId', 'formRole', 'tension', 'chords', 'tracks']

const isInt = (x) => Number.isInteger(x)
const isNum = (x) => typeof x === 'number' && Number.isFinite(x)
const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x)

function unknownKeys(obj, allowed, path, errors) {
  for (const k of Object.keys(obj)) if (!allowed.includes(k)) errors.push(`${path}: unknown property "${k}"`)
}

// Structural checks only. Returns a list of errors (empty when valid).
export function checkStructure(p) {
  const e = []
  if (!isObj(p)) return ['plan: must be an object']
  unknownKeys(p, TOP_KEYS, 'plan', e)
  for (const k of REQUIRED) if (!(k in p)) e.push(`plan: missing "${k}"`)
  if (e.length) return e
  if (p.version !== SCORE_VERSION) e.push(`version: expected ${SCORE_VERSION}`)
  if (!isInt(p.stateRevision) || p.stateRevision < 0) e.push('stateRevision: non-negative integer required')
  if (!isInt(p.startBar) || p.startBar < 0) e.push('startBar: non-negative integer required')
  if (!isInt(p.bars) || p.bars < 1 || p.bars > LIMITS.maxBars) e.push(`bars: integer 1..${LIMITS.maxBars} required`)
  if (p.ppq !== PPQ) e.push(`ppq: must be ${PPQ}`)
  if (!Array.isArray(p.meter) || p.meter.length !== 2 || p.meter[0] !== 4 || p.meter[1] !== 4) e.push('meter: only [4, 4] is supported')
  if (!isNum(p.bpm) || p.bpm < LIMITS.bpm[0] || p.bpm > LIMITS.bpm[1]) e.push(`bpm: ${LIMITS.bpm[0]}..${LIMITS.bpm[1]} required`)
  if (!isInt(p.tonicMidi) || p.tonicMidi < 36 || p.tonicMidi > 84) e.push('tonicMidi: integer 36..84 required')
  if (!MODE_NAMES.includes(p.mode)) e.push(`mode: one of ${MODE_NAMES.join(', ')}`)
  if (typeof p.motifId !== 'string' || !ID_RE.test(p.motifId)) e.push('motifId: short lowercase identifier required')
  if (!FORM_ROLES.includes(p.formRole)) e.push(`formRole: one of ${FORM_ROLES.join(', ')}`)
  if (!Array.isArray(p.tension) || p.tension.length !== p.bars || !p.tension.every((t) => isNum(t) && t >= 0 && t <= 1)) {
    e.push('tension: one number 0..1 per bar required')
  }
  const end = isInt(p.bars) ? p.bars * TICKS_PER_BAR : 0

  if (!Array.isArray(p.chords) || p.chords.length === 0 || p.chords.length > LIMITS.maxChords) {
    e.push(`chords: 1..${LIMITS.maxChords} entries required`)
  } else {
    p.chords.forEach((c, i) => {
      const path = `chords[${i}]`
      if (!isObj(c)) return e.push(`${path}: object required`)
      unknownKeys(c, ['bar', 'beat', 'symbol', 'pitches'], path, e)
      if (!isInt(c.bar) || c.bar < 0 || c.bar >= p.bars) e.push(`${path}.bar: 0..bars-1 required`)
      if ('beat' in c && (!isInt(c.beat) || c.beat < 0 || c.beat > 3)) e.push(`${path}.beat: integer 0..3`)
      if (typeof c.symbol !== 'string' || c.symbol.length > 16) e.push(`${path}.symbol: string up to 16 chars`)
      if (!Array.isArray(c.pitches) || c.pitches.length < 1 || c.pitches.length > LIMITS.maxChordPitches || !c.pitches.every((x) => isInt(x) && x >= 0 && x <= 127)) {
        e.push(`${path}.pitches: 1..${LIMITS.maxChordPitches} MIDI integers`)
      }
    })
    if (Array.isArray(p.chords) && p.chords.length && isObj(p.chords[0]) && !(p.chords[0].bar === 0 && !p.chords[0].beat)) {
      e.push('chords: the first chord must start at bar 0 beat 0')
    }
  }

  if (!Array.isArray(p.tracks) || p.tracks.length > LIMITS.maxTracks) {
    e.push(`tracks: up to ${LIMITS.maxTracks} entries`)
  } else {
    let total = 0
    p.tracks.forEach((t, i) => {
      const path = `tracks[${i}]`
      if (!isObj(t)) return e.push(`${path}: object required`)
      unknownKeys(t, ['role', 'patch', 'notes', 'articulation', 'dynamics', 'seat'], path, e)
      if ('articulation' in t && !ARTICULATIONS.includes(t.articulation)) e.push(`${path}.articulation: one of ${ARTICULATIONS.join(', ')}`)
      if ('seat' in t && ![1, 2, 3].includes(t.seat)) e.push(`${path}.seat: 1 left, 2 middle, 3 right`)
      if ('dynamics' in t) {
        const d = t.dynamics
        const ok = Array.isArray(d) && d.length >= 1 && d.length <= LIMITS.maxDynamics &&
          d.every((x, j) => Array.isArray(x) && x.length === 2 && isInt(x[0]) && x[0] >= 0 && x[0] <= end && isNum(x[1]) && x[1] >= 0 && x[1] <= 1 && (j === 0 || x[0] >= d[j - 1][0]))
        if (!ok) e.push(`${path}.dynamics: up to ${LIMITS.maxDynamics} ascending [tick, level 0..1] breakpoints inside the phrase`)
      }
      if (!ROLES.includes(t.role)) e.push(`${path}.role: one of ${ROLES.join(', ')}`)
      if (!PATCHES.includes(t.patch)) e.push(`${path}.patch: unknown patch "${String(t.patch).slice(0, 32)}"`)
      if (!Array.isArray(t.notes) || t.notes.length > LIMITS.maxNotesPerTrack) return e.push(`${path}.notes: up to ${LIMITS.maxNotesPerTrack} notes`)
      total += t.notes.length
      t.notes.forEach((n, j) => {
        const np = `${path}.notes[${j}]`
        if (!Array.isArray(n) || n.length !== 4 || !n.every(isInt)) return e.push(`${np}: [startTick, durationTicks, pitch, velocity] integers`)
        if (n[0] < 0 || n[0] >= end) e.push(`${np}: start outside phrase`)
        if (n[1] <= 0) e.push(`${np}: duration must be positive`)
        if (n[0] + n[1] > end + TICKS_PER_BAR) e.push(`${np}: ends more than a bar after the phrase`)
        if (n[2] < 0 || n[2] > 127) e.push(`${np}: pitch 0..127`)
        if (n[3] < 1 || n[3] > 127) e.push(`${np}: velocity 1..127`)
      })
    })
    if (total > LIMITS.maxTotalNotes) e.push(`tracks: more than ${LIMITS.maxTotalNotes} notes in total`)
  }

  if ('ritardando' in p && (!isNum(p.ritardando) || p.ritardando < 0 || p.ritardando > 0.35)) e.push('ritardando: number 0..0.35')
  if ('space' in p && (!isNum(p.space) || p.space < 0 || p.space > 1)) e.push('space: number 0..1')
  if ('transition' in p) {
    const t = p.transition
    if (!isObj(t)) e.push('transition: object required')
    else {
      unknownKeys(t, ['nextIntent', 'worldCue'], 'transition', e)
      for (const k of ['nextIntent', 'worldCue']) if (k in t && (typeof t[k] !== 'string' || !ID_RE.test(t[k]))) e.push(`transition.${k}: short identifier`)
    }
  }
  if ('meta' in p) {
    const m = p.meta
    if (!isObj(m)) e.push('meta: object required')
    else {
      unknownKeys(m, ['family', 'slot', 'transforms', 'intent', 'key', 'emotion', 'technique'], 'meta', e)
      for (const k of ['family', 'slot', 'intent', 'key', 'emotion', 'technique']) if (k in m && (typeof m[k] !== 'string' || m[k].length > 32)) e.push(`meta.${k}: string up to 32 chars`)
      if ('transforms' in m && (!Array.isArray(m.transforms) || m.transforms.length > 8 || !m.transforms.every((s) => typeof s === 'string' && s.length <= 24))) {
        e.push('meta.transforms: up to 8 short strings')
      }
    }
  }
  return e
}

// Deterministic, intent-preserving repairs. Returns a new plan and the list
// of repairs applied. Assumes checkStructure passed.
export function repairPlan(p) {
  const repairs = []
  const end = p.bars * TICKS_PER_BAR
  const plan = structuredClone(p)
  for (const t of plan.tracks) {
    const before = t.notes.length
    t.notes.sort((a, b) => a[0] - b[0] || a[2] - b[2] || a[1] - b[1] || a[3] - b[3])
    t.notes = t.notes.filter((n, i, arr) => i === 0 || !(n[0] === arr[i - 1][0] && n[2] === arr[i - 1][2]))
    if (t.notes.length !== before) repairs.push(`${t.role}: removed ${before - t.notes.length} duplicate notes`)
    for (const n of t.notes) {
      // Sustains may ring past the phrase only for pads and bass; others are trimmed.
      const limit = t.role === 'pad' || t.role === 'bass' ? end + TICKS_PER_BAR / 2 : end
      if (n[0] + n[1] > limit) {
        n[1] = limit - n[0]
        repairs.push(`${t.role}: trimmed a note to the phrase end`)
      }
    }
  }
  for (const c of plan.chords) {
    const sorted = c.pitches.slice().sort((a, b) => a - b)
    for (let i = 1; i < sorted.length; i++) {
      if (sorted[i - 1] < 52 && sorted[i] - sorted[i - 1] < 3) {
        sorted[i] += 12
        repairs.push(`chord ${c.symbol}: raised a low cluster note by an octave`)
      }
    }
    c.pitches = Array.from(new Set(sorted)).sort((a, b) => a - b)
  }
  plan.chords.sort((a, b) => a.bar - b.bar || (a.beat || 0) - (b.beat || 0))
  return { plan, repairs }
}

// Chords are looked up at the nearest 16th so humanized onsets (a few ticks
// late) are judged against the harmony they were written for.
function chordPcsAt(plan, rawTick) {
  const tick = Math.round(rawTick / 120) * 120
  let pcs = null
  for (const c of plan.chords) {
    const t = c.bar * TICKS_PER_BAR + (c.beat || 0) * PPQ
    if (t <= tick) pcs = c.pitches.map((x) => mod(x, 12))
  }
  return pcs || []
}

// Contour signature: sequence of melodic directions (-1, 0, 1).
export function contourOf(pitches) {
  const out = []
  for (let i = 1; i < pitches.length; i++) out.push(Math.sign(pitches[i] - pitches[i - 1]))
  return out
}

function containsContour(hay, needle) {
  if (needle.length === 0 || hay.length < needle.length) return false
  outer: for (let i = 0; i + needle.length <= hay.length; i++) {
    for (let j = 0; j < needle.length; j++) if (hay[i + j] !== needle[j]) continue outer
    return true
  }
  return false
}

// Musical checks. ctx (optional): { previous: { lastLeadPitch, bpm }, motifContours: [[...]] }
export function analyzeMusic(plan, ctx = {}) {
  const errors = []
  const warnings = []
  const tonicPc = mod(plan.tonicMidi, 12)
  const metrics = { notes: 0, nonDiatonic: 0, unexplainedChromatic: 0, leadStrong: 0, leadStrongUnjustified: 0, maxPolyphony: 0, motifMatch: false }

  // Polyphony and density per track and in total.
  const allSpans = []
  for (const t of plan.tracks) {
    metrics.notes += t.notes.length
    const spans = t.notes.map((n) => [n[0], n[0] + n[1]])
    allSpans.push(...spans)
    const poly = maxOverlap(spans)
    const limit = Math.min(LIMITS.maxTrackPolyphony, t.role === 'pad' ? 6 : LIMITS.maxTrackPolyphony)
    if (poly > limit) errors.push(`${t.role}: ${poly} simultaneous notes (limit ${limit})`)
    const perBar = new Map()
    for (const n of t.notes) {
      const b = Math.floor(n[0] / TICKS_PER_BAR)
      perBar.set(b, (perBar.get(b) || 0) + 1)
    }
    for (const [b, count] of perBar) if (count > LIMITS.maxNotesPerBarPerTrack) errors.push(`${t.role}: ${count} notes in bar ${b}`)
    const [lo, hi] = ROLE_RANGES[t.role]
    for (const n of t.notes) {
      if (n[2] < lo - 6 || n[2] > hi + 6) errors.push(`${t.role}: pitch ${n[2]} far outside range ${lo}..${hi}`)
      else if (n[2] < lo || n[2] > hi) warnings.push(`${t.role}: pitch ${n[2]} outside range ${lo}..${hi}`)
    }
    // Chromatic notes must be chord tones or resolve by semitone (unpitched percussion is exempt).
    for (let i = 0; i < t.notes.length && t.role !== 'perc'; i++) {
      const n = t.notes[i]
      const pc = mod(n[2], 12)
      if (isDiatonic(pc, tonicPc, plan.mode)) continue
      metrics.nonDiatonic++
      const inChord = chordPcsAt(plan, n[0]).includes(pc)
      const next = t.notes[i + 1]
      const resolves = next && Math.abs(next[2] - n[2]) <= 2 && next[0] - (n[0] + n[1]) <= PPQ
      if (!inChord && !resolves) {
        metrics.unexplainedChromatic++
        warnings.push(`${t.role}: unprepared chromatic pitch ${n[2]} at tick ${n[0]}`)
      }
    }
  }
  metrics.maxPolyphony = maxOverlap(allSpans)
  if (metrics.maxPolyphony > LIMITS.maxTotalPolyphony) errors.push(`total polyphony ${metrics.maxPolyphony} exceeds ${LIMITS.maxTotalPolyphony}`)
  // Borrowed and pivot chords explain their own chromatic tones; only unexplained ones count.
  if (metrics.notes > 0 && metrics.unexplainedChromatic / metrics.notes > 0.2) {
    errors.push(`${metrics.unexplainedChromatic} of ${metrics.notes} notes are unexplained chromatic pitches outside ${plan.mode}: incoherent with the declared mode`)
  }

  // Chord pitches against the mode: borrowed chords are fine, a wholly foreign harmony is not.
  let foreign = 0
  let chordNotes = 0
  for (const c of plan.chords) {
    for (const x of c.pitches) {
      chordNotes++
      if (!isDiatonic(mod(x, 12), tonicPc, plan.mode)) foreign++
    }
  }
  if (chordNotes && foreign / chordNotes > 0.34) errors.push('chords: more than a third of chord tones are outside the mode')

  // Lead: strong-beat consonance, leaps, motif presence.
  const lead = plan.tracks.find((t) => t.role === 'lead')
  if (lead && lead.notes.length) {
    const notes = lead.notes
    for (let i = 0; i < notes.length; i++) {
      const n = notes[i]
      const off = n[0] % (2 * PPQ)
      if (off > STRONG_TOLERANCE && off < 2 * PPQ - STRONG_TOLERANCE) continue
      metrics.leadStrong++
      const pcs = chordPcsAt(plan, n[0])
      if (pcs.includes(mod(n[2], 12))) continue
      const next = notes[i + 1]
      const resolves = next && Math.abs(next[2] - n[2]) <= 2 && pcs.includes(mod(next[2], 12))
      if (!resolves) metrics.leadStrongUnjustified++
    }
    if (metrics.leadStrong >= 3 && metrics.leadStrongUnjustified / metrics.leadStrong > 0.4) {
      errors.push(`lead: ${metrics.leadStrongUnjustified} of ${metrics.leadStrong} strong-beat notes are unresolved dissonances`)
    } else if (metrics.leadStrongUnjustified > 0) {
      warnings.push(`lead: ${metrics.leadStrongUnjustified} unresolved strong-beat dissonance(s)`)
    }
    for (let i = 1; i < notes.length; i++) {
      const leap = Math.abs(notes[i][2] - notes[i - 1][2])
      if (leap > 19) errors.push(`lead: leap of ${leap} semitones at tick ${notes[i][0]}`)
      else if (leap > 12) warnings.push(`lead: leap of ${leap} semitones at tick ${notes[i][0]}`)
    }
    const prev = ctx.previous
    if (prev && prev.lastLeadPitch != null && Math.abs(notes[0][2] - prev.lastLeadPitch) > 12) {
      warnings.push(`lead: enters ${Math.abs(notes[0][2] - prev.lastLeadPitch)} semitones from the previous phrase`)
    }
    if (ctx.motifContours && ctx.motifContours.length) {
      const c = contourOf(notes.map((n) => n[2]))
      metrics.motifMatch = ctx.motifContours.some((m) => containsContour(c, m.slice(0, 3)))
      if (!metrics.motifMatch && !['contrast', 'transition', 'connective', 'cadence'].includes(plan.formRole)) {
        warnings.push('lead: no recognizable motif contour; the phrase may abandon the theme')
      }
    }
  }
  if (ctx.previous && ctx.previous.bpm && Math.abs(plan.bpm - ctx.previous.bpm) > 20 && plan.formRole !== 'transition') {
    warnings.push(`tempo jumps by ${Math.abs(plan.bpm - ctx.previous.bpm)} BPM outside a transition`)
  }

  // Bass against harmony at chord changes.
  const bass = plan.tracks.find((t) => t.role === 'bass')
  if (bass) {
    for (const c of plan.chords) {
      const t = c.bar * TICKS_PER_BAR + (c.beat || 0) * PPQ
      const n = bass.notes.find((x) => x[0] === t)
      if (n && !c.pitches.map((x) => mod(x, 12)).includes(mod(n[2], 12))) warnings.push(`bass: ${n[2]} is not in ${c.symbol} at its onset`)
    }
  }
  return { errors, warnings, metrics }
}

function maxOverlap(spans) {
  const pts = []
  for (const [a, b] of spans) {
    pts.push([a, 1])
    pts.push([b, -1])
  }
  pts.sort((x, y) => x[0] - y[0] || x[1] - y[1])
  let cur = 0
  let max = 0
  for (const [, d] of pts) {
    cur += d
    if (cur > max) max = cur
  }
  return max
}

// Full pipeline for untrusted or generated input.
// ctx: { revision, startBar, previous, motifContours }
export function validatePhrase(input, ctx = {}) {
  let obj = input
  if (typeof input === 'string') {
    if (input.length > LIMITS.maxJsonBytes) return reject([`input larger than ${LIMITS.maxJsonBytes} bytes`])
    try {
      obj = JSON.parse(input)
    } catch {
      return reject(['input is not valid JSON'])
    }
  }
  const structural = checkStructure(obj)
  if (structural.length) return reject(structural)
  if (ctx.revision != null && obj.stateRevision !== ctx.revision) return reject([`stale: stateRevision ${obj.stateRevision}, expected ${ctx.revision}`])
  if (ctx.startBar != null && obj.startBar !== ctx.startBar) return reject([`wrong boundary: startBar ${obj.startBar}, expected ${ctx.startBar}`])
  const { plan, repairs } = repairPlan(obj)
  const { errors, warnings, metrics } = analyzeMusic(plan, ctx)
  return { ok: errors.length === 0, plan: errors.length ? null : plan, errors, warnings, repairs, metrics }
}

function reject(errors) {
  return { ok: false, plan: null, errors, warnings: [], repairs: [], metrics: null }
}
