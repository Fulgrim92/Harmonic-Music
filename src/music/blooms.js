import { PPQ, TICKS_PER_BAR } from './transport.js'
import { fit, inRange, velClamp } from './orchestrator.js'

// Blooms (docs/design-cards/blooms.md): a peak the player sets off with two
// kinds of layer doubled becomes something new, different in every band. Three
// pairs in three bands make nine to find. Pure: no DOM, no clock, no random draws.

export const BLOOM_KINDS = { engine: ['foundation', 'ornament'], choir: ['foundation', 'texture'], bells: ['texture', 'ornament'] }
export const BLOOM_PAIRS = Object.keys(BLOOM_KINDS)

export const BLOOMS = {
  'orchestra-engine': { name: 'Toccata', line: 'Toccata: the low strings run beneath the theme.' },
  'orchestra-choir': { name: 'Chorale', line: 'Chorale: the horns sing the theme in harmony.' },
  'orchestra-bells': { name: 'Carillon', line: 'Carillon: bells fall through every chord.' },
  'combo-engine': { name: 'Boogie', line: 'Boogie: the low piano starts to roll.' },
  'combo-choir': { name: 'Big Band', line: 'Big Band: the horns take the theme together.' },
  'combo-bells': { name: 'Rain', line: 'Rain: the vibraphone falls in fast drops.' },
  'machine-engine': { name: 'Overdrive', line: 'Overdrive: the bass line starts to race.' },
  'machine-choir': { name: 'Anthem', line: 'Anthem: a wall of voices carries the theme.' },
  'machine-bells': { name: 'Aurora', line: 'Aurora: sparks run down the sky.' },
}
export const BLOOM_IDS = Object.keys(BLOOMS)
const PAIR_CLUES = {
  engine: 'Ground twice and star twice',
  choir: 'Ground twice and crystal twice',
  bells: 'Crystal twice and star twice',
}
const BAND_WORDS = { orchestra: 'the orchestra', combo: 'the combo', machine: 'the machine' }
export function bloomClue(id) {
  const [band, pair] = id.split('-')
  return `${PAIR_CLUES[pair]}, with ${BAND_WORDS[band]}.`
}

// The bloom these layers would set off, or null.
export function bloomFor(levels, band) {
  const pair = BLOOM_PAIRS.find((p) => BLOOM_KINDS[p].every((k) => levels[k] >= 2))
  return pair ? `${band}-${pair}` : null
}

// Found blooms as stored: a list of ids. Anything malformed reads as none.
export function parseBlooms(text) {
  if (typeof text !== 'string' || text.length > 2000) return []
  let o
  try { o = JSON.parse(text) } catch { return [] }
  return Array.isArray(o) ? BLOOM_IDS.filter((id) => o.includes(id)) : []
}

// Who plays it, and how it moves: steps through the chord's tones, `every` ticks apart.
const WHO = {
  'orchestra-engine': { patch: 'cellos', above: 'violas', articulation: 'staccato', every: PPQ / 2, steps: [0, 3, 1, 3, 2, 3, 1, 3], base: 38, vel: 112 },
  'combo-engine': { patch: 'epiano', articulation: 'staccato', every: PPQ / 2, steps: [0, 1, 2, 3, 4, 3, 2, 1], base: 38, vel: 66 },
  'machine-engine': { patch: 'saw_lead', articulation: 'staccato', every: PPQ / 4, steps: [0, 0, 3, 0, 0, 3, 0, 4], base: 38, vel: 56 },
  'orchestra-choir': { patch: 'horn', vel: 118 },
  'combo-choir': { patch: 'flugelhorn', vel: 104 },
  'machine-choir': { patch: 'choir_aah', vel: 82 },
  'orchestra-bells': { patch: 'celesta', articulation: 'staccato', every: PPQ / 2, steps: [7, 6, 5, 4, 3, 2, 1, 0], base: 72, vel: 108 },
  'combo-bells': { patch: 'vibes', articulation: 'staccato', every: PPQ / 4, steps: [7, 5, 6, 4, 5, 3, 4, 2, 3, 1, 2, 0], base: 65, vel: 66 },
  'machine-bells': { patch: 'synth_pluck', articulation: 'staccato', every: PPQ / 4, steps: [9, 8, 7, 6, 5, 4, 3, 2, 1, 0, 1, 2], base: 65, vel: 92 },
}

// Adds the bloom's voice to a finished plan. src: the lines of the phrase before
// the band was chosen ({ bass, pad, lead }, src/music/build.js).
export function applyBloom(plan, id, src) {
  const w = WHO[id]
  const starts = plan.chords.map((c) => c.bar * TICKS_PER_BAR + (c.beat || 0) * PPQ)
  const end = plan.bars * TICKS_PER_BAR
  const spans = starts.map((from, i) => ({ from, to: starts[i + 1] ?? end, pcs: [...new Set(plan.chords[i].pitches.map((p) => p % 12))] }))
  const notes = []
  // The band makes room for the voice that is new.
  for (const t of plan.tracks) if (t.role === 'pad' || t.role === 'inner' || t.role === 'arp') for (const n of t.notes) n[3] = velClamp(n[3] - 8)
  if (id.endsWith('choir')) {
    // The melody in close harmony: under each note, the two nearest chord tones.
    for (const [t, dur, p, vel] of src.lead) {
      const span = spans.find((s) => t >= s.from - 30 && t < s.to - 30) || spans.at(-1)
      let q = p
      for (let k = 0; k < 2; k++) {
        q -= 3
        while (!span.pcs.includes(((q % 12) + 12) % 12)) q--
        if (inRange(w.patch, q)) notes.push([t, dur, q, velClamp(w.vel + vel - 70 - 4 * k)])
      }
    }
    if (notes.length) plan.tracks.push({ role: 'inner', patch: w.patch, articulation: 'legato', notes })
    return plan
  }
  for (const s of spans) {
    // The chord's tones upward from the base; the root first for the running bass.
    const root = src.bass.find((n) => n[0] >= s.from - 30 && n[0] < s.to)
    const rootPc = root ? root[2] % 12 : s.pcs[0]
    const ladder = []
    for (let p = w.base; ladder.length < 10; p++) if (s.pcs.includes(p % 12) || (id.endsWith('engine') && p % 12 === rootPc)) if (ladder.length || !id.endsWith('engine') || p % 12 === rootPc) ladder.push(p)
    for (let t = s.from, k = 0; t < s.to; t += w.every, k++) {
      const accent = k % (PPQ / w.every) === 0 ? 0 : -10
      notes.push([t, Math.min(w.every, s.to - t), fit(w.patch, ladder[w.steps[k % w.steps.length]]), velClamp(w.vel + accent)])
    }
  }
  plan.tracks.push({ role: id.endsWith('engine') ? 'inner' : 'arp', patch: w.patch, articulation: w.articulation, notes })
  if (w.above) plan.tracks.push({ role: 'inner', patch: w.above, articulation: w.articulation, notes: notes.map((n) => [n[0], n[1], fit(w.above, n[2] + 12), n[3]]) })
  return plan
}
