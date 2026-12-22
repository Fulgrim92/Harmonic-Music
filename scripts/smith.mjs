// The game's smithed sounds, measured (docs/design-cards/sound-smith.md):
// checks each against the Sound Smith's rules and writes out/smith/<name>.wav
// and .png. Usage: npm run smith [-- strike_light ...] [--takes 8]
// --takes tries that many random takes of a sound and names the best one, to be
// written into src/audio/smith-recipes.js by hand.
import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { ROOT } from './lib/build-html.mjs'
import { encodeWav } from './lib/wav.mjs'
import { spectrogramPng } from './lib/audio-analysis.mjs'
import { smithJudge } from './lib/smith-measure.mjs'
import { smithRender, SMITH_NAMES, SMITH_RATE } from '../src/audio/smith.js'

const { values, positionals } = parseArgs({ allowPositionals: true, options: { takes: { type: 'string', default: '0' } } })
const dir = resolve(ROOT, 'out', 'smith')
mkdirSync(dir, { recursive: true })
let broken = 0
for (const name of positionals.length ? positionals : SMITH_NAMES) {
  const t0 = performance.now()
  const x = smithRender(name)
  const ms = performance.now() - t0
  const { got, bad } = smithJudge(name, x, SMITH_RATE)
  broken += bad.length
  console.log(`${name.padEnd(13)} ${Object.entries(got).map(([k, v]) => `${k} ${v.toFixed(0)}`).join('  ')}  (${ms.toFixed(0)} ms to render)`)
  for (const b of bad) console.log(`    ! ${b}`)
  if (Number(values.takes) > 0) {
    // Fewest broken rules, then the loudest moment nearest the downbeat.
    const takes = Array.from({ length: Number(values.takes) }, (_, k) => ({ k, ...smithJudge(name, smithRender(name, k), SMITH_RATE) }))
    takes.sort((a, b) => a.bad.length - b.bad.length || (name.startsWith('strike') ? a.got.peak_ms - b.got.peak_ms : 0) || a.k - b.k)
    console.log(`    best take: ${takes[0].k} (${takes[0].bad.length} rules broken)`)
  }
  writeFileSync(resolve(dir, `${name}.wav`), encodeWav(x, x, SMITH_RATE))
  writeFileSync(resolve(dir, `${name}.png`), spectrogramPng(x, SMITH_RATE, { width: 600, height: 300, size: 512 }))
}
console.log('Listening review: the director\'s.')
process.exitCode = broken ? 1 : 0
