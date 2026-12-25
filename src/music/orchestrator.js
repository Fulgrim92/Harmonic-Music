import { TICKS_PER_BAR, PPQ } from './transport.js'
import { pcAtOrAbove, symbolRoot } from './theory.js'

// Orchestration: turns the arranger's functional lines (lead, counter, pad, arp,
// bass) into sections of the orchestra, by realm palette and intensity tier.
// Adds doublings (only inside each instrument's range), articulations,
// hairpin dynamics, structural percussion, ritardando and hall size.
// Deterministic; the score's notes and harmony are unchanged, only who plays
// them and how.

// Sounding ranges (MIDI).
export const RANGES = {
  glass_piano: [21, 108], harp: [24, 103], warm_pad: [24, 96], felt_bass: [24, 64],
  violins: [55, 100], violas: [48, 88], cellos: [36, 76], contrabasses: [28, 60], strings_pizz: [28, 88],
  flute: [60, 98], oboe: [58, 91], clarinet: [50, 91],
  horn: [41, 77], trumpet: [54, 84], trombone: [40, 72],
  choir_aah: [48, 79], choir_ooh: [48, 77],
  timpani: [40, 55], celesta: [60, 108], glockenspiel: [79, 108], cymbal: [0, 127], bass_drum: [0, 127], kick: [0, 127], snare: [0, 127], hat: [0, 127], hat_open: [0, 127], ride: [0, 127],
  epiano: [28, 100], vibes: [53, 100], upright: [28, 62], saw_lead: [36, 100], synth_pad: [24, 100], synth_pluck: [36, 108], sub_bass: [24, 62],
  strike_light: [44, 56], strike_wood: [44, 56], strike_arc: [44, 56], gather_light: [44, 56], gather_wood: [44, 56], gather_arc: [44, 56],
  cornet: [55, 86], flugelhorn: [53, 80], euphonium: [40, 72], tuba: [28, 58], // cornet includes the soprano cornet's top
}

