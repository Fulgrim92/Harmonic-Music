import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createEngine, enqueueEvents, renderBlock } from '../src/audio/engine.js'
import { createDirector, nextCompiled } from '../src/music/director.js'
import { createScheduler, scheduleUntil, soundingInto } from '../src/music/scheduler.js'
import { EVENT_STRIDE, ROLES, PATCHES, CONTROL_PRESENCE, CONTROL_EXPRESSION } from '../src/shared/ids.js'
import { TICKS_PER_BAR } from '../src/music/transport.js'
import {
  createWorld, updateWorld, writeInstances, ACTION_STRIDE, ACTION_SECTION, ACTION_CUE, ACTION_RESPONSE, ACTION_ECHO, ACTION_MILESTONE,
  KIND_MOTE, KIND_SECTION, SECTION_POS, CUE_ROLES,
} from '../src/game/world.js'
import { responsePitch, echoPitch, flourishNotes, stepChallenge, moteGap } from '../src/game/flow.js'

// Music proof and world checks for docs/design-cards/conducting-play.md.
const SR = 48000

function renderRms(events, seconds, from, to) {
  const e = createEngine(SR)
  const batch = new Float64Array(events.length * EVENT_STRIDE)
  events.forEach((ev, k) => batch.set(ev, k * EVENT_STRIDE))
  enqueueEvents(e, batch, events.length)
  const L = new Float32Array(128)
  const R = new Float32Array(128)
  let sum = 0
  let n = 0
  for (let f = 0; f < seconds * SR; f += 128) {
    renderBlock(e, f, L, R, 128)
    if (f >= from * SR && f < to * SR) for (let i = 0; i < 128; i++) { sum += L[i] * L[i]; n++ }
  }
  return Math.sqrt(sum / n)
}

test('presence hushes and restores a section, on top of the score\'s expression', () => {
  const counter = ROLES.indexOf('counter')
  const vio = PATCHES.indexOf('violins')
  const note = (t) => [t * SR, 0.8 * SR, 67, 80, vio, counter, 0]
  const notes = [0.1, 1.1, 2.1].map(note)
  const expr = [0, 1, 0.8, 0, CONTROL_EXPRESSION, counter, 0]
  const plain = renderRms([expr, ...notes], 3, 1.2, 1.8)
  const hushed = renderRms([expr, [1.0 * SR, 0.05 * SR, 0.25, 0, CONTROL_PRESENCE, counter, 0], ...notes], 3, 1.2, 1.8)
  const back = renderRms([expr, [1.0 * SR, 0.05 * SR, 0.25, 0, CONTROL_PRESENCE, counter, 0], [2.0 * SR, 0.05 * SR, 1, 0, CONTROL_PRESENCE, counter, 0], ...notes], 3, 2.2, 2.8)
  const plainLate = renderRms([expr, ...notes], 3, 2.2, 2.8)
  assert.ok(plain > 0)
  assert.ok(hushed < plain * 0.6, `hushed ${hushed} vs ${plain}`)
  assert.ok(Math.abs(back - plainLate) < plainLate * 0.05, `restored ${back} vs ${plainLate}`)
  // Expression still shapes a hushed section.
  const softer = renderRms([[0, 1, 0.2, 0, CONTROL_EXPRESSION, counter, 0], [1.0 * SR, 0.05 * SR, 0.25, 0, CONTROL_PRESENCE, counter, 0], ...notes], 3, 1.2, 1.8)
  assert.ok(softer < hushed, 'expression applies under presence')
})

// Drives the real director, scheduler and world, as the browser does.
function simulate(seconds, steer, { seed = 1, family = 'lumen', mood = null } = {}) {
  const d = createDirector({ seed, family, autoTravel: false })
  const s = createScheduler(() => nextCompiled(d), SR, 0)
  const w = createWorld({ seed, sampleRate: SR })
  const batch = new Float64Array(256 * EVENT_STRIDE)
  const snd = { phrase: null, start: 0, fpt: 0, tick: 0 }
  const wp = { compiled: null, start: 0, fpt: 0 }
  const log = []
  const phrases = []
  const FRAME = SR / 60
  for (let ahead = 0; ahead < seconds * SR; ahead += FRAME) {
    while (scheduleUntil(s, ahead + 0.2 * SR, batch, 256) === 256);
    const ok = soundingInto(s, ahead, snd)
    if (ok && phrases[phrases.length - 1] !== snd.start) phrases.push(snd.start)
    wp.compiled = ok ? snd.phrase : null
    wp.start = snd.start
    wp.fpt = snd.fpt
    const heard = ahead - 0.05 * SR
    if (mood !== null) w.mood = mood
    updateWorld(w, heard, ahead, ok ? wp : null, false, steer(heard / SR, w))
    for (let i = 0; i < w.actionCount; i++) {
      const o = i * ACTION_STRIDE
      log.push({ ahead, type: w.actions[o], a: w.actions[o + 1], b: w.actions[o + 2], c: w.actions[o + 3], fpt: snd.fpt, start: snd.start })
    }
  }
  return { w, log, phrases }
}

