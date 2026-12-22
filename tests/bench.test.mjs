import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createBench, updateBench, benchOff, benchFull, benchAuto, benchLines, histQuantile, parseOff, BENCH_STEPS, BENCH_COLS, OFF_FIELD, OFF_PLACE, OFF_STARS } from '../src/game/bench.js'

test('?off= names map to feature bits', () => {
  assert.equal(parseOff(''), 0)
  assert.equal(parseOff(null), 0)
  assert.equal(parseOff('field'), OFF_FIELD)
  assert.equal(parseOff('place, stars,unknown'), OFF_PLACE | OFF_STARS)
})

test('it goes through every switch in rounds, then lets the quality go', () => {
  const b = createBench()
  const seen = []
  let finished = 0
  let ms = 0
  for (let i = 0; i < 6000 && !b.done; i++) {
    const at = benchAuto(b) ? 'auto' : `${benchOff(b)}${benchFull(b) ? ' full' : ''}`
    if (seen[seen.length - 1] !== at) seen.push(at)
    if (updateBench(b, 16.7)) finished++
    ms += 16.7
  }
  assert.equal(finished, 1)
  const round = BENCH_STEPS.map((s) => `${s.off}${s.full ? ' full' : ''}`)
  assert.deepEqual(seen, [...round, ...round, ...round, 'auto'])
  assert.equal(BENCH_STEPS[0].off, 0)
  assert.ok(ms < 80000, `takes ${ms} ms`)
  assert.equal(benchOff(b), 0)
  assert.equal(benchLines(b).length, 2 + BENCH_STEPS.length + 1)
})

test('percentiles from the histogram match a sorted reference within one bin', () => {
  const vals = []
  let x = 12345
  for (let i = 0; i < 997; i++) {
    x = (x * 1103515245 + 12345) % 2147483648
    vals.push(8 + (x / 2147483648) * 30)
  }
  const hist = new Uint32Array(1000)
  for (const v of vals) hist[Math.floor(v / 0.1)]++
  const sorted = [...vals].sort((a, b) => a - b)
  for (const q of [0.5, 0.95]) {
    const ref = sorted[Math.floor(q * vals.length)]
    assert.ok(Math.abs(histQuantile(hist, vals.length, q) - ref) <= 0.1, `q ${q}`)
  }
  assert.equal(histQuantile(hist, 0, 0.5), -1)
})

test('it measures after the settle, ignores spikes and records GPU and script time', () => {
  const b = createBench({ settleMs: 1000, measureMs: 1000, rounds: 1 })
  // Step 1: settle at 40 ms (ignored), then 16.7 ms frames with a spike; GPU samples every other frame.
  let i = 0
  while (b.step === 0) {
    i++
    const dt = b.t < 1000 ? 40 : i % 50 === 0 ? 900 : 16.7
    updateBench(b, dt, i % 2 ? 1.2 : -1, i % 2 ? 6.4 : -1, 3.1)
  }
  const r = b.results
  assert.ok(Math.abs(r[0] - 16.75) < 0.11, `p50 ${r[0]}`)
  assert.equal(r[2], 0, 'no slow frames: settle and spike ignored')
  assert.ok(r[6] > 20)
  assert.ok(Math.abs(r[4] - 1.25) < 0.11 && Math.abs(r[5] - 6.45) < 0.11 && Math.abs(r[7] - 3.15) < 0.11)
  // Step 2 without GPU timestamps reports n/a.
  while (b.step === 1) updateBench(b, 25)
  assert.equal(r[BENCH_COLS + 2], 1)
  assert.equal(r[BENCH_COLS + 6], 0)
  const lines = benchLines(b)
  assert.match(lines[2], /all on .*16\.\d/)
  assert.match(lines[3], /no colour field .*100%\s+n\/a/)
})

test('the rounds of a step are measured together', () => {
  const b = createBench({ settleMs: 100, measureMs: 1000, rounds: 2 })
  while (!benchAuto(b)) updateBench(b, b.round === 0 ? 10 : 30)
  assert.ok(b.results[3] > 120 && b.results[1] > 29 && b.results[0] < 11)
})
