// Offline driver: the same director, scheduler and DSP engine the browser uses,
// stepped faster than real time.
import { createDirector, createBaselineDirector, nextFrom, setIntent, setPulse, setBand, setDialect, requestTravel } from '../../src/music/director.js'
import { createScheduler, scheduleUntil } from '../../src/music/scheduler.js'
import { createEngine, enqueueEvents, renderBlock, setRoleMute } from '../../src/audio/engine.js'
import { EVENT_STRIDE, ROLES } from '../../src/shared/ids.js'
import { installPack, packAvailable } from './samples-node.mjs'

export const BLOCK = 128

// actions: [{ at: seconds, intent } | { at: seconds, pulse, band, dialect } | { at: seconds, travel: true | familyId }], sorted by time.
export function runOffline({
  seed = 1, seconds, sampleRate = 48000, collect = false, family = 'lumen', baseline = false,
  autoTravel = true, actions = [], solo = null, render = true, onEvents = null, onPhrase = null, idioms = null, samples = 'auto', ensemble = 'orchestra', pulse = 'straight', band = 'orchestra', dialect = 'romantic',
}) {
  const director = baseline ? createBaselineDirector({ seed, family, ensemble }) : createDirector({ seed, family, autoTravel, idioms, ensemble, pulse, band, dialect })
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
          enqueueEvents(eng, batch, n)
          if (onEvents) onEvents(batch, n, sched)
        }
      } while (n === CAP)
    }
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
    left, right, sampleRate, frames: total, samplePeak, stats: eng.stats, phrases, director, applied, sampled,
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
