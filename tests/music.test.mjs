import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRng, rngNext } from '../src/music/rng.js'
import { PPQ, TICKS_PER_BAR, framesPerTick } from '../src/music/transport.js'
import { compilePhrase, EVENT_STRIDE } from '../src/music/score.js'
import { LIBRARY } from '../src/music/library.js'
import { createPlanner, nextPhraseIndex } from '../src/music/planner.js'
import { createScheduler, scheduleUntil } from '../src/music/scheduler.js'

test('rng is deterministic per seed and stays in [0, 1)', () => {
  const a = createRng(42)
  const b = createRng(42)
  const c = createRng(43)
  let differs = false
  for (let i = 0; i < 1000; i++) {
    const x = rngNext(a)
    assert.equal(x, rngNext(b))
    assert.ok(x >= 0 && x < 1)
    if (x !== rngNext(c)) differs = true
  }
  assert.ok(differs, 'different seeds should give different streams')
})

test('transport: one bar at 120 BPM and 48 kHz is two seconds', () => {
  assert.equal(TICKS_PER_BAR, 4 * PPQ)
  assert.equal(framesPerTick(120, 48000) * TICKS_PER_BAR, 96000)
})

test('compilePhrase orders events deterministically and keeps them inside the phrase', () => {
  for (const p of LIBRARY) {
    let prev = -1
    for (let i = 0; i < p.eventCount; i++) {
      const [start, dur, pitch, vel] = p.events.subarray(i * EVENT_STRIDE, i * EVENT_STRIDE + 4)
      assert.ok(start >= prev, 'sorted by start tick')
      prev = start
      assert.ok(Number.isInteger(start) && Number.isInteger(dur) && dur > 0)
      assert.ok(start + dur <= p.lengthTicks + TICKS_PER_BAR / 2, 'ends near the phrase end at the latest')
      assert.ok(pitch >= 0 && pitch <= 127 && vel >= 1 && vel <= 127)
    }
  }
  const plan = {
    bars: 1, bpm: 90,
    chords: [{ bar: 0, pitches: [60, 64] }],
    tracks: [{ notes: [[480, 240, 72, 80], [0, 240, 67, 80]] }],
  }
  const c = compilePhrase(plan)
  assert.deepEqual(Array.from(c.events.subarray(0, 12)), [0, 1920, 60, 38, 0, 1920, 64, 38, 0, 240, 67, 80])
})

test('planner is deterministic for a seed', () => {
  const a = createPlanner(7)
  const b = createPlanner(7)
  for (let i = 0; i < 200; i++) assert.equal(nextPhraseIndex(a), nextPhraseIndex(b))
})

test('scheduler emits ordered, gapless phrases and respects the window and batch cap', () => {
  const sr = 48000
  const s = createScheduler(createPlanner(1), sr, 1000)
  const out = new Float64Array(8 * 4)
  let last = -Infinity
  let total = 0
  for (let until = 1000; until < 1000 + sr * 60; until += sr * 0.025) {
    let n
    do {
      n = scheduleUntil(s, until, out, 8)
      for (let i = 0; i < n; i++) {
        const start = out[i * 4]
        assert.ok(start < until, 'never schedules beyond the window')
        assert.ok(start >= last, 'monotone start frames')
        assert.ok(start >= 1000, 'nothing before the transport start')
        last = start
      }
      total += n
    } while (n === 8)
  }
  assert.ok(total > 0)
  // Phrases are contiguous: 84 BPM, 4 bars = 11.43 s, so 60 s needs 6 phrases.
  assert.equal(s.phrasesStarted, 6)
})

test('scheduler output is identical for the same seed (replay determinism)', () => {
  const run = (seed) => {
    const s = createScheduler(createPlanner(seed), 44100, 0)
    const out = new Float64Array(64 * 4)
    const all = []
    for (let until = 0; until < 44100 * 120; until += 4410) {
      let n
      do {
        n = scheduleUntil(s, until, out, 64)
        all.push(...out.subarray(0, n * 4))
      } while (n === 64)
    }
    return all
  }
  assert.deepEqual(run(3), run(3))
})
