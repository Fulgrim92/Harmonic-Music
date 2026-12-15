import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createEngine, enqueueEvents, renderBlock, setRoleMute, setQuality, warmUp, MAX_VOICES, EVENT_CAP } from '../src/audio/engine.js'
import { PATCHES, ROLES, ARTICULATIONS, EVENT_STRIDE, CONTROL_EXPRESSION, CONTROL_SPACE } from '../src/shared/ids.js'
import { clampPatchParams, PATCH_PARAMS } from '../src/audio/patches.js'
import { RANGES } from '../src/music/orchestrator.js'

const SR = 48000
const B = 128
const LEGATO = ARTICULATIONS.indexOf('legato')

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
const note = (start, dur, pitch, vel, patch, role = 0, art = LEGATO) => new Float64Array([start, dur, pitch, vel, patch, role, art])
const activeVoices = (eng) => eng.vState.reduce((a, s) => a + (s !== 0 ? 1 : 0), 0)
const midPitch = (name) => {
  const r = RANGES[name]
  return Math.round((r[0] + r[1]) / 2)
}

// Fundamental by autocorrelation: the first lag whose correlation is close to
// the strongest, so chorus beating or vibrato cannot pull it to a multiple.
function estimatePitch(x, from, len) {
  const corr = new Float64Array(1400)
  let best = 0
  for (let lag = 30; lag < 1400; lag++) {
    let s = 0
    for (let i = 0; i < len; i++) s += x[from + i] * x[from + i + lag]
    corr[lag] = s
    if (s > best) best = s
  }
  for (let lag = 31; lag < 1399; lag++) {
    if (corr[lag] >= 0.85 * best && corr[lag] >= corr[lag - 1] && corr[lag] >= corr[lag + 1]) return SR / lag
  }
  return 0
}

test('warm-up exercises every path and leaves the engine silent and clean', () => {
  const eng = createEngine(SR)
  warmUp(eng)
  assert.equal(eng.evCount, 0)
  assert.equal(eng.vState.reduce((a, x) => a + x, 0), 0)
  assert.equal(eng.stats.maxActive, 0)
  const { L } = render(eng, 0.3)
  assert.equal(peak(L), 0)
})

test('silence without events', () => {
  const { L, R } = render(createEngine(SR), 0.5)
  assert.equal(peak(L), 0)
  assert.equal(peak(R), 0)
})

test('every patch has a recipe and a range', () => {
  assert.equal(PATCH_PARAMS.length, PATCHES.length)
  for (const p of PATCHES) assert.ok(RANGES[p], p)
})

for (const [patch, name] of PATCHES.entries()) {
  test(`${name}: sounds, stays finite and bounded, starts on its sample, frees its voice`, () => {
    const eng = createEngine(SR)
    enqueueEvents(eng, note(300, SR * 0.4, midPitch(name), 100, patch), 1)
    const { L } = render(eng, 7)
    for (let i = 0; i < 300; i++) assert.ok(Math.abs(L[i]) < 1e-9, `silent before onset (sample ${i})`)
    assert.ok(peak(L) > 0.003, `audible (peak ${peak(L).toFixed(4)})`)
    assert.ok(peak(L) < 1)
    assert.equal(eng.stats.nonFinite, 0)
    assert.equal(activeVoices(eng), 0, 'voice freed after release')
  })

  test(`${name}: no click at the onset`, () => {
    const eng = createEngine(SR)
    enqueueEvents(eng, note(0, SR, midPitch(name), 127, patch), 1)
    const { L } = render(eng, 0.08)
    let maxStep = 0
    for (let i = 1; i < L.length; i++) maxStep = Math.max(maxStep, Math.abs(L[i] - L[i - 1]))
    assert.ok(maxStep < 0.2, `largest step ${maxStep.toFixed(3)}`)
  })
}

test('sustained pitched instruments are in tune (within 1.5%)', () => {
  const cases = [['glass_piano', 69], ['harp', 69], ['warm_pad', 57], ['felt_bass', 45], ['violins', 69], ['violas', 62], ['cellos', 50], ['contrabasses', 43],
    ['flute', 76], ['oboe', 69], ['clarinet', 62], ['horn', 57], ['trumpet', 67], ['trombone', 50], ['choir_aah', 62], ['choir_ooh', 62], ['celesta', 72],
    ['epiano', 60], ['vibes', 69], ['upright', 45], ['saw_lead', 69], ['synth_pluck', 69], ['sub_bass', 40]]
  for (const [name, pitch] of cases) {
    const eng = createEngine(SR)
    enqueueEvents(eng, note(0, SR * 2, pitch, 100, PATCHES.indexOf(name)), 1)
    const { L } = render(eng, 1)
    // Measured before vibrato fades in, so the estimate reads the written pitch.
    const f = estimatePitch(L, Math.round(SR * (name === 'warm_pad' ? 0.8 : 0.1)), 4096) // the pad swells for 0.6 s and has no vibrato
    const expect = 440 * Math.pow(2, (pitch - 69) / 12)
    const ratio = f / expect
    assert.ok(Math.abs(ratio - 1) < 0.015 || Math.abs(ratio - 0.5) < 0.008, `${name}: ${f.toFixed(1)} Hz vs ${expect.toFixed(1)} Hz`)
  }
})

