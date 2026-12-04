import { test } from 'node:test'
import assert from 'node:assert/strict'
import { validatePhrase, checkStructure } from '../src/music/validator.js'

// The design doc §6.1 example passage, verbatim.
const EXAMPLE = {
  version: 1, stateRevision: 12, startBar: 32, bars: 4, ppq: 480, meter: [4, 4], bpm: 84, tonicMidi: 62, mode: 'dorian',
  motifId: 'river-a', formRole: 'answer', tension: [0.25, 0.48, 0.35, 0.18],
  chords: [
    { bar: 0, symbol: 'Dm9', pitches: [53, 57, 60, 64] },
    { bar: 1, symbol: 'G6', pitches: [55, 59, 62, 64] },
    { bar: 2, symbol: 'Dm9', pitches: [53, 57, 60, 64] },
    { bar: 3, symbol: 'Cadd9', pitches: [55, 60, 62, 64] },
  ],
  tracks: [
    { role: 'bass', patch: 'felt_bass', notes: [[0, 1440, 38, 64], [1920, 1440, 43, 61], [3840, 1440, 38, 66], [5760, 1440, 36, 57]] },
    { role: 'lead', patch: 'glass_piano', notes: [[0, 720, 69, 75], [960, 480, 72, 69], [1440, 420, 76, 77], [1920, 720, 74, 72], [2880, 480, 71, 66], [3360, 420, 69, 63], [3840, 720, 69, 70], [4800, 480, 72, 67], [5280, 420, 76, 74], [5760, 960, 74, 64], [6960, 720, 67, 56]] },
  ],
  transition: { nextIntent: 'return_to_tonic', worldCue: 'river_to_crystal' },
}
const clone = () => structuredClone(EXAMPLE)

test('the design doc example passes structurally and musically', () => {
  const r = validatePhrase(clone(), { revision: 12, startBar: 32 })
  assert.equal(r.ok, true, r.errors.join('; '))
})

test('rejects malformed and unsafe input', () => {
  assert.equal(validatePhrase('{not json').ok, false)
  assert.equal(validatePhrase('x'.repeat(70000)).ok, false)
  const cases = [
    ['unknown property', (p) => { p.script = 'alert(1)' }],
    ['non-integer tick', (p) => { p.tracks[1].notes[0][0] = 10.5 }],
    ['pitch out of range', (p) => { p.tracks[1].notes[0][2] = 130 }],
    ['velocity zero', (p) => { p.tracks[1].notes[0][3] = 0 }],
    ['negative duration', (p) => { p.tracks[1].notes[0][1] = -5 }],
    ['start beyond phrase', (p) => { p.tracks[1].notes.push([8000, 100, 69, 60]) }],
    ['unknown patch', (p) => { p.tracks[1].patch = 'https://example.com/sample.wav' }],
    ['unknown mode', (p) => { p.mode = 'phrygian-dominant' }],
    ['non-finite bpm', (p) => { p.bpm = Infinity }],
    ['bad meter', (p) => { p.meter = [7, 8] }],
    ['tension length', (p) => { p.tension = [0.5] }],
  ]
  for (const [name, mutate] of cases) {
    const p = clone()
    mutate(p)
    assert.equal(validatePhrase(p).ok, false, name)
  }
})

test('rejects stale revisions and wrong boundaries', () => {
  assert.match(validatePhrase(clone(), { revision: 13 }).errors[0], /stale/)
  assert.match(validatePhrase(clone(), { startBar: 36 }).errors[0], /boundary/)
})

test('rejects excessive polyphony', () => {
  const p = clone()
  const notes = []
  for (let i = 0; i < 12; i++) notes.push([0, 1920, 50 + i * 2, 40])
  p.tracks.push({ role: 'pad', patch: 'warm_pad', notes })
  const r = validatePhrase(p)
  assert.equal(r.ok, false)
  assert.ok(r.errors.some((e) => /simultaneous/.test(e)))
})

test('rejects incoherent harmony but keeps intentional, resolved dissonance', () => {
  const chromatic = clone()
  chromatic.tracks[1].notes = chromatic.tracks[1].notes.map((n, i) => [n[0], n[1], 61 + (i % 2) * 7, n[3]]) // C#/G# everywhere
  assert.equal(validatePhrase(chromatic).ok, false)
  // A suspension: E over Dm (bar 0) is a chord tone; add an appoggiatura G# -> A resolving by step.
  const resolved = clone()
  resolved.tracks[1].notes.splice(0, 1, [0, 240, 68, 70], [240, 480, 69, 72])
  const r = validatePhrase(resolved)
  assert.equal(r.ok, true, r.errors.join('; '))
})

test('repairs duplicates and over-long notes deterministically', () => {
  const p = clone()
  p.tracks[1].notes.push([0, 720, 69, 75])
  p.tracks[1].notes.push([6960, 2000, 69, 56])
  const r = validatePhrase(p)
  assert.equal(r.ok, true, r.errors.join('; '))
  assert.ok(r.repairs.some((x) => /duplicate/.test(x)))
  assert.ok(r.repairs.some((x) => /trimmed/.test(x)))
  assert.ok(r.plan.tracks[1].notes.every((n) => n[0] + n[1] <= 4 * 1920))
})

test('checkStructure lists every missing field', () => {
  const errs = checkStructure({ version: 1 })
  assert.ok(errs.length >= 10)
})
