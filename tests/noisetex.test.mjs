import { test } from 'node:test'
import assert from 'node:assert/strict'
import { bakeNoise, bakeLattice, LATTICE_SIZE, halfBits, halfValue, toHalfArray, NOISE_SIZE } from '../src/gpu/noisetex.js'

test('baked noise is deterministic and stays in 0..1', () => {
  const a = bakeNoise(7)
  const b = bakeNoise(7)
  const c = bakeNoise(8)
  assert.equal(a.length, NOISE_SIZE * NOISE_SIZE)
  assert.deepEqual(a, b)
  assert.notDeepEqual(a, c)
  let lo = 1
  let hi = 0
  for (const v of a) { lo = Math.min(lo, v); hi = Math.max(hi, v) }
  assert.ok(lo >= 0 && hi <= 1, `${lo}..${hi}`)
  assert.ok(hi - lo > 0.8, 'uses most of the range')
})

test('it tiles across the edges and is smooth between neighbours', () => {
  const n = bakeNoise(3)
  const S = NOISE_SIZE
  let maxStep = 0
  let edgeStep = 0
  for (let j = 0; j < S; j++) {
    for (let i = 0; i < S; i++) {
      const v = n[j * S + i]
      const right = n[j * S + ((i + 1) % S)]
      const down = n[((j + 1) % S) * S + i]
      const step = Math.max(Math.abs(right - v), Math.abs(down - v))
      if (i === S - 1 || j === S - 1) edgeStep = Math.max(edgeStep, step)
      else maxStep = Math.max(maxStep, step)
    }
  }
  // 8 texels per lattice cell: neighbours differ by a fraction of the range,
  // and the wrap across the edge is no rougher than the inside.
  assert.ok(maxStep < 0.2, `inside step ${maxStep}`)
  assert.ok(edgeStep <= maxStep + 1e-6, `edge step ${edgeStep}`)
})

test('half floats round-trip within 1e-3', () => {
  for (const x of [0, 1e-6, 0.001, 0.25, 0.4999, 0.5, 0.73, 0.999, 1]) {
    assert.ok(Math.abs(halfValue(halfBits(x)) - x) <= 1e-3 * Math.max(1, x), `${x}`)
  }
  assert.equal(halfBits(1), 0x3c00)
  assert.equal(halfBits(0.5), 0x3800)
  const h = toHalfArray(bakeNoise(1))
  assert.ok(h instanceof Uint16Array && h.length === NOISE_SIZE * NOISE_SIZE)
})

test('the lattice is deterministic, even and independent between channels', () => {
  const a = bakeLattice(48)
  assert.deepEqual(a, bakeLattice(48))
  assert.equal(a.length, LATTICE_SIZE ** 2 * 4)
  const n = a.length / 4
  for (let c = 0; c < 4; c++) {
    let mean = 0
    let cross = 0
    for (let k = 0; k < n; k++) { mean += a[k * 4 + c] / n; cross += (a[k * 4 + c] - 127.5) * (a[k * 4 + ((c + 1) % 4)] - 127.5) / n }
    assert.ok(Math.abs(mean - 127.5) < 1.5, `channel ${c} mean ${mean}`)
    assert.ok(Math.abs(cross) / 5461 < 0.02, `channel ${c} correlation ${cross / 5461}`)
  }
})
