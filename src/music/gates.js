import { PULSES } from './pulse.js'
import { BANDS } from './band.js'
import { DIALECTS } from './dialect.js'
import { rngNext } from './rng.js'
import { MODES, mod, nearestPcPitch } from './theory.js'
import { PATCHES, ROLES, ARTICULATIONS, EVENT_STRIDE, SEAT_SHIFT } from '../shared/ids.js'

// Gates (docs/design-cards/gates.md): at the end of a turn the way forks, and
// each gate swaps one style card. This module decides what the gates offer and
// what each sounds like while it approaches. Pure: no DOM, no clock, seeded.

// The kinds of card, in the order the world and the shader number them.
export const CARD_KINDS = ['pulse', 'band', 'dialect']
export const CARD_VALUES = { pulse: PULSES, band: BANDS, dialect: DIALECTS }
export const CARD_TITLES = {
  straight: 'Straight', drift: 'Drift', swing: 'Swing', four: 'Four on the floor', half: 'Half-time',
  orchestra: 'Orchestra', combo: 'Combo', machine: 'Machine',
  romantic: 'Romantic', extended: 'Extended', modal: 'Modal',
}
// What changed, in one line, when a gate has been passed.
const CARD_LINES = {
  straight: 'the beat runs even again.', drift: 'the beat dissolves.', swing: 'the off-beats lean back.',
  four: 'a kick on every beat.', half: 'the beat takes twice as long.',
  orchestra: 'the orchestra returns.', combo: 'vibraphone, electric piano and upright bass.', machine: 'synthesizers take over.',
  romantic: 'the harmony turns warm again.', extended: 'richer, smokier chords.', modal: 'open, floating chords.',
}
// The named styles of wave 1 (docs/design-cards/infinite-score.md).
export const NAMED_STYLES = [
  { name: 'symphonic', title: 'Symphonic', pulse: 'straight', band: 'orchestra', dialect: 'romantic' },
  { name: 'ambient', title: 'Ambient', pulse: 'drift', band: 'machine', dialect: 'modal' },
  { name: 'jazz', title: 'Jazz', pulse: 'swing', band: 'combo', dialect: 'extended' },
  { name: 'house', title: 'House', pulse: 'four', band: 'machine', dialect: 'modal' },
  { name: 'lofi', title: 'Lo-fi', pulse: 'half', band: 'combo', dialect: 'extended' },
]

// The style's name, or its cards that differ from the plain game.
export function styleTitle(c) {
  const named = NAMED_STYLES.find((s) => CARD_KINDS.every((k) => s[k] === c[k]))
  if (named) return named.title
  return CARD_KINDS.filter((k) => c[k] !== NAMED_STYLES[0][k]).map((k) => CARD_TITLES[c[k]]).join(' + ')
}

// The line shown when a phrase arrives with a changed card.
export function arrivalLine(c, kind) {
  const named = NAMED_STYLES.find((s) => CARD_KINDS.every((k) => s[k] === c[k]))
  const value = c[kind]
  return `${named ? named.title + '. ' : ''}${CARD_TITLES[value]}: ${CARD_LINES[value]}`
}

// Two gates (a Pulse and a Band) or three: one per kind, never the card that
// is playing, the least heard first, ties and order from the seeded stream.
// heard: phrases played so far per card value.
export function gateOffers(now, heard, count, rng) {
  const out = CARD_KINDS.slice(0, count).map((kind) => {
    const pool = CARD_VALUES[kind].filter((v) => v !== now[kind])
    const least = Math.min(...pool.map((v) => heard[v] || 0))
    const ties = pool.filter((v) => (heard[v] || 0) === least)
    return { kind, value: ties[Math.floor(rngNext(rng) * ties.length) % ties.length] }
  })
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rngNext(rng) * (i + 1)) % (i + 1)
    const t = out[i]
    out[i] = out[j]
    out[j] = t
  }
  return out
}

// How well each card suits a kind of layer: ground likes a beat, crystal space
// and rich chords, the star quick notes and light swing.
const CARD_SUITS = {
  foundation: { four: 3, swing: 2, half: 1, machine: 2, combo: 1, modal: 1 },
  texture: { drift: 3, half: 2, orchestra: 2, extended: 2, romantic: 1 },
  ornament: { swing: 3, straight: 2, four: 1, combo: 2, machine: 1, modal: 2, extended: 1 },
}
const suits = (value, mix) => Object.keys(CARD_SUITS).reduce((n, k) => n + mix[k] * (CARD_SUITS[k][value] || 0), 0)

// One of the gates answers how the player just built (mix: levels per kind at
// the peak): the card that suits it most, if it suits better than the one that
// plays. The other gates stay what they were, a way to something else.
export function fitOffers(offers, now, mix) {
  let best = null
  offers.forEach((o, i) => {
    for (const value of CARD_VALUES[o.kind]) {
      const gain = suits(value, mix) - suits(now[o.kind], mix)
      if (gain > 0 && (best === null || gain > best.gain)) best = { i, value, gain }
    }
  })
  return best === null ? offers : offers.map((o, i) => (i === best.i ? { kind: o.kind, value: best.value, fit: true } : o))
}