// Per realm: hall size and, per tier (0 quiet, 1 middle, 2 full), the
// instruments for each function. Lead entries are [patch, octave shift] doublings.
const PALETTES = {
  lumen: {
    space: 0.45,
    lead: [[['glass_piano', 0]], [['glass_piano', 0], ['flute', 12]], [['violins', 0], ['flute', 12]]],
    counter: [['flute'], ['clarinet'], ['horn']],
    pad: [['strings'], ['strings'], ['strings', 'choir_ooh']],
    arp: [['harp'], ['harp'], ['harp', 'celesta']],
    bass: [['cellos'], ['cellos', 'contrabasses'], ['cellos', 'contrabasses']],
    pizzBass: false,
  },
  river: {
    space: 0.32,
    lead: [[['clarinet', 0]], [['flute', 0]], [['violins', 0], ['flute', 12]]],
    counter: [['horn'], ['horn'], ['cellos']],
    pad: [['strings'], ['strings'], ['strings', 'horns']],
    arp: [['harp'], ['harp', 'strings_pizz'], ['harp', 'strings_pizz']],
    bass: [['contrabasses'], ['contrabasses'], ['cellos', 'contrabasses']],
    pizzBass: true,
  },
  vault: {
    space: 0.92,
    lead: [[['oboe', 0]], [['violins', 0]], [['violins', 0], ['trumpet', 0]]],
    counter: [['horn'], ['cellos'], ['horn']],
    pad: [['choir_aah'], ['choir_aah', 'strings'], ['choir_aah', 'brass']],
    arp: [['harp'], ['harp', 'glockenspiel'], ['harp', 'glockenspiel']],
    bass: [['cellos', 'contrabasses'], ['cellos', 'contrabasses'], ['contrabasses', 'trombone']],
    pizzBass: false,
  },
  knot: {
    space: 0.4,
    lead: [[['celesta', 0]], [['flute', 0]], [['flute', 0], ['celesta', 12]]],
    counter: [['clarinet'], ['clarinet'], ['oboe']],
    pad: [['strings'], ['strings'], ['strings', 'choir_ooh']],
    arp: [['harp'], ['harp', 'strings_pizz'], ['harp', 'strings_pizz']],
    bass: [['cellos'], ['contrabasses'], ['cellos', 'contrabasses']],
    pizzBass: true,
  },
  abyss: {
    space: 0.95,
    lead: [[['cellos', 0]], [['horn', 0]], [['horn', 0], ['violins', 12]]],
    counter: [['clarinet'], ['horn'], ['trumpet']],
    pad: [['choir_ooh'], ['choir_ooh', 'strings'], ['choir_aah', 'brass']],
    arp: [['harp'], ['harp'], ['harp', 'celesta']],
    bass: [['contrabasses'], ['cellos', 'contrabasses'], ['contrabasses', 'trombone']],
    pizzBass: false,
  },
  weave: {
    space: 0.5,
    lead: [[['glass_piano', 0]], [['oboe', 0]], [['violins', 0], ['oboe', 0]]],
    counter: [['clarinet'], ['clarinet'], ['horn']],
    pad: [['strings'], ['strings'], ['strings', 'choir_ooh']],
    arp: [['strings_pizz'], ['harp', 'strings_pizz'], ['harp', 'glockenspiel']],
    bass: [['cellos'], ['cellos', 'contrabasses'], ['cellos', 'contrabasses']],
    pizzBass: true,
  },
  home: {
    space: 0.7,
    lead: [[['glass_piano', 0]], [['violins', 0]], [['violins', 0], ['horn', -12]]],
    counter: [['cellos'], ['horn'], ['horn']],
    pad: [['strings'], ['strings', 'choir_ooh'], ['strings', 'choir_aah']],
    arp: [['harp'], ['harp', 'celesta'], ['harp', 'celesta']],
    bass: [['cellos'], ['cellos', 'contrabasses'], ['cellos', 'contrabasses']],
    pizzBass: false,
  },
}
// Brass band (cornets, flugelhorns, tenor horns, euphoniums, trombones, tubas,
// percussion). 'band' pads split by register: flugelhorn high, tenor horn
// (horn) middle, euphonium low, tuba lowest; arpeggios become short brass
// figures and glockenspiel sparkle, since a brass band has no harp.
const BRASS_PALETTES = {
  lumen: {
    space: 0.45,
    lead: [[['flugelhorn', 0]], [['flugelhorn', 0], ['cornet', 0]], [['cornet', 0], ['flugelhorn', -12]]],
    counter: [['euphonium'], ['euphonium'], ['horn']],
    pad: [['band'], ['band'], ['band', 'trombones']],
    arp: [['glockenspiel'], ['flugelhorn'], ['cornet', 'glockenspiel']],
    bass: [['tuba'], ['tuba'], ['tuba', 'euphonium']],
    pizzBass: false,
  },
  river: {
    space: 0.32,
    lead: [[['cornet', 0]], [['cornet', 0]], [['cornet', 0], ['flugelhorn', 0]]],
    counter: [['euphonium'], ['horn'], ['euphonium']],
    pad: [['band'], ['band'], ['band']],
    arp: [['flugelhorn'], ['cornet'], ['cornet', 'glockenspiel']],
    bass: [['tuba'], ['tuba'], ['tuba', 'euphonium']],
    pizzBass: false,
  },
  vault: {
    space: 0.92,
    lead: [[['flugelhorn', 0]], [['cornet', 0]], [['cornet', 0], ['trombone', -12]]],
    counter: [['euphonium'], ['horn'], ['horn']],
    pad: [['band'], ['band', 'trombones'], ['band', 'trombones']],
    arp: [['glockenspiel'], ['glockenspiel'], ['cornet', 'glockenspiel']],
    bass: [['tuba'], ['tuba', 'euphonium'], ['tuba', 'trombone']],
    pizzBass: false,
  },
  knot: {
    space: 0.4,
    lead: [[['cornet', 0]], [['flugelhorn', 0]], [['cornet', 0], ['flugelhorn', 0]]],
    counter: [['horn'], ['euphonium'], ['horn']],
    pad: [['band'], ['band'], ['band']],
    arp: [['glockenspiel'], ['cornet'], ['cornet', 'glockenspiel']],
    bass: [['tuba'], ['tuba'], ['tuba', 'euphonium']],
    pizzBass: false,
  },
  abyss: {
    space: 0.95,
    lead: [[['euphonium', 0]], [['flugelhorn', 0]], [['cornet', 0], ['trombone', -12]]],
    counter: [['horn'], ['horn'], ['horn']],
    pad: [['band'], ['band', 'trombones'], ['band', 'trombones']],
    arp: [['glockenspiel'], ['glockenspiel'], ['flugelhorn', 'glockenspiel']],
    bass: [['tuba'], ['tuba', 'euphonium'], ['tuba', 'trombone']],
    pizzBass: false,
  },
  weave: {
    space: 0.5,
    lead: [[['flugelhorn', 0]], [['cornet', 0]], [['cornet', 0], ['flugelhorn', 0]]],
    counter: [['euphonium'], ['horn'], ['euphonium']],
    pad: [['band'], ['band'], ['band']],
    arp: [['flugelhorn'], ['cornet'], ['cornet', 'glockenspiel']],
    bass: [['tuba'], ['tuba'], ['tuba', 'euphonium']],
    pizzBass: false,
  },
  home: {
    space: 0.7,
    lead: [[['flugelhorn', 0]], [['cornet', 0]], [['cornet', 0], ['euphonium', -12]]],
    counter: [['euphonium'], ['euphonium'], ['horn']],
    pad: [['band'], ['band', 'trombones'], ['band', 'trombones']],
    arp: [['glockenspiel'], ['glockenspiel'], ['cornet', 'glockenspiel']],
    bass: [['tuba'], ['tuba'], ['tuba', 'euphonium']],
    pizzBass: false,
  },
}
export const ENSEMBLES = ['orchestra', 'brass']
const LEAD_FALLBACK = ['violins', 'clarinet', 'flute', 'glass_piano']
const BRASS_LEAD_FALLBACK = ['cornet', 'flugelhorn', 'euphonium', 'horn']
const BRASS_SHORT = ['cornet', 'flugelhorn']
export const RITARDANDO = { R: 0.12, C: 0.08, T: 0.06, Aa: 0.04 }

