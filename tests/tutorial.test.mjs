import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createDirector, nextCompiled } from '../src/music/director.js'
import { createScheduler, scheduleUntil, soundingInto } from '../src/music/scheduler.js'
import { EVENT_STRIDE } from '../src/shared/ids.js'
import { createWorld, updateWorld, ACTION_STRIDE, ACTION_INTENT, ACTION_CANCEL, KIND_INTENT, KIND_MOTE, KIND_SECTION, KIND_CONDUCTOR, SECTION_POS } from '../src/game/world.js'
import { createTutorial, updateTutorial, SWEEP_CAPTION, SWAY_CAPTION, STILL_CAPTION, DIM_CAPTION, TUTORIAL_LINES, CHOICE_CAPTIONS, GATE_CAPTION, CUE_LINE, CUE_PRAISE, CUE_MISSED, RESP_LINE, ECHO_LINE } from '../src/game/tutorial.js'

const SR = 48000
const FRAME = SR / 60

// Director, scheduler, world and tutorial frame by frame. steer(t, w, tut) gives the input.
function play(seconds, steer, { active = true, lessons = false, gateEvery = 0, watch = null } = {}) {
  const d = createDirector({ seed: 1 })
  const s = createScheduler(() => nextCompiled(d), SR, 0)
  const w = createWorld({ seed: 1, sampleRate: SR })
  const tut = createTutorial({ active, lessons })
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
    if (watch !== null) watch(heard, w, tut)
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
  assert.ok(texts.every((x) => x.text === null || [...CHOICE_CAPTIONS, SWEEP_CAPTION, SWAY_CAPTION, STILL_CAPTION, DIM_CAPTION].includes(x.text)))
  assert.ok(texts.some((x) => CHOICE_CAPTIONS.includes(x.text)))
  assert.equal(w.emphasis, 0)
})

// ---------- Conducting lessons (docs/design-cards/conducting-lessons.md) ----------

// Plays along: sways gently (so the player counts as playing), goes to a waiting
// section when cue is set, and moves up and down through the quiet bar when
// answer is set.
function conductor({ cue = true, answer = true } = {}) {
  return (t, w) => {
    const now = t * SR
    if (answer && w.respStart >= 0 && now >= w.respStart - 0.2 * SR) return { x: 0, y: 0.8 * Math.sin(t * 7), active: true, held: false }
    if (cue && w.secIdx >= 0 && w.secDone < 2 && now >= w.secStart) {
      const p = SECTION_POS[w.secIdx]
      return { x: p[0] + 0.01 * Math.sin(t * 9), y: p[1], active: true, held: false }
    }
    return { x: 0.3 * Math.sin(t), y: -0.3, active: true, held: false }
  }
}

test('lessons: the cue line rings the waiting section, and a cue teaches it', () => {
  let rungWhileWaiting = 0
  let cueLineWithoutSection = 0
  let lead = -1
  const { tut, texts } = play(150, conductor(), {
    active: false, lessons: true,
    watch: (heard, w, tt) => {
      if (lead < 0 && tt.lesson === 1) lead = (w.secW0 - heard) / SR
      if (tt.text === CUE_LINE && tt.lesson === 1) {
        if (w.emphasis === 1 << KIND_SECTION) rungWhileWaiting++
        if (w.secIdx < 0) cueLineWithoutSection++
      }
    },
  })
  assert.ok(texts.some((x) => x.text === CUE_LINE), 'cue line shown')
  assert.ok(texts.some((x) => x.text === CUE_PRAISE), 'praised')
  assert.ok(rungWhileWaiting > 0)
  assert.equal(cueLineWithoutSection, 0)
  assert.ok(tut.cueTaught)
  assert.equal(tut.cueTries, 0, 'taught on the first try')
  assert.ok(lead > 2, `the line comes in time to act on (${lead.toFixed(2)} s before bar 2)`)
})

test('lessons: the answer line comes before the quiet bar, the echo line after it', () => {
  let lineBeforeBar = 0
  let lineInBarOrBefore = true
  const { tut, texts } = play(240, conductor(), {
    active: false, lessons: true,
    watch: (heard, w, tt) => {
      if (tt.text === RESP_LINE && tt.lesson === 2) {
        if (w.respStart - heard > 2 * SR) lineBeforeBar++
        if (w.respStart < 0) lineInBarOrBefore = false
        assert.equal(w.emphasis, 1 << KIND_CONDUCTOR)
      }
    },
  })
  assert.ok(lineBeforeBar > 0, 'shown at least 2 s ahead of the quiet bar')
  assert.ok(lineInBarOrBefore)
  const ri = texts.findIndex((x) => x.text === RESP_LINE)
  const ei = texts.findIndex((x) => x.text === ECHO_LINE)
  assert.ok(ri >= 0 && ei > ri, 'echo line after the answer line')
  assert.ok(tut.respTaught)
  assert.ok(tut.lessonsDone, 'both lessons taught')
  assert.equal(tut.text, null)
})

test('lessons: an absent player is told it came in on its own, and asked at most three times', () => {
  const { tut, texts } = play(300, conductor({ cue: false, answer: false }), { active: false, lessons: true })
  assert.ok(texts.some((x) => x.text === CUE_MISSED))
  assert.equal(texts.filter((x) => x.text === CUE_LINE).length, 3)
  assert.ok(tut.cueTaught, 'stops asking')
  assert.ok(!texts.some((x) => x.text === CUE_PRAISE))
  assert.ok(texts.filter((x) => x.text === RESP_LINE).length <= 2)
  assert.ok(!texts.some((x) => x.text === ECHO_LINE), 'no echo line without an answer')
})

test('lessons wait for the first-minute tutorial, and are silent when off', () => {
  // The idle player never finishes step 0, so no lesson may start.
  const a = play(150, idle, { active: true, lessons: true })
  assert.ok(!a.texts.some((x) => [CUE_LINE, RESP_LINE].includes(x.text)))
  assert.equal(a.tut.lesson, 0)
  const b = play(150, conductor(), { active: false, lessons: false })
  assert.ok(!b.texts.some((x) => [CUE_LINE, CUE_PRAISE, CUE_MISSED, RESP_LINE, ECHO_LINE].includes(x.text)))
})
