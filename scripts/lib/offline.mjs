// Offline driver: the same director, scheduler and DSP engine the browser uses,
// stepped faster than real time.
import { createDirector, createBaselineDirector, nextFrom, setIntent, setPulse, setBand, setDialect, chooseGate, requestTravel, setPeak, setManner, setRide, cancelIntent, INTENTS } from '../../src/music/director.js'
import { createScheduler, scheduleUntil } from '../../src/music/scheduler.js'
import { createEngine, enqueueEvents, renderBlock, setRoleMute } from '../../src/audio/engine.js'
import { BREATH_ROLES, breathLevel } from '../../src/music/build.js'
import { EVENT_STRIDE, ROLES, CONTROL_PRESENCE } from '../../src/shared/ids.js'
import { createWorld, updateWorld, ACTION_STRIDE, ACTION_PICK, ACTION_LEAK, ACTION_SWAY, ACTION_SWEEP, ACTION_STILL, ACTION_RETURN, ACTION_INTENT, ACTION_CANCEL, ACTION_CHOSEN, ACTION_PEAK, ACTION_DIAL, KIND_DIM } from '../../src/game/world.js'
import { createManner, updateManner } from '../../src/game/manner.js'
import { leakBeat, LEAK_MAX } from '../../src/music/gates.js'
import { swayBeat, sweepRun, dialChord, breakdown, pickup, PLAY_MAX } from '../../src/music/plays.js'
import { soundingInto } from '../../src/music/scheduler.js'
import { chordAt } from '../../src/music/score.js'
import { installPack, installSmith, packAvailable } from './samples-node.mjs'

export const BLOCK = 128

