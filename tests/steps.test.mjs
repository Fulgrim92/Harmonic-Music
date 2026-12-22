import { test } from 'node:test'
import assert from 'node:assert/strict'
import { runSteps, runSliced } from '../src/shared/steps.js'
import { toStored, storeSteps } from '../src/audio/sample-loader.js'
import { smithInstall, smithSample, SMITH_NAMES } from '../src/audio/smith.js'

test('sliced work gives the same result and rests between slices', async () => {
  const src = Float32Array.from({ length: 200001 }, (_, i) => 0.8 * Math.sin(i * 0.031) * Math.cos(i * 0.0007))
  let clock = 0
  let rests = 0
  const sliced = await runSliced(storeSteps(src, 48000, 32000), () => (clock += 2), async () => { rests++ })
  assert.deepEqual(sliced, toStored(src, 48000, 32000))
  assert.ok(rests > 5, `${rests} rests`)
})

test('no step of the sample conversion covers more than a short stretch', () => {
  let steps = 0
  const g = storeSteps(new Float32Array(1 << 20), 48000, 32000)
  while (!g.next().done) steps++
  assert.ok(steps >= 100, `${steps} steps for 22 s of sound`)
  assert.equal(runSteps(storeSteps(new Float32Array(0), 32000, 32000)).length, 0)
})

test('the smith installs the same sounds, a layer at a time', () => {
  const got = []
  const queue = []
  smithInstall({ postMessage: (m) => got.push(m) }, (f) => queue.push(f))
  let turns = 0
  while (queue.length) { queue.shift()(); turns++ }
  assert.equal(got.length, SMITH_NAMES.length)
  assert.ok(turns > 2 * SMITH_NAMES.length)
  SMITH_NAMES.forEach((n, k) => assert.deepEqual(got[k].data, smithSample(n).data, n))
})
