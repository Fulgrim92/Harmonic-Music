import { mod, degreePc, diatonicQuality } from './theory.js'
import { adaptQuality, repairLead } from './transform.js'
import { TICKS_PER_BAR } from './transport.js'
import { rngNext } from './rng.js'

// Film-music emotion system (docs/design-cards/film-emotion.md). Each phrase
// carries an emotion; changes between emotions are bridged by film-scoring
// transition techniques. Pure and deterministic.

export const EMOTIONS = {
  serene: { mode: 'home', tempo: -4, tension: -0.12, energy: 0 },
  melancholy: { mode: 'minor', tempo: -8, tension: -0.15, energy: 0.2, colour: 'solo' },
  mystery: { mode: 'minor', tempo: -2, tension: 0.05, energy: 0.4, register: -7 },
  wonder: { mode: 'major', tempo: 0, tension: 0, energy: 0.5, colourChords: true },
  tension: { mode: 'minor', tempo: 4, tension: 0.2, energy: 0.8 },
  triumph: { mode: 'major', tempo: 6, tension: 0.2, energy: 1, colour: 'low' },
}
export const TECHNIQUES = ['riser', 'hit', 'drop', 'lift', 'pedal', 'amen']

// Each realm tells a story across its form; variations and returns follow it too.
export const ARCS = {
  lumen: { Aq: 'serene', Aa: 'serene', B: 'wonder', R: 'serene', Dev: 'wonder', C: 'serene' },
  river: { Aq: 'mystery', Aa: 'wonder', B: 'mystery', R: 'wonder', Dev: 'tension', C: 'serene' },
  vault: { Aq: 'tension', Aa: 'tension', B: 'melancholy', R: 'triumph', Dev: 'tension', C: 'serene' },
  knot: { Aq: 'serene', Aa: 'wonder', B: 'mystery', R: 'wonder', Dev: 'wonder', C: 'serene' },
  abyss: { Aq: 'mystery', Aa: 'tension', B: 'wonder', R: 'triumph', Dev: 'tension', C: 'serene' },
  weave: { Aq: 'wonder', Aa: 'serene', B: 'tension', R: 'triumph', Dev: 'tension', C: 'serene' },
  home: { Aq: 'wonder', Aa: 'serene', B: 'wonder', R: 'triumph', Dev: 'wonder', C: 'serene' },
}

// Later cycles tell a calmer second chapter: the big arrival belongs to the first.
export const LATER_ARCS = {
  lumen: { Aq: 'wonder', Aa: 'serene', B: 'melancholy', R: 'serene', Dev: 'wonder', C: 'serene' },
  river: { Aq: 'wonder', Aa: 'mystery', B: 'serene', R: 'wonder', Dev: 'tension', C: 'serene' },
  vault: { Aq: 'mystery', Aa: 'melancholy', B: 'wonder', R: 'serene', Dev: 'tension', C: 'serene' },
  knot: { Aq: 'mystery', Aa: 'serene', B: 'wonder', R: 'serene', Dev: 'wonder', C: 'serene' },
  abyss: { Aq: 'tension', Aa: 'melancholy', B: 'wonder', R: 'wonder', Dev: 'tension', C: 'serene' },
  weave: { Aq: 'serene', Aa: 'wonder', B: 'mystery', R: 'wonder', Dev: 'tension', C: 'serene' },
  home: { Aq: 'serene', Aa: 'wonder', B: 'melancholy', R: 'serene', Dev: 'wonder', C: 'serene' },
}

// The player's success bends the story (docs/design-cards/flow-and-tunnel.md).
// mood in [-1, 1] comes from how well the melody is being caught: sustained
// success builds up rung by rung (wonder, tension, triumph), repeated failure
// sinks toward melancholy. One rung per phrase at most, so it is always a
// build or a decline, never a jump. Neutral mood leaves the arc untouched.
export const MOOD_LADDER = ['melancholy', 'mystery', 'serene', 'wonder', 'tension', 'triumph']

export function moodFloorCeil(mood) {
  // [lowest, highest] rung the mood allows; [-1, -1] means no bend.
  if (mood <= -0.5) return [0, 0]
  if (mood <= -0.15) return [0, 1]
  if (mood < 0.2) return [-1, -1]
  if (mood < 0.45) return [3, 5]
  if (mood < 0.7) return [4, 5]
  return [5, 5]
}

export function moodEmotion(arcEmotion, current, mood) {
  const [lo, hi] = moodFloorCeil(mood)
  if (lo < 0) return arcEmotion
  let want = MOOD_LADDER.indexOf(arcEmotion)
  if (want < lo) want = lo
  if (want > hi) want = hi
  const cur = current ? MOOD_LADDER.indexOf(current) : 2
  // Step at most one rung from where the music is now.
  const step = Math.max(cur - 1, Math.min(cur + 1, want))
  return MOOD_LADDER[step]
}

