import { MODES, mod, isDiatonic } from './theory.js'
import { TICKS_PER_BAR, PPQ } from './transport.js'
import { bestShift, fit, inRange } from './orchestrator.js'

// Echoes (docs/design-cards/leaning.md): the part of a melody the player rode
// returns a turn later as a faint second line, played far off to one side by the
// band of the day, under the harmony of the day. Pure: no DOM, no clock, no
// random draws.

const RIDE_TICKS = TICKS_PER_BAR / 2
export const RIDE_ALL = 255 // the eight half bars of a phrase, a bit each
const ECHO_KEEP = 4 // lines remembered from a turn
const ECHO_MIN = 3
const ECHO_APART = 230 // ticks: quicker notes are passed over
// How far away, as a velocity (seated notes read it as distance), per player:
// measured to lie about 13 dB under the rest of the band.
const ECHO_WHO = { orchestra: ['horn', 86], brass: ['flugelhorn', 62], combo: ['flugelhorn', 62], machine: ['choir_ooh', 46] }

// The ridden half bars of a melody ({ index, tonicMidi, mode, notes }), or null
// when too little is left to be recognised.
export function ridden(melody, bits) {
  const notes = melody.notes.filter((n) => (bits >> Math.min(7, Math.floor((n[0] + 30) / RIDE_TICKS))) & 1)
  return notes.length >= ECHO_MIN ? { ...melody, notes } : null
}

// The longest rides of a turn first, the earlier first on a tie.
export function bestRidden(rides) {
  return rides.slice().sort((a, b) => b.notes.length - a.notes.length || a.index - b.index).slice(0, ECHO_KEEP)
}

// The same step of the scale in another key. The distance to the scale's step
// below is kept for a note outside the old key.
function carry(pitch, from, to) {
  const x = pitch - from.tonicMidi
  const pc = mod(x, 12)
  const old = MODES[from.mode]
  let i = 6
  while (i > 0 && old[i] > pc) i--
  return to.tonicMidi + 12 * Math.floor(x / 12) + MODES[to.mode][i] + (pc - old[i])
}

const overlaps = (n, t, end) => n[0] < end - 20 && n[0] + n[1] > t + 20
const grates = (p, q) => { const d = mod(p - q, 12); return d === 1 || d === 11 }

// Adds the line to a finished plan; lead: the melody it returns under. False if
// it does not fit there.
export function addEcho(plan, line, lead, band) {
  const [patch, vel] = ECHO_WHO[band]
  const end = plan.bars * TICKS_PER_BAR
  // It speaks where the melody rests: of four entries, the one that
  // meets fewest of its onsets, counting what would run over the end.
  let shift = 0
  let fewest = Infinity
  for (const s of [0, PPQ, RIDE_TICKS, TICKS_PER_BAR]) {
    const met = line.notes.filter((n) => n[0] + s >= end || lead.some((l) => Math.abs(l[0] - n[0] - s) < 100)).length
    if (met < fewest) { fewest = met; shift = s }
  }
  const spans = plan.chords.map((c, i) => ({ from: c.bar * TICKS_PER_BAR + (c.beat || 0) * PPQ, pcs: c.pitches.map((p) => mod(p, 12)), i }))
  const moved = line.notes.map((n) => [Math.round((n[0] + shift) / 120) * 120, n[1], carry(n[2], line, plan)]).filter((n) => n[0] < end).sort((a, b) => a[0] - b[0])
  // An octave below the melody where the instrument allows.
  const place = bestShift(patch, moved.map((n) => [0, 0, n[2] - 12])) - 12
  const notes = []
  let last = -Infinity
  moved.forEach(([t, dur, pitch], i) => {
    if (t - last < ECHO_APART) return
    const k = spans.findLastIndex((s) => s.from <= t)
    // Held into the next note, but never over a change of chord.
    const until = Math.min(t + Math.max(dur, 300), i + 1 < moved.length ? Math.max(moved[i + 1][0], t + ECHO_APART) : end, k + 1 < spans.length ? spans[k + 1].from : end, end)
    if (until - t < 120) return
    const under = lead.filter((n) => overlaps(n, t, until))
    const free = (p) => inRange(patch, p) && !under.some((n) => grates(p, n[2]))
    const want = fit(patch, pitch + place)
    const pcs = spans[k].pcs
    const weighty = t % RIDE_TICKS === 0 || until - t >= PPQ
    let p = -1
    if (free(want) && (pcs.includes(mod(want, 12)) || (!weighty && isDiatonic(mod(want, 12), mod(plan.tonicMidi, 12), plan.mode)))) p = want
    for (let d = 1; d <= 4 && p < 0; d++) for (const q of [want - d, want + d]) if (p < 0 && pcs.includes(mod(q, 12)) && free(q)) p = q
    if (p < 0) return
    notes.push([t, until - t, p, vel])
    last = t
  })
  if (notes.length < ECHO_MIN) return false
  plan.tracks.push({ role: 'inner', patch, articulation: 'legato', seat: line.index % 2 ? 1 : 3, notes })
  return true
}