// How well each card suits a way of playing (docs/design-cards/leaning.md):
// arcs, long calm lines; weave, side to side with the beat; low, low and still;
// high, reaching up, sweeping, answering.
export const MANNERS = ['arcs', 'weave', 'low', 'high']
const MANNER_SUITS = {
  arcs: { drift: 2, straight: 3, orchestra: 3, modal: 3, romantic: 1 },
  weave: { swing: 3, four: 3, combo: 3, machine: 3, extended: 1 },
  low: { half: 3, drift: 3, combo: 2, machine: 1, modal: 2 },
  high: { extended: 3, four: 2, swing: 2, straight: 1, orchestra: 2, machine: 1, romantic: 2 },
}
const LAYERS_WEIGHT = 0.5 // what was built counts half as much as how the light moved
const FRESH = 2 // what a card loses if it has played all along: nobody is offered the same two for ever

// The gates after a turn that was played: one card the playing leaned toward
// (fit), one that goes with it in a named style, and, of three, one surprise:
// the least heard, as gateOffers drew it. manner: shares per MANNERS, together
// 1; mix: levels per kind of layer, or null; heard: as in gateOffers.
export function leanOffers(offers, now, heard, manner, mix) {
  const layers = mix ? Object.values(mix).reduce((a, b) => a + b, 0) : 0
  const phrases = Math.max(1, CARD_VALUES.pulse.reduce((n, v) => n + (heard[v] || 0), 0))
  const score = (v) => MANNERS.reduce((n, k) => n + manner[k] * (MANNER_SUITS[k][v] || 0), 0) + (layers ? (LAYERS_WEIGHT * suits(v, mix)) / layers : 0) - (FRESH * (heard[v] || 0)) / phrases
  const best = (skip, ok) => {
    let top = null
    offers.forEach((o, i) => {
      if (i === skip) return
      for (const value of CARD_VALUES[o.kind]) {
        if (value === now[o.kind] || !ok(o.kind, value)) continue
        const gain = score(value) - score(now[o.kind])
        if (top === null || gain > top.gain) top = { i, value, gain }
      }
    })
    return top
  }
  const lean = best(-1, () => true)
  const kind = offers[lean.i].kind
  const next = best(lean.i, (k, v) => NAMED_STYLES.some((s) => s[kind] === lean.value && s[k] === v)) || best(lean.i, () => true)
  return offers.map((o, i) => (i === lean.i ? { kind, value: lean.value, fit: true } : i === next.i ? { kind: o.kind, value: next.value } : o))
}

// ---------- The leak: a gate's card, heard from its side ----------

// Drum strokes per beat of the bar: [tick, patch, velocity]. Velocities are set
// so that every card leaks about equally loud (measured per card). Onsets are those
// of the pulse itself (src/music/pulse.js), checked by tests/gates.test.mjs.
const LEAK_DRUMS = {
  four: [0, 1, 2, 3].map(() => [[0, 'kick', 70], [240, 'hat_open', 58]]),
  swing: [0, 1, 2, 3].map((b) => (b % 2 ? [[0, 'ride', 122], [0, 'hat', 96], [320, 'ride', 94]] : [[0, 'ride', 112]])),
  half: [[[0, 'kick', 100], [0, 'hat', 66]], [[0, 'hat', 60], [280, 'hat', 50]], [[0, 'snare', 92], [0, 'hat', 66]], [[0, 'hat', 60], [280, 'hat', 50]]],
}
const LEAK_CHORD = { orchestra: 'harp', combo: 'epiano', machine: 'synth_pluck' }
const LEAK_PITCH = { kick: 31, snare: 38, hat: 42, hat_open: 46, ride: 51 }
// Scale steps above the chord's root for each way of spelling it.
const LEAK_STEPS = { romantic: [0, 2, 4], extended: [0, 2, 4, 6, 8], modal: [0, 1, 4, 7] }
export const LEAK_MAX = 8 // notes per beat and gate, at most
const LEAK_ROLE = ROLES.indexOf('accent')
const leakPatch = (p) => PATCHES.indexOf(p)
const LEAK_ART = Object.fromEntries(ARTICULATIONS.map((a, i) => [a, i]))

// Gain per card, measured so that all leak about equally loud (the Colour
// gate's depends on the instrument that spells it, so on the band).
export const LEAK_GAIN = {
  straight: 0.95, drift: 0.74, swing: 1.41, four: 0.72, half: 1.01,
  orchestra: 1.15, combo: 0.64, machine: 0.77,
  'dialect/orchestra': 1.16, 'dialect/combo': 0.62, 'dialect/machine': 1.06,
}

function leakNote(out, n, frame, fpt, seat, level, tick, dur, pitch, patch, vel, art) {
  const o = n * EVENT_STRIDE
  out[o] = frame + tick * fpt
  out[o + 1] = dur * fpt
  out[o + 2] = pitch
  out[o + 3] = Math.max(0.5, Math.min(127, vel * level))
  out[o + 4] = leakPatch(patch)
  out[o + 5] = LEAK_ROLE
  out[o + 6] = LEAK_ART[art] + (seat << SEAT_SHIFT)
  return n + 1
}

