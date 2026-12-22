import { PATCHES } from '../shared/ids.js'

// Approved procedural instrument recipes (design doc §7). Pure data. Kinds:
//   modal     damped (in)harmonic modes: pianos, mallets, drums
//   ks        Karplus–Strong string: harp, pizzicato
//   pad       detuned additive synth pad (pre-orchestral sound, kept for contrast)
//   bass      three-partial felt bass
//   additive  source-filter additive voice: strings, winds, brass, choir.
//             Spectrum = harmonic slope (pp and ff, cross-faded by dynamics)
//             x formant envelope (body resonances or vowels). Vibrato, scoop,
//             bow/breath noise and articulation-dependent attacks.
//   noise     band-passed noise with swell or crash envelope: cymbal
// bus: 'section' gets the ensemble chorus (one voice sounds like a section).

const STRING_ATTACK = { sustain: 0.22, legato: 0.09, marcato: 0.022, staccato: 0.012, pizzicato: 0.01, tremolo: 0.05 }
const WIND_ATTACK = { sustain: 0.12, legato: 0.06, marcato: 0.025, staccato: 0.015, pizzicato: 0.015, tremolo: 0.04 }
const BRASS_ATTACK = { sustain: 0.12, legato: 0.065, marcato: 0.03, staccato: 0.02, pizzicato: 0.02, tremolo: 0.05 }
const KICK_ATTACK = { sustain: 0.002, legato: 0.002, marcato: 0.002, staccato: 0.002, pizzicato: 0.002, tremolo: 0.002 }
const CHOIR_ATTACK = { sustain: 0.4, legato: 0.22, marcato: 0.08, staccato: 0.05, pizzicato: 0.05, tremolo: 0.15 }

