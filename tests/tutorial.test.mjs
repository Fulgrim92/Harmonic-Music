import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createDirector, nextCompiled } from '../src/music/director.js'
import { createScheduler, scheduleUntil, soundingInto } from '../src/music/scheduler.js'
import { EVENT_STRIDE } from '../src/shared/ids.js'
import { createWorld, updateWorld, ACTION_STRIDE, ACTION_INTENT, ACTION_CANCEL, KIND_INTENT, KIND_GATE, KIND_DIM, writeInstances, KIND_SECTION, KIND_CONDUCTOR, SECTION_POS } from '../src/game/world.js'
import { createTutorial, updateTutorial, announce, explainRoom, KNOWN_LIGHT, KNOWN_DIAL, KNOWN_ALL, GUIDE_MOVE, GUIDE_LIGHT, GUIDE_DIAL, GUIDE_NONE, SWEEP_CAPTION, SWAY_CAPTION, STILL_CAPTION, DIM_CAPTION, CHOICE_CAPTIONS, GATE_CAPTION, CUE_LINE, CUE_PRAISE, CUE_MISSED, RESP_LINE, ECHO_LINE } from '../src/game/tutorial.js'
import { runOffline } from '../scripts/lib/offline.mjs'
import { copyPlayer, turnPlayer } from '../scripts/lib/player.mjs'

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

// ---------- The first two minutes (docs/design-cards/first-two-minutes.md) ----------

// The first turn as the game plays it. make(tut) returns the player.
function firstTurn(make, { seed = 1, seconds = 150, known = 0, active = true, watch = null } = {}) {
  const tut = createTutorial({ active, lessons: active, known })
  const steer = make(tut)
  const out = new Float32Array(192 * 12)
  const palette = new Float32Array(64).fill(0.5)
  const seen = { sprites: 0, texts: [], guides: new Set(), dials: 0, lit: [] }
  let dial = -1
  let textId = 0
  const run = runOffline({ seed, seconds, render: false, turn: true, steer: (t, w) => {
    updateTutorial(tut, t, w)
    seen.guides.add(tut.guide)
    if (tut.textId !== textId) { textId = tut.textId; seen.texts.push({ t, text: tut.text, peaked: w.peak || w.gates > 0 || tut.finished }) }
    if (w.dial && w.dialAt[0] !== dial) { dial = w.dialAt[0]; seen.dials++ }
    seen.sprites = Math.max(seen.sprites, writeInstances(w, w.lastFrame, out, 192, palette, t))
    if (watch) watch(t, w, tut)
    return steer(t, w)
  } })
  let at = 0
  let peak = null
  let peakAt = 0
  for (const c of run.phrases) {
    if (c.info.peak) { peak = c.info.peak; peakAt = at; break }
    at += (c.lengthTicks * 60) / (c.bpm * 480)
  }
  return { tut, peak, peakAt, ...seen }
}
const wander = (tilt) => () => (t) => ({ x: 0.6 * Math.sin(t * 0.9), y: -0.1 + 0.4 * Math.sin(t * 0.53), active: true, held: false, tilt, roll: 0 })

test('a beginner who copies the guide sets off the peak within two minutes, with and without a sensor', () => {
  for (const seed of [1, 2, 3, 4]) for (const tilt of [false, true]) {
    const r = firstTurn((tut) => copyPlayer(tut, { tilt }), { seed })
    assert.equal(r.peak, 'set', `seed ${seed} tilt ${tilt}`)
    assert.ok(r.peakAt < 110, `peak at ${r.peakAt.toFixed(0)} s`)
    assert.ok(r.tut.finished && r.tut.known & KNOWN_LIGHT)
    assert.equal(r.dials > 0, tilt)
    assert.equal(!!(r.tut.known & KNOWN_DIAL), tilt)
    assert.ok(r.sprites < 192, `${r.sprites} sprites`)
  }
})

test('no text before the first peak, whatever happens', () => {
  for (const make of [(tut) => copyPlayer(tut, { tilt: true }), wander(true), () => idle, () => turnPlayer((n) => n % 3)]) {
    const r = firstTurn(make)
    assert.ok(r.texts.every((x) => x.peaked), JSON.stringify(r.texts))
  }
  const tut = createTutorial({ active: true })
  const w = createWorld({ seed: 1, sampleRate: SR })
  announce(tut, 0, 'x')
  explainRoom(tut, 0)
  updateTutorial(tut, 0.1, w)
  assert.equal(tut.text, null)
  assert.equal(tut.known, 0, 'what was not said is still to be said')
})

