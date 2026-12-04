import { TICKS_PER_BAR } from './transport.js'

// Event layout shared by the compiler, scheduler and engine:
// [startTick, durationTicks, midiPitch, velocity] per event, stride 4.
export const EVENT_STRIDE = 4
const CHORD_VELOCITY = 38

// Compiles a phrase plan (design doc §6.1 shape) into a flat, deterministically
// ordered Float64Array. Runs at load time, never in a hot path.
// Milestone 0 ignores patch and role; the validator arrives in Milestone A.
export function compilePhrase(plan) {
  const rows = []
  for (const chord of plan.chords) {
    for (const pitch of chord.pitches) {
      rows.push([chord.bar * TICKS_PER_BAR, TICKS_PER_BAR, pitch, CHORD_VELOCITY])
    }
  }
  for (const track of plan.tracks) {
    for (const note of track.notes) rows.push(note.slice(0, 4))
  }
  rows.sort((a, b) => a[0] - b[0] || a[2] - b[2] || a[1] - b[1] || a[3] - b[3])
  const events = new Float64Array(rows.length * EVENT_STRIDE)
  rows.forEach((row, i) => events.set(row, i * EVENT_STRIDE))
  return {
    bpm: plan.bpm,
    bars: plan.bars,
    lengthTicks: plan.bars * TICKS_PER_BAR,
    eventCount: rows.length,
    events,
  }
}
