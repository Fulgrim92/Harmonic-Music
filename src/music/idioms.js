import { mod, nearestPcPitch, pcAtOrAbove, degreePc, isDiatonic, voiceChord, parallelPerfects } from './theory.js'
import { TICKS_PER_BAR, PPQ } from './transport.js'

// Composer idioms: documented compositional techniques, reverse-engineered into
// rules that act on a realized (functional) phrase plan. Techniques, not tunes:
// nothing here reproduces an existing melody or score. Each idiom has a test of
// its defining property in tests/idioms.test.mjs.
//
// ctx: { spans: [{ start, stop, pcs, bassPc }], tonicMidi, mode, end }
// Each idiom returns true if it changed the plan.

export const IDIOMS = {
  tintinnabuli: { category: 'counter', after: 'Arvo Pärt' },
  canon: { category: 'counter', after: 'J. S. Bach' },
  chorale: { category: 'voicing', after: 'J. S. Bach' },
  suspension: { category: 'voicing', after: 'Bach, Corelli' },
  planing: { category: 'voicing', after: 'Claude Debussy' },
  alberti: { category: 'accomp', after: 'Mozart, Haydn' },
  nocturne: { category: 'accomp', after: 'Frédéric Chopin' },
  additive: { category: 'accomp', after: 'Philip Glass, Steve Reich' },
  ground: { category: 'bass', after: 'Purcell, Pachelbel' },
  // The discovery recipes' own (src/music/recipes.js); no realm chooses them by itself.
  echoes: { category: 'accomp', after: 'the tape echo of dub and minimal music' },
  offbeat: { category: 'bass', after: 'the anticipated bass of Cuban son' },
  // Skeleton-level (see transform.js): change harmony or melody before realization.
  circleOfFifths: { category: 'harmony', after: 'Vivaldi, Bach (Fortspinnung)' },
  liquidation: { category: 'melody', after: 'Beethoven (after Schoenberg)' },
}
export const PLAN_IDIOMS = ['tintinnabuli', 'canon', 'chorale', 'suspension', 'planing', 'alberti', 'nocturne', 'additive', 'ground']
// Written after the pulse has shaped the phrase, which would thin or replace them.
export const LATE_IDIOMS = ['echoes', 'offbeat']
export const SKELETON_IDIOMS = ['circleOfFifths', 'liquidation']

function track(plan, role) {
  return plan.tracks.find((t) => t.role === role) || null
}

function setTrack(plan, role, patch, notes) {
  const i = plan.tracks.findIndex((t) => t.role === role)
  const t = { role, patch, notes }
  if (i >= 0) plan.tracks[i] = { ...plan.tracks[i], notes }
  else plan.tracks.push(t)
}

function spanAt(spans, tick) {
  let s = spans[0]
  for (const x of spans) if (x.start <= tick) s = x
  return s
}

function avgVel(t, fallback) {
  if (!t || !t.notes.length) return fallback
  return Math.round(t.notes.reduce((a, n) => a + n[3], 0) / t.notes.length)
}

function idVel(v) {
  return Math.max(1, Math.min(127, Math.round(v)))
}

function stepBelow(p, tonicPc, mode) {
  for (let d = 1; d <= 2; d++) if (isDiatonic(mod(p - d, 12), tonicPc, mode)) return p - d
  return p - 2
}

function diatonicStepsBelow(p, steps, tonicPc, mode) {
  let q = p
  for (let i = 0; i < steps; i++) q = stepBelow(q, tonicPc, mode)
  return q
}

// Pärt: the T-voice sounds the tonic triad, alternately just below and just above each melody note.
export function tintinnabuli(plan, ctx) {
  const lead = track(plan, 'lead')
  if (!lead || lead.notes.length < 2) return false
  const tonicPc = mod(ctx.tonicMidi, 12)
  const triad = [0, 2, 4].map((d) => degreePc(tonicPc, ctx.mode, d))
  const notes = lead.notes.map((n, i) => {
    const m = n[2]
    let below = m - 1
    while (!triad.includes(mod(below, 12))) below--
    let above = m + 1
    while (!triad.includes(mod(above, 12))) above++
    let p = i % 2 === 0 ? below : above
    if (p < 48) p = above
    if (p > 84) p = below
    return [n[0], n[1], p, idVel(n[3] - 14)]
  })
  setTrack(plan, 'counter', 'harp', notes)
  return true
}

