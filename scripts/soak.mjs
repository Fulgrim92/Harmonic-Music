// Long-session simulation through the real director, scheduler and engine.
// A seeded "player" submits intents at irregular times; realms change on
// their own. Reports boundedness, timing, planning cost and diversity.
// Usage: npm run soak -- [--minutes 30] [--seed 1] [--idle]   (--idle: no input at all)
import { parseArgs } from 'node:util'
import { runOffline, toDbfs } from './lib/offline.mjs'
import { analyzePhrases } from './lib/analyze.mjs'
import { EVENT_CAP, MAX_VOICES } from '../src/audio/engine.js'
import { INTENTS } from '../src/music/director.js'
import { EVENT_STRIDE } from '../src/shared/ids.js'
import { FAMILY_ORDER } from '../src/music/families.js'
import { createRng, rngNext } from '../src/music/rng.js'

const { values } = parseArgs({ options: { minutes: { type: 'string', default: '30' }, seed: { type: 'string', default: '1' }, idle: { type: 'boolean', default: false } } })
const minutes = Number(values.minutes)
const seed = Number(values.seed)

const actions = []
if (!values.idle) {
  const rng = createRng(seed * 7919)
  for (let t = 8; t < minutes * 60; t += 12 + rngNext(rng) * 40) {
    actions.push({ at: Math.round(t), intent: INTENTS[Math.floor(rngNext(rng) * 3)] })
  }
}

let lastStart = -Infinity
let outOfOrder = 0
const onEvents = (batch, n) => {
  for (let i = 0; i < n; i++) {
    const start = batch[i * EVENT_STRIDE]
    if (start < lastStart) outOfOrder++
    lastStart = start
  }
}

const t0 = performance.now()
const r = runOffline({ seed, seconds: minutes * 60, actions, onEvents, worlds: FAMILY_ORDER.length })
const ms = performance.now() - t0
const s = r.stats
const a = analyzePhrases(r.phrases)
const families = {}
let transitions = 0
for (const c of r.phrases) {
  families[c.info.family] = (families[c.info.family] || 0) + 1
  if (c.info.slot === 'T') transitions++
}

const problems = []
if (s.dropped > 0) problems.push(`${s.dropped} events dropped`)
if (s.late > 0) problems.push(`${s.late} late events`)
if (s.nonFinite > 0) problems.push(`${s.nonFinite} non-finite samples`)
if (outOfOrder > 0) problems.push(`${outOfOrder} events out of order`)
if (s.maxPending >= EVENT_CAP) problems.push('event queue reached capacity')
if (r.director.diagnostics.length) problems.push(`${r.director.diagnostics.length} validation fallbacks`)
if (r.samplePeak > Math.pow(10, -1 / 20)) problems.push('sample peak above -1 dBFS')

console.log(`Soak: ${minutes} simulated minutes, seed ${seed}, ${values.idle ? 'no input' : actions.length + ' intents'}; ran in ${(ms / 1000).toFixed(1)} s (${((minutes * 60000) / ms).toFixed(0)}x real time on this machine)`)
console.log(`  phrases ${r.phrases.length} (${a.bars} bars), transitions ${transitions}, phrases per realm ${JSON.stringify(families)}`)
console.log(`  queue max ${s.maxPending}/${EVENT_CAP}, voices max ${s.maxActive}/${MAX_VOICES}, stolen ${s.stolen}, late ${s.late}, dropped ${s.dropped}, out of order ${outOfOrder}, non-finite ${s.nonFinite}`)
console.log(`  sample peak ${toDbfs(r.samplePeak).toFixed(2)} dBFS, pre-limiter ${toDbfs(s.peakPreLimiter).toFixed(2)} dBFS`)
console.log(`  audio block (${r.blockBudgetMs.toFixed(2)} ms budget): p99 of last 4096 blocks ${r.blockP99Ms.toFixed(3)} ms, worst ${r.blockMaxMs.toFixed(3)} ms (this machine, single thread)`)
console.log(`  planning ${r.planMsAvg.toFixed(2)} ms/phrase avg, ${r.planMaxMs.toFixed(2)} ms max (main thread, this machine)`)
console.log(`  diversity: ${a.distinctPhrasePct}% distinct phrases, most repeated phrase x${a.mostRepeatedPhraseCount}, longest identical run ${a.longestIdenticalRun}, ${a.distinctChord4grams} distinct 4-chord sequences`)
console.log(`  musical: motif recurs in ${a.motifRecurrencePct}% of phrases, strong-beat consonance ${a.strongBeatConsonancePct}%, lead leaps > 5th ${a.leadLeapsOverFifthPct}%`)
console.log(`  notes per bar ${JSON.stringify(a.notesPerBar)}`)
if (problems.length) {
  console.log(`FAIL: ${problems.join('; ')}`)
  process.exitCode = 1
} else console.log('OK: bounded queues, no late, dropped, out-of-order or non-finite output, no validation fallbacks, peaks under -1 dBFS')
