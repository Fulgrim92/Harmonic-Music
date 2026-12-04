import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createDirector, nextCompiled } from '../src/music/director.js'
import { createScheduler, scheduleUntil, soundingInto } from '../src/music/scheduler.js'
import { EVENT_STRIDE } from '../src/shared/ids.js'
import { createWorld, updateWorld, ACTION_STRIDE, ACTION_INTENT, ACTION_CANCEL, KIND_INTENT, KIND_MOTE } from '../src/game/world.js'
import { createTutorial, updateTutorial, TUTORIAL_LINES, CHOICE_CAPTIONS, GATE_CAPTION } from '../src/game/tutorial.js'

const SR = 48000
const FRAME = SR / 60

// Director, scheduler, world and tutorial frame by frame. steer(t, w, tut) gives the input.
function play(seconds, steer, { active = true, gateEvery = 0 } = {}) {
  const d = createDirector({ seed: 1 })
  const s = createScheduler(() => nextCompiled(d), SR, 0)
  const w = createWorld({ seed: 1, sampleRate: SR })
  const tut = createTutorial({ active })
  const batch = new Float64Array(256 * EVENT_STRIDE)
  const snd = { phrase: null, start: 0, fpt: 0, tick: 0 }
  const wp = { compiled: null, start: 0, fpt: 0 }
  const texts = []
  const steps = []
  for (let ahead = 0; ahead < seconds * SR; ahead += FRAME) {
    while (scheduleUntil(s, ahead + 0.2 * SR, batch, 256) === 256);
    const ok = soundingInto(s, ahead, snd)
    wp.compiled = ok ? snd.phrase : null
    wp.start = snd.start
    wp.fpt = snd.fpt
    const heard = ahead - 0.05 * SR
    const offerGate = gateEvery > 0 && w.groups % gateEvery === gateEvery - 1
    updateWorld(w, heard, ahead, ok ? wp : null, offerGate, steer(heard / SR, w, tut))
    for (let i = 0; i < w.actionCount; i++) {
      const o = i * ACTION_STRIDE
      if (w.actions[o] === ACTION_INTENT) d.pending = KIND_INTENT[w.actions[o + 1]]
      if (w.actions[o] === ACTION_CANCEL && d.pending === KIND_INTENT[w.actions[o + 1]]) d.pending = null
    }
    const before = tut.textId
    updateTutorial(tut, heard / SR, w)
    if (tut.textId !== before) texts.push({ t: heard / SR, text: tut.text })
    if (steps[steps.length - 1] !== tut.step) steps.push(tut.step)
  }
  return { w, tut, texts, steps }
}

const idle = () => ({ x: 0, y: -0.35, active: false, held: false })

// A diligent player: steers about, follows the melody lights, then dives into the
// first being of each group, then reaches up and holds.
function diligent(t, w, tut) {
  if (tut.step === 0) return { x: Math.sin(t * 2) * 0.7, y: -0.2, active: true, held: false }
  if (tut.step === 1) {
    let best = -1
    let bestT = Infinity
    for (let i = 0; i < w.kind.length; i++) {
      if (w.state[i] !== 1 || w.kind[i] !== KIND_MOTE) continue
      const dt = w.arrive[i] - w.lastFrame
      if (dt > 0 && dt < bestT) { bestT = dt; best = i }
    }
    return best < 0 ? { x: 0, y: 0, active: true, held: false } : { x: w.x[best], y: w.y[best], active: true, held: false }
  }
  if (tut.step === 2) {
    for (let i = 0; i < w.kind.length; i++) if (w.inGroup[i] && w.state[i] === 1) return { x: w.x[i], y: w.y[i], active: true, held: false }
    return { x: 0, y: 0, active: true, held: false }
  }
  return { x: 0, y: 0.95, active: true, held: true }
}

test('an idle player stays on the first line, and the light is rung', () => {
  const { tut, w } = play(20, idle)
  assert.equal(tut.step, 0)
  assert.equal(tut.text, TUTORIAL_LINES[0])
  assert.equal(w.emphasis, 1 << 5)
})

test('each step ends when the player has done it, then the tutorial finishes', () => {
  const { tut, steps, texts, w } = play(90, diligent)
  assert.deepEqual(steps, [0, 1, 2, 3, 4, 5])
  assert.ok(tut.finished)
  assert.equal(tut.text, null)
  assert.equal(w.emphasis, 0)
  for (const line of TUTORIAL_LINES) assert.ok(texts.some((x) => x.text === line), line)
  // The choice is explained with what that being does.
  assert.ok(texts.some((x) => CHOICE_CAPTIONS.includes(x.text)))
})

test('steps give up after a while so nobody is stuck', () => {
  // Moves once, then never touches a melody light or a being, and never swells.
  const lazy = (t, w, tut) => (tut.step === 0 ? { x: Math.sin(t * 2) * 0.7, y: -0.6, active: true, held: false } : idle())
  const { tut } = play(150, lazy)
  assert.ok(tut.finished)
})

test('the first gate is explained once', () => {
  const { texts } = play(120, idle, { active: false, gateEvery: 2 })
  assert.equal(texts.filter((x) => x.text === GATE_CAPTION).length, 1)
})

test('a finished tutorial shows nothing but first-time captions', () => {
  const { texts, w } = play(60, (t, ww) => {
    for (let i = 0; i < ww.kind.length; i++) if (ww.inGroup[i] && ww.state[i] === 1) return { x: ww.x[i], y: ww.y[i], active: true, held: false }
    return idle()
  }, { active: false })
  assert.ok(texts.every((x) => x.text === null || CHOICE_CAPTIONS.includes(x.text)))
  assert.ok(texts.some((x) => CHOICE_CAPTIONS.includes(x.text)))
  assert.equal(w.emphasis, 0)
})