export function inRange(patch, p) {
  const r = RANGES[patch]
  return p >= r[0] && p <= r[1]
}

export function fit(patch, p) {
  const [lo, hi] = RANGES[patch]
  while (p < lo) p += 12
  while (p > hi) p -= 12
  return p
}

export function bestShift(patch, notes) {
  let best = 0
  let bestCount = -1
  for (const s of [0, -12, 12, -24]) {
    const c = notes.filter((n) => inRange(patch, n[2] + s)).length
    if (c > bestCount) { bestCount = c; best = s }
  }
  return best
}

export function velClamp(v) {
  return Math.max(1, Math.min(127, Math.round(v)))
}

export function tierFor(tension, slotBase) {
  const t = tension.reduce((a, b) => a + b, 0) / tension.length
  let tier = t < 0.36 ? 0 : t < 0.58 ? 1 : 2
  if (slotBase === 'C') tier = 0
  if (slotBase === 'Dev' || slotBase === 'T') tier = Math.max(tier, 1)
  return tier
}

export function dynamicsFor(tension, slotBase, tier, role, bars) {
  const boost = [0, 0.05, 0.1][tier] + (role === 'lead' ? 0.12 : role === 'pad' ? -0.12 : role === 'bass' ? -0.08 : 0)
  const level = (b) => Math.max(0.15, Math.min(1, 0.35 + 0.55 * tension[Math.min(b, tension.length - 1)] + boost))
  const out = []
  for (let b = 0; b < bars; b++) {
    out.push([b * TICKS_PER_BAR, level(b)])
    if (role === 'pad') out.push([b * TICKS_PER_BAR + TICKS_PER_BAR / 2, Math.min(1, level(b) + 0.06)])
  }
  const end = bars * TICKS_PER_BAR
  const lastLevel = level(bars - 1)
  if (['R', 'C', 'Aa'].includes(slotBase)) out.push([end - PPQ / 2, lastLevel * 0.72])
  else if (slotBase === 'Dev' || slotBase === 'T') out.push([end - PPQ / 2, Math.min(1, lastLevel + 0.15)])
  return out.map(([t, l]) => [t, Math.round(l * 100) / 100])
}

// Subito: the players fall away to the melody over a quiet bed.
export function dropToMelody(tracks) {
  const keepLead = tracks.find((t) => t.role === 'lead')
  for (let i = tracks.length - 1; i >= 0; i--) {
    const t = tracks[i]
    if (t.role === 'arp' || t.role === 'perc' || t.role === 'counter' || (t.role === 'lead' && t !== keepLead)) tracks.splice(i, 1)
    else if (t.role === 'pad' || t.role === 'bass') for (const n of t.notes) n[3] = velClamp(n[3] - 10)
  }
}

