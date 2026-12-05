import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createEngine, enqueueEvents, renderBlock, warmUp } from '../src/audio/engine.js'
import { createScheduler, scheduleUntil } from '../src/music/scheduler.js'
import { createDirector, nextFrom, setIntent } from '../src/music/director.js'
import { EVENT_STRIDE, PAUSE_FADE_TAU, PAUSE_FADE_MS } from '../src/shared/ids.js'

// Pause and resume (design §14 Audio stability; milestone C gate C3).
// While the AudioContext is suspended its clock is frozen: no blocks render and
// the main thread's top-up sees the same frame. The model below runs the real
// director, scheduler and engine with the main thread's look-ahead and top-up
// cadence; a pause is a stretch of wall time in which the main thread keeps
// running (intents arrive, top-ups fire) but the audio frame does not advance.

const SR = 48000
const B = 128
const LOOK = 0.2 * SR
const TOPUP = Math.round(0.025 * SR)
const CAP = 256
const INTENTS = ['foundation', 'texture', 'ornament']

function run(seconds, { pauses = [], intents = [] } = {}) {
  const d = createDirector({ seed: 7, family: 'lumen' })
  const eng = createEngine(SR)
  warmUp(eng)
  const sched = createScheduler(() => nextFrom(d), SR, Math.round(0.15 * SR))
  const batch = new Float64Array(CAP * EVENT_STRIDE)
  const order = []
  const topUp = (frame) => {
    let n
    do {
      n = scheduleUntil(sched, frame + LOOK, batch, CAP)
      for (let i = 0; i < n; i++) order.push(batch[i * EVENT_STRIDE] + ':' + batch[i * EVENT_STRIDE + 2])
      if (n > 0) enqueueEvents(eng, batch, n)
    } while (n === CAP)
  }
  const total = Math.ceil((seconds * SR) / B) * B
  const L = new Float32Array(total)
  const R = new Float32Array(total)
  const bl = new Float32Array(B)
  const br = new Float32Array(B)
  let nextTop = 0
  let ii = 0
  for (let f = 0; f < total; f += B) {
    const p = pauses.find((x) => x.atFrame === f)
    if (p) {
      // Suspended: the main thread ticks on (every 25 ms of wall time), intents
      // land and top-ups run, all against the frozen frame.
      for (let k = 0; k < p.ticks; k++) {
        while (ii < intents.length && intents[ii].pauseTick === k && intents[ii].frame === f) setIntent(d, intents[ii++].intent)
        topUp(f)
      }
    }
    while (ii < intents.length && intents[ii].frame <= f) setIntent(d, intents[ii++].intent)
    if (f >= nextTop) { topUp(f); nextTop += TOPUP }
    renderBlock(eng, f, bl, br, B)
    L.set(bl, f)
    R.set(br, f)
  }
  let peak = 0
  for (let i = 0; i < total; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]))
  return { L, R, stats: { ...eng.stats }, peak, order }
}

const P1 = B * 1500 // about 4 s
const P2 = B * 3000 // about 8 s
function burst() {
  const out = []
  // A burst of intents while paused (one per main-thread tick), then a burst
  // after resuming, one per audio block.
  for (let k = 0; k < 40; k++) out.push({ frame: P1, pauseTick: k, intent: INTENTS[k % 3] })
  for (let k = 0; k < 60; k++) out.push({ frame: P2 + B + k * B, intent: INTENTS[(k * 2) % 3] })
  return out
}

test('pause and resume: the music continues on the committed timeline', () => {
  // The same intents arriving without the pause, at the frozen frame.
  const ref = run(30, { intents: burst().map((x) => ({ frame: x.frame, intent: x.intent })) })
  // Paused for 60 s (2400 ticks) and for 5 s (200 ticks).
  const paused = run(30, { intents: burst(), pauses: [{ atFrame: P1, ticks: 2400 }, { atFrame: P2, ticks: 200 }] })
  assert.equal(paused.order.join(), ref.order.join(), 'event order unchanged')
  assert.ok(ref.order.length > 100)
  let diff = 0
  for (let i = 0; i < ref.L.length; i++) diff = Math.max(diff, Math.abs(ref.L[i] - paused.L[i]), Math.abs(ref.R[i] - paused.R[i]))
  assert.equal(diff, 0, 'identical audio after resuming')
  for (const s of [ref.stats, paused.stats]) {
    assert.equal(s.late, 0)
    assert.equal(s.dropped, 0)
    assert.equal(s.nonFinite, 0)
    assert.ok(s.maxPending < 4096, `queue bounded (${s.maxPending})`)
  }
  assert.ok(paused.peak < 1, `no clipping (peak ${paused.peak.toFixed(3)})`)
})

test('pause fade: the output is near silent before the suspend, without a step', () => {
  const { L, peak } = run(12, { intents: burst() })
  // The main thread's fade, modelled: gain falls from 1 with time constant
  // PAUSE_FADE_TAU, and the context suspends PAUSE_FADE_MS later.
  const fadeFrames = Math.round((PAUSE_FADE_MS / 1000) * SR)
  const tau = PAUSE_FADE_TAU * SR
  let musicStep = 0
  for (let i = 1; i < L.length; i++) musicStep = Math.max(musicStep, Math.abs(L[i] - L[i - 1]))
  for (const start of [P1, P2, P2 + 7777]) {
    let fadeStep = 0
    let prev = L[start]
    for (let k = 1; k <= fadeFrames; k++) {
      const v = L[start + k] * Math.exp(-k / tau)
      fadeStep = Math.max(fadeStep, Math.abs(v - prev))
      prev = v
    }
    const last = Math.abs(prev)
    assert.ok(last < 0.01 * Math.max(peak, 1e-6) + 1e-4, `nearly silent at the suspend (${last})`)
    assert.ok(fadeStep <= musicStep, 'the fade adds no step larger than the music itself has')
    // Without the fade the suspend would cut at whatever the waveform is doing.
  }
  assert.ok(Math.exp(-PAUSE_FADE_MS / 1000 / PAUSE_FADE_TAU) < 0.01, 'the fade reaches -40 dB before the suspend')
})
