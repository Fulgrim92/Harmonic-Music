import { TICKS_PER_BAR, PPQ } from './transport.js'
import { nearestPcPitch } from './theory.js'
import { tickWarp } from './score.js'
import { SMITH_ROOT, SMITH_GATHER } from '../shared/ids.js'

// Turning points in the band's own material (docs/design-cards/sound-smith.md):
// a strike where the music arrives, and the air drawn in before it. Written
// into the score like any percussion. Pure, deterministic, no random draws.

export const STRIKE_MATERIAL = { orchestra: 'light', combo: 'wood', machine: 'arc' }

const NOTE_PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }

// The root of a chord symbol. A plan's chord pitches are sorted, so the lowest
// of them is not the root.
export function symbolRoot(symbol) {
  const shift = symbol[1] === '#' ? 1 : symbol[1] === 'b' ? 11 : 0
  return (NOTE_PC[symbol[0]] + shift) % 12
}

// The chord root sounding at a tick, in the octave the sounds were made in.
function strikePitch(plan, tick) {
  let c = plan.chords[0]
  for (const ch of plan.chords) if (ch.bar * TICKS_PER_BAR + (ch.beat || 0) * PPQ <= tick) c = ch
  return nearestPcPitch(SMITH_ROOT, [symbolRoot(c.symbol)])
}

// ctx: { technique, slotBase, arrive }. arrive: a style card is new with this
// phrase. A big arrival is struck hard, a new card more softly.
export function strikeFinish(plan, band, ctx) {
  if (ctx.technique === 'drop') return plan
  const material = STRIKE_MATERIAL[band]
  if (ctx.technique === 'hit' || ctx.arrive) {
    plan.tracks.push({ role: 'perc', patch: `strike_${material}`, articulation: 'marcato', notes: [[0, TICKS_PER_BAR, strikePitch(plan, 0), ctx.technique === 'hit' ? 104 : 84]] })
  }
  // Before an arrival; more softly at the end of the quiet way between two realms.
  if (ctx.technique === 'riser' || ctx.slotBase === 'T') {
    const end = plan.bars * TICKS_PER_BAR
    const pitch = strikePitch(plan, end - 1)
    // A sampler plays higher notes faster, so their breath is shorter.
    const seconds = SMITH_GATHER / Math.pow(2, (pitch - SMITH_ROOT) / 12)
    // Counted back from the bar line, through the last bar's slowing down.
    const warp = tickWarp(plan)
    let start = end
    while (start > 0 && ((warp(end) - warp(start)) * 60) / (plan.bpm * PPQ) < seconds) start--
    plan.tracks.push({ role: 'perc', patch: `gather_${material}`, articulation: 'marcato', notes: [[start, end - start, pitch, ctx.technique === 'riser' ? 112 : 44]] })
  }
  return plan
}