// plan: realized plan with functional tracks. ctx: { familyId, slotBase, arr }.
// Brass-band colours the orchestra can take on for a phrase:
//   chorale  a soft band hymn replaces the pad (flugelhorn, tenor horn, euphonium, tuba)
//   solo     flugelhorn (or cornet) takes the melody alone
//   low      tuba doubles the bass and a euphonium sings the counter-line
//   fanfare  band chorale plus short cornet pulses (realm crossings)
export const COLOURS = ['chorale', 'solo', 'low', 'fanfare']

function bandPad(src, dyn) {
  const byPatch = new Map()
  for (const n of src.pad.notes) {
    const patch = n[2] >= 66 ? 'flugelhorn' : n[2] >= 57 ? 'horn' : n[2] >= 46 ? 'euphonium' : 'tuba'
    if (!byPatch.has(patch)) byPatch.set(patch, [])
    byPatch.get(patch).push([n[0], n[1], fit(patch, n[2]), velClamp(n[3] - 4)])
  }
  let first = true
  const out = []
  for (const [patch, notes] of byPatch) {
    const t = { role: 'pad', patch, articulation: 'sustain', notes }
    if (first) { t.dynamics = dyn('pad'); first = false }
    out.push(t)
  }
  return out
}

function applyColour(tracks, src, colour, dyn) {
  const replace = (role, add) => {
    for (let i = tracks.length - 1; i >= 0; i--) if (tracks[i].role === role) tracks.splice(i, 1)
    tracks.push(...add)
  }
  if ((colour === 'chorale' || colour === 'fanfare') && src.pad) replace('pad', bandPad(src, dyn))
  if (colour === 'fanfare' && src.arp) {
    const pulses = src.arp.notes.filter((n) => n[0] % (TICKS_PER_BAR / 2) < 30)
    replace('arp', [{ role: 'arp', patch: 'cornet', articulation: 'staccato', notes: pulses.map((n) => [n[0], Math.min(n[1], 300), fit('cornet', n[2]), velClamp(n[3] - 4)]) }])
  }
  if (colour === 'solo' && src.lead) {
    const notes = src.lead.notes
    // The solo instrument takes the line, an octave away if that is where it fits.
    const patch = ['flugelhorn', 'cornet'].find((p) => notes.every((n) => inRange(p, n[2]))) || 'flugelhorn'
    const shift = notes.every((n) => inRange(patch, n[2])) ? 0 : bestShift(patch, notes)
    replace('lead', [{ role: 'lead', patch, articulation: 'legato', dynamics: dyn('lead'), notes: notes.map((n) => [n[0], n[1], fit(patch, n[2] + shift), n[3]]) }])
  }
  if (colour === 'low') {
    if (src.bass) tracks.push({ role: 'bass', patch: 'tuba', articulation: 'legato', notes: src.bass.notes.map((n) => [n[0], n[1], fit('tuba', n[2]), velClamp(n[3] - 6)]) })
    if (src.counter) replace('counter', [{ role: 'counter', patch: 'euphonium', articulation: 'legato', dynamics: dyn('counter'), notes: src.counter.notes.map((n) => [n[0], n[1], fit('euphonium', n[2]), n[3]]) }])
  }
}

