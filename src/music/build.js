import { TICKS_PER_BAR, PPQ } from './transport.js'
import { fit, inRange, velClamp } from './orchestrator.js'

// The turn (docs/design-cards/the-turn.md): a bare band, room for four layers
// of the player's choice, a peak and a rest. This module holds its rules and
// what each layer adds to a phrase. Pure: no DOM, no clock, no random draws.

export const ROOM = 4
export const LAYER_MAX = 2 // the same shape at most this often
export const AUTO_MAX = 2 // layers the composer adds for someone who chooses nothing
// Phrases of a turn before the light may come, and before the peak comes by itself.
const PEAK_FROM = [8, 10] // the first turn, later turns
const PEAK_BY = [10, 12]
export const peakFrom = (turns) => PEAK_FROM[turns === 0 ? 0 : 1]
export const peakBy = (turns) => PEAK_BY[turns === 0 ? 0 : 1]

// The roles that hold their breath while the player steers into the light.
// The melody only steps back, so that the peak also arrives where it is loud.
export const BREATH_ROLES = ['bass', 'perc', 'arp', 'counter', 'inner', 'lead']
export const breathLevel = (role) => (role === 'lead' ? 0.5 : 0.12)

export const PEAK_SET = 'set' // the player set it off
export const PEAK_GENTLE = 'gentle' // it came by itself

const countOf = (layers, kind) => layers.reduce((n, l) => n + (l.kind === kind ? 1 : 0), 0)

// The shapes worth offering: each would add something.
export function openShapes(layers, kinds) {
  return kinds.filter((k) => countOf(layers, k) < LAYER_MAX)
}

// Adds a layer; when the band is full the oldest one makes room (the
// composer's own first). Returns the kind that left, or null.
export function addLayer(layers, kind, auto = false) {
  if (countOf(layers, kind) >= LAYER_MAX) return null
  let gone = null
  if (layers.length >= ROOM) {
    let i = layers.findIndex((l) => l.auto)
    if (i < 0) i = layers.findIndex((l) => l.kind !== kind)
    gone = layers.splice(i, 1)[0].kind
  }
  layers.push({ kind, auto })
  return gone
}

export function levelsOf(layers) {
  return { foundation: countOf(layers, 'foundation'), texture: countOf(layers, 'texture'), ornament: countOf(layers, 'ornament') }
}

// What each layer means for the arrangement. At a peak the player set off,
// every kind of layer they have plays at its fullest.
export function buildLevels(levels, peak) {
  if (peak !== PEAK_SET) return levels
  return { foundation: levels.foundation ? LAYER_MAX : 0, texture: levels.texture ? LAYER_MAX : 0, ornament: levels.ornament ? LAYER_MAX : 0 }
}

// The functional arrangement (src/music/arranger.js) under a pulse.
export function buildArrangement(levels, pulse, slotBase, weave) {
  const still = pulse === 'drift' || pulse === 'half'
  return {
    bass: slotBase === 'C' || still ? 1 : 1 + levels.foundation,
    pad: levels.texture ? 2 : 1,
    arp: levels.ornament,
    counter: slotBase !== 'C' && (levels.texture >= 2 || weave) ? 1 : 0,
  }
}

const DEEP = { orchestra: 'tuba', brass: 'tuba', combo: 'cellos', machine: 'saw_lead' }
const HIGH = { orchestra: 'violins', brass: 'flugelhorn', combo: 'choir_ooh', machine: 'choir_aah' }
const DOUBLE = { orchestra: 'horn', brass: 'euphonium', combo: 'flugelhorn', machine: 'synth_pad' }

const chordTicks = (plan) => plan.chords.map((c) => c.bar * TICKS_PER_BAR + (c.beat || 0) * PPQ)

// Before the band is chosen: Drift has no beat, so its figure becomes sparse
// bells. Returns the lines the added voices are drawn from, as they are now.
export function buildFunctional(plan, pulse, levels) {
  const track = (role) => plan.tracks.find((t) => t.role === role)
  const arp = track('arp')
  if (arp && pulse === 'drift') {
    const every = levels.ornament >= 2 ? TICKS_PER_BAR / 2 : TICKS_PER_BAR
    arp.notes = arp.notes.filter((n) => n[0] % every < 30).map((n) => [n[0], Math.min(1200, plan.bars * TICKS_PER_BAR - n[0]), n[2], n[3]])
  }
  const copy = (role) => { const t = track(role); return t ? t.notes.map((n) => n.slice()) : [] }
  return { bass: copy('bass'), pad: copy('pad'), lead: copy('lead') }
}

// After the band is chosen: the voices the layers add. src: buildFunctional's lines.
export function buildVoices(plan, src, { levels, pulse, band, ensemble, peak }) {
  const who = band === 'orchestra' && ensemble === 'brass' ? 'brass' : band
  const starts = chordTicks(plan)
  const end = plan.bars * TICKS_PER_BAR
  const until = (i) => (i + 1 < starts.length ? starts[i + 1] : end)
  const beatless = pulse === 'drift' || pulse === 'half'
  // The deep voice: the second foundation, or the first where the bass itself cannot move.
  if (levels.foundation >= (beatless ? 1 : 2) && src.bass.length) {
    const notes = []
    const patch = DEEP[who]
    starts.forEach((t, i) => {
      const n = src.bass.find((x) => x[0] >= t && x[0] < until(i))
      if (!n) return
      const p = fit(patch, n[2])
      notes.push([t, until(i) - t - 20, p, velClamp(n[3] - 6)])
      if (beatless && levels.foundation >= 2 && inRange(patch, p + 12)) notes.push([t, until(i) - t - 20, p + 12, velClamp(n[3] - 12)])
    })
    if (notes.length) plan.tracks.push({ role: 'bass', patch, articulation: 'sustain', notes })
  }
  // The high voices: the top of the chord, an octave up.
  if (levels.texture >= 1 && src.pad.length) {
    const patch = HIGH[who]
    const notes = []
    starts.forEach((t, i) => {
      const top = [...new Set(src.pad.filter((n) => n[0] === t).map((n) => fit(patch, n[2] + 12)))].sort((a, b) => b - a).slice(0, 2)
      for (const p of top) notes.push([t, until(i) - t, p, peak === PEAK_SET ? 54 : 38])
    })
    if (notes.length) plan.tracks.push({ role: 'inner', patch, articulation: 'sustain', notes })
  }
  // The peak: the melody doubled by a singing voice, as loud as the melody
  // itself. A sung octave below, except in the combo, whose vibraphone needs a
  // horn at its own height to carry over the band.
  if (peak === PEAK_SET && src.lead.length) {
    const patch = DOUBLE[who]
    const down = who === 'combo' ? 0 : 12
    const notes = src.lead.map((n) => [n[0], n[1], fit(patch, n[2] - down), velClamp(n[3] + 8)])
    plan.tracks.push({ role: 'lead', patch, articulation: 'legato', notes })
  }
}