const RECIPES = {
  glass_piano: { kind: 'modal', gain: 0.5, reverb: 0.3, pan: 0.3, attack: 0.002, release: 0.45, harmonicPiano: true, partials: 6, inharmonicity: 0.00035, brightness: 0.55, decay: 5.5 },
  harp: { kind: 'ks', gain: 0.8, reverb: 0.32, pan: 0.5, attack: 0.0015, release: 1.2, t60: 2.6, pickPosition: 0.13, brightness: 0.55, body: 0.2 },
  warm_pad: { kind: 'pad', gain: 0.155, reverb: 0.5, pan: 0.6, attack: 0.6, release: 2.2, harmonics: 8, detuneCents: 7, tilt: 1.3, breath: 0.08 },
  felt_bass: { kind: 'bass', gain: 0.38, reverb: 0.06, pan: 0, attack: 0.008, release: 0.25, decay: 0.9, sustain: 0.55, drive: 0.35 },

  violins: {
    kind: 'additive', bus: 'section', gain: 0.34, reverb: 0.4, pan: -0.45, panSpread: 0.15, partials: 16, slopePP: 1.7, slopeFF: 0.95,
    formants: [[290, 1.0, 120], [520, 0.7, 180], [1100, 0.45, 400], [2500, 0.55, 900], [3600, 0.3, 900]], floor: 0.22,
    vibrato: [14, 5.6, 0.18], attack: STRING_ATTACK, release: 0.3, noise: [0.012, 3000, 1.2],
  },
  violas: {
    kind: 'additive', bus: 'section', gain: 0.34, reverb: 0.4, pan: 0.1, panSpread: 0.1, partials: 16, slopePP: 1.8, slopeFF: 1.05,
    formants: [[230, 1.0, 100], [420, 0.75, 160], [950, 0.45, 350], [2200, 0.45, 800]], floor: 0.22,
    vibrato: [13, 5.3, 0.2], attack: STRING_ATTACK, release: 0.32, noise: [0.01, 2400, 1.2],
  },
  cellos: {
    kind: 'additive', bus: 'section', gain: 0.38, reverb: 0.36, pan: 0.35, panSpread: 0.1, partials: 16, slopePP: 1.75, slopeFF: 1.0,
    formants: [[180, 1.0, 90], [350, 0.8, 140], [700, 0.5, 300], [1600, 0.4, 700]], floor: 0.22,
    vibrato: [12, 5.0, 0.22], attack: STRING_ATTACK, release: 0.36, noise: [0.01, 1800, 1.2],
  },
  contrabasses: {
    kind: 'additive', bus: 'section', gain: 0.42, reverb: 0.25, pan: 0.5, panSpread: 0.05, partials: 12, slopePP: 2.2, slopeFF: 1.4,
    formants: [[90, 1.0, 60], [220, 0.7, 120], [600, 0.35, 300]], floor: 0.2,
    vibrato: [8, 4.6, 0.3], attack: STRING_ATTACK, release: 0.32, noise: [0.008, 1200, 1.2],
  },
  strings_pizz: { kind: 'ks', gain: 0.55, reverb: 0.32, pan: 0.2, attack: 0.001, release: 0.35, t60: 0.75, pickPosition: 0.27, brightness: 0.4, body: 0.35 },

  flute: {
    kind: 'additive', bus: 'dry', gain: 0.4, reverb: 0.38, pan: -0.15, panSpread: 0, partials: 8, slopePP: 2.6, slopeFF: 1.7,
    formants: [], floor: 1, vibrato: [18, 5.2, 0.25], attack: WIND_ATTACK, release: 0.14, noise: [0.045, 2200, 0.8],
  },
  oboe: {
    kind: 'additive', bus: 'dry', gain: 0.3, reverb: 0.36, pan: -0.05, panSpread: 0, partials: 14, slopePP: 0.9, slopeFF: 0.6,
    formants: [[1150, 1.0, 300], [2900, 0.6, 700]], floor: 0.16, vibrato: [12, 5.6, 0.3], attack: WIND_ATTACK, release: 0.1, noise: [0.006, 3000, 1],
  },
  clarinet: {
    kind: 'additive', bus: 'dry', gain: 0.38, reverb: 0.36, pan: 0.12, panSpread: 0, partials: 12, slopePP: 1.4, slopeFF: 0.9,
    formants: [[1500, 0.5, 800]], floor: 0.6, evenLow: 0.12, evenHigh: 0.55, evenSplit: 72,
    vibrato: [4, 5.0, 0.4], attack: WIND_ATTACK, release: 0.12, noise: [0.01, 2000, 1],
  },

  horn: {
    kind: 'additive', bus: 'section', gain: 0.36, reverb: 0.45, pan: 0.25, panSpread: 0.05, partials: 12, slopePP: 2.7, slopeFF: 0.75,
    formants: [[340, 1.0, 200], [700, 0.6, 300], [1800, 0.25, 600]], floor: 0.4,
    vibrato: [5, 5.0, 0.4], scoop: [-25, 0.05], attack: BRASS_ATTACK, release: 0.26, noise: [0.004, 1500, 1],
  },
  trumpet: {
    kind: 'additive', bus: 'dry', gain: 0.26, reverb: 0.4, pan: 0.05, panSpread: 0, partials: 16, slopePP: 2.2, slopeFF: 0.5,
    formants: [[1200, 1.0, 500], [2500, 0.6, 900]], floor: 0.4,
    vibrato: [6, 5.5, 0.4], scoop: [-20, 0.035], attack: BRASS_ATTACK, release: 0.16, noise: [0.004, 2500, 1],
  },
  trombone: {
    kind: 'additive', bus: 'section', gain: 0.34, reverb: 0.42, pan: 0.4, panSpread: 0.05, partials: 14, slopePP: 2.5, slopeFF: 0.7,
    formants: [[500, 1.0, 250], [1150, 0.55, 500]], floor: 0.4,
    vibrato: [4, 5.0, 0.45], scoop: [-25, 0.05], attack: BRASS_ATTACK, release: 0.22, noise: [0.004, 1200, 1],
  },

  choir_aah: {
    kind: 'additive', bus: 'section', gain: 0.21, reverb: 0.55, pan: 0, panSpread: 0.3, partials: 16, slopePP: 1.6, slopeFF: 1.2,
    formants: [[700, 1.0, 110], [1150, 0.55, 140], [2600, 0.3, 200], [3300, 0.18, 250]], floor: 0.04,
    vibrato: [22, 4.8, 0.3], attack: CHOIR_ATTACK, release: 0.45, noise: [0.02, 1500, 0.6],
  },
  choir_ooh: {
    kind: 'additive', bus: 'section', gain: 0.36, reverb: 0.55, pan: 0, panSpread: 0.3, partials: 12, slopePP: 1.9, slopeFF: 1.4,
    formants: [[350, 1.0, 90], [750, 0.45, 110], [2500, 0.12, 200]], floor: 0.03,
    vibrato: [20, 4.8, 0.3], attack: CHOIR_ATTACK, release: 0.5, noise: [0.015, 900, 0.6],
  },

  timpani: {
    kind: 'modal', gain: 0.55, reverb: 0.35, pan: 0.15, attack: 0.001, release: 0.6,
    ratios: [1, 1.504, 1.742, 2.0, 2.245, 2.494, 2.8], amps: [1, 0.6, 0.35, 0.3, 0.2, 0.15, 0.1], decays: [2.2, 1.4, 1.0, 0.9, 0.7, 0.55, 0.4],
    mallet: [0.25, 0.03],
  },
  celesta: {
    kind: 'modal', gain: 0.32, reverb: 0.4, pan: -0.3, attack: 0.001, release: 0.5,
    ratios: [1, 2.0, 3.0, 4.07, 6.0], amps: [1, 0.25, 0.08, 0.12, 0.03], decays: [1.6, 0.7, 0.4, 0.25, 0.15], mallet: [0.03, 0.004],
  },
  glockenspiel: {
    kind: 'modal', gain: 0.22, reverb: 0.42, pan: -0.35, attack: 0.001, release: 1.2,
    ratios: [1, 2.76, 5.4, 8.93], amps: [1, 0.45, 0.2, 0.08], decays: [2.8, 1.2, 0.6, 0.3], mallet: [0.04, 0.003],
  },
  // Brass band. Synthesized fallbacks; with the sample pack, cornet plays the
  // trumpet recordings darkened, flugelhorn the horn recordings, euphonium the
  // vibrato trombone, tuba the tuba.
  cornet: {
    kind: 'additive', bus: 'dry', gain: 0.26, reverb: 0.4, pan: -0.25, panSpread: 0.05, partials: 14, slopePP: 2.4, slopeFF: 0.8,
    formants: [[1000, 1.0, 450], [2200, 0.45, 800]], floor: 0.4,
    vibrato: [7, 5.4, 0.35], scoop: [-18, 0.035], attack: BRASS_ATTACK, release: 0.16, noise: [0.004, 2200, 1],
  },
  flugelhorn: {
    kind: 'additive', bus: 'dry', gain: 0.3, reverb: 0.45, pan: -0.1, panSpread: 0.05, partials: 12, slopePP: 2.9, slopeFF: 1.3,
    formants: [[700, 1.0, 350], [1500, 0.3, 600]], floor: 0.4,
    vibrato: [8, 5.2, 0.35], scoop: [-15, 0.04], attack: BRASS_ATTACK, release: 0.2, noise: [0.005, 1500, 1],
  },
  euphonium: {
    kind: 'additive', bus: 'section', gain: 0.34, reverb: 0.45, pan: 0.2, panSpread: 0.05, partials: 12, slopePP: 2.8, slopeFF: 1.2,
    formants: [[420, 1.0, 220], [900, 0.45, 400]], floor: 0.4,
    vibrato: [9, 5.0, 0.35], scoop: [-20, 0.045], attack: BRASS_ATTACK, release: 0.26, noise: [0.004, 1100, 1],
  },
  tuba: {
    kind: 'additive', bus: 'section', gain: 0.42, reverb: 0.3, pan: 0.35, panSpread: 0.05, partials: 10, slopePP: 3.0, slopeFF: 1.5,
    formants: [[230, 1.0, 150], [500, 0.4, 250]], floor: 0.4,
    vibrato: [4, 4.6, 0.5], scoop: [-25, 0.06], attack: BRASS_ATTACK, release: 0.3, noise: [0.004, 700, 1],
  },
  cymbal: { kind: 'noise', gain: 0.16, reverb: 0.5, pan: 0.3, attack: 0.003, release: 1.5, center: 6500, q: 0.7, ring: 2.8 },
  bass_drum: {
    kind: 'modal', gain: 0.6, reverb: 0.4, pan: 0, attack: 0.001, release: 0.8,
    ratios: [1, 1.59, 2.14, 2.3], amps: [1, 0.5, 0.35, 0.2], decays: [1.1, 0.6, 0.4, 0.3], mallet: [0.5, 0.05], fixedHz: 52,
  },
  // Combo and machine (Band cards, docs/design-cards/bands-and-colours.md).
  epiano: {
    kind: 'modal', gain: 0.4, reverb: 0.22, pan: 0.25, attack: 0.002, release: 0.18,
    ratios: [1, 2, 3, 6.3], amps: [1, 0.4, 0.14, 0.2], decays: [3.0, 2.0, 1.2, 0.3], mallet: [0.015, 0.004],
  },
  vibes: {
    kind: 'modal', gain: 0.42, reverb: 0.35, pan: -0.15, attack: 0.002, release: 0.4,
    ratios: [1, 4, 10.2], amps: [1, 0.28, 0.08], decays: [3.6, 1.2, 0.25], mallet: [0.03, 0.004],
  },
  upright: { kind: 'ks', gain: 0.85, reverb: 0.1, pan: 0.05, attack: 0.002, release: 0.16, t60: 1.5, pickPosition: 0.3, brightness: 0.4, body: 0.35 },
  saw_lead: {
    kind: 'additive', bus: 'dry', gain: 0.34, reverb: 0.35, pan: 0, panSpread: 0.1, partials: 16, slopePP: 1.5, slopeFF: 1.0,
    formants: [], floor: 1, vibrato: [9, 5.2, 0.3], scoop: [-25, 0.03], attack: WIND_ATTACK, release: 0.2,
  },
  synth_pad: { kind: 'pad', gain: 0.26, reverb: 0.45, pan: 0.6, attack: 0.3, release: 1.2, harmonics: 8, detuneCents: 14, tilt: 1.05, breath: 0.04 },
  synth_pluck: {
    kind: 'modal', gain: 0.3, reverb: 0.35, pan: 0.5, attack: 0.002, release: 0.2,
    ratios: [1, 2, 3, 4, 5, 6], amps: [1, 0.55, 0.4, 0.3, 0.22, 0.18], decays: [0.7, 0.5, 0.38, 0.28, 0.2, 0.15], mallet: [0.01, 0.003],
  },
  sub_bass: { kind: 'bass', gain: 0.27, reverb: 0.03, pan: 0, attack: 0.006, release: 0.12, decay: 3, sustain: 0.8, drive: 0.6 },
  // Drum kit (Pulse cards, docs/design-cards/pulse.md). Synthesized from the
  // kinds above: decaying partials with a noise strike, and band-passed noise.
  // The kick is a low sine whose pitch falls from about an octave and a half
  // above to its note within a few hundredths of a second (the additive
  // kind's pitch scoop): the fall is what gives a kick its punch.
  kick: {
    kind: 'additive', bus: 'dry', gain: 0.4, reverb: 0.04, pan: 0, panSpread: 0, partials: 2, slopePP: 3.2, slopeFF: 2.2,
    formants: [], floor: 1, vibrato: [0, 5, 1], scoop: [1900, 0.022], attack: KICK_ATTACK, release: 0.3, noise: [0.02, 2500, 0.8],
  },
  snare: {
    kind: 'modal', gain: 0.5, reverb: 0.16, pan: 0.05, panSpread: 0, attack: 0.001, release: 0.08,
    ratios: [1, 1.62, 2.3], amps: [0.5, 0.35, 0.2], decays: [0.1, 0.07, 0.05], mallet: [1.4, 0.055], fixedHz: 190,
  },
  hat: { kind: 'noise', gain: 0.32, reverb: 0.05, pan: 0.3, panSpread: 0, attack: 0.001, release: 0.03, center: 9000, q: 1.4, ring: 0.045 },
  hat_open: { kind: 'noise', gain: 0.26, reverb: 0.1, pan: 0.3, panSpread: 0, attack: 0.001, release: 0.08, center: 8500, q: 1.0, ring: 0.3 },
  ride: { kind: 'noise', gain: 0.42, reverb: 0.2, pan: -0.35, panSpread: 0, attack: 0.001, release: 0.3, center: 6000, q: 0.9, ring: 0.9 },
  // Smithed sounds (src/audio/smith.js): rendered at startup and played by the
  // sampler. These recipes only stand in for the first moments, until then.
  strike_light: {
    kind: 'modal', gain: 0.3, reverb: 0.35, pan: 0, panSpread: 0, attack: 0.001, release: 0.6,
    ratios: [1, 2, 4], amps: [1, 0.6, 0.3], decays: [0.5, 0.9, 0.6], mallet: [0.4, 0.012],
  },
  strike_wood: {
    kind: 'modal', gain: 0.35, reverb: 0.2, pan: 0, panSpread: 0, attack: 0.001, release: 0.3,
    ratios: [1, 2.57, 4.6], amps: [1, 0.5, 0.25], decays: [0.25, 0.12, 0.08], mallet: [0.5, 0.01],
  },
  strike_arc: {
    kind: 'modal', gain: 0.3, reverb: 0.3, pan: 0, panSpread: 0, attack: 0.001, release: 0.4,
    ratios: [1, 4, 8.01], amps: [1, 0.5, 0.35], decays: [0.3, 0.35, 0.2], mallet: [0.5, 0.015],
  },
  gather_light: { kind: 'noise', gain: 0.12, reverb: 0.3, pan: 0, panSpread: 0, attack: 0.6, release: 0.05, center: 2500, q: 0.8, ring: 0.1 },
  gather_wood: { kind: 'noise', gain: 0.12, reverb: 0.2, pan: 0, panSpread: 0, attack: 0.6, release: 0.05, center: 2000, q: 0.8, ring: 0.1 },
  gather_arc: { kind: 'noise', gain: 0.12, reverb: 0.3, pan: 0, panSpread: 0, attack: 0.6, release: 0.05, center: 3000, q: 0.8, ring: 0.1 },
}