// Bach: strict imitation, one bar (or half a bar) later, at the octave or the
// diatonic fifth below: whichever needs the fewest strong-beat corrections.
export function canon(plan, ctx) {
  const lead = track(plan, 'lead')
  if (!lead || lead.notes.length < 3) return false
  const tonicPc = mod(ctx.tonicMidi, 12)
  const build = (transpose, delay) => {
    const notes = []
    let repairs = 0
    for (const n of lead.notes) {
      const start = n[0] + delay
      if (start >= ctx.end) break
      let p = transpose(n[2])
      const off = start % (TICKS_PER_BAR / 2)
      if (off < 24 || off > TICKS_PER_BAR / 2 - 24) {
        const pcs = spanAt(ctx.spans, start).pcs
        if (!pcs.includes(mod(p, 12))) { p = nearestPcPitch(p, pcs); repairs++ }
      }
      notes.push([start, Math.min(n[1], ctx.end - start), p, idVel(n[3] - 10)])
    }
    return { notes, repairs }
  }
  const octave = (p) => p - 12
  const fifth = (p) => (isDiatonic(mod(p, 12), tonicPc, ctx.mode) ? diatonicStepsBelow(p, 4, tonicPc, ctx.mode) : p - 7)
  // Candidates in order of preference; a later one wins only with fewer corrections.
  let best = null
  for (const [tr, delay] of [[octave, TICKS_PER_BAR], [fifth, TICKS_PER_BAR], [octave, TICKS_PER_BAR / 2], [fifth, TICKS_PER_BAR / 2]]) {
    const c = build(tr, delay)
    if (c.notes.length >= 3 && (!best || c.repairs < best.repairs)) best = c
  }
  if (!best) return false
  for (const n of best.notes) if (n[2] < 45) n[2] += 12
  setTrack(plan, 'counter', 'harp', best.notes)
  return true
}

// Bach chorale: four voices over the bass with no parallel fifths or octaves.
export function chorale(plan, ctx) {
  const pad = track(plan, 'pad')
  const bass = track(plan, 'bass')
  const vel = avgVel(pad, 44)
  const bassAt = (tick) => {
    if (!bass) return null
    let p = null
    for (const n of bass.notes) if (n[0] <= tick + 30) p = n[2]
    return p
  }
  const notes = []
  let prev = null
  let prevBass = null
  for (const s of ctx.spans) {
    const b = bassAt(s.start)
    const penalty = (v) => {
      if (!prev) return 0
      const a = prevBass != null && b != null ? [prevBass, ...prev] : prev
      const c = prevBass != null && b != null ? [b, ...v] : v
      return 60 * parallelPerfects(a, c)
    }
    const v = voiceChord(s.pcs, prev, { lo: 52, hi: 77, maxVoices: 4, penalty })
    for (const p of v) notes.push([s.start, s.stop - s.start, p, vel])
    prev = v
    prevBass = b
  }
  setTrack(plan, 'pad', pad ? pad.patch : 'warm_pad', notes)
  return true
}

// Suspensions: a tone of the old chord is held over the change and resolves down by step.
export function suspension(plan, ctx) {
  const pad = track(plan, 'pad')
  if (!pad || ctx.spans.length < 2) return false
  const byStart = new Map()
  for (const n of pad.notes) {
    if (!byStart.has(n[0])) byStart.set(n[0], [])
    byStart.get(n[0]).push(n)
  }
  let made = 0
  for (let i = 1; i < ctx.spans.length && made < 2; i++) {
    const A = ctx.spans[i - 1]
    const B = ctx.spans[i]
    if (B.start % TICKS_PER_BAR !== 0) continue
    const aNotes = byStart.get(A.start) || []
    const bNotes = byStart.get(B.start) || []
    const hold = Math.min(PPQ, Math.floor((B.stop - B.start) / 2))
    const cand = aNotes
      .filter((n) => !B.pcs.includes(mod(n[2], 12)))
      .map((n) => {
        const r = [n[2] - 1, n[2] - 2].find((x) => B.pcs.includes(mod(x, 12)))
        return r == null ? null : { n, r }
      })
      .filter(Boolean)
      .sort((x, y) => y.n[2] - x.n[2])[0]
    if (!cand) continue
    cand.n[1] = B.start + hold - cand.n[0] // ends exactly when the resolution sounds
    const res = bNotes.find((n) => n[2] === cand.r)
    if (res) {
      res[0] += hold
      res[1] -= hold
    } else pad.notes.push([B.start + hold, B.stop - B.start - hold, cand.r, cand.n[3]])
    made++
  }
  if (made) pad.notes.sort((a, b) => a[0] - b[0] || a[2] - b[2])
  return made > 0
}