test('one thing at a time: nothing else is asked in the first turn', () => {
  let turns = 0
  firstTurn((tut) => copyPlayer(tut), { watch: (t, w, tut) => {
    if (tut.finished) return
    turns++
    assert.ok(w.secIdx < 0 && w.respStart < 0 && !w.rings && !w.still)
    for (let i = 0; i < w.kind.length; i++) assert.ok(w.state[i] === 0 || (w.kind[i] !== KIND_GATE && w.kind[i] !== KIND_DIM))
  } })
  assert.ok(turns > 1000)
})

test('someone who only listens is shown the first gesture again, ever more rarely, and hears a peak', () => {
  let lit = 0
  let late = 0
  const r = firstTurn(() => idle, { seconds: 300, watch: (t, w) => { if (w.guide.alpha > 0.5) { if (t < 40) lit++; else if (t > 260) late++ } } })
  assert.equal(r.peak, 'gentle')
  assert.ok(!r.tut.finished && r.guides.has(GUIDE_MOVE))
  assert.ok(late > 0 && late < lit / 2, `${lit} then ${late}`)
})

test('the guide steps aside for a player who knows, and gives up on the dial', () => {
  const able = firstTurn(() => turnPlayer((n) => n % 3), { active: false, known: KNOWN_ALL })
  assert.deepEqual([...able.guides], [GUIDE_NONE])
  // A returning player who has not met the light or the dial is shown those only.
  const back = firstTurn(() => { const p = turnPlayer((n) => n % 3); return (t, w) => ({ ...p(t, w), tilt: true, roll: 0 }) }, { active: false, seconds: 330, known: 0 })
  assert.deepEqual([...back.guides].sort(), [GUIDE_NONE, GUIDE_LIGHT, GUIDE_DIAL])
  assert.ok(back.tut.known & KNOWN_DIAL, 'not turned: shown a few times, then never again')
})

test('the ring keeps pace with the first turn, and each light arrives before its bead is lit', () => {
  const at = {}
  firstTurn((tut) => copyPlayer(tut), { watch: (t, w) => { if (!w.peak && !w.gates) at[w.turnPhrase] = w.ring } })
  assert.ok(at[1] > 0.1 && at[1] < 0.35 && at[5] < 1 && at[6] < 1 && at[8] === 1, JSON.stringify(at))
  const w = createWorld({ seed: 1, sampleRate: SR })
  const out = new Float32Array(192 * 12)
  const palette = new Float32Array(64).fill(0.5)
  w.turn = true
  w.ring = 2 / 24
  w.flAt[0] = 0
  w.flBead[0] = 1
  const lit = (frame) => { writeInstances(w, frame, out, 192, palette, 0); let n = 0; for (let i = 0; i < 24; i++) if (out[i * 12 + 9] > 0.99) n++; return n }
  assert.equal(lit(0.5 * SR), 1)
  assert.equal(lit(2 * SR), 2)
})

test('under the rules before the turn the first shape ends the lesson', () => {
  const dive = (t, w) => {
    for (let i = 0; i < w.kind.length; i++) if (w.inGroup[i] && w.state[i] === 1) return { x: w.x[i], y: w.y[i], active: true, held: false }
    return { x: Math.sin(t * 2) * 0.7, y: -0.2, active: true, held: false }
  }
  assert.ok(play(60, dive).tut.finished)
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

test('lessons wait for the first turn, and are silent when off', () => {
  // The idle player never finishes the first turn, so no lesson may start.
  const a = play(150, idle, { active: true, lessons: true })
  assert.ok(!a.texts.some((x) => [CUE_LINE, RESP_LINE].includes(x.text)))
  assert.equal(a.tut.lesson, 0)
  const b = play(150, conductor(), { active: false, lessons: false })
  assert.ok(!b.texts.some((x) => [CUE_LINE, CUE_PRAISE, CUE_MISSED, RESP_LINE, ECHO_LINE].includes(x.text)))
})
