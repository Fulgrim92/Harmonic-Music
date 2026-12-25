import { TICKS_PER_BAR } from './transport.js'
import { PATCHES, ROLES, ARTICULATIONS, EVENT_STRIDE, SEAT_SHIFT, CONTROL_EXPRESSION, CONTROL_SPACE } from '../shared/ids.js'
import { mod, symbolRoot } from './theory.js'

// Compiles a validated phrase plan (design doc §6) into a flat, deterministically
// ordered Float64Array laid out per shared/ids.js EVENT_STRIDE:
//   notes with patch, role and articulation;
//   CONTROL_EXPRESSION ramps from each track's dynamics breakpoints;
//   one CONTROL_SPACE event for the hall size.
// A ritardando slows the final bar: ticks are warped here, so the scheduler and
// engine stay tempo-agnostic. Runs once per phrase, never in a hot path.

const DEFAULT_ARTICULATION = { pad: 'sustain', inner: 'sustain' }

export function tickWarp(plan) {
  const rit = plan.ritardando || 0
  const end = plan.bars * TICKS_PER_BAR
  const start = end - TICKS_PER_BAR
  if (rit <= 0) return (t) => t
  const atEnd = start + (TICKS_PER_BAR * -Math.log(1 - rit)) / rit
  return (t) => {
    if (t <= start) return t
    if (t >= end) return atEnd + (t - end) / (1 - rit)
    const x = (t - start) / TICKS_PER_BAR
    return start + (TICKS_PER_BAR * -Math.log(1 - rit * x)) / rit
  }
}

export function compilePhrase(plan) {
  const w = tickWarp(plan)
  const rows = []
  const rolesWithDynamics = new Set()
  for (const track of plan.tracks) {
    const patch = PATCHES.indexOf(track.patch)
    const role = ROLES.indexOf(track.role)
    const art = ARTICULATIONS.indexOf(track.articulation || DEFAULT_ARTICULATION[track.role] || 'legato') + ((track.seat || 0) << SEAT_SHIFT)
    for (const n of track.notes) {
      const s = w(n[0])
      rows.push([s, w(n[0] + n[1]) - s, n[2], n[3], patch, role, art])
    }
    if (track.dynamics && track.dynamics.length && !rolesWithDynamics.has(role)) {
      rolesWithDynamics.add(role)
      const d = track.dynamics
      rows.push([w(d[0][0]), 1, d[0][1], 0, CONTROL_EXPRESSION, role, 0])
      for (let i = 1; i < d.length; i++) {
        const s = w(d[i - 1][0])
        rows.push([s, Math.max(1, w(d[i][0]) - s), d[i][1], 0, CONTROL_EXPRESSION, role, 0])
      }
    }
  }
  if (plan.space != null) rows.push([0, 0, plan.space, 0, CONTROL_SPACE, 0, 0])
  // Controls first at equal times, then by role, pitch, duration, velocity.
  rows.sort((a, b) => a[0] - b[0] || (b[4] >= 250) - (a[4] >= 250) || a[5] - b[5] || a[2] - b[2] || a[1] - b[1] || a[3] - b[3] || a[4] - b[4])
  const events = new Float64Array(rows.length * EVENT_STRIDE)
  rows.forEach((row, i) => events.set(row, i * EVENT_STRIDE))
  const chordTimeline = plan.chords
    .map((c) => ({ tick: w(c.bar * TICKS_PER_BAR + (c.beat || 0) * (TICKS_PER_BAR / 4)), pcs: c.pitches.map((p) => mod(p, 12)), root: symbolRoot(c.symbol), symbol: c.symbol }))
    .sort((a, b) => a.tick - b.tick)
  return {
    bpm: plan.bpm,
    bars: plan.bars,
    startBar: plan.startBar,
    lengthTicks: w(plan.bars * TICKS_PER_BAR),
    eventCount: rows.length,
    events,
    chordTimeline,
    plan,
  }
}

// Chord pitch classes sounding at a phrase-relative (warped) tick.
export function chordAt(compiled, tick) {
  let cur = compiled.chordTimeline[0]
  for (const c of compiled.chordTimeline) {
    if (c.tick <= tick) cur = c
    else break
  }
  return cur
}
