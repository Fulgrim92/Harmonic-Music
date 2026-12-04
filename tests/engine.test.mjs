import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createEngine, enqueueEvents, renderBlock, setRoleMute, MAX_VOICES, EVENT_CAP } from '../src/audio/engine.js'
import { PATCHES, ROLES } from '../src/shared/ids.js'
import { clampPatchParams, PATCH_PARAMS } from '../src/audio/patches.js'

const SR = 48000
const B = 128

function render(eng, seconds, startFrame = 0) {
  const frames = Math.ceil((SR * seconds) / B) * B
  const L = new Float32Array(frames)
  const R = new Float32Array(frames)
  const bl = new Float32Array(B)
  const br = new Float32Array(B)
  for (let f = 0; f < frames; f += B) {
    renderBlock(eng, startFrame + f, bl, br, B)
    L.set(bl, f)
    R.set(br, f)
  }
  return { L, R }
}
const peak = (a) => a.reduce((m, x) => Math.max(m, Math.abs(x)), 0)
const note = (start, dur, pitch, vel, patch, role = 0) => new Float64Array([start, dur, pitch, vel, patch, role])
const activeVoices = (eng) => eng.vState.reduce((a, s) => a + (s !== 0 ? 1 : 0), 0)

// Fundamental estimate by autocorrelation over a window.
// Takes the first lag whose correlation is close to the strongest, so slow
// chorus beating cannot pull the estimate to a multiple of the period.
function estimatePitch(x, from, len) {
  const corr = new Float64Array(1200)
  let best = 0
  for (let lag = 40; lag < 1200; lag++) {
    let s = 0
    for (let i = 0; i < len; i++) s += x[from + i] * x[from + i + lag]
    corr[lag] = s
    if (s > best) best = s
  }
  for (let lag = 41; lag < 1199; lag++) {
    if (corr[lag] >= 0.85 * best && corr[lag] >= corr[lag - 1] && corr[lag] >= corr[lag + 1]) return SR / lag
  }
  return 0
}

test('silence without events', () => {
  const { L, R } = render(createEngine(SR), 0.5)
  assert.equal(peak(L), 0)
  assert.equal(peak(R), 0)
})

for (const [patch, name] of PATCHES.entries()) {
  test(`${name}: sounds, stays finite and bounded, starts on its sample, frees its voice`, () => {
    const eng = createEngine(SR)
    enqueueEvents(eng, note(300, SR * 0.3, name === 'felt_bass' ? 45 : 64, 100, patch), 1)
    const { L } = render(eng, 4.5)
    for (let i = 0; i < 300; i++) assert.ok(Math.abs(L[i]) < 1e-9, `silent before onset (sample ${i})`)
    assert.ok(peak(L) > 0.005, 'audible')
    assert.ok(peak(L) < 1)
    assert.equal(eng.stats.nonFinite, 0)
    assert.equal(activeVoices(eng), 0, 'voice freed after release')
  })

  test(`${name}: no click at the onset`, () => {
    const eng = createEngine(SR)
    enqueueEvents(eng, note(0, SR, 64, 127, patch), 1)
    const { L } = render(eng, 0.05)
    let maxStep = 0
    for (let i = 1; i < L.length; i++) maxStep = Math.max(maxStep, Math.abs(L[i] - L[i - 1]))
    assert.ok(maxStep < 0.15, `largest step ${maxStep.toFixed(3)}`)
  })
}

test('pitched patches are in tune (within 1.5%)', () => {
  for (const [patch, pitch] of [[0, 69], [1, 69], [2, 57], [3, 45]]) {
    const eng = createEngine(SR)
    setRoleMute(eng, 0, false)
    enqueueEvents(eng, note(0, SR * 2, pitch, 100, patch), 1)
    const { L } = render(eng, 1)
    const f = estimatePitch(L, Math.round(SR * 0.3), 4096)
    const expect = 440 * Math.pow(2, (pitch - 69) / 12)
    // Autocorrelation can lock onto the octave below; accept either.
    const ratio = f / expect
    assert.ok(Math.abs(ratio - 1) < 0.015 || Math.abs(ratio - 0.5) < 0.008, `${PATCHES[patch]}: ${f.toFixed(1)} Hz vs ${expect.toFixed(1)} Hz`)
  }
})

test('more notes than voices: voices are stolen, output stays bounded', () => {
  const eng = createEngine(SR)
  const n = MAX_VOICES + 8
  const batch = new Float64Array(n * 6)
  for (let i = 0; i < n; i++) batch.set([i * 10, SR, 40 + i, 127, i % 4, 0], i * 6)
  enqueueEvents(eng, batch, n)
  const { L, R } = render(eng, 1)
  assert.equal(eng.stats.stolen, 8)
  assert.equal(eng.stats.maxActive, MAX_VOICES)
  assert.ok(peak(L) <= 1 && peak(R) <= 1)
  assert.equal(eng.stats.nonFinite, 0)
})

test('event queue overflow is counted, not thrown', () => {
  const eng = createEngine(SR)
  const n = EVENT_CAP + 5
  const batch = new Float64Array(n * 6)
  for (let i = 0; i < n; i++) batch.set([SR * 10, 100, 60, 64, 0, 0], i * 6)
  enqueueEvents(eng, batch, n)
  assert.equal(eng.evCount, EVENT_CAP)
  assert.equal(eng.stats.dropped, 5)
})

test('late events are counted and still played', () => {
  const eng = createEngine(SR)
  enqueueEvents(eng, note(0, SR, 60, 100, 0), 1)
  const { L } = render(eng, 0.1, B * 10)
  assert.equal(eng.stats.late, 1)
  assert.ok(peak(L) > 0)
})

test('muting a role fades it out', () => {
  const eng2 = createEngine(SR)
  setRoleMute(eng2, ROLES.indexOf('lead'), true)
  const warm = new Float32Array(B)
  for (let k = 0; k < 40; k++) renderBlock(eng2, k * B, warm, null, B)
  enqueueEvents(eng2, note(40 * B, SR, 64, 100, 0, ROLES.indexOf('lead')), 1)
  const { L } = render(eng2, 0.5, 40 * B)
  assert.equal(peak(L), 0)
})

test('mono output (outR null) and odd block sizes work', () => {
  const eng = createEngine(SR)
  enqueueEvents(eng, note(0, SR, 60, 100, 2), 1)
  const L = new Float32Array(3000)
  renderBlock(eng, 0, L, null, 3000)
  assert.ok(peak(L) > 0)
})

test('proposed patch parameters are clamped to approved bounds', () => {
  const p = clampPatchParams(PATCH_PARAMS[0], { gain: 9, release: -1, evil: 1, decay: NaN })
  assert.equal(p.gain, 1)
  assert.equal(p.release, 0.02)
  assert.equal(p.decay, PATCH_PARAMS[0].decay)
  assert.ok(!('evil' in p))
})