const nextMote = (w) => {
  let best = -1
  let bestT = Infinity
  for (let i = 0; i < w.kind.length; i++) {
    if (w.state[i] !== 1 || w.kind[i] !== KIND_MOTE) continue
    const dt = w.arrive[i] - w.lastFrame
    if (dt > 0 && dt < bestT) { bestT = dt; best = i }
  }
  return best
}
const follow = (t, w) => {
  const b = nextMote(w)
  return b < 0 ? { x: 0, y: 0, active: true, held: false } : { x: w.x[b], y: w.y[b], active: true, held: false }
}

test('the challenge rises for a flowing player and falls for a struggling one', () => {
  let c = 0.35
  for (let i = 0; i < 6; i++) c = stepChallenge(c, 1)
  assert.ok(c > 0.95)
  for (let i = 0; i < 6; i++) c = stepChallenge(c, -1)
  assert.ok(c < 0.15)
  assert.ok(moteGap(1) < moteGap(0))
  const flowing = simulate(90, follow, { mood: 1 }).w
  const struggling = simulate(90, follow, { mood: -1 }).w
  assert.ok(flowing.challenge > 0.9 && struggling.challenge < 0.2)
  assert.ok(flowing.stats.motes > struggling.stats.motes * 1.4, `${flowing.stats.motes} vs ${struggling.stats.motes} lights`)
  let alt = 0
  for (let i = 0; i < struggling.alt.length; i++) alt += struggling.alt[i]
  assert.equal(alt, 0, 'no counter lights while struggling')
})

test('cue the waiting section on a bar line; otherwise it enters softly by itself', () => {
  // Wait at whichever section is waiting.
  const atSection = (t, w) => (w.secIdx >= 0 ? { x: SECTION_POS[w.secIdx][0], y: SECTION_POS[w.secIdx][1], active: true, held: false } : { x: 0, y: 0, active: true, held: false })
  // (This player rests between cues, so some phrases are breakdowns and hold no section.)
  const { log, w } = simulate(120, atSection)
  const cues = log.filter((e) => e.type === ACTION_CUE)
  assert.ok(cues.length >= 3, `${cues.length} cues`)
  for (const c of cues) {
    assert.ok(c.c > 0.5, 'cued, accurately')
    assert.ok(c.a > c.ahead, 'decided ahead of the audio clock')
    const bar = TICKS_PER_BAR * c.fpt
    const into = (c.a - c.start) / bar
    assert.ok(Math.abs(into - Math.round(into)) < 1e-6 && (Math.round(into) === 1 || Math.round(into) === 2), `on bar line 2 or 3 (${into})`)
  }
  assert.ok(w.playStats.cued >= 3 && w.playStats.selfEntries === 0)
  // One waiting section per phrase: each hush is followed by its restore.
  const hushes = log.filter((e) => e.type === ACTION_SECTION && e.c === 0.25)
  assert.ok(hushes.length >= cues.length)
  // An absent player: soft self-entries on bar 3.
  const away = simulate(60, () => ({ x: 0, y: 0, active: true, held: false }))
  const self = away.log.filter((e) => e.type === ACTION_CUE)
  assert.ok(self.length >= 3)
  for (const c of self) {
    assert.equal(c.c, -1)
    assert.ok(Math.abs((c.a - c.start) / (TICKS_PER_BAR * c.fpt) - 2) < 1e-6, 'bar 3')
  }
})

