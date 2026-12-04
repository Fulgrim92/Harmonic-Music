import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createEngine, enqueueEvents, renderBlock, MAX_VOICES, EVENT_CAP } from '../src/audio/engine.js'

const SR = 48000
const B = 128

function render(eng, startFrame, blocks) {
  const L = new Float32Array(B * blocks)
  const R = new Float32Array(B * blocks)
  const bl = new Float32Array(B)
  const br = new Float32Array(B)
  for (let k = 0; k < blocks; k++) {
    renderBlock(eng, startFrame + k * B, bl, br, B)
    L.set(bl, k * B)
    R.set(br, k * B)
  }
  return { L, R }
}

const peak = (a) => a.reduce((m, x) => Math.max(m, Math.abs(x)), 0)

test('silence without events', () => {
  const eng = createEngine(SR)
  const { L, R } = render(eng, 0, 10)
  assert.equal(peak(L), 0)
  assert.equal(peak(R), 0)
})

test('a note starts on its exact sample, sounds, and releases to idle', () => {
  const eng = createEngine(SR)
  enqueueEvents(eng, new Float64Array([300, SR * 0.2, 69, 100]), 1)
  const { L } = render(eng, 0, Math.ceil((SR * 2.5) / B))
  for (let i = 0; i < 300; i++) assert.equal(L[i], 0, `sample ${i} before the onset is silent`)
  assert.notEqual(L[302], 0, 'sound starts at the onset')
  assert.ok(peak(L) > 0.01 && peak(L) < 1)
  assert.equal(eng.stats.nonFinite, 0)
  assert.equal(eng.stats.late, 0)
  assert.equal(eng.vState.reduce((a, s) => a + (s !== 0 ? 1 : 0), 0), 0, 'voice freed after release')
})

test('no click at onset: the attack ramps up', () => {
  const eng = createEngine(SR)
  enqueueEvents(eng, new Float64Array([0, SR, 60, 127]), 1)
  const { L } = render(eng, 0, 4)
  assert.ok(Math.abs(L[1]) < 0.01, 'first samples are tiny')
  let maxStep = 0
  for (let i = 1; i < L.length; i++) maxStep = Math.max(maxStep, Math.abs(L[i] - L[i - 1]))
  assert.ok(maxStep < 0.05, `largest sample-to-sample step ${maxStep}`)
})

test('more notes than voices: voices are stolen, output stays bounded', () => {
  const eng = createEngine(SR)
  const n = MAX_VOICES + 8
  const batch = new Float64Array(n * 4)
  for (let i = 0; i < n; i++) batch.set([i * 10, SR, 40 + i, 127], i * 4)
  enqueueEvents(eng, batch, n)
  const { L, R } = render(eng, 0, 100)
  assert.equal(eng.stats.stolen, 8)
  assert.equal(eng.stats.maxActive, MAX_VOICES)
  assert.ok(peak(L) <= 1 && peak(R) <= 1)
  assert.equal(eng.stats.nonFinite, 0)
})

test('event queue overflow is counted, not thrown', () => {
  const eng = createEngine(SR)
  const n = EVENT_CAP + 5
  const batch = new Float64Array(n * 4)
  for (let i = 0; i < n; i++) batch.set([SR * 10, 100, 60, 64], i * 4)
  enqueueEvents(eng, batch, n)
  assert.equal(eng.evCount, EVENT_CAP)
  assert.equal(eng.stats.dropped, 5)
})

test('late events are counted and still played', () => {
  const eng = createEngine(SR)
  enqueueEvents(eng, new Float64Array([0, SR, 60, 100]), 1)
  const { L } = render(eng, B * 10, 4)
  assert.equal(eng.stats.late, 1)
  assert.ok(peak(L) > 0)
})

test('mono output (outR null) works', () => {
  const eng = createEngine(SR)
  enqueueEvents(eng, new Float64Array([0, SR, 60, 100]), 1)
  const L = new Float32Array(B)
  renderBlock(eng, 0, L, null, B)
  assert.ok(peak(L) > 0)
})
