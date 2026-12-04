import { test } from 'node:test'
import assert from 'node:assert/strict'
import { harmonyVoices, paceFor, easeFlow, moodAfterCatch, moodAfterMiss, moodIdle, PACE_MAX, COMBO_FULL } from '../src/game/flow.js'

const CHORDS = [[0, 4, 7], [9, 0, 4], [2, 5, 9, 0], [7, 11, 2, 5]]

test('voices are chord tones on the chosen side, more with the combo', () => {
  const out = new Float32Array(6)
  for (const pcs of CHORDS) {
    for (let melody = 55; melody <= 88; melody++) {
      for (const below of [false, true]) {
        for (const [combo, want] of [[1, 1], [4, 2], [8, 3]]) {
          const n = harmonyVoices(melody, pcs, combo, 0.5, below, out)
          assert.ok(n <= want && n >= 1, `count ${n}`)
          if (melody >= 60 && melody <= 80) assert.equal(n, want, `melody ${melody} combo ${combo} below ${below}`)
          for (let k = 0; k < n; k++) {
            const p = out[k * 2]
            assert.ok(pcs.includes(((p % 12) + 12) % 12), `chord tone ${p}`)
            assert.ok(below ? p < melody : p > melody, `side: ${p} vs ${melody}`)
            assert.ok(p >= 36 && p <= 96)
          }
          if (n >= 2) assert.ok(below ? out[2] < out[0] : out[2] > out[0], 'second voice further out')
        }
      }
    }
  }
})

test('accuracy sets the velocity; later voices are quieter', () => {
  const out = new Float32Array(6)
  harmonyVoices(72, [0, 4, 7], 8, 0, false, out)
  const soft = out[1]
  harmonyVoices(72, [0, 4, 7], 8, 1, false, out)
  assert.ok(out[1] > soft)
  assert.equal(out[1], 76)
  assert.equal(soft, 52)
  assert.ok(out[3] < out[1] && out[5] < out[3])
})

test('pace rises with the flow and eases back after a miss without jumping', () => {
  assert.equal(paceFor(0), 0)
  assert.equal(paceFor(1), PACE_MAX)
  let flow = 0
  for (let i = 0; i < 300; i++) flow = easeFlow(flow, COMBO_FULL, 1 / 60)
  assert.ok(flow > 0.95, `up ${flow}`)
  let prev = flow
  let maxStep = 0
  for (let i = 0; i < 60; i++) {
    flow = easeFlow(flow, 0, 1 / 60)
    maxStep = Math.max(maxStep, prev - flow)
    prev = flow
  }
  assert.ok(flow > 0.4, `one second after a miss the pace is still high (${flow})`)
  assert.ok(maxStep < 0.02, 'no jump')
  for (let i = 0; i < 600; i++) flow = easeFlow(flow, 0, 1 / 60)
  assert.ok(flow < 0.05)
})

test('mood follows the rate of success over the last notes', () => {
  let m = 0
  for (let i = 0; i < 20; i++) m = moodAfterCatch(m, 1)
  assert.ok(m > 0.85, `all perfect ${m}`)
  for (let i = 0; i < 20; i++) m = moodAfterMiss(m)
  assert.ok(m < -0.7, `all missed ${m}`)
  // Half caught (well), half missed: about neutral.
  m = 0
  for (let i = 0; i < 60; i++) m = i % 2 ? moodAfterCatch(m, 0.9) : moodAfterMiss(m)
  assert.ok(Math.abs(m) < 0.2, `mixed ${m}`)
  // Idle drifts back to neutral slowly.
  m = -0.8
  for (let i = 0; i < 60 * 30; i++) m = moodIdle(m, 1 / 60)
  assert.ok(m > -0.25 && m < -0.1, `after 30 s idle ${m}`)
})
