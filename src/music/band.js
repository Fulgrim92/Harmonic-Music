import { RITARDANDO, bestShift, fit, inRange, velClamp, tierFor, dynamicsFor, dropToMelody } from './orchestrator.js'
import { TICKS_PER_BAR, PPQ } from './transport.js'

// Band cards (docs/design-cards/bands-and-colours.md): who plays. 'orchestra'
// is the orchestrator; the others replace it for a phrase. They play the same
// functional lines (lead, counter, pad, arp, bass) with their own instruments
// and their own way of accompanying. Pure, deterministic, no random draws.

export const BANDS = ['orchestra', 'combo', 'machine']

const PLAYERS = {
  combo: { lead: 'vibes', contrast: 'flugelhorn', counter: 'clarinet', pad: 'epiano', arp: 'glass_piano', bass: 'upright', space: 0.22 },
  machine: { lead: 'saw_lead', contrast: 'saw_lead', counter: 'synth_pluck', pad: 'synth_pad', arp: 'synth_pluck', bass: 'sub_bass', space: 0.4 },
}
// The instruments of the player's own legato harmony voice (three voices as
// the flow grows), its echo, and the answer in the quiet bar.
export const PLAYER_VOICES = {
  orchestra: { glide: ['violins', 'violas', 'choir_ooh'], answer: 'flute', echo: 'violins' },
  combo: { glide: ['clarinet', 'flugelhorn', 'choir_ooh'], answer: 'flute', echo: 'vibes' },
  machine: { glide: ['saw_lead', 'synth_pad', 'choir_ooh'], answer: 'saw_lead', echo: 'synth_pluck' },
}

// Comping: [tick in the bar, length], in straight ticks (the pulse swings them
// later). Odd bars use the second pattern.
const COMP = {
  straight: [[[0, 900], [960, 900]], [[0, 900], [960, 900]]],
  swing: [[[0, 300], [720, 420]], [[240, 200], [720, 200], [1440, 360]]],
  four: [[[240, 170], [720, 170], [1200, 170], [1680, 170]], [[240, 170], [720, 170], [1200, 170], [1680, 170]]],
  half: [[[0, 840], [1200, 420]], [[0, 840], [1200, 420]]],
}

// The chord tones sounding at each hit of the pattern.
function comp(pad, pulse, bars) {
  const pattern = COMP[pulse]
  if (!pattern) return pad.notes.map((n) => n.slice())
  const out = []
  const end = bars * TICKS_PER_BAR
  for (let bar = 0; bar < bars; bar++) {
    pattern[bar % 2].forEach(([x, len], k) => {
      const t = bar * TICKS_PER_BAR + x
      const seen = new Set()
      for (const n of pad.notes) {
        if (n[0] > t || n[0] + n[1] <= t + 30 || seen.has(n[2])) continue
        seen.add(n[2])
        out.push([t, Math.max(60, Math.min(len, n[0] + n[1] - t, end - t)), n[2], velClamp(n[3] + (k ? 4 : 8))])
      }
    })
  }
  return out
}

// The transition bar of a Band gate (docs/design-cards/gates.md): the band that
// leaves holds its harmony one more bar, quietly, under the one that enters.
const HANDOVER = { orchestra: 'violas', combo: 'epiano', machine: 'synth_pad' }
export function handOver(plan, functional, from) {
  const pad = functional.tracks.find((t) => t.role === 'pad')
  if (!pad) return
  const patch = HANDOVER[from]
  const seen = new Set()
  const notes = []
  for (const n of pad.notes) {
    const p = fit(patch, n[2])
    if (n[0] >= TICKS_PER_BAR || seen.has(`${n[0]}/${p}`)) continue
    seen.add(`${n[0]}/${p}`)
    notes.push([n[0], Math.min(n[1], TICKS_PER_BAR - n[0]), p, velClamp(n[3] * 0.75)])
  }
  if (notes.length) plan.tracks.push({ role: 'inner', patch, articulation: 'sustain', notes })
}

// plan: the realized functional plan. ctx: { slotBase, technique, pulse }.
export function bandArrange(plan, band, ctx) {
  const who = PLAYERS[band]
  const bars = plan.bars
  const tier = tierFor(plan.tension, ctx.slotBase)
  const dyn = (role) => dynamicsFor(plan.tension, ctx.slotBase, tier, role, bars)
  const src = Object.fromEntries(plan.tracks.map((t) => [t.role, t]))
  const tracks = []
  const line = (role, patch, articulation) => {
    const shift = bestShift(patch, src[role].notes)
    tracks.push({ role, patch, articulation, dynamics: dyn(role), notes: src[role].notes.map((n) => [n[0], n[1], fit(patch, n[2] + shift), n[3]]) })
  }
  if (src.lead) {
    // The melody is never split or folded: a player who cannot reach every note hands it to the band's lead.
    const other = ctx.slotBase === 'B' && src.lead.notes.every((n) => inRange(who.contrast, n[2]))
    line('lead', other ? who.contrast : who.lead, 'legato')
  }
  if (src.counter) line('counter', who.counter, band === 'combo' ? 'legato' : 'staccato')
  if (src.pad) {
    const notes = band === 'combo' ? comp(src.pad, ctx.pulse, bars) : src.pad.notes.map((n) => n.slice())
    for (const n of notes) n[2] = fit(who.pad, n[2])
    const track = { role: 'pad', patch: who.pad, articulation: 'sustain', dynamics: dyn('pad'), notes }
    if (band === 'machine' && ctx.pulse === 'four' && ctx.technique !== 'drop' && ctx.slotBase !== 'C' && ctx.slotBase !== 'T') {
      // The pad makes room for the kick: it dips on every beat and swells back.
      const level = (t) => { let l = track.dynamics[0][1]; for (const d of track.dynamics) if (d[0] <= t) l = d[1]; return l }
      const dips = []
      for (let t = 0; t < bars * TICKS_PER_BAR; t += PPQ) {
        const l = level(t)
        dips.push([t, Math.round(l * 40) / 100], [t + 300, l], [t + 450, l])
      }
      track.dynamics = dips
    }
    tracks.push(track)
  }
  if (src.arp) line('arp', who.arp, 'staccato')
  if (src.bass) line('bass', who.bass, 'legato')
  // A cymbal marks the big arrivals; timpani and bass drum stay with the orchestra.
  if (ctx.technique === 'hit') tracks.push({ role: 'perc', patch: 'cymbal', articulation: 'sustain', notes: [[0, 1500, 60, 72]] })
  else if (ctx.technique === 'riser' || (ctx.slotBase === 'T' && tier >= 1)) tracks.push({ role: 'perc', patch: 'cymbal', articulation: 'tremolo', notes: [[3 * TICKS_PER_BAR, TICKS_PER_BAR, 60, 62]] })
  if (ctx.technique === 'drop') dropToMelody(tracks)
  const out = { ...plan, tracks, space: who.space }
  const rit = RITARDANDO[ctx.slotBase]
  if (rit && band !== 'machine') out.ritardando = rit
  return out
}

