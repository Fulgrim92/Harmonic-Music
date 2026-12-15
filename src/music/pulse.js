import { rngNext } from './rng.js'
import { TICKS_PER_BAR, PPQ } from './transport.js'

// Pulse cards (docs/design-cards/pulse.md): the rhythmic feel laid over a
// planned phrase. The melody's pitches, the harmony and the form never change;
// a pulse moves onsets (swing), reshapes the bass and writes a drum part.
// 'straight' does nothing at all. Pure: no DOM, no clock, seeded rng only.

export const PULSES = ['straight', 'drift', 'swing', 'four', 'half']

// Where the off-beat eighth falls inside a beat (240 = straight).
export const SWING_TICK = { swing: 320, half: 280 }

// Each pulse has its own tempo feel (docs/design-cards/gates.md). A change
// glides there, at most TEMPO_STEP per phrase, so the beat never jumps.
export const PULSE_TEMPO = { straight: 1, drift: 0.94, swing: 1.06, four: 1.12, half: 0.94 }
export const TEMPO_STEP = 0.04
export function stepTempo(from, pulse) {
  const to = PULSE_TEMPO[pulse]
  return to > from ? Math.min(to, from * (1 + TEMPO_STEP)) : Math.max(to, from * (1 - TEMPO_STEP))
}

// The swing time warp: the first half of every beat is stretched to `at` ticks,
// the second half squeezed. Never earlier than the straight time.
export function swingTick(t, at) {
  const beat = Math.floor(t / PPQ) * PPQ
  const x = t - beat
  return Math.round(beat + (x < 240 ? (x * at) / 240 : at + ((x - 240) * (PPQ - at)) / 240))
}

// The arrangement a pulse asks for (before the phrase is realized).
export function pulseArrangement(pulse, arr) {
  if (pulse === 'drift') return { ...arr, bass: Math.min(arr.bass, 1), arp: 0 }
  if (pulse === 'half') return { ...arr, bass: Math.min(arr.bass, 1) }
  if (pulse === 'swing' && arr.bass >= 1) return { ...arr, bass: 3 }
  if (pulse === 'four' && arr.bass >= 1) return { ...arr, bass: Math.max(arr.bass, 2) }
  return arr
}

// Reshapes the functional plan (before orchestration).
export function pulseFunctional(plan, pulse) {
  if (pulse === 'drift') {
    // No gaps and no beat: every melody note is held into the next.
    const lead = plan.tracks.find((t) => t.role === 'lead')
    if (lead) for (let i = 0; i + 1 < lead.notes.length; i++) lead.notes[i][1] = Math.max(lead.notes[i][1], lead.notes[i + 1][0] - lead.notes[i][0])
  } else if (pulse === 'four') {
    // The bass line keeps its pitches but speaks on every off-beat eighth,
    // an octave up on the last one of each bar.
    const bass = plan.tracks.find((t) => t.role === 'bass')
    if (!bass || !bass.notes.length) return
    const src = bass.notes.slice().sort((a, b) => a[0] - b[0])
    const notes = []
    const end = plan.bars * TICKS_PER_BAR
    for (let t = 240; t < end; t += PPQ) {
      let n = src[0]
      for (const s of src) if (s[0] <= t) n = s
      const last = t % TICKS_PER_BAR === TICKS_PER_BAR - 240
      notes.push([t, 230, last && n[2] + 12 <= 57 ? n[2] + 12 : n[2], Math.max(1, Math.min(127, n[3] + (last ? 22 : 30)))])
    }
    bass.notes = notes
  }
}

// Finishes an orchestrated plan: swings the pitched tracks and adds the drums.
// ctx: { rng (the pulse's own stream), slotBase, technique, tension[], arrive, thin }
// thin: the foundation was taken away, so the drums only keep time.
// arrive: the pulse is new with this phrase. Its drums keep time only for the
// first bar (the transition bar) and play a fill into the second.
export function pulseFinish(plan, pulse, ctx) {
  const at = SWING_TICK[pulse]
  if (at) {
    for (const t of plan.tracks) {
      if (t.role === 'perc') continue
      for (const n of t.notes) {
        const s = swingTick(n[0], at)
        n[1] = Math.max(30, swingTick(n[0] + n[1], at) - s)
        n[0] = s
      }
    }
  }
  if (pulse === 'straight' || pulse === 'drift' || ctx.technique === 'drop') return plan
  const light = ctx.thin || ctx.slotBase === 'C' || ctx.slotBase === 'T'
  const fill = !light && (ctx.slotBase === 'B' || ctx.slotBase === 'Dev')
  const rng = ctx.rng
  const hits = { kick: [], snare: [], hat: [], hat_open: [], ride: [] }
  const put = (patch, tick, vel) => hits[patch].push([tick, patch === 'kick' ? 100 : 60, DRUM_PITCH[patch], Math.max(1, Math.min(127, Math.round(vel + (rngNext(rng) * 2 - 1) * 3)))])
  for (let bar = 0; bar < plan.bars; bar++) {
    const T = ctx.tension[Math.min(ctx.tension.length - 1, bar)]
    const b0 = bar * TICKS_PER_BAR
    // The slowing last bar of a cadence keeps time only.
    const entering = ctx.arrive && bar === 0
    const calm = light || entering || (plan.ritardando && bar === plan.bars - 1)
    const lastBeatFill = (fill && bar === plan.bars - 1) || (entering && !light)
    for (let beat = 0; beat < 4; beat++) {
      const t = b0 + beat * PPQ
      const filled = lastBeatFill && beat === 3
      if (pulse === 'swing') {
        put('ride', t, 46 + 18 * T + (beat % 2 ? 6 : 0))
        if (beat % 2) {
          put('hat', t, 40 + 10 * T)
          put('ride', t + 320, 34 + 16 * T)
          if (!calm && !filled && beat === 3 && T >= 0.4 && rngNext(rng) < 0.3) put('snare', t + 320, 26)
        }
        if (!calm && beat === 0) put('kick', t, 30 + 14 * T)
        if (filled) for (let k = 0; k < 3; k++) put('snare', t + k * 160, 40 + k * 16)
      } else if (pulse === 'four') {
        if (!calm) put('kick', t, 84 + 20 * T)
        put(calm ? 'hat' : 'hat_open', t + 240, (calm ? 34 : 44) + 16 * T)
        if (!calm && beat % 2 && T >= 0.5 && !filled) put('snare', t, 64 + 16 * T)
        if (!calm && T >= 0.7) { put('hat', t + 120, 26); put('hat', t + 360, 26) }
        if (filled) for (let k = 0; k < 4; k++) put('snare', t + k * 120, 40 + k * 12)
      } else {
        if (!calm && beat === 0) put('kick', t, 80 + 16 * T)
        if (!calm && beat === 1 && bar % 2) put('kick', t + 280, 62)
        if (!calm && beat === 2) put('snare', t, 70 + 16 * T)
        put('hat', t, 40 + 10 * T)
        if (!filled) put(!calm && beat === 3 && rngNext(rng) < 0.25 ? 'hat_open' : 'hat', t + 280, 28 + 8 * T)
        if (filled) for (let k = 0; k < 3; k++) put('snare', t + k * 160, 40 + k * 16)
      }
    }
  }
  for (const patch of Object.keys(hits)) if (hits[patch].length) plan.tracks.push({ role: 'perc', patch, articulation: 'marcato', notes: hits[patch] })
  return plan
}

// The kick's pitch is where its falling tone settles (G1, 49 Hz); the others are unpitched.
export const DRUM_PITCH = { kick: 31, snare: 38, hat: 42, hat_open: 46, ride: 51 }