// Debussy: diatonic quartal chords gliding in parallel beneath the melody.
export function planing(plan, ctx) {
  const lead = track(plan, 'lead')
  const pad = track(plan, 'pad')
  if (!lead || lead.notes.length < 2) return false
  const tonicPc = mod(ctx.tonicMidi, 12)
  const vel = avgVel(pad, 42)
  const notes = []
  for (const n of lead.notes) {
    if (n[1] < 300 || !isDiatonic(mod(n[2], 12), tonicPc, ctx.mode)) continue // no planing under chromatic notes
    const m = n[2]
    const chord = [3, 6, 9].map((steps) => diatonicStepsBelow(m, steps, tonicPc, ctx.mode)).filter((p) => p >= 45)
    for (const p of chord) notes.push([n[0], n[1], p, vel])
  }
  if (notes.length < 4) return false
  setTrack(plan, 'pad', pad ? pad.patch : 'warm_pad', notes)
  return true
}

// Mozart/Haydn: Alberti bass, low–high–middle–high in eighths.
export function alberti(plan, ctx) {
  const notes = []
  for (const s of ctx.spans) {
    const low = pcAtOrAbove(s.pcs[0], 55)
    const mid = pcAtOrAbove(s.pcs[2 % s.pcs.length], low + 1)
    const high = pcAtOrAbove(s.pcs[1 % s.pcs.length], mid + 1)
    const pattern = [low, high, mid, high]
    for (let t = s.start, k = 0; t < s.stop; t += PPQ / 2, k++) {
      notes.push([t, 220, pattern[k % 4], k % 4 === 0 ? 52 : 42])
    }
  }
  setTrack(plan, 'arp', 'harp', notes)
  return true
}

// Chopin: a wide left-hand arpeggio rising more than an octave from the root.
export function nocturne(plan, ctx) {
  const notes = []
  for (const s of ctx.spans) {
    const root = pcAtOrAbove(s.pcs[0], 45)
    const fifth = pcAtOrAbove(s.pcs[2 % s.pcs.length], root + 1)
    const tenth = pcAtOrAbove(s.pcs[1 % s.pcs.length], root + 12)
    const top = pcAtOrAbove(s.pcs[2 % s.pcs.length], tenth + 1)
    const shape = [root, fifth, root + 12, tenth, top, tenth, root + 12, fifth]
    for (let t = s.start, k = 0; t < s.stop; t += PPQ / 2, k++) {
      notes.push([t, k === 0 ? 900 : 300, shape[k % 8], k === 0 ? 56 : 40 + (k % 4 === 0 ? 6 : 0)])
    }
  }
  setTrack(plan, 'arp', 'harp', notes)
  return true
}

// Glass/Reich: an arpeggio cell that grows by one note each bar (additive process).
export function additive(plan, ctx) {
  const notes = []
  for (let bar = 0; bar * TICKS_PER_BAR < ctx.end; bar++) {
    const len = 3 + bar
    for (let k = 0; k < 8; k++) {
      const t = bar * TICKS_PER_BAR + k * (PPQ / 2)
      const s = spanAt(ctx.spans, t)
      const pool = []
      for (let p = 62; p <= 86 && pool.length < 8; p++) if (s.pcs.includes(mod(p, 12))) pool.push(p)
      const step = k % len
      notes.push([t, 240, pool[Math.min(step, pool.length - 1)], step === 0 ? 56 : 42])
    }
  }
  setTrack(plan, 'arp', 'harp', notes)
  return true
}

// Purcell/Pachelbel: a ground bass walking down a tetrachord each bar.
export function ground(plan, ctx) {
  const tonicPc = mod(ctx.tonicMidi, 12)
  const notes = []
  for (let bar = 0; bar * TICKS_PER_BAR < ctx.end; bar++) {
    const t0 = bar * TICKS_PER_BAR
    const s0 = spanAt(ctx.spans, t0)
    let p = pcAtOrAbove(s0.bassPc, 38)
    if (p > 50) p -= 12
    for (let beat = 0; beat < 4; beat++) {
      const t = t0 + beat * PPQ
      if (beat > 0) {
        let q = stepBelow(p, tonicPc, ctx.mode)
        if (beat === 2) {
          const pcs = spanAt(ctx.spans, t).pcs
          if (!pcs.includes(mod(q, 12))) {
            let c = q
            while (!pcs.includes(mod(c, 12)) && c > q - 5) c--
            q = pcs.includes(mod(c, 12)) ? c : nearestPcPitch(q, pcs)
          }
        }
        if (q < 31) q += 12
        p = q
      }
      notes.push([t, 440, p, beat === 0 ? 66 : 56])
    }
  }
  setTrack(plan, 'bass', 'felt_bass', notes)
  return true
}

