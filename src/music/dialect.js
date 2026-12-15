import { resolveChord, isDiatonic, degreePc, mod } from './theory.js'
import { chordTick } from './transform.js'
import { TICKS_PER_BAR } from './transport.js'

// Colour cards (docs/design-cards/bands-and-colours.md): the harmony dialect a
// planned phrase speaks. Called dialect in code because "colour" already names
// the orchestra's brass colours. Respells chords; never touches the melody.
// Pure and deterministic, no random draws.

export const DIALECTS = ['romantic', 'extended', 'modal']

// Candidate spellings by chord class, best first.
const SPELLINGS = {
  extended: {
    maj: ['maj9', 'dom9', '69', 'maj7', 'add9'],
    min: ['min9', 'min7'],
    dom: ['dom9'],
    sus: ['7sus4'],
  },
  modal: {
    maj: ['sus2', 'add9', '69'],
    min: ['madd9', 'min7'],
    dom: ['7sus4', 'sus4', 'dom9'],
    sus: [],
  },
}
const CLASS = {
  maj: 'maj', maj7: 'maj', 6: 'maj', 69: 'maj', add9: 'maj', maj9: 'maj',
  min: 'min', min7: 'min', madd9: 'min', min9: 'min',
  dom7: 'dom', dom9: 'dom', sus2: 'sus', sus4: 'sus', '7sus4': 'sus',
}
const MAJOR_SEVENTH = ['maj7', 'maj9']

// Returns a new skeleton in the dialect (the same one for 'romantic').
export function speak(sk, dialect) {
  if (dialect === 'romantic') return sk
  const tonicPc = mod(sk.tonicMidi, 12)
  const pcsOf = (c) => resolveChord(c, tonicPc, sk.mode).pcs
  const end = sk.bars * TICKS_PER_BAR
  const leadIn = (a, b) => sk.lead.filter((n) => n[0] < b && n[0] + n[1] > a)
  const notePc = (n) => degreePc(tonicPc, sk.mode, n[2], n[4] || 0)
  // A respelling must keep every melody note that was a chord tone, and may
  // only add tones of the key.
  const fits = (from, to, a, b) => {
    const old = pcsOf(from)
    const now = pcsOf(to)
    if (!now.every((pc) => old.includes(pc) || isDiatonic(pc, tonicPc, sk.mode))) return false
    for (const n of leadIn(a, b)) {
      const pc = notePc(n)
      if (old.includes(pc) && !now.includes(pc)) return false
      // A major seventh grates against a held root in the melody.
      if (MAJOR_SEVENTH.includes(to.q) && n[1] >= 240 && pc === now[0]) return false
    }
    return true
  }
  const chords = []
  sk.chords.forEach((c, i) => {
    const a = chordTick(c)
    const b = i + 1 < sk.chords.length ? chordTick(sk.chords[i + 1]) : end
    const cls = c.res ? undefined : CLASS[c.q]
    if (!cls) { chords.push({ ...c }); return }
    let out = c
    for (const q of SPELLINGS[dialect][cls]) {
      const to = { ...c, q }
      if (fits(c, to, a, b)) { out = to; break }
    }
    if (dialect === 'extended' && cls === 'dom' && c.deg === 4 && !c.alt && b - a >= TICKS_PER_BAR) {
      // ii before V: the dominant's first half, where the melody allows it.
      const two = { bar: c.bar, deg: 1, q: sk.mode === 'minor' ? 'm7b5' : 'min9' }
      if (c.beat) two.beat = c.beat
      const mid = a + TICKS_PER_BAR / 2
      if (fits(c, two, a, mid)) {
        const beat = (mid % TICKS_PER_BAR) / (TICKS_PER_BAR / 4)
        chords.push(two, { ...out, bar: Math.floor(mid / TICKS_PER_BAR), beat })
        return
      }
    }
    if (dialect === 'modal') {
      // A drone: the tonic in the bass wherever the chord contains it.
      const k = pcsOf(out).indexOf(tonicPc)
      if (k >= 0) out = { ...out, inv: k }
    }
    chords.push({ ...out })
  })
  return { ...sk, chords, rootless: dialect === 'extended' }
}