// The player's choices bend the story. later: a varied return (slot ending in ~).
export function targetEmotion(familyId, slotBase, levels, intent, current, later = false) {
  if (slotBase === 'T') return current || 'serene'
  let t = ((later ? LATER_ARCS : ARCS)[familyId] || ARCS.lumen)[slotBase] || 'serene'
  const pushes = (k) => intent === k || (levels && levels[k] > 1)
  if (pushes('foundation') && ['serene', 'mystery', 'wonder'].includes(t)) t = slotBase === 'R' ? 'triumph' : 'tension'
  else if (pushes('texture') && t === 'serene') t = 'wonder'
  else if (pushes('texture') && t === 'tension') t = 'melancholy'
  else if (pushes('ornament') && ['serene', 'mystery'].includes(t)) t = 'wonder'
  return t
}

// Which technique bridges prev -> cur, knowing the emotion expected next.
export function techniqueFor(prev, cur, next, rng) {
  const e = (x) => (x ? EMOTIONS[x].energy : 0)
  if (cur !== 'triumph' && next === 'triumph') return 'riser'
  if (prev === cur || !prev) return null
  if (cur === 'triumph') return 'hit'
  if (cur === 'serene' && (prev === 'tension' || prev === 'triumph')) return 'amen'
  if (e(prev) - e(cur) > 0.5) return 'drop'
  if (cur === 'tension') return 'pedal'
  if (cur === 'wonder' && rngNext(rng) < 0.5) return 'lift'
  if (e(cur) - e(prev) > 0.5) return 'pedal'
  return null
}

function homeOrMode(emotion, homeMode) {
  const m = EMOTIONS[emotion].mode
  // Lydian is brighter than major already.
  return m === 'home' || (m === 'major' && homeMode === 'lydian') ? homeMode : m
}

// Leitmotif transformation and skeleton-level techniques. The theme keeps its
// scale degrees (contour and rhythm), only the mode and colour change.
export function applyEmotionToSkeleton(sk, emotion, technique, homeMode, rng) {
  const E = EMOTIONS[emotion]
  const mode = homeOrMode(emotion, homeMode)
  if (mode !== sk.mode) {
    sk.mode = mode
    for (const c of sk.chords) {
      if (c.res || (c.alt || 0) !== 0) continue
      c.q = adaptQuality(c.q, mode, c.deg)
    }
    for (const n of sk.lead) n[4] = 0
  }
  if (E.colourChords) {
    for (const c of sk.chords) {
      if (c.res || c.alt) continue
      const tri = diatonicQuality(sk.mode, c.deg, false)
      if (tri === 'maj' && (c.q === 'maj' || c.q === 'add9')) c.q = c.deg === 3 ? 'maj9' : 'add9'
      if (tri === 'min' && (c.q === 'min' || c.q === 'min7')) c.q = 'min9'
    }
  }
  sk.bpm = Math.max(56, Math.min(132, sk.bpm + E.tempo))
  if (E.register) {
    const mean = sk.lead.reduce((a, n) => a + n[2], 0) / Math.max(1, sk.lead.length)
    if (mean > 6) for (const n of sk.lead) n[2] += E.register
  }
  if (technique === 'lift') {
    // Chromatic-mediant lift: the whole phrase a major third up or down.
    sk.tonicMidi += rngNext(rng) < 0.5 ? 4 : -4
  }
  if (technique === 'amen') {
    // Plagal close: IV (or iv in minor) to I across the last bar.
    const last = (sk.bars - 1)
    sk.chords = sk.chords.filter((c) => c.bar < last)
    const iv = mode === 'major' ? 'maj' : 'm6'
    sk.chords.push({ bar: last, beat: 0, deg: 3, alt: 0, q: iv, inv: 0 }, { bar: last, beat: 2, deg: 0, alt: 0, q: diatonicQuality(mode, 0, false) === 'maj' ? 'add9' : 'madd9', inv: 0 })
  }
  repairLead(sk)
  return sk
}

// Tension curve shaped by emotion and technique.
export function shapeTension(tension, emotion, technique) {
  const E = EMOTIONS[emotion]
  let t = tension.map((x) => Math.max(0, Math.min(1, x + E.tension)))
  if (technique === 'riser') t = t.map((x, i) => Math.max(x, [0.45, 0.6, 0.78, 0.95][i] ?? x))
  if (technique === 'hit') t = t.map((x) => Math.max(x, 0.65))
  if (technique === 'drop') t = t.map((x, i) => (i === 0 ? 0.08 : Math.min(x, 0.3)))
  return t
}

// Plan-level technique: the dominant pedal under tension.
export function applyPedal(plan) {
  const bass = plan.tracks.find((t) => t.role === 'bass')
  if (!bass) return false
  const dom = degreePc(mod(plan.tonicMidi, 12), plan.mode, 4)
  let p = 36 + mod(dom - 36, 12)
  if (p > 47) p -= 12
  const notes = []
  for (let bar = 0; bar < plan.bars; bar++) notes.push([bar * TICKS_PER_BAR, TICKS_PER_BAR - 20, p, bar === 0 ? 70 : 62])
  bass.notes = notes
  return true
}