// Echoes: in each bar the harp plucks an arch of four quarter notes, and each
// pluck repeats every dotted eighth, softer each time. A repeat that would
// clash with a new chord stays silent.
export const ECHO_TICKS = 360
export const ECHO_REPEATS = 3
export const ECHO_FEEDBACK = 0.62
export function echoes(plan, ctx) {
  const notes = []
  const taken = new Set()
  const pluck = (t, p, v) => {
    if (taken.has(`${t}/${p}`)) return
    taken.add(`${t}/${p}`)
    notes.push([t, Math.min(ECHO_TICKS, ctx.end - t), p, idVel(v)])
  }
  const source = []
  for (let t = 0; t < ctx.end; t += PPQ) {
    const pcs = spanAt(ctx.spans, t).pcs
    const pool = []
    for (let p = 62; p <= 86; p++) if (pcs.includes(mod(p, 12))) pool.push(p)
    const top = Math.min(pool.length - 1, 4)
    const p = pool[[0, Math.ceil(top / 2), top, Math.ceil(top / 2)][(t % TICKS_PER_BAR) / PPQ]]
    source.push([t, p])
    pluck(t, p, t % TICKS_PER_BAR === 0 ? 68 : 60)
  }
  for (let k = 1; k <= ECHO_REPEATS; k++) {
    for (const [from, p] of source) {
      const t = from + k * ECHO_TICKS
      if (t < ctx.end && spanAt(ctx.spans, t).pcs.includes(mod(p, 12))) pluck(t, p, 62 * ECHO_FEEDBACK ** k)
    }
  }
  setTrack(plan, 'arp', 'harp', notes.sort((a, b) => a[0] - b[0] || a[2] - b[2]))
  return true
}

// Rhythmic displacement: after the first downbeat the bass only speaks between
// the beats, and its last note of a bar is already the root of the next chord,
// held over the bar line. The other voices keep the meter. ctx.held: the bass
// is a pedal point, which keeps its one note and only moves in time.
export function offbeat(plan, ctx) {
  const bass = track(plan, 'bass')
  if (!bass || !bass.notes.length) return false
  const vel = avgVel(bass, 60)
  const low = (pc) => { const p = pcAtOrAbove(pc, 33); return p > 45 ? p - 12 : p }
  // A bass that already leaves out the downbeat (four on the floor) still does.
  const first = bass.notes.some((n) => n[0] < 24) ? 0 : PPQ / 2
  const at = []
  for (let bar = 0; bar * TICKS_PER_BAR < ctx.end; bar++) for (const x of bar === 0 ? [first, 720, 1200, 1680] : [720, 1200, 1680]) at.push(bar * TICKS_PER_BAR + x)
  // The last bar comes to rest instead of leaning into a phrase not yet written.
  at.pop()
  const notes = at.map((t, i) => {
    const ahead = t % TICKS_PER_BAR === 1680
    const s = spanAt(ctx.spans, ahead ? t + PPQ / 2 : t)
    const root = ctx.held ? bass.notes[0][2] : low(s.bassPc)
    // The middle note of a chord that lasts moves to its fifth.
    const fifth = !ctx.held && t % TICKS_PER_BAR === 1200 && s.start <= t - PPQ ? s.pcs[2 % s.pcs.length] : -1
    const p = fifth < 0 ? root : pcAtOrAbove(fifth, root)
    return [t, (i + 1 < at.length ? at[i + 1] : ctx.end) - t - 30, p, idVel(vel + (ahead || i === 0 ? 8 : 0))]
  })
  setTrack(plan, 'bass', bass.patch, notes)
  return true
}

export const PLAN_IDIOM_FNS = { tintinnabuli, canon, chorale, suspension, planing, alberti, nocturne, additive, ground, echoes, offbeat }

export function applyPlanIdiom(plan, name, ctx) {
  const fn = PLAN_IDIOM_FNS[name]
  if (!fn) throw new Error(`Unknown idiom ${name}`)
  return fn(plan, ctx)
}