export function orchestrate(plan, ctx) {
  const brass = ctx.ensemble === 'brass'
  const palettes = brass ? BRASS_PALETTES : PALETTES
  const pal = palettes[ctx.familyId] || palettes.lumen
  const leadFallback = brass ? BRASS_LEAD_FALLBACK : LEAD_FALLBACK
  const tier = tierFor(plan.tension, ctx.slotBase)
  const bars = plan.bars
  const end = bars * TICKS_PER_BAR
  const src = Object.fromEntries(plan.tracks.map((t) => [t.role, t]))
  const tracks = []
  const dyn = (role) => dynamicsFor(plan.tension, ctx.slotBase, tier, role, bars)

  // Lead: primary instrument (first lead track, which the validator reads), then doublings.
  if (src.lead) {
    const notes = src.lead.notes
    let primary = pal.lead[tier][0][0]
    let leadShift = 0
    if (!notes.every((n) => inRange(primary, n[2]))) {
      const fits = leadFallback.find((p) => notes.every((n) => inRange(p, n[2])))
      if (fits) primary = fits
      else leadShift = bestShift(primary, notes) // move the whole line by octaves; never split the melody
    }
    tracks.push({ role: 'lead', patch: primary, articulation: 'legato', dynamics: dyn('lead'), notes: notes.map((n) => [n[0], n[1], fit(primary, n[2] + leadShift), n[3]]) })
    for (const [patch, shift] of pal.lead[tier].slice(1)) {
      // Doublings stay inside the instrument's range and the lead range.
      const doubled = notes.filter((n) => inRange(patch, n[2] + shift) && n[2] + shift >= 55).map((n) => [n[0], n[1], n[2] + shift, velClamp(n[3] - 10)])
      if (doubled.length >= notes.length * 0.6) tracks.push({ role: 'lead', patch, articulation: 'legato', notes: doubled })
    }
  }

  // Counter-line.
  if (src.counter) {
    const patch = pal.counter[tier][0]
    const shift = bestShift(patch, src.counter.notes)
    tracks.push({ role: 'counter', patch, articulation: 'legato', dynamics: dyn('counter'), notes: src.counter.notes.map((n) => [n[0], n[1], fit(patch, n[2] + shift), n[3]]) })
  }

  // Pad: split by register across sections.
  if (src.pad) {
    const byPatch = new Map()
    const add = (patch, n, velDelta) => {
      if (!byPatch.has(patch)) byPatch.set(patch, [])
      byPatch.get(patch).push([n[0], n[1], fit(patch, n[2]), velClamp(n[3] + velDelta)])
    }
    const tremolo = tier === 2 && ctx.slotBase === 'Dev' && ctx.familyId !== 'river'
    pal.pad[tier].forEach((layer, li) => {
      const velDelta = li === 0 ? -6 : -14
      for (const n of src.pad.notes) {
        if (layer === 'strings') add(n[2] < 55 ? 'cellos' : n[2] < 64 ? 'violas' : 'violins', n, velDelta)
        else if (layer === 'band') add(n[2] >= 66 ? 'flugelhorn' : n[2] >= 57 ? 'horn' : n[2] >= 46 ? 'euphonium' : 'tuba', n, velDelta - 4)
        else if (layer === 'trombones') add('trombone', n, velDelta - 10)
        else if (layer === 'brass') add(n[2] >= 57 ? 'horn' : 'trombone', n, velDelta - 6)
        else if (layer === 'horns') add('horn', n, velDelta - 8)
        else add(layer, n, velDelta)
      }
    })
    let first = true
    for (const [patch, notes] of byPatch) {
      // Remove octave collisions created by folding into range.
      const seen = new Set()
      const unique = notes.filter((n) => {
        const k = `${n[0]}:${n[2]}`
        if (seen.has(k)) return false
        seen.add(k)
        return true
      })
      const isString = ['violins', 'violas', 'cellos'].includes(patch)
      const track = { role: 'pad', patch, articulation: tremolo && isString ? 'tremolo' : 'sustain', notes: unique }
      if (first) { track.dynamics = dyn('pad'); first = false }
      tracks.push(track)
    }
  }

  // Arpeggio: harp, with pizzicato or mallet sparkle at higher tiers.
  if (src.arp) {
    for (const patch of pal.arp[tier]) {
      if (patch === 'harp') tracks.push({ role: 'arp', patch, articulation: 'pizzicato', notes: src.arp.notes.map((n) => n.slice()) })
      else if (BRASS_SHORT.includes(patch)) {
        // Brass arpeggio: short notes on the main pulses only, never a running figure.
        const accents = src.arp.notes.filter((n) => n[0] % (TICKS_PER_BAR / 2) < 30 || n[0] % (TICKS_PER_BAR / 2) > 690)
        tracks.push({ role: 'arp', patch, articulation: 'staccato', notes: accents.map((n) => [n[0], Math.min(n[1], 300), fit(patch, n[2]), velClamp(n[3] - 6)]) })
      } else if (patch === 'strings_pizz') tracks.push({ role: 'arp', patch, articulation: 'pizzicato', notes: src.arp.notes.filter((n, i) => i % 2 === 0 && n[2] >= 64).map((n) => [n[0], n[1], fit(patch, n[2] - 12), velClamp(n[3] - 14)]) })
      else {
        const shift = patch === 'glockenspiel' ? 24 : 12
        const accents = src.arp.notes.filter((n) => n[0] % (TICKS_PER_BAR / 2) < 30)
        tracks.push({ role: 'arp', patch, articulation: 'staccato', notes: accents.map((n) => [n[0], n[1], fit(patch, n[2] + shift), velClamp(n[3] - 8)]) })
      }
    }
  }

  // Bass: sustained sections, or pizzicato basses when the pattern pulses.
  if (src.bass) {
    const pulsing = ctx.arr && ctx.arr.bass >= 2
    if (pulsing && pal.pizzBass) {
      tracks.push({ role: 'bass', patch: 'strings_pizz', articulation: 'pizzicato', dynamics: dyn('bass'), notes: src.bass.notes.map((n) => [n[0], n[1], fit('strings_pizz', n[2]), n[3]]) })
    } else {
      let first = true
      for (const patch of pal.bass[tier]) {
        const notes = src.bass.notes.map((n) => {
          const p = (patch === 'cellos' || patch === 'euphonium') && n[2] < 48 ? n[2] + 12 : n[2]
          return [n[0], n[1], fit(patch, p), velClamp(n[3] - (first ? 0 : 12) - (patch === 'trombone' ? 6 : 0))]
        })
        const track = { role: 'bass', patch, articulation: pulsing ? 'marcato' : 'legato', notes }
        if (first) { track.dynamics = dyn('bass'); first = false }
        tracks.push(track)
      }
    }
  }

  // Brass-band colour inside the orchestra (director's choice per phrase).
  if (ctx.colour && !brass) applyColour(tracks, src, ctx.colour, dyn)

  // Percussion, only at structural moments.
  const perc = []
  const rootAt = (tick) => {
    let c = plan.chords[0]
    for (const ch of plan.chords) if (ch.bar * TICKS_PER_BAR + (ch.beat || 0) * PPQ <= tick) c = ch
    return symbolRoot(c.symbol)
  }
  // Every stroke asks again, so a roll follows a chord change under it.
  const timp = (tick) => pcAtOrAbove(rootAt(tick), RANGES.timpani[0])
  if (tier >= 1 && ['R', 'Aa'].includes(ctx.slotBase)) {
    const rollStart = 2 * TICKS_PER_BAR + TICKS_PER_BAR / 2
    for (let t = rollStart, k = 0; t < 3 * TICKS_PER_BAR; t += 120, k++) perc.push(['timpani', t, 110, timp(t), 40 + k * 6, 'marcato'])
    perc.push(['timpani', 3 * TICKS_PER_BAR, 900, timp(3 * TICKS_PER_BAR), 92, 'marcato'])
    if ((ctx.familyId === 'vault' || ctx.familyId === 'abyss') && tier === 2) perc.push(['bass_drum', 3 * TICKS_PER_BAR, 900, 36, 64, 'marcato'])
  }
  if (tier === 2 && ctx.slotBase === 'Dev') {
    for (let b = 0; b < bars; b++) perc.push(['timpani', b * TICKS_PER_BAR, 700, timp(b * TICKS_PER_BAR), 70 + 6 * b, 'marcato'])
    perc.push(['cymbal', 3 * TICKS_PER_BAR, TICKS_PER_BAR, 60, 58, 'tremolo'])
  }
  if (tier >= 1 && ctx.slotBase === 'T') perc.push(['cymbal', 3 * TICKS_PER_BAR, TICKS_PER_BAR, 60, 64, 'tremolo'])
  // Film transition techniques (src/music/emotion.js).
  if (ctx.technique === 'riser') {
    const roll = 3 * TICKS_PER_BAR
    for (let t = roll, k = 0; t < 4 * TICKS_PER_BAR; t += 120, k++) perc.push(['timpani', t, 110, timp(t), 34 + k * 5, 'marcato'])
    if (!perc.some((x) => x[0] === 'cymbal')) perc.push(['cymbal', 3 * TICKS_PER_BAR, TICKS_PER_BAR, 60, 70, 'tremolo'])
  }
  if (ctx.technique === 'hit') {
    perc.push(['cymbal', 0, 1500, 60, 82, 'sustain'], ['bass_drum', 0, 900, 36, 86, 'marcato'], ['timpani', 0, 900, timp(0), 92, 'marcato'])
  }
  const percByPatch = new Map()
  for (const [patch, t, d, p, v, art] of perc) {
    if (!percByPatch.has(patch)) percByPatch.set(patch, { art, notes: [] })
    percByPatch.get(patch).notes.push([t, Math.min(d, end + TICKS_PER_BAR - t), p, velClamp(v)])
  }
  for (const [patch, { art, notes }] of percByPatch) tracks.push({ role: 'perc', patch, articulation: art, notes })

  if (ctx.technique === 'drop') dropToMelody(tracks)
  const out = { ...plan, tracks, space: pal.space }
  const rit = RITARDANDO[ctx.slotBase]
  if (rit) out.ritardando = rit
  return out
}
