import { test } from 'node:test'
import assert from 'node:assert/strict'
import { kitChecks, drumChecks, leadChecks } from '../scripts/lib/audio-checks.mjs'
import { createRng, rngNext } from '../src/music/rng.js'
import { fft, pitchOf, onsetFlux, onsetNear, zeroCrossHz, defects, spectrogramPng } from '../scripts/lib/audio-analysis.mjs'

// The audio check (scripts/audio-check.mjs): the measuring tools are tested on
// signals with known answers, then the rendered audio is held to the score.
// Synthesized orchestra only, so the result does not depend on the sample pack.

const SR = 48000
const sine = (hz, seconds, amp = 0.5) => Float32Array.from({ length: Math.round(SR * seconds) }, (_, i) => amp * Math.sin((2 * Math.PI * hz * i) / SR))

test('the measuring tools give known answers on known signals', () => {
  const re = new Float64Array(1024)
  const im = new Float64Array(1024)
  for (let i = 0; i < 1024; i++) re[i] = Math.cos((2 * Math.PI * 32 * i) / 1024)
  fft(re, im)
  let top = 0
  for (let i = 1; i < 512; i++) if (Math.hypot(re[i], im[i]) > Math.hypot(re[top], im[top])) top = i
  assert.equal(top, 32)
  for (const hz of [82.4, 220, 440, 1318.5]) assert.ok(Math.abs(pitchOf(sine(hz, 0.3), SR, 2000, 4096) / hz - 1) < 0.01, `pitch ${hz}`)
  const rng = createRng(7)
  assert.equal(pitchOf(Float32Array.from({ length: 9000 }, () => rngNext(rng) - 0.5), SR, 0, 4096), 0, 'noise has no pitch')
  assert.ok(Math.abs(zeroCrossHz(sine(100, 0.5), SR, 0, 24000) - 100) < 1)
  // A click at a known sample is found there, and nowhere else.
  const x = new Float32Array(SR)
  for (let i = 0; i < 400; i++) x[20000 + i] = 0.5 * Math.exp(-i / 60) * (i % 2 ? 1 : -1)
  const o = onsetFlux(x)
  const hit = onsetNear(o, 20000, SR)
  assert.ok(hit.found && Math.abs(hit.offsetMs) <= 4, `offset ${hit.offsetMs}`)
  assert.ok(!onsetNear(o, 40000, SR).found)
  // Defects are seen.
  const clip = sine(440, 0.5, 1.2).map((v) => Math.max(-1, Math.min(1, v)))
  assert.ok(defects(clip, clip, SR).clipped > 0)
  const clean = sine(440, 0.5, 0.3)
  const d = defects(clean, clean, SR)
  assert.equal(d.clipped, 0)
  assert.ok(Math.abs(d.balanceDb) < 0.01 && d.dcDb < -60)
  const png = spectrogramPng(clean, SR, { width: 64, height: 32, size: 1024 })
  assert.deepEqual([...png.subarray(1, 4)], [80, 78, 71])
})

test('the kit: nothing defective, and the kick falls in pitch', () => {
  const { rows } = kitChecks()
  assert.deepEqual(rows.filter((r) => r.status === 'FAIL'), [])
  assert.equal(rows.find((r) => r.check === 'kick: pitch drop').status, 'PASS')
  assert.equal(rows.find((r) => r.check === 'hat: brightness').status, 'PASS')
  // The check has teeth: a low tone that only fades is not accepted as a kick.
  const flat = sine(50, 0.5).map((v, i) => v * Math.exp(-i / 4000))
  assert.ok(zeroCrossHz(flat, SR, 48, 960) / zeroCrossHz(flat, SR, 3840, 7680) < 1.25)
})

test('the rendered drums are where the score puts them, with the scored swing', () => {
  for (const pulse of ['swing', 'four', 'half']) {
    const { rows } = drumChecks(pulse, { seconds: 26 })
    for (const r of rows) assert.notEqual(r.status, 'FAIL', `${r.check}: ${r.value}`)
    assert.ok(rows.length >= (pulse === 'four' ? 2 : 3))
  }
  assert.equal(drumChecks('straight', { seconds: 14 }).rows[0].status, 'PASS')
})

test('the rendered melody plays the scored pitches', () => {
  for (const pulse of ['straight', 'swing']) {
    const { rows } = leadChecks(pulse, { seconds: 26 })
    assert.equal(rows[0].status, 'PASS', rows[0].value)
  }
})