test('call and response: the last bar is the player\'s, at most every third phrase, and the orchestra echoes it', () => {
  // Follow the melody, and in the response bar sweep up and down.
  const steer = (t, w) => (w.respStart >= 0 && w.lastFrame >= w.respStart - 0.2 * SR ? { x: 0, y: Math.sin(t * 9), active: true, held: false } : follow(t, w))
  const { log, w } = simulate(120, steer)
  const notes = log.filter((e) => e.type === ACTION_RESPONSE)
  const echoes = log.filter((e) => e.type === ACTION_ECHO)
  assert.ok(w.playStats.responses >= 2, `${w.playStats.responses} responses`)
  assert.ok(notes.length >= 6 && echoes.length === notes.length - (w.echoBase >= 0 ? w.echoCount - w.echoNext : 0))
  // Notes on the eighth-note grid of the phrase's last bar, decided ahead.
  for (const n of notes) {
    const eighth = TICKS_PER_BAR / 8 * n.fpt
    const k = (n.a - n.start) / eighth
    assert.ok(Math.abs(k - Math.round(k)) < 1e-6)
    assert.ok(n.a > n.ahead)
  }
  // The echo keeps the rhythm: same offsets, one bar later.
  const lead = ROLES.indexOf('lead')
  const leadHush = log.filter((e) => e.type === ACTION_SECTION && e.b === lead && e.c < 0.2)
  assert.ok(leadHush.length >= 2)
  const firstEnd = log.find((e) => e.type === ACTION_SECTION && e.b === lead && e.c === 1).a
  const mine = notes.filter((n) => n.a < firstEnd).map((n) => n.a)
  const theirs = echoes.filter((e) => e.a >= firstEnd).slice(0, mine.length).map((e) => e.a)
  const bar = firstEnd - Math.min(...log.filter((e) => e.type === ACTION_SECTION && e.b === lead && e.c < 0.2).map((e) => e.a + 0.15 * SR))
  assert.deepEqual(theirs.map((f) => Math.round(f - bar)), mine.map((f) => Math.round(f)))
  // Responses never come closer than three phrases apart.
  const starts = leadHush.map((e) => e.a)
  for (let i = 1; i < starts.length; i++) assert.ok(starts[i] - starts[i - 1] > 2.5 * bar * 3, 'spaced')
  void KIND_SECTION
})

test('response and echo pitches are chord tones in range; flourishes are chord tones', () => {
  const pcs = [2, 5, 9]
  for (let y = -1; y <= 1; y += 0.05) {
    const p = responsePitch(y, pcs)
    const e = echoPitch(y, pcs)
    assert.ok(pcs.includes(p % 12) && p >= 60 && p <= 84)
    assert.ok(pcs.includes(e % 12) && e >= 48 && e <= 72)
  }
  assert.ok(responsePitch(1, pcs) > responsePitch(-1, pcs))
  const out = new Float32Array(24)
  for (let type = 0; type < 3; type++) {
    const n = flourishNotes(type, pcs, out)
    assert.ok(n >= 5)
    for (let k = 0; k < n; k++) assert.ok(pcs.includes(out[k * 3 + 1] % 12) && out[k * 3 + 2] > 0 && out[k * 3 + 2] <= 127)
  }
})

test('milestones, a new best streak, and nothing caught from far off the path', () => {
  const { log, w } = simulate(90, follow, { mood: 0.2 })
  const ms = log.filter((e) => e.type === ACTION_MILESTONE)
  assert.ok(w.bestCombo >= 8, `best ${w.bestCombo}`)
  assert.ok(ms.some((m) => m.b === 8 && m.c >= 0 && m.c <= 2), 'a flourish at 8')
  for (const m of ms) assert.ok(m.a > m.ahead)
  // Far off the path (beyond the magnet's reach): nothing is caught.
  const far = simulate(30, (t, ww) => {
    const b = nextMote(ww)
    return b < 0 ? { x: 0, y: 0, active: true, held: false } : { x: ww.x[b] + (ww.x[b] > 0 ? -0.65 : 0.65), y: ww.y[b], active: true, held: false }
  })
  assert.ok(far.w.flowStats.missed >= 3)
  // Only notes that happen to pass the light's far position (other path segments) may count.
  assert.ok(far.w.flowStats.caught * 4 <= far.w.flowStats.missed, `caught ${far.w.flowStats.caught}, missed ${far.w.flowStats.missed}`)
  // The waiting section is drawn, and nothing is non-finite.
  const out = new Float32Array(192 * 12)
  const n = writeInstances(w, w.lastFrame, out, 192, new Float32Array(18).fill(0.8), 1)
  for (let i = 0; i < n * 12; i++) assert.ok(Number.isFinite(out[i]))
  void CUE_ROLES
})

test('section corners are out of reach of the beings\' lanes', async () => {
  const lanes = [-0.64, 0, 0.64]
  const heights = [-0.55, 0.05, 0.6]
  for (const [sx, sy] of SECTION_POS) {
    for (const x of lanes) for (const y of heights) assert.ok(Math.hypot(sx - x, sy - y) > 0.36 + 0.02, `${sx},${sy} vs ${x},${y}`)
    assert.ok(Math.hypot(sx - 0, sy + 0.92) > 0.38, 'gate')
  }
})
