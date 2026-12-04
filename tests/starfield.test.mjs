import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ACTION_HARMONY, ACTION_STRIDE, HORIZON_CLIP_Y, perspective } from '../src/game/world.js'
import { createStarfield, updateStarfield, writeStars, STAR_N, KIND_STAR } from '../src/game/starfield.js'

const SR = 48000
const p0 = perspective(0)
const clipY = (y) => HORIZON_CLIP_Y + (y * 0.75 - 0.05) * p0

function harmony(sf, frame, pitch, cx = 0.2, cy = -0.3) {
  const w = { actionCount: 1, actions: new Float64Array(ACTION_STRIDE), cx, cy }
  w.actions[0] = ACTION_HARMONY
  w.actions[1] = frame
  w.actions[2] = pitch
  updateStarfield(sf, w)
}

function stars(sf, now) {
  const out = new Float32Array(STAR_N * 12)
  const n = writeStars(sf, now, out, STAR_N, 1, 1, 1, 0.5, 0.5, 3)
  return Array.from({ length: n }, (_, i) => out.subarray(i * 12, i * 12 + 12))
}

test('a harmony launches a star on its note, from the touch, into the sky', () => {
  const sf = createStarfield({ sampleRate: SR })
  harmony(sf, SR, 70, 0.2, -0.3)
  assert.equal(stars(sf, SR - 100).length, 0, 'nothing before the note')
  const [s0] = stars(sf, SR)
  assert.ok(Math.abs(s0[0] - 0.2) < 1e-6 && Math.abs(s0[1] + 0.3) < 1e-6, 'starts at the touch')
  assert.equal(s0[8], KIND_STAR)
  const [s1] = stars(sf, SR + 3 * SR)
  assert.ok(clipY(s1[1]) > HORIZON_CLIP_Y + 0.15, 'lands above the horizon')
  assert.ok(s1[3] < s0[3], 'smaller once settled')
})

test('higher notes sit higher in the sky', () => {
  const sf = createStarfield({ sampleRate: SR })
  for (let k = 0; k < 20; k++) harmony(sf, 0, k % 2 ? 88 : 52)
  const list = stars(sf, 10 * SR)
  const hi = list.filter((_, i) => i % 2).map((s) => clipY(s[1]))
  const lo = list.filter((_, i) => !(i % 2)).map((s) => clipY(s[1]))
  assert.ok(Math.min(...hi) > Math.max(...lo), 'every high note above every low one')
})

test('the sky keeps the newest 48 and the oldest fade; output is finite and deterministic', () => {
  const run = () => {
    const sf = createStarfield({ sampleRate: SR })
    for (let k = 0; k < 130; k++) harmony(sf, k * SR * 0.25, 50 + (k * 7) % 40)
    return stars(sf, 60 * SR).map((s) => Array.from(s))
  }
  const list = run()
  assert.equal(list.length, STAR_N)
  for (const s of list) for (const v of s) assert.ok(Number.isFinite(v))
  assert.ok(list[0][7] < list[STAR_N - 1][7] * 0.3, 'the oldest is dim')
  for (const s of list) assert.ok(Math.abs(s[0] * p0 * 0.85) <= 0.9, 'inside the view')
  assert.deepEqual(run(), list)
})

test('each star takes the colour of its pitch class', () => {
  const sf = createStarfield({ sampleRate: SR })
  for (const p of [60, 72, 67, 64]) harmony(sf, 0, p) // C, C, G, E
  const out = new Float32Array(STAR_N * 12)
  const n = writeStars(sf, 5 * SR, out, STAR_N, 1, 1, 1, 0.5, 1, 0, 1)
  assert.equal(n, 4)
  const rgb = (i) => Array.from(out.subarray(i * 12 + 4, i * 12 + 7))
  assert.deepEqual(rgb(0), rgb(1), 'both Cs alike')
  assert.notDeepEqual(rgb(0), rgb(2))
  assert.notDeepEqual(rgb(2), rgb(3))
  assert.ok(rgb(0)[0] > rgb(0)[2], 'C is red')
})
