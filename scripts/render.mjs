// Renders the director's music offline to out/<name>.wav plus out/<name>.json
// (accepted phrase plans), and prints objective checks.
// Usage: npm run render -- [--seed 1] [--seconds 60] [--family lumen|river|vault|knot|abyss|weave|home]
//          [--actions texture@10,ornament@30,travel@60] [--baseline] [--solo lead] [--recipe echoes] [--name x]
// --recipe forces that discovery recipe on every phrase that can take one.
// WAVs are development previews: git-ignored and never bundled.
import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { runOffline, toDbfs, parseActions } from './lib/offline.mjs'
import { analyzePhrases } from './lib/analyze.mjs'
import { encodeWav } from './lib/wav.mjs'
import { ROOT } from './lib/build-html.mjs'
import { FAMILY_ORDER } from '../src/music/families.js'
import { exportSmf } from '../src/music/midi.js'

const { values } = parseArgs({
  options: {
    seed: { type: 'string', default: '1' },
    seconds: { type: 'string', default: '60' },
    family: { type: 'string', default: 'lumen' },
    actions: { type: 'string', default: '' },
    baseline: { type: 'boolean', default: false },
    'no-travel': { type: 'boolean', default: false },
    solo: { type: 'string' },
    synth: { type: 'boolean', default: false },
    ensemble: { type: 'string', default: 'orchestra' },
    recipe: { type: 'string' },
    name: { type: 'string' },
  },
})
const seed = Number(values.seed)
const seconds = Number(values.seconds)
const actions = parseActions(values.actions)
const name = values.name || `${values.baseline ? 'baseline' : values.family}-seed${seed}${values.actions ? '-' + values.actions.replace(/[@,]/g, '_') : ''}${values.solo ? '-solo-' + values.solo : ''}${values.recipe ? '-' + values.recipe : ''}`

const t0 = performance.now()
const r = runOffline({ seed, seconds, collect: true, family: values.family, baseline: values.baseline, actions, solo: values.solo || null, autoTravel: !values['no-travel'], samples: values.synth ? 'off' : 'auto', ensemble: values.ensemble, recipe: values.recipe || null, worlds: FAMILY_ORDER.length })
const ms = performance.now() - t0

let sumSq = 0
for (let i = 0; i < r.frames; i++) sumSq += (r.left[i] * r.left[i] + r.right[i] * r.right[i]) / 2
const rms = Math.sqrt(sumSq / r.frames)

const dir = resolve(ROOT, 'out')
mkdirSync(dir, { recursive: true })
writeFileSync(resolve(dir, `${name}.wav`), encodeWav(r.left, r.right, r.sampleRate))
writeFileSync(resolve(dir, `${name}.mid`), exportSmf(r.phrases.map((c) => c.plan), { title: `QUALIA ${name}` }))
writeFileSync(resolve(dir, `${name}.json`), JSON.stringify({ seed, seconds, family: values.family, baseline: values.baseline, actions: r.applied, phrases: r.phrases.map((c) => ({ info: c.info, plan: c.plan })) }, null, 1))

const peakDb = toDbfs(r.samplePeak)
console.log(`out/${name}.wav (+ .mid, .json)  ${seconds}s @ ${r.sampleRate} Hz, ${r.phrases.length} phrases, rendered in ${(ms / 1000).toFixed(1)} s`)
console.log(`  sample peak ${peakDb.toFixed(2)} dBFS (ceiling -1: ${peakDb <= -1 ? 'within' : 'OVER'}), pre-limiter ${toDbfs(r.stats.peakPreLimiter).toFixed(2)} dBFS, RMS ${toDbfs(rms).toFixed(2)} dBFS`)
console.log(`  orchestra: ${r.sampled ? `recorded (VSCO 2 CE, ${r.sampled} instruments; the rest synthesized)` : 'synthesized'}`)
console.log(`  voices max ${r.stats.maxActive}, stolen ${r.stats.stolen}, late ${r.stats.late}, dropped ${r.stats.dropped}, non-finite ${r.stats.nonFinite}`)
console.log(`  planning ${r.planMsAvg.toFixed(2)} ms/phrase avg, ${r.planMaxMs.toFixed(2)} ms max; validation fallbacks ${r.director.diagnostics.length}`)
for (const c of r.phrases) {
  const i = c.info
  console.log(`  ${String(i.index).padStart(3)} ${i.family.padEnd(5)} ${i.slot.padEnd(4)} ${(i.intent || '').padEnd(10)} ${i.transforms.join('+').padEnd(34)} ${i.chords.join(' ')}`)
}
console.log('  analysis', JSON.stringify(analyzePhrases(r.phrases)))
console.log('  Listening review: pending (the agent cannot hear audio).')
