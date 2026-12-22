import { PATCHES, ROLES, ARTICULATIONS, EVENT_STRIDE, CONTROL_PRESENCE } from '../shared/ids.js'
import { PPQ } from './transport.js'
import { chordAt } from './score.js'
import { SWING_TICK, DRUM_PITCH, swingTick } from './pulse.js'

// What the player's gestures add to the sounding phrase (design card
// docs/design-cards/sway-sweep-stillness.md): drum layers for swaying, a run
// for a sweep, the breakdown of stillness and the pickup out of it. Pure: each
// function writes events (shared/ids.js layout, in frames) into `out` and
// returns the count. c: the compiled phrase, S its start frame.

export const PLAY_MAX = 24 // events one call can write, at most
export const SWEEP_N = 8
const PLAY_PERC = ROLES.indexOf('perc')
const PLAY_ACCENT = ROLES.indexOf('accent')
const PLAY_MARCATO = ARTICULATIONS.indexOf('marcato')
const PLAY_LEGATO = ARTICULATIONS.indexOf('legato')
const PLAY_PATCH = Object.fromEntries(PATCHES.map((p, i) => [p, i]))

function playNote(out, n, frame, dur, pitch, vel, patch, role, art) {
  const o = n * EVENT_STRIDE
  out[o] = frame
  out[o + 1] = dur
  out[o + 2] = pitch
  out[o + 3] = vel
  out[o + 4] = patch
  out[o + 5] = role
  out[o + 6] = art
  return n + 1
}

// The n-th chord tone from `lo` upward (0 = the lowest).
export function chordLadder(pcs, lo, n) {
  let p = lo - 1
  for (let k = 0; k <= n; k++) do p++; while (!pcs.includes(p % 12))
  return p
}

// ---------- Sway ----------

// Can this phrase take drum layers? Only a pulse with a beat, and not where the
// drums themselves rest.
export function canSway(c) {
  const i = c.info
  return !!i && (i.pulse === 'swing' || i.pulse === 'four' || i.pulse === 'half') && i.technique !== 'drop' && i.slot[0] !== 'C' && i.slot !== 'T'
}

// [layer, beat of the bar or -1 for each, tick in the beat (straight), patch, velocity]
const SWAY_HITS = {
  four: [[1, -1, 120, 'hat', 65], [1, -1, 360, 'hat', 72], [2, 1, 360, 'snare', 54], [2, 3, 120, 'snare', 51]],
  swing: [[1, -1, 240, 'hat', 68], [2, 0, 240, 'snare', 51], [2, 2, 120, 'snare', 48], [2, 2, 240, 'snare', 58]],
  half: [[1, -1, 120, 'hat', 53], [1, -1, 360, 'hat', 61], [2, 1, 360, 'snare', 51], [2, 3, 120, 'snare', 48]],
}

// Is the score itself playing this drum here?
function scoreHits(c, tick, patch) {
  for (let e = 0; e < c.eventCount; e++) {
    const t = c.events[e * EVENT_STRIDE]
    if (t > tick + 20) return false
    if (t >= tick - 20 && c.events[e * EVENT_STRIDE + 4] === patch) return true
  }
  return false
}

// One beat of the sway layers (1..3). beat: counted from the phrase's start.
export function swayBeat(out, c, S, fpt, beat, layers) {
  const bar = Math.floor(beat / 4)
  // The slowing last bar and a pulse's first bar keep the score's own time.
  if (layers < 1 || !canSway(c) || bar >= c.bars || (c.plan.ritardando && bar === c.bars - 1) || (bar === 0 && c.info.arrive === 'pulse')) return 0
  const at = SWING_TICK[c.info.pulse]
  const b = beat % 4
  const filling = layers >= 3 && bar % 2 === 1 && b === 3
  let n = 0
  const hit = (x, name, vel) => {
    const tick = beat * PPQ + x
    if (!scoreHits(c, tick, PLAY_PATCH[name])) n = playNote(out, n, S + tick * fpt, 60 * fpt, DRUM_PITCH[name], vel, PLAY_PATCH[name], PLAY_PERC, PLAY_MARCATO)
  }
  for (const [layer, on, x, name, vel] of SWAY_HITS[c.info.pulse]) {
    if (layer > layers || (on >= 0 && on !== b) || (filling && name === 'snare')) continue
    // The middle triplet in swing, the swung sixteenth in half-time.
    hit(!at ? x : c.info.pulse === 'swing' && x === 120 ? 160 : swingTick(x, at), name, vel)
  }
  if (filling) {
    const steps = at ? 3 : 4
    for (let k = 0; k < steps; k++) hit((k * PPQ) / steps, 'snare', 56 + (k * 40) / steps)
  } else if (layers >= 3 && bar % 2 === 0 && b === 3) hit(at || 240, 'hat_open', 64)
  return n
}

// ---------- Sweep ----------

