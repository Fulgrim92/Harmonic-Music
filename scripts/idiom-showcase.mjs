// Renders one short piece per composer idiom, in the realm whose style it
// belongs to, with that idiom forced on every phrase where it applies.
// Writes out/showcase/<idiom>.wav, .mid and a README. Usage: npm run showcase [-- --seed 1]
import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { runOffline, toDbfs } from './lib/offline.mjs'
import { encodeWav } from './lib/wav.mjs'
import { ROOT } from './lib/build-html.mjs'
import { exportSmf } from '../src/music/midi.js'
import { IDIOMS } from '../src/music/idioms.js'

const { values } = parseArgs({ options: { seed: { type: 'string', default: '1' }, seconds: { type: 'string', default: '100' } } })
const seed = Number(values.seed)
const seconds = Number(values.seconds)
const HOME = {
  tintinnabuli: 'lumen', planing: 'lumen', nocturne: 'lumen', liquidation: 'lumen',
  additive: 'river', ground: 'river', alberti: 'river',
  chorale: 'vault', canon: 'vault', suspension: 'vault', circleOfFifths: 'vault',
}
const dir = resolve(ROOT, 'out', 'showcase')
mkdirSync(dir, { recursive: true })
const lines = ['# Composer idiom showcase', '', `Seed ${seed}. Each file forces one technique on every phrase where it applies. Harmony and melody techniques (circleOfFifths, liquidation) only reshape development phrases, which begin about 70–80 seconds in.`, 'Compare against `out/listen/` where idioms are chosen by realm style and player intent. Each .wav has a matching .mid.', '']
for (const [name, family] of Object.entries(HOME)) {
  const r = runOffline({ seed, seconds, collect: true, family, autoTravel: false, idioms: [name] })
  writeFileSync(resolve(dir, `${name}.wav`), encodeWav(r.left, r.right, r.sampleRate))
  writeFileSync(resolve(dir, `${name}.mid`), exportSmf(r.phrases.map((c) => c.plan), { title: `QUALIA ${name}` }))
  const used = r.phrases.filter((c) => c.info.idioms.includes(name)).length
  lines.push(`## ${name}.wav — after ${IDIOMS[name].after}`, '', `Realm ${family}. Applied in ${used} of ${r.phrases.length} phrases (${r.phrases.map((c) => c.info.slot).join(', ')}).`, `Peak ${toDbfs(r.samplePeak).toFixed(1)} dBFS, voices max ${r.stats.maxActive}, late ${r.stats.late}, validation fallbacks ${r.director.diagnostics.length}.`, '')
  console.log(`out/showcase/${name}.wav  ${family}, used in ${used}/${r.phrases.length} phrases, peak ${toDbfs(r.samplePeak).toFixed(1)} dBFS, fallbacks ${r.director.diagnostics.length}`)
}
writeFileSync(resolve(dir, 'README.md'), lines.join('\n'))
console.log('Listening review: pending (the agent cannot hear audio).')
