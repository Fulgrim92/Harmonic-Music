import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createDirector, nextCompiled } from '../src/music/director.js'
import { createScheduler, scheduleUntil, soundingInto } from '../src/music/scheduler.js'
import { EVENT_STRIDE } from '../src/shared/ids.js'
import { createWorld, updateWorld, ACTION_STRIDE, ACTION_INTENT, ACTION_CANCEL, ACTION_HARMONY, ACTION_CHOSEN, KIND_INTENT, KIND_MOTE } from '../src/game/world.js'
import { createAwakening, updateAwakening, awakeStage, AWAKE_START, AWAKE_STAGES } from '../src/game/awakening.js'

const SR = 48000
const FRAME = SR / 60

// Real director, scheduler and world; steer(t, w) gives the input.
function play(seconds, steer, a = createAwakening()) {
  const d = createDirector({ seed: 2 })
  const s = createScheduler(() => nextCompiled(d), SR, 0)
  const w = createWorld({ seed: 2, sampleRate: SR })
  const batch = new Float64Array(256 * EVENT_STRIDE)
  const snd = { phrase: null, start: 0, fpt: 0, tick: 0 }
  const wp = { compiled: null, start: 0, fpt: 0 }
  const values = []
  for (let ahead = 0; ahead < seconds * SR; ahead += FRAME) {
    while (scheduleUntil(s, ahead + 0.2 * SR, batch, 256) === 256);
    const ok = soundingInto(s, ahead, snd)
    wp.compiled = ok ? snd.phrase : null
    wp.start = snd.start
    wp.fpt = snd.fpt
    updateWorld(w, ahead - 0.05 * SR, ahead, ok ? wp : null, false, steer(ahead / SR, w))
    for (let i = 0; i < w.actionCount; i++) {
      const o = i * ACTION_STRIDE
      if (w.actions[o] === ACTION_INTENT) d.pending = KIND_INTENT[w.actions[o + 1]]
      if (w.actions[o] === ACTION_CANCEL && d.pending === KIND_INTENT[w.actions[o + 1]]) d.pending = null
    }
    updateAwakening(a, 1 / 60, ok ? snd.phrase.info : null, ok ? snd.tick / snd.phrase.lengthTicks : 0, w)
    values.push(a.value)
  }
  return { a, values }
}

const idle = () => ({ x: 0, y: -0.35, active: false, held: false })
// Chases the nearest melody light, and dives into a being when a group is up.
function active(t, w) {
  for (let i = 0; i < w.kind.length; i++) if (w.inGroup[i] && w.state[i] === 1 && w.arrive[i] - w.lastFrame < 1.5 * SR) return { x: w.x[i], y: w.y[i], active: true, held: false }
  let best = -1
  let bestT = Infinity
  for (let i = 0; i < w.kind.length; i++) {
    if (w.state[i] !== 1 || w.kind[i] !== KIND_MOTE) continue
    const dt = w.arrive[i] - w.lastFrame
    if (dt > 0 && dt < bestT) { bestT = dt; best = i }
  }
  return best < 0 ? { x: 0, y: 0, active: true, held: false } : { x: w.x[best], y: w.y[best], active: true, held: false }
}

test('it starts in the mist', () => {
  const a = createAwakening()
  assert.equal(a.value, AWAKE_START)
  assert.equal(AWAKE_STAGES[awakeStage(a.value)], 'mist')
  assert.deepEqual([0.1, 0.3, 0.6, 0.9].map(awakeStage), [0, 1, 2, 3])
})

test('musical acts raise it; revisiting a realm does not', () => {
  const a = createAwakening()
  const w = { actionCount: 0, actions: new Float64Array(16) }
  const step = (info) => { for (let f = 0; f < 600; f++) updateAwakening(a, 1 / 60, info, 0, w) }
  step({ index: 0, realm: 'genesis' })
  assert.ok(Math.abs(a.target - (AWAKE_START + 0.012)) < 1e-9, 'a phrase; the starting realm is no discovery')
  w.actionCount = 2
  w.actions[0] = ACTION_HARMONY
  w.actions[ACTION_STRIDE] = ACTION_CHOSEN
  w.actions[ACTION_STRIDE + 1] = 1
  updateAwakening(a, 1 / 60, { index: 0, realm: 'genesis' }, 0, w)
  w.actionCount = 0
  assert.ok(Math.abs(a.target - (AWAKE_START + 0.012 + 0.005 + 0.02)) < 1e-9)
  const before = a.target
  step({ index: 1, realm: 'forest' })
  assert.ok(Math.abs(a.target - before - 0.162) < 1e-9, 'a new realm')
  step({ index: 2, realm: 'genesis' })
  assert.ok(Math.abs(a.target - before - 0.174) < 1e-9, 'back home is only a phrase')
})

test('it unfolds gradually and never falls back', () => {
  const { values } = play(120, active)
  for (let i = 1; i < values.length; i++) {
    assert.ok(values[i] >= values[i - 1], 'never falls')
    assert.ok(values[i] - values[i - 1] <= 0.04 / 60 + 1e-9, 'at most 0.04 per second')
  }
})

test('a perfect player reaches bloom within three minutes but radiant only later; an idle one stays below bloom', () => {
  const actRun = play(300, active)
  const act = actRun.a
  const still = play(180, idle).a
  const reach = (th) => actRun.values.findIndex((v) => v >= th) / 60
  assert.ok(reach(0.5) > 0 && reach(0.5) < 180, `bloom at ${reach(0.5)} s`)
  assert.ok(reach(0.8) > 150, `radiant is earned, not rushed (${reach(0.8)} s)`)
  assert.ok(awakeStage(still.value) < 2, `idle: ${still.value.toFixed(2)}`)
  assert.ok(still.value > AWAKE_START, 'phrases alone wake it slowly')
})

test('a journey rushes into the arrival and settles after it', () => {
  const a = createAwakening()
  const rush = []
  for (let f = 0; f <= 480; f++) { updateAwakening(a, 1 / 60, { index: 0, realm: 'genesis', slot: 'T' }, f / 480, null); rush.push(a.rush) }
  assert.equal(rush[60], 0, 'quiet at the start of the transition')
  for (let i = 1; i < rush.length; i++) assert.ok(rush[i] >= rush[i - 1])
  assert.ok(rush[rush.length - 1] > 0.99)
  for (let f = 0; f < 30; f++) updateAwakening(a, 1 / 60, { index: 1, realm: 'forest', slot: 'A' }, f / 480, null)
  assert.ok(a.rush > 0.4 && a.rush < 0.6, 'settling, not cut')
  for (let f = 0; f < 60; f++) updateAwakening(a, 1 / 60, { index: 1, realm: 'forest', slot: 'A' }, 0.1, null)
  assert.equal(a.rush, 0)
})

test('?awake and ?rush pin the values', () => {
  const a = createAwakening({ fixed: 0.9, fixedRush: 1 })
  updateAwakening(a, 1, { index: 0, realm: 'forest', slot: 'A' }, 0.5, null)
  assert.equal(a.value, 0.9)
  assert.equal(a.rush, 1)
})
