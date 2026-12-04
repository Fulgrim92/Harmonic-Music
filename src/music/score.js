import { TICKS_PER_BAR } from './transport.js'
import { PATCHES, ROLES, EVENT_STRIDE } from '../shared/ids.js'
import { mod } from './theory.js'

// Compiles a validated phrase plan (design doc §6) into a flat, deterministically
// ordered Float64Array laid out per shared/ids.js EVENT_STRIDE. Chord entries are
// harmonic metadata; the arranger realizes them as tracks before compilation.
// Runs once per phrase on the planning side, never in a frame or audio callback.
export function compilePhrase(plan) {
  const rows = []
  for (const track of plan.tracks) {
    const patch = PATCHES.indexOf(track.patch)
    const role = ROLES.indexOf(track.role)
    for (const n of track.notes) rows.push([n[0], n[1], n[2], n[3], patch, role])
  }
  rows.sort((a, b) => a[0] - b[0] || a[5] - b[5] || a[2] - b[2] || a[1] - b[1] || a[3] - b[3])
  const events = new Float64Array(rows.length * EVENT_STRIDE)
  rows.forEach((row, i) => events.set(row, i * EVENT_STRIDE))
  const chordTimeline = plan.chords
    .map((c) => ({ tick: c.bar * TICKS_PER_BAR + (c.beat || 0) * (TICKS_PER_BAR / 4), pcs: c.pitches.map((p) => mod(p, 12)), symbol: c.symbol }))
    .sort((a, b) => a.tick - b.tick)
  return {
    bpm: plan.bpm,
    bars: plan.bars,
    startBar: plan.startBar,
    lengthTicks: plan.bars * TICKS_PER_BAR,
    eventCount: rows.length,
    events,
    chordTimeline,
    plan,
  }
}

// Chord pitch classes sounding at a phrase-relative tick.
export function chordAt(compiled, tick) {
  let cur = compiled.chordTimeline[0]
  for (const c of compiled.chordTimeline) {
    if (c.tick <= tick) cur = c
    else break
  }
  return cur
}