// Level of each recorded instrument (VSCO 2 CE pack), measured on a single
// velocity-100 note so that sections sit together before the orchestrator's
// own balance. Re-measure after rebuilding the pack.
const SAMPLE_GAIN = {
  violins: 1.48, violas: 0.91, cellos: 0.81, contrabasses: 0.92, strings_pizz: 1.3,
  flute: 0.5, oboe: 0.61, clarinet: 0.97, horn: 0.85, trumpet: 0.38, trombone: 2.6,
  harp: 0.45, glass_piano: 1.95, timpani: 5.8, glockenspiel: 2.3, cymbal: 1, bass_drum: 1,
  cornet: 0.42, flugelhorn: 0.95, euphonium: 1, tuba: 1,
  // Smithed sounds, set against the band they play with at an arrival.
  strike_light: 1.8, strike_wood: 1.5, strike_arc: 1.35, gather_light: 1.8, gather_wood: 1.4, gather_arc: 1,
}
// Brightness of recorded instruments (scales the dynamics low-pass). Cornet
// and flugelhorn reuse brighter recordings and are darkened to their own tone.
const SAMPLE_BRIGHT = { cornet: 0.5, flugelhorn: 0.6 }

export const PATCH_PARAMS = PATCHES.map((name) => {
  const r = RECIPES[name]
  if (!r) throw new Error(`No recipe for patch ${name}`)
  return { name, sampleGain: SAMPLE_GAIN[name] ?? 1, sampleBright: SAMPLE_BRIGHT[name] ?? 1, ...r }
})

export const PATCH_BOUNDS = {
  gain: [0, 1], reverb: [0, 0.8], pan: [-1, 1], panSpread: [0, 0.5], attack: [0, 2], release: [0.02, 3],
  partials: [1, 16], inharmonicity: [0, 0.002], brightness: [0, 1], decay: [0.3, 12],
  t60: [0.3, 8], pickPosition: [0.05, 0.5], body: [0, 0.5],
  harmonics: [1, 8], detuneCents: [0, 20], tilt: [0.6, 2.5], breath: [0, 0.3],
  sustain: [0, 1], drive: [0, 1], slopePP: [0.3, 4], slopeFF: [0.3, 4], floor: [0, 1],
}

// Clamps a proposed parameter set to the bounds; unknown or structural keys are dropped.
export function clampPatchParams(base, proposal) {
  const out = { ...base }
  for (const [k, v] of Object.entries(proposal || {})) {
    const b = PATCH_BOUNDS[k]
    if (!b || typeof v !== 'number' || !Number.isFinite(v)) continue
    out[k] = Math.max(b[0], Math.min(b[1], v))
  }
  return out
}
