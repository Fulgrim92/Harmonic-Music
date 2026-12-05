import { EVENT_STRIDE, PATCHES, ROLES } from '../shared/ids.js'
import { putInstance, KIND_RIPPLE, KIND_TRAIL, KIND_SPARK } from './world.js'

// The visible orchestra (docs/design-cards/gliding-play.md): every bass, pad,
// inner, arpeggio and counter note of the sounding phrase becomes a light at
// its own frame, living for its real length. Bass: a wide ring at the horizon
// (foundation colour). Pad and inner voices: the chord sky, one soft light per
// sounding chord tone, pitch class across, octave up (texture colour).
// Arpeggio and counter notes: falling drops (ornament colour). The lead is the
// player's path and is drawn by the world. Pure; preallocated; no allocation.

export const PERF_N = 48
export const PERF_BASS = 0
export const PERF_PAD = 1
export const PERF_DROP = 2
const ROLE_PERF = ROLES.map((r) => (r === 'bass' ? PERF_BASS : r === 'pad' || r === 'inner' ? PERF_PAD : r === 'arp' || r === 'counter' ? PERF_DROP : -1))
const RELEASE_SECONDS = 0.5
const DROP_SECONDS = 1.1
const STALE_SECONDS = 0.5 // on joining mid-phrase, older notes are skipped

export function createPerformance() {
  return {
    kind: new Int8Array(PERF_N).fill(-1), born: new Float64Array(PERF_N).fill(-Infinity), dur: new Float64Array(PERF_N),
    pitch: new Float32Array(PERF_N), vel: new Float32Array(PERF_N), head: 0,
    phraseStart: -1, cursor: 0, notes: 0,
  }
}

// phrase: { compiled, start, fpt } sounding at `ahead` (the audio clock frame).
// Notes are taken as the clock reaches them and drawn from their own frame.
export function updatePerformance(p, phrase, ahead, sr) {
  if (!phrase || !phrase.compiled) return
  const c = phrase.compiled
  const S = phrase.start
  if (S !== p.phraseStart) {
    p.phraseStart = S
    p.cursor = 0
  }
  while (p.cursor < c.eventCount) {
    const o = p.cursor * EVENT_STRIDE
    const F = S + c.events[o] * phrase.fpt
    if (F > ahead) break
    p.cursor++
    if (c.events[o + 4] >= PATCHES.length || F < ahead - STALE_SECONDS * sr) continue
    const k = ROLE_PERF[c.events[o + 5]]
    if (k === undefined || k < 0) continue
    const h = p.head
    p.head = (h + 1) % PERF_N
    p.kind[h] = k
    p.born[h] = F
    p.dur[h] = c.events[o + 1] * phrase.fpt
    p.pitch[h] = c.events[o + 2]
    p.vel[h] = c.events[o + 3] / 127
    p.notes++
  }
}

export function writePerformance(p, now, sr, out, n, max, palette, time) {
  for (let i = 0; i < PERF_N; i++) {
    const k = p.kind[i]
    if (k < 0) continue
    const age = (now - p.born[i]) / sr
    if (age < 0) continue
    const dur = p.dur[i] / sr
    const pc = p.pitch[i] % 12
    const v = p.vel[i]
    if (k === PERF_BASS) {
      const life = Math.max(0.5, dur)
      if (age > life) continue
      const f = age / life
      n = putInstance(out, n, max, 0, -0.55, 0.45, 0.5 + 1.1 * f, KIND_RIPPLE, palette[0], palette[1], palette[2], 0.4 * v * (1 - f), 0, time)
    } else if (k === PERF_PAD) {
      if (age > dur + RELEASE_SECONDS) continue
      const a = Math.min(1, age / 0.15) * (age < dur ? 1 : 1 - (age - dur) / RELEASE_SECONDS)
      const y = Math.max(0.15, Math.min(0.95, 0.45 + (p.pitch[i] - 60) / 40))
      n = putInstance(out, n, max, ((pc / 11) * 2 - 1) * 0.85, y, 0.55, 0.07 + 0.03 * v, KIND_TRAIL, palette[3], palette[4], palette[5], 0.45 * v * a, 0, time)
    } else {
      if (age > DROP_SECONDS) continue
      const f = age / DROP_SECONDS
      const y = Math.max(0, Math.min(1, 0.65 + (p.pitch[i] - 72) / 40)) - 0.3 * age
      n = putInstance(out, n, max, ((pc / 11) * 2 - 1) * 0.75, y, 0.35, 0.035, KIND_SPARK, palette[6], palette[7], palette[8], 0.8 * v * (1 - f * f), 0, time)
    }
  }
  return n
}