const RUN = {
  orchestra: { patch: 'harp', lo: 55, vel: 76, dur: 420 },
  combo: { patch: 'vibes', lo: 55, vel: 60, dur: 300 },
  machine: { patch: 'synth_pluck', lo: 55, vel: 66, dur: 150 },
}
const runBand = (c) => RUN[(c.info && c.info.band) || 'orchestra']

// Ticks between the notes of a run: sixteenths for the machine, triplets in a
// swung pulse, otherwise a fast glissando.
export function runStep(c) {
  const i = c.info || {}
  return i.band === 'machine' ? 120 : SWING_TICK[i.pulse] ? 80 : 60
}

// The run of a sweep, from `tick` (a beat). ranks: the touched rings in the
// order they were touched, three bits each, lowest bits first; a ring's rank is
// its height among the eight, and picks the chord tone.
export function sweepRun(out, c, S, fpt, tick, count, ranks) {
  const who = runBand(c)
  const step = runStep(c)
  const patch = PLAY_PATCH[who.patch]
  let n = 0
  for (let k = 0; k < count; k++) {
    const t = tick + k * step
    const rank = (ranks >> (3 * k)) & 7
    n = playNote(out, n, S + t * fpt, who.dur * fpt, chordLadder(chordAt(c, t).pcs, who.lo, rank), who.vel + (k * 20) / SWEEP_N, patch, PLAY_ACCENT, PLAY_LEGATO)
    if (canSway(c) && count >= 4 && k % 2 === 0 && !scoreHits(c, t, PLAY_PATCH.snare)) n = playNote(out, n, S + t * fpt, 60 * fpt, DRUM_PITCH.snare, 30 + 4 * k, PLAY_PATCH.snare, PLAY_PERC, PLAY_MARCATO)
  }
  if (count === SWEEP_N) {
    // The whole string: it lands on the next beat with an octave.
    const t = Math.ceil((tick + count * step) / PPQ) * PPQ
    const p = chordLadder(chordAt(c, t).pcs, 72, 0)
    n = playNote(out, n, S + t * fpt, 900 * fpt, p, 82, patch, PLAY_ACCENT, PLAY_LEGATO)
    n = playNote(out, n, S + t * fpt, 900 * fpt, p + 12, 74, patch, PLAY_ACCENT, PLAY_LEGATO)
  }
  return n
}

// ---------- The dial ----------

// The phone turned to a mark on a bar line: a rolled chord, fuller the closer it
// was (grade 1..3), higher with each mark; the last one closes with an octave.
export const DIAL_MARKS = 3
export function dialChord(out, c, S, fpt, tick, k, grade) {
  const who = runBand(c)
  const patch = PLAY_PATCH[who.patch]
  const pcs = chordAt(c, tick).pcs
  const last = k === DIAL_MARKS - 1
  const count = 1 + grade + (last ? 1 : 0)
  let n = 0
  for (let i = 0; i < count; i++) n = playNote(out, n, S + (tick + i * 30) * fpt, 900 * fpt, chordLadder(pcs, who.lo + 5 * k, i), who.vel + 4 * grade - 2 * i, patch, PLAY_ACCENT, PLAY_LEGATO)
  if (last && grade === 3) n = playNote(out, n, S + (tick + count * 30) * fpt, 1200 * fpt, chordLadder(pcs, 72, 0) + 12, who.vel, patch, PLAY_ACCENT, PLAY_LEGATO)
  return n
}

// ---------- Stillness ----------

// The rhythm section and the moving lines; the harmony and the melody stay.
export const STILL_ROLES = ['bass', 'perc', 'arp', 'counter']
const STILL_IDS = STILL_ROLES.map((r) => ROLES.indexOf(r))

export function breakdown(out, frame, on, sampleRate) {
  let n = 0
  for (const role of STILL_IDS) n = playNote(out, n, frame, (on ? 0.12 : 0.03) * sampleRate, on ? 0 : 1, 0, CONTROL_PRESENCE, role, 0)
  return n
}

// The beat before the band returns at `tick`: four rising notes, or a drum fill
// in a style with a beat. Notes before `from` (already past) are left out.
export function pickup(out, c, S, fpt, tick, from) {
  let n = 0
  const beat = tick - PPQ
  const drums = canSway(c)
  const steps = drums && SWING_TICK[c.info.pulse] ? 3 : 4
  const who = runBand(c)
  const pcs = chordAt(c, Math.max(0, beat)).pcs
  for (let k = 0; k < steps; k++) {
    const t = beat + (k * PPQ) / steps
    if (t < from || t < 0) continue
    // The accent role: the drums' own role is still hushed here.
    if (drums) n = playNote(out, n, S + t * fpt, 60 * fpt, DRUM_PITCH.snare, 44 + 10 * k, PLAY_PATCH.snare, PLAY_ACCENT, PLAY_MARCATO)
    n = playNote(out, n, S + t * fpt, 200 * fpt, chordLadder(pcs, who.lo, k + 1), 50 + 8 * k, PLAY_PATCH[who.patch], PLAY_ACCENT, PLAY_LEGATO)
  }
  return n
}
