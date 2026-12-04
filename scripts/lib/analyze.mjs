// Objective score diagnostics (design doc §14). They flag defects and compare
// against the random baseline; they cannot certify that music is beautiful.
import { FAMILIES } from '../../src/music/families.js'
import { TICKS_PER_BAR } from '../../src/music/transport.js'

import { degreeToMidi } from '../../src/music/theory.js'

// Recognizable motif statement: four consecutive lead notes whose three
// intervals match the motif's opening intervals within a semitone (so diatonic
// transpositions count; inversions and free variation do not).
function motifIntervals(fam) {
  const p = fam.motifs.a.slice(0, 4).map((d) => degreeToMidi(fam.tonicMidi, fam.mode, d))
  return [p[1] - p[0], p[2] - p[1], p[3] - p[2]]
}

function containsMotif(pitches, ints) {
  outer: for (let i = 0; i + 3 < pitches.length; i++) {
    for (let j = 0; j < 3; j++) {
      const iv = pitches[i + j + 1] - pitches[i + j]
      if (Math.sign(iv) !== Math.sign(ints[j]) || Math.abs(iv - ints[j]) > 1) continue outer
    }
    return true
  }
  return false
}

export function analyzePhrases(phrases) {
  let motifHits = 0
  let leadPhrases = 0
  let strong = 0
  let strongCons = 0
  let leaps = 0
  let intervals = 0
  const fingerprints = new Map()
  const chordGrams = new Set()
  const chordSeq = []
  let longestRun = 1
  let run = 1
  let prevFp = null
  const roleNotes = {}
  let bars = 0
  for (const c of phrases) {
    const plan = c.plan
    bars += plan.bars
    const lead = plan.tracks.find((t) => t.role === 'lead')
    for (const t of plan.tracks) roleNotes[t.role] = (roleNotes[t.role] || 0) + t.notes.length
    const fam = FAMILIES[c.info.family]
    if (lead && lead.notes.length > 2) {
      leadPhrases++
      if (fam && containsMotif(lead.notes.map((n) => n[2]), motifIntervals(fam))) motifHits++
      for (let i = 1; i < lead.notes.length; i++) {
        intervals++
        if (Math.abs(lead.notes[i][2] - lead.notes[i - 1][2]) > 7) leaps++
      }
      for (const n of lead.notes) {
        const off = n[0] % (TICKS_PER_BAR / 2)
        if (off > 24 && off < TICKS_PER_BAR / 2 - 24) continue
        strong++
        const tick = Math.round(n[0] / 120) * 120
        let pcs = []
        for (const ch of plan.chords) if (ch.bar * TICKS_PER_BAR + (ch.beat || 0) * 480 <= tick) pcs = ch.pitches.map((p) => p % 12)
        if (pcs.includes(n[2] % 12)) strongCons++
      }
    }
    const fp = (lead ? lead.notes.map((n) => n[2]).join('.') : '') + '|' + plan.chords.map((x) => x.symbol).join(' ')
    fingerprints.set(fp, (fingerprints.get(fp) || 0) + 1)
    if (fp === prevFp) { run++; longestRun = Math.max(longestRun, run) } else run = 1
    prevFp = fp
    for (const ch of plan.chords) chordSeq.push(ch.symbol)
  }
  for (let i = 0; i + 4 <= chordSeq.length; i++) chordGrams.add(chordSeq.slice(i, i + 4).join(' '))
  const pct = (a, b) => (b ? Math.round((100 * a) / b) : 0)
  let maxRepeat = 0
  for (const v of fingerprints.values()) maxRepeat = Math.max(maxRepeat, v)
  return {
    phrases: phrases.length,
    bars,
    motifRecurrencePct: pct(motifHits, leadPhrases),
    strongBeatConsonancePct: pct(strongCons, strong),
    leadLeapsOverFifthPct: pct(leaps, intervals),
    distinctPhrasePct: pct(fingerprints.size, phrases.length),
    mostRepeatedPhraseCount: maxRepeat,
    longestIdenticalRun: longestRun,
    distinctChord4grams: chordGrams.size,
    notesPerBar: Object.fromEntries(Object.entries(roleNotes).map(([k, v]) => [k, Math.round((v / Math.max(1, bars)) * 10) / 10])),
  }
}