// The n-th note of the key counted in scale steps from the root pitch class,
// at or above `base`; the chord's own root if it is outside the key.
function stepPitch(rootPc, step, key, base) {
  const scale = MODES[key.mode]
  const i = scale.indexOf(mod(rootPc - key.tonicMidi, 12))
  if (i < 0) return -1
  const root = base + mod(rootPc - base, 12)
  return root + scale[(i + step) % 7] + 12 * Math.floor((i + step) / 7) - scale[i]
}

// A third, fifth or seventh of the key gives way to the chord's own beside it.
function asSounding(p, step, root, pcs) {
  if (![2, 4, 6].includes(step) || pcs.includes(mod(p, 12))) return p
  for (const q of [p + 1, p - 1]) if (mod(q, 12) !== root && pcs.includes(mod(q, 12))) return q
  return p
}

// Writes one beat of a gate's leak into `out` (events as in shared/ids.js, in
// frames) and returns the count. offer: { kind, value }; beat 0..3 of the bar
// at `frame`; seat 1 left, 2 middle, 3 right; level 0..1 scales
// the velocity field, which a seated note reads as distance; chord: the sounding
// one ({ pcs, root }, src/music/score.js: its pitch classes are not in order); key: the plan's tonicMidi and mode; band: who plays now.
export function leakBeat(out, offer, beat, frame, fpt, seat, level, chord, key, band) {
  let n = 0
  const { pcs, root } = chord
  level *= LEAK_GAIN[offer.kind === 'dialect' ? `dialect/${band}` : offer.value]
  if (offer.kind === 'pulse') {
    const drums = LEAK_DRUMS[offer.value]
    if (drums) {
      for (const [tick, patch, vel] of drums[beat]) n = leakNote(out, n, frame, fpt, seat, level, tick, 100, LEAK_PITCH[patch], patch, vel, 'marcato')
    } else if (offer.value === 'drift') {
      // No beat: two long voices.
      if (beat === 0) {
        n = leakNote(out, n, frame, fpt, seat, level, 0, 1800, nearestPcPitch(60, [root]), 'choir_ooh', 30, 'sustain')
        n = leakNote(out, n, frame, fpt, seat, level, 0, 1800, nearestPcPitch(67, pcs), 'choir_ooh', 27, 'sustain')
      }
    } else {
      // Straight: an even plucked bass and chord.
      n = leakNote(out, n, frame, fpt, seat, level, 0, 300, beat % 2 ? nearestPcPitch(62, pcs) : nearestPcPitch(43, [root]), 'strings_pizz', beat % 2 ? 56 : 70, 'pizzicato')
    }
  } else if (offer.kind === 'band') {
    const hi = nearestPcPitch(76, pcs)
    const mid = nearestPcPitch(67, pcs)
    const low = nearestPcPitch(60, pcs)
    if (offer.value === 'orchestra') {
      if (beat % 2 === 0) {
        n = leakNote(out, n, frame, fpt, seat, level, 0, 920, hi, 'violins', 66, 'legato')
        n = leakNote(out, n, frame, fpt, seat, level, 0, 920, low, 'horn', 54, 'legato')
      }
    } else if (offer.value === 'combo') {
      if (beat % 2 === 0) {
        n = leakNote(out, n, frame, fpt, seat, level, 0, 420, low, 'epiano', 66, 'marcato')
        if (mid !== low) n = leakNote(out, n, frame, fpt, seat, level, 0, 420, mid, 'epiano', 62, 'marcato')
      } else n = leakNote(out, n, frame, fpt, seat, level, 0, 440, hi, 'vibes', 68, 'legato')
    } else {
      if (beat === 0) n = leakNote(out, n, frame, fpt, seat, level, 0, 1800, low, 'synth_pad', 72, 'sustain')
      for (let k = 0; k < 2; k++) n = leakNote(out, n, frame, fpt, seat, level, k * 240, 200, nearestPcPitch(72 + 7 * ((beat + k) % 3), pcs), 'synth_pluck', 60, 'staccato')
    }
  } else if (beat % 2 === 0) {
    // The chord as this colour spells it, rolled upward by the band that plays now.
    const steps = LEAK_STEPS[offer.value]
    for (let k = 0; k < steps.length; k++) {
      let p = stepPitch(root, steps[k], key, 55)
      if (p < 0) {
        // A root outside the key: the chord's own tones, upward from it.
        if (k >= pcs.length) break
        p = 55 + mod(root - 55, 12) + pcs.map((pc) => mod(pc - root, 12)).sort((a, b) => a - b)[k]
      } else p = asSounding(p, steps[k], root, pcs)
      // A flat ninth grates against the root: leave it out.
      if (steps[k] % 7 === 1 && p >= 0 && mod(p - root, 12) === 1) continue
      n = leakNote(out, n, frame, fpt, seat, level, k * 40, 880 - k * 40, p, LEAK_CHORD[band] || 'harp', band === 'machine' ? 96 : 62, 'legato')
    }
  }
  return n
}
