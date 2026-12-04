import { nearestPcPitch } from '../music/theory.js'

// Flow: what each way of meeting a melody light does to the music, and how the
// rate of success feeds back (design card docs/design-cards/flow-and-tunnel.md).
// Pure: no DOM, no clock, no allocation per call.

export const COMBO_VOICE2 = 4
export const COMBO_VOICE3 = 8
export const COMBO_FULL = 16
export const PACE_MAX = 0.6
export const PERFECT_ACC = 0.6
const VOICE_LO = 36
const VOICE_HI = 96

function chordToneBeyond(from, pcs, up) {
  // The nearest tone of the chord strictly beyond `from` on the chosen side.
  for (let k = 1; k <= 12; k++) {
    const p = up ? from + k : from - k
    if (pcs.includes(((p % 12) + 12) % 12)) return p
  }
  return up ? from + 12 : from - 12
}

// The harmony a catch plays. melody: the melody note; pcs: the chord's pitch
// classes at that frame; combo: catches in a row including this one; acc: 0..1
// (how centred); below: met from below. Writes [pitch, velocity] pairs into out;
// returns the voice count.
export function harmonyVoices(melody, pcs, combo, acc, below, out) {
  const up = !below
  let p0 = nearestPcPitch(up ? melody + 4 : melody - 4, pcs)
  if (up && p0 <= melody) p0 = chordToneBeyond(melody, pcs, true)
  if (!up && p0 >= melody) p0 = chordToneBeyond(melody, pcs, false)
  const v0 = Math.round(52 + 24 * Math.max(0, Math.min(1, acc)))
  let n = putVoice(out, 0, p0, v0)
  if (combo >= COMBO_VOICE2) n = putVoice(out, n, chordToneBeyond(p0, pcs, up), Math.round(v0 * 0.8))
  if (combo >= COMBO_VOICE3) n = putVoice(out, n, up ? p0 + 12 : p0 - 12, Math.round(v0 * 0.6))
  return n
}

function putVoice(out, n, p, v) {
  if (p < VOICE_LO || p > VOICE_HI) return n
  out[n * 2] = p
  out[n * 2 + 1] = v
  return n + 1
}

// How much faster the journey goes for a combo (0 .. PACE_MAX).
export function paceFor(flow) {
  return PACE_MAX * Math.max(0, Math.min(1, flow))
}

// Flow eases toward the combo's share of COMBO_FULL: up quickly, back slowly.
export function easeFlow(flow, combo, dt) {
  const target = Math.min(1, combo / COMBO_FULL)
  // Rises within about a third of a second; falls back over about two seconds.
  const rate = target > flow ? 3.6 : 0.5
  return flow + (target - flow) * (1 - Math.exp(-dt * rate))
}

// Mood: the rate of success over roughly the last ten judged notes, -1 .. 1.
// A catch scores its accuracy (0 .. 1), a miss -1. Misses only count while the
// player is playing; while idle the mood drifts back toward neutral.
const MOOD_K = 0.1
export function moodAfterCatch(mood, acc) {
  return mood + (Math.max(0, Math.min(1, acc)) - mood) * MOOD_K
}
export function moodAfterMiss(mood) {
  return mood + (-1 - mood) * MOOD_K
}
export function moodIdle(mood, dt) {
  return mood * Math.exp(-dt * 0.05)
}
