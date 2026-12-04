import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRng, rngNext } from '../src/music/rng.js'
import { PPQ, TICKS_PER_BAR, framesPerTick } from '../src/music/transport.js'
import { compilePhrase } from '../src/music/score.js'
import { EVENT_STRIDE } from '../src/shared/ids.js'
import { createDirector, nextCompiled } from '../src/music/director.js'
import { createScheduler, scheduleUntil, soundingAt } from '../src/music/scheduler.js'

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
  assert.ok(differs)
})

test('transport: one bar at 120 BPM and 48 kHz is two seconds', () => {
  assert.equal(TICKS_PER_BAR, 4 * PPQ)
  assert.equal(framesPerTick(120, 48000) * TICKS_PER_BAR, 96000)
})

test('compilePhrase orders events deterministically with patch and role ids', () => {
  const plan = {
    bars: 1, bpm: 90, startBar: 0,
    chords: [{ bar: 0, symbol: 'C', pitches: [60, 64, 67] }],
    tracks: [
      { role: 'pad', patch: 'warm_pad', notes: [[0, 1920, 64, 40], [0, 1920, 60, 40]] },
      { role: 'lead', patch: 'glass_piano', notes: [[480, 240, 72, 80], [0, 240, 67, 80]] },
    ],
  }
  const c = compilePhrase(plan)
  assert.equal(c.eventCount, 4)
  // Same tick: lead (role 0) before pad (role 2), then by pitch.
  // [start, dur, pitch, vel, patch, role, articulation]; lead defaults to legato (1), pad to sustain (0).
  assert.deepEqual(Array.from(c.events.subarray(0, EVENT_STRIDE)), [0, 240, 67, 80, 0, 0, 1])
  assert.deepEqual(Array.from(c.events.subarray(EVENT_STRIDE, 2 * EVENT_STRIDE)), [0, 1920, 60, 40, 2, 2, 0])
  assert.equal(c.chordTimeline[0].symbol, 'C')
})

test('scheduler emits ordered events within the window and tracks what is sounding', () => {
  const sr = 48000
  const d = createDirector({ seed: 1 })
  const s = createScheduler(() => nextCompiled(d), sr, 1000)
  const out = new Float64Array(8 * EVENT_STRIDE)
  let last = -Infinity
  for (let until = 1000; until < 1000 + sr * 40; until += sr * 0.025) {
    let n
    do {
      n = scheduleUntil(s, until, out, 8)
      for (let i = 0; i < n; i++) {
        const start = out[i * EVENT_STRIDE]
        assert.ok(start < until && start >= last && start >= 1000)
        last = start
      }
    } while (n === 8)
  }
  // Lumen at 76 BPM: 4 bars = 12.63 s, so 40 s spans 4 phrases.
  assert.equal(s.phrasesStarted, 4)
  // The scheduler remembers the two newest phrases (enough for 'what is sounding now').
  const newest = s.history[1]
  const now = soundingAt(s, newest.start + sr * 0.5)
  assert.equal(now.phrase, newest.phrase)
  assert.ok(now.chord.pcs.length >= 3)
  assert.equal(soundingAt(s, newest.start - 1).phrase, s.history[0].phrase)
})

test('scheduler output is identical for the same seed (replay determinism)', () => {
  const run = (seed) => {
    const d = createDirector({ seed })
    const s = createScheduler(() => nextCompiled(d), 44100, 0)
    const out = new Float64Array(64 * EVENT_STRIDE)
    const all = []
    for (let until = 0; until < 44100 * 120; until += 4410) {
      let n
      do {
        n = scheduleUntil(s, until, out, 64)
        all.push(...out.subarray(0, n * EVENT_STRIDE))
      } while (n === 64)
    }
    return all
  }
  assert.deepEqual(run(3), run(3))
  assert.notDeepEqual(run(3), run(4))
})
