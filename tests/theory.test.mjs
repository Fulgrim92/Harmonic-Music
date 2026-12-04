import { test } from 'node:test'
import assert from 'node:assert/strict'
import { degreeToMidi, resolveChord, diatonicQuality, voiceChord, nearestPcPitch, isDiatonic } from '../src/music/theory.js'

test('degreeToMidi walks the mode across octaves', () => {
  // D Dorian from D4 = 62: D E F G A B C D
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7].map((d) => degreeToMidi(62, 'dorian', d)), [62, 64, 65, 67, 69, 71, 72, 74])
  assert.equal(degreeToMidi(62, 'dorian', -1), 60)
  assert.equal(degreeToMidi(59, 'minor', 6, 1), 70, 'raised seventh in B minor is A-sharp')
})

test('diatonic qualities match the modes', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6].map((d) => diatonicQuality('major', d, true)), ['maj7', 'min7', 'min7', 'maj7', 'dom7', 'min7', 'm7b5'])
  assert.equal(diatonicQuality('dorian', 3, false), 'maj', 'Dorian IV is major')
  assert.equal(diatonicQuality('minor', 4, false), 'min', 'natural minor v is minor')
})

test('resolveChord spells symbols in the key and handles inversions and borrowed chords', () => {
  assert.equal(resolveChord({ deg: 3, q: 'maj9' }, 3, 'major').symbol, 'Abmaj9')
  assert.equal(resolveChord({ deg: 3, q: 'm6' }, 3, 'major').symbol, 'Abm6')
  assert.equal(resolveChord({ deg: 5, alt: -1, q: 'maj7' }, 2, 'dorian').symbol, 'Bbmaj7')
  const inv = resolveChord({ deg: 0, q: 'maj', inv: 1 }, 0, 'major')
  assert.equal(inv.symbol, 'C/E')
  assert.equal(inv.bassPc, 4)
  assert.deepEqual(resolveChord({ deg: 0, q: 'add9' }, 11, 'minor').pcs, [11, 3, 6, 1], 'Picardy B major add9')
})

test('voiceChord stays in range, avoids low clusters and moves smoothly', () => {
  const cmaj7 = [0, 4, 7, 11]
  const a = voiceChord(cmaj7, null, { lo: 50, hi: 77 })
  assert.equal(a.length, 4)
  for (const p of a) assert.ok(p >= 50 && p <= 77)
  for (let i = 1; i < a.length; i++) {
    assert.ok(a[i] - a[i - 1] <= 12)
    if (a[i - 1] < 55) assert.ok(a[i] - a[i - 1] >= 3, 'no muddy low cluster')
  }
  const fmaj7 = [5, 9, 0, 4]
  const b = voiceChord(fmaj7, a, { lo: 50, hi: 77 })
  const motion = b.reduce((s, p, i) => s + Math.abs(p - a[i]), 0)
  assert.ok(motion <= 8, `common-tone voice leading, total motion ${motion}`)
  const five = voiceChord([2, 5, 9, 0, 4], null, { lo: 50, hi: 77, maxVoices: 4 })
  assert.equal(five.length, 4)
  assert.ok(!five.some((p) => p % 12 === 9), 'drops the fifth first')
})

test('nearestPcPitch and isDiatonic', () => {
  assert.equal(nearestPcPitch(61, [0, 4, 7]), 60)
  assert.equal(nearestPcPitch(66, [0, 4, 7]), 67)
  assert.ok(isDiatonic(11, 2, 'dorian'))
  assert.ok(!isDiatonic(10, 2, 'dorian'))
})