// actions: [{ at: seconds, intent } | { at: seconds, pulse, band, dialect } | { at: seconds, travel: true | familyId }], sorted by time.
export function runOffline({
  seed = 1, seconds, sampleRate = 48000, collect = false, family = 'lumen', baseline = false,
  autoTravel = true, actions = [], solo = null, render = true, onEvents = null, onPhrase = null, idioms = null, samples = 'auto', ensemble = 'orchestra', pulse = 'straight', band = 'orchestra', dialect = 'romantic', steer = null, leaks = true, plays = false, turn = false, worlds = undefined, recipe = null, follow = turn,
}) {
  const director = baseline ? createBaselineDirector({ seed, family, ensemble }) : createDirector({ seed, family, autoTravel, idioms, ensemble, pulse, band, dialect, build: turn, worlds, recipe })
  const phrases = []
  let planMs = 0
  let planMaxMs = 0
  const source = () => {
    const t0 = performance.now()
    const c = nextFrom(director)
    const dt = performance.now() - t0
    planMs += dt
    if (dt > planMaxMs) planMaxMs = dt
    phrases.push(c)
    if (onPhrase) onPhrase(c)
    return c
  }
  const sched = createScheduler(source, sampleRate, 0)
  const eng = createEngine(sampleRate)
  // samples: 'auto' uses the recorded pack when it has been built, 'off' forces the synthesizer.
  const sampled = samples !== 'off' && packAvailable() ? installPack(eng) : 0
  installSmith(eng)
  if (solo) for (let r = 0; r < ROLES.length; r++) setRoleMute(eng, r, ROLES[r] !== solo)
  const total = Math.ceil((seconds * sampleRate) / BLOCK) * BLOCK
  const left = collect ? new Float32Array(total) : null
  const right = collect ? new Float32Array(total) : null
  const blockL = new Float32Array(BLOCK)
  const blockR = new Float32Array(BLOCK)
  const CAP = 256
  const batch = new Float64Array(CAP * EVENT_STRIDE)
  const horizon = Math.round(0.2 * sampleRate)
  const topUpEvery = Math.max(1, Math.round((0.025 * sampleRate) / BLOCK))
  let samplePeak = 0
  let block = 0
  let nextAction = 0
  const blockMs = new Float64Array(4096)
  let blockCount = 0
  let blockMax = 0
  const applied = []
  // leaks: true, false, or 'only' (the gates alone, for measuring them).
  // turn: the rules of the turn (src/music/build.js); the steering player's shapes and light count too.
  // follow: gates lean toward how the steering player plays, and ridden paths return (as in the game).
  // plays: false, true, or 'only' (sway, sweep and stillness alone, without the score).
  // A player at the gates: steer(seconds, world) returns the light's input. The
  // world runs as in the browser; only its gate actions are applied (what is
  // heard of beings, cues and answers is main.js's own).
  const world = steer ? createWorld({ seed, sampleRate }) : null
  const manner = createManner()
  const snd = { phrase: null, start: 0, fpt: 0, tick: 0 }
  const seen = { compiled: null, start: 0, fpt: 0 }
  const leak = new Float64Array(LEAK_MAX * EVENT_STRIDE)
  const picks = []
  const leaked = []
  const played = []
  const play = new Float64Array(PLAY_MAX * EVENT_STRIDE)
  const playAction = (type, frame, a, b, c, e) => {
    soundingInto(sched, type === ACTION_RETURN || type === ACTION_STILL ? frame : type === ACTION_DIAL ? a + 1 : a, snd)
    let n = 0
    if (type === ACTION_SWAY) n = swayBeat(play, snd.phrase, snd.start, snd.fpt, b, c)
    else if (type === ACTION_SWEEP) n = sweepRun(play, snd.phrase, snd.start, snd.fpt, b * 480, c, e)
    else if (type === ACTION_DIAL) n = dialChord(play, snd.phrase, snd.start, snd.fpt, e * 480, b, c)
    else if (type === ACTION_STILL) n = breakdown(play, a, true, sampleRate)
    else {
      if (b > 0) n = pickup(play, snd.phrase, snd.start, snd.fpt, b, (frame + 64 - snd.start) / snd.fpt)
      if (n) enqueueEvents(eng, play, n)
      n = breakdown(play, a, false, sampleRate)
    }
    if (n) enqueueEvents(eng, play, n)
    const events = []
    for (let k = 0; k < n; k++) events.push(Array.from(play.subarray(k * EVENT_STRIDE, (k + 1) * EVENT_STRIDE)))
    played.push({ type, at: frame, frame: a, b, c, events, phrase: snd.phrase.info.index })
  }
  let hushed = -1
  const hush = (frame, seconds, on) => {
    const e = new Float64Array(BREATH_ROLES.length * EVENT_STRIDE)
    BREATH_ROLES.forEach((r, k) => e.set([frame, seconds * sampleRate, on ? breathLevel(r) : 1, 0, CONTROL_PRESENCE, ROLES.indexOf(r)], k * EVENT_STRIDE))
    enqueueEvents(eng, e, BREATH_ROLES.length)
  }
  const turnAction = (type, frame, a, b) => {
    if (type === ACTION_INTENT) setIntent(director, a === KIND_DIM ? 'release' : INTENTS[a])
    else if (type === ACTION_CANCEL) cancelIntent(director)
    else if (type === ACTION_PEAK) {
      setPeak(director, a === 1)
      hush(frame + 64, a ? 0.4 : 0.1, a === 1)
      hushed = a ? b : -1
    } else if (type === ACTION_CHOSEN && hushed >= 0) { hush(hushed, 0.02, false); hushed = -1 }
  }
  const stepWorld = (frame) => {
    const ok = soundingInto(sched, frame, snd)
    seen.compiled = ok ? snd.phrase : null
    seen.start = snd.start
    seen.fpt = snd.fpt
    updateWorld(world, frame, frame, ok ? seen : null, false, steer(frame / sampleRate, world))
    if (follow) {
      updateManner(manner, world)
      setManner(director, manner.ready ? manner.share : null)
      setRide(director, world.rideAt, world.ride)
    }
    for (let i = 0; i < world.actionCount; i++) {
      const [type, a, b, c, e] = world.actions.subarray(i * ACTION_STRIDE, (i + 1) * ACTION_STRIDE)
      if (turn) turnAction(type, frame, a, b)
      if (plays && ((type >= ACTION_SWAY && type <= ACTION_RETURN) || type === ACTION_DIAL)) playAction(type, frame, a, b, c, e)
      if (type === ACTION_PICK) { chooseGate(director, a); picks.push({ at: frame / sampleRate, offer: a }) } else if (type === ACTION_LEAK) {
        soundingInto(sched, a, snd)
        const gates = snd.phrase.info.gates
        const n = leakBeat(leak, gates[b], e, a, snd.fpt, b === 0 ? 1 : b === gates.length - 1 ? 3 : 2, c, chordAt(snd.phrase, snd.tick), snd.phrase.plan, snd.phrase.info.band)
        if (leaks) enqueueEvents(eng, leak, n)
        for (let k = 0; k < n; k++) leaked.push({ offer: b, gate: gates[b], event: Array.from(leak.subarray(k * EVENT_STRIDE, (k + 1) * EVENT_STRIDE)) })
      }
    }
  }
  for (let frame = 0; frame < total; frame += BLOCK, block++) {
    while (nextAction < actions.length && actions[nextAction].at * sampleRate <= frame) {
      const a = actions[nextAction++]
      if (a.intent && !baseline) setIntent(director, a.intent)
      if (a.pulse && !baseline) setPulse(director, a.pulse)
      if (a.band && !baseline) setBand(director, a.band)
      if (a.dialect && !baseline) setDialect(director, a.dialect)
      if (a.travel && !baseline) requestTravel(director, typeof a.travel === 'string' ? a.travel : undefined)
      applied.push({ ...a, phraseAtTime: sched.phrasesStarted })
    }
    if (block % topUpEvery === 0) {
      let n
      do {
        n = scheduleUntil(sched, frame + horizon, batch, CAP)
        if (n > 0) {
          if (leaks !== 'only' && plays !== 'only') enqueueEvents(eng, batch, n)
          if (onEvents) onEvents(batch, n, sched)
        }
      } while (n === CAP)
    }
    if (world !== null && block % 6 === 0) stepWorld(frame)
    if (!render) continue
    const b0 = performance.now()
    renderBlock(eng, frame, blockL, blockR, BLOCK)
    const bt = performance.now() - b0
    if (bt > blockMax) blockMax = bt
    blockMs[blockCount++ % blockMs.length] = bt
    for (let i = 0; i < BLOCK; i++) {
      const a = Math.max(Math.abs(blockL[i]), Math.abs(blockR[i]))
      if (a > samplePeak) samplePeak = a
    }
    if (collect) {
      left.set(blockL, frame)
      right.set(blockR, frame)
    }
  }
  return {
    left, right, sampleRate, frames: total, samplePeak, stats: eng.stats, phrases, director, applied, sampled, world, picks, leaked, played,
    planMsAvg: phrases.length ? planMs / phrases.length : 0, planMaxMs,
    blockBudgetMs: (BLOCK / sampleRate) * 1000, blockMaxMs: blockMax,
    blockP99Ms: Array.from(blockMs.subarray(0, Math.min(blockCount, blockMs.length))).sort((a, b) => a - b)[Math.floor(0.99 * Math.min(blockCount, blockMs.length))] || 0,
  }
}

export function toDbfs(x) {
  return x > 0 ? 20 * Math.log10(x) : -Infinity
}

// "texture@10,ornament@30,travel@60" -> actions
export function parseActions(spec) {
  if (!spec) return []
  return spec.split(',').filter(Boolean).map((part) => {
    const [what, at] = part.split('@')
    const t = Number(at)
    if (!Number.isFinite(t)) throw new Error(`Bad action "${part}" (expected name@seconds)`)
    return what === 'travel' ? { at: t, travel: true } : { at: t, intent: what }
  }).sort((a, b) => a.at - b.at)
}