test('dynamics: expression and velocity change both loudness and brightness of a sustained voice', () => {
  const level = (vel, expr) => {
    const eng = createEngine(SR)
    enqueueEvents(eng, new Float64Array([0, 1, expr, 0, CONTROL_EXPRESSION, 0, 0]), 1)
    enqueueEvents(eng, note(0, SR * 2, 60, vel, PATCHES.indexOf('horn')), 1)
    const { L } = render(eng, 1)
    let e = 0
    let d = 0
    for (let i = SR * 0.5; i < SR; i++) {
      e += L[i] * L[i]
      d += (L[i] - L[i - 1]) ** 2
    }
    return { rms: Math.sqrt(e), brightness: Math.sqrt(d / e) }
  }
  const soft = level(50, 0.2)
  const loud = level(120, 1)
  assert.ok(loud.rms > soft.rms * 2, 'louder')
  assert.ok(loud.brightness > soft.brightness * 1.3, 'brighter when loud (brass spectrum opens up)')
})

test('a cymbal roll swells over its written duration', () => {
  const eng = createEngine(SR)
  enqueueEvents(eng, note(0, SR, 60, 90, PATCHES.indexOf('cymbal'), 7, ARTICULATIONS.indexOf('tremolo')), 1)
  const { L } = render(eng, 1)
  const rms = (a, b) => Math.sqrt(L.slice(a, b).reduce((s, x) => s + x * x, 0) / (b - a))
  assert.ok(rms(SR * 0.8, SR) > rms(0, SR * 0.2) * 3)
})

test('hall size control lengthens the reverb tail', () => {
  const tail = (space) => {
    const eng = createEngine(SR)
    enqueueEvents(eng, new Float64Array([0, 0, space, 0, CONTROL_SPACE, 0, 0]), 1)
    render(eng, 2) // let the hall glide to its size
    enqueueEvents(eng, note(SR * 2, SR * 0.1, 64, 120, PATCHES.indexOf('celesta')), 1)
    const { L } = render(eng, 4, SR * 2)
    return Math.sqrt(L.slice(SR * 3, SR * 4).reduce((s, x) => s + x * x, 0))
  }
  assert.ok(tail(1) > tail(0) * 2)
})

test('economy quality caps partials but still sounds', () => {
  const eng = createEngine(SR)
  setQuality(eng, 0)
  enqueueEvents(eng, note(0, SR, 55, 100, PATCHES.indexOf('violins')), 1)
  const { L } = render(eng, 0.5)
  assert.ok(peak(L) > 0.003)
  assert.ok(eng.vH.every((h) => h <= 8))
})

test('more notes than voices: voices are stolen, output stays bounded', () => {
  const eng = createEngine(SR)
  const n = MAX_VOICES + 8
  const batch = new Float64Array(n * EVENT_STRIDE)
  for (let i = 0; i < n; i++) batch.set([i * 10, SR, 40 + (i % 40), 127, i % PATCHES.length, 0, LEGATO], i * EVENT_STRIDE)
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
  const batch = new Float64Array(n * EVENT_STRIDE)
  for (let i = 0; i < n; i++) batch.set([SR * 10, 100, 60, 64, 0, 0, LEGATO], i * EVENT_STRIDE)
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

test('muting a role silences it', () => {
  const eng = createEngine(SR)
  setRoleMute(eng, ROLES.indexOf('lead'), true)
  const warm = new Float32Array(B)
  for (let k = 0; k < 40; k++) renderBlock(eng, k * B, warm, null, B)
  enqueueEvents(eng, note(40 * B, SR, 64, 100, 0, ROLES.indexOf('lead')), 1)
  const { L } = render(eng, 0.5, 40 * B)
  assert.equal(peak(L), 0)
})

test('mono output (outR null) and odd block sizes work', () => {
  const eng = createEngine(SR)
  enqueueEvents(eng, note(0, SR, 60, 100, PATCHES.indexOf('choir_aah')), 1)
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
