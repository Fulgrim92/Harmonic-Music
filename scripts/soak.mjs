// Simulates a long session through the real planner, scheduler and engine and
// reports boundedness and diversity. Usage: npm run soak -- [--minutes 30] [--seed 1]
import { parseArgs } from 'node:util'
import { runOffline, toDbfs } from './lib/offline.mjs'
import { EVENT_CAP, MAX_VOICES } from '../src/audio/engine.js'

const { values } = parseArgs({ options: { minutes: { type: 'string', default: '30' }, seed: { type: 'string', default: '1' } } })
const minutes = Number(values.minutes)
const seed = Number(values.seed)

const phraseSeq = []
let lastPhraseCount = 0
let events = 0
let lastStart = -Infinity
let outOfOrder = 0
const onEvents = (batch, n, sched) => {
  events += n
  for (let i = 0; i < n; i++) {
    const start = batch[i * 4]
    if (start < lastStart) outOfOrder++
    lastStart = start
  }
  if (sched.phrasesStarted !== lastPhraseCount) {
    lastPhraseCount = sched.phrasesStarted
    phraseSeq.push(sched.phraseIndex)
  }
}

const t0 = performance.now()
const r = runOffline({ seed, seconds: minutes * 60, onEvents })
const ms = performance.now() - t0

// Diversity: distinct phrases, longest identical run, distinct 4-phrase windows.
const distinct = new Set(phraseSeq).size
let longestRun = 0
for (let i = 0, run = 0; i < phraseSeq.length; i++) {
  run = i > 0 && phraseSeq[i] === phraseSeq[i - 1] ? run + 1 : 1
  if (run > longestRun) longestRun = run
}
const windows = new Set()
for (let i = 0; i + 4 <= phraseSeq.length; i++) windows.add(phraseSeq.slice(i, i + 4).join(','))

const s = r.stats
const problems = []
if (s.dropped > 0) problems.push(`${s.dropped} events dropped`)
if (s.late > 0) problems.push(`${s.late} late events`)
if (s.nonFinite > 0) problems.push(`${s.nonFinite} non-finite samples`)
if (outOfOrder > 0) problems.push(`${outOfOrder} events out of order`)
if (s.maxPending >= EVENT_CAP) problems.push('event queue reached capacity')

console.log(`Soak: ${minutes} simulated minutes, seed ${seed}, ran in ${(ms / 1000).toFixed(1)} s (${((minutes * 60000) / ms).toFixed(0)}x real time, this machine)`)
console.log(`  phrases ${r.phrases}, events ${events}`)
console.log(`  max pending events ${s.maxPending} / ${EVENT_CAP}, max active voices ${s.maxActive} / ${MAX_VOICES}, stolen ${s.stolen}`)
console.log(`  late ${s.late}, dropped ${s.dropped}, out of order ${outOfOrder}, non-finite ${s.nonFinite}`)
console.log(`  sample peak ${toDbfs(r.samplePeak).toFixed(2)} dBFS, pre-limiter ${toDbfs(s.peakPreLimiter).toFixed(2)} dBFS`)
console.log(`  diversity: ${distinct} distinct phrases, longest identical run ${longestRun}, ${windows.size} distinct 4-phrase windows`)
console.log('  (Milestone 0 planner is a 2-phrase stub: low diversity is expected and is not a pass for §14 Continuation.)')
if (problems.length) {
  console.log(`FAIL: ${problems.join('; ')}`)
  process.exitCode = 1
} else {
  console.log('OK: queues bounded, no late, dropped, out-of-order or non-finite output')
}
