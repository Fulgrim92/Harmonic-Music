// Offline driver: the same planner, scheduler and DSP engine the browser uses,
// stepped faster than real time.
import { createPlanner } from '../../src/music/planner.js'
import { createScheduler, scheduleUntil } from '../../src/music/scheduler.js'
import { createEngine, enqueueEvents, renderBlock } from '../../src/audio/engine.js'

export const BLOCK = 128

// Runs `seconds` of simulated time. If collect is true, returns the rendered
// audio; otherwise audio is rendered and discarded (stats only).
export function runOffline({ seed = 1, seconds, sampleRate = 48000, collect = false, onEvents = null }) {
  const planner = createPlanner(seed)
  const sched = createScheduler(planner, sampleRate, 0)
  const eng = createEngine(sampleRate)
  const total = Math.ceil((seconds * sampleRate) / BLOCK) * BLOCK
  const left = collect ? new Float32Array(total) : null
  const right = collect ? new Float32Array(total) : null
  const blockL = new Float32Array(BLOCK)
  const blockR = new Float32Array(BLOCK)
  const batch = new Float64Array(256 * 4)
  // Mirror the browser: top up a 200 ms horizon roughly every 25 ms.
  const horizon = Math.round(0.2 * sampleRate)
  const topUpEvery = Math.max(1, Math.round((0.025 * sampleRate) / BLOCK))
  let samplePeak = 0
  let block = 0
  for (let frame = 0; frame < total; frame += BLOCK, block++) {
    if (block % topUpEvery === 0) {
      let n
      do {
        n = scheduleUntil(sched, frame + horizon, batch, 256)
        if (n > 0) {
          enqueueEvents(eng, batch, n)
          if (onEvents) onEvents(batch, n, sched)
        }
      } while (n === 256)
    }
    renderBlock(eng, frame, blockL, blockR, BLOCK)
    for (let i = 0; i < BLOCK; i++) {
      const a = Math.max(Math.abs(blockL[i]), Math.abs(blockR[i]))
      if (a > samplePeak) samplePeak = a
    }
    if (collect) {
      left.set(blockL, frame)
      right.set(blockR, frame)
    }
  }
  return { left, right, sampleRate, frames: total, samplePeak, stats: eng.stats, phrases: sched.phrasesStarted, planner }
}

export function toDbfs(x) {
  return x > 0 ? 20 * Math.log10(x) : -Infinity
}
