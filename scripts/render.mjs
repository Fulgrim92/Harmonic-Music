// Renders the planner's output offline to out/render-seed<N>.wav and reports
// objective checks. Usage: npm run render -- [--seed 1] [--seconds 46]
// The WAV is a development preview; *.wav is git-ignored and never bundled.
import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { runOffline, toDbfs } from './lib/offline.mjs'
import { encodeWav } from './lib/wav.mjs'
import { ROOT } from './lib/build-html.mjs'

const { values } = parseArgs({ options: { seed: { type: 'string', default: '1' }, seconds: { type: 'string', default: '46' } } })
const seed = Number(values.seed)
const seconds = Number(values.seconds)

const t0 = performance.now()
const r = runOffline({ seed, seconds, collect: true })
const ms = performance.now() - t0

let sumSq = 0
for (let i = 0; i < r.frames; i++) sumSq += (r.left[i] * r.left[i] + r.right[i] * r.right[i]) / 2
const rms = Math.sqrt(sumSq / r.frames)

const dir = resolve(ROOT, 'out')
mkdirSync(dir, { recursive: true })
const file = resolve(dir, `render-seed${seed}.wav`)
writeFileSync(file, encodeWav(r.left, r.right, r.sampleRate))

const ceiling = -1
const peakDb = toDbfs(r.samplePeak)
console.log(`out/render-seed${seed}.wav  ${seconds}s @ ${r.sampleRate} Hz, ${r.phrases} phrases, rendered in ${ms.toFixed(0)} ms`)
console.log(`  sample peak        ${peakDb.toFixed(2)} dBFS (ceiling ${ceiling} dBFS: ${peakDb <= ceiling ? 'within' : 'OVER'})`)
console.log(`  pre-limiter peak   ${toDbfs(r.stats.peakPreLimiter).toFixed(2)} dBFS`)
console.log(`  RMS                ${toDbfs(rms).toFixed(2)} dBFS`)
console.log(`  non-finite samples ${r.stats.nonFinite}`)
console.log(`  max active voices  ${r.stats.maxActive}, stolen ${r.stats.stolen}, late events ${r.stats.late}, dropped ${r.stats.dropped}`)
console.log('  Listening review: pending (agent cannot hear audio).')
