// Audio check for an agent that cannot hear: renders the kit and a passage in
// every pulse with the real engine, measures the audio against the score, and
// writes out/audio-check/report.md with spectrogram pictures.
// Usage: npm run audio-check [-- --family lumen --samples auto|off --seconds 40]
// This is evidence for a review, never a passed listening gate (CLAUDE.md).
import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { ROOT } from './lib/build-html.mjs'
import { PULSES } from '../src/music/pulse.js'
import { STYLES } from './lib/styles.mjs'
import { gateChecks, leakLevels, kitChecks, timpaniChecks, drumChecks, leadChecks, mixChecks, KIT } from './lib/audio-checks.mjs'
import { swayChecks, sweepChecks, stillChecks, dialChecks, turnChecks } from './lib/play-checks.mjs'
import { spectrogramPng } from './lib/audio-analysis.mjs'

const { values } = parseArgs({ options: { family: { type: 'string', default: 'lumen' }, samples: { type: 'string', default: 'auto' }, seconds: { type: 'string', default: '40' } } })
const opts = { family: values.family, samples: values.samples, seconds: Number(values.seconds) }
const dir = resolve(ROOT, 'out', 'audio-check')
mkdirSync(dir, { recursive: true })

const all = []
const lines = ['# Audio check', '', `Family ${opts.family}, ${opts.seconds} s per render, orchestra samples: ${opts.samples}. Desktop, offline render by the game's own engine.`, '', '**PASS** = the audio agrees with the score or sits in the typical range. **WARN** = outside the typical range; someone should listen. **FAIL** = the audio contradicts the score or is defective.', 'These are measurements. They cannot say whether the music is good.', '']
const table = (title, rows) => {
  all.push(...rows)
  lines.push(`## ${title}`, '', '| Check | Measured | Expected | Result |', '|---|---|---|---|', ...rows.map((r) => `| ${r.check} | ${r.value} | ${r.expect} | ${r.status} |`), '')
  for (const r of rows) if (r.status !== 'PASS') console.log(`${r.status}  ${r.check}: ${r.value} (expected ${r.expect})`)
}
const picture = (name, png, caption) => {
  writeFileSync(resolve(dir, name), png)
  lines.push(`![${caption}](${name})`, '', `*${caption}*`, '')
}

const kit = kitChecks()
table('The drum kit, one hit each (synthesised)', kit.rows)
for (const name of KIT) {
  const h = kit.hits[name]
  picture(`kit-${name}.png`, spectrogramPng(h.mono, h.sr, { to: Math.round(h.sr * (name === 'ride' ? 1.5 : 0.6)), width: 600, height: 300, size: 1024 }), `${name}: ${name === 'ride' ? '1.5' : '0.6'} s, 30 Hz to 16 kHz (log), lines at 100 Hz, 1 kHz, 10 kHz`)
}

const timpani = timpaniChecks(opts.samples)
if (timpani.rows.length) table('The timpani, recorded', timpani.rows)

let reference = null
for (const pulse of PULSES) {
  const mix = mixChecks(pulse, opts, reference)
  if (pulse === 'straight') reference = mix.rmsDb
  const drums = drumChecks(pulse, opts)
  const lead = leadChecks(pulse, opts)
  table(`Pulse: ${pulse}`, [...mix.rows, ...drums.rows, ...lead.rows])
  lines.push(`Levels alone (dBFS RMS): ${Object.entries(mix.level).map(([r, v]) => `${r} ${v.toFixed(1)}`).join(', ')}`, '')
  // Two bars from the second phrase, with the score's beats marked in red at the top.
  const sr = mix.passage.sampleRate
  const beat = (sr * 60) / mix.passage.phrases[0].bpm
  const from = Math.round(beat * 16)
  const to = Math.round(beat * 24)
  const marks = Array.from({ length: 9 }, (_, k) => from + k * beat)
  if (to < mix.passage.frames) {
    picture(`pulse-${pulse}-mix.png`, spectrogramPng(mix.passage.mono, sr, { from, to, marks }), `${pulse}, full mix, bars 5 and 6; red ticks are the score's beats`)
    if (pulse !== 'straight' && pulse !== 'drift') picture(`pulse-${pulse}-drums.png`, spectrogramPng(drums.passage.mono, sr, { from, to, marks }), `${pulse}, percussion alone, the same two bars`)
  }
}

// The five named styles (docs/design-cards/bands-and-colours.md), against Symphonic.
for (const { name, pulse, band, dialect } of STYLES) {
  if (name === 'symphonic') continue
  const o = { ...opts, name, band, dialect }
  const mix = mixChecks(pulse, o, reference)
  table(`Style: ${name} (${pulse}, ${band}, ${dialect})`, [...mix.rows, ...leadChecks(pulse, o).rows])
  lines.push(`Levels alone (dBFS RMS): ${Object.entries(mix.level).map(([r, v]) => `${r} ${v.toFixed(1)}`).join(', ')}`, '')
  const sr = mix.passage.sampleRate
  const beat = (sr * 60) / mix.passage.phrases[0].bpm
  const from = Math.round(beat * 16)
  const to = Math.round(beat * 24)
  if (to < mix.passage.frames) picture(`style-${name}-mix.png`, spectrogramPng(mix.passage.mono, sr, { from, to, marks: Array.from({ length: 9 }, (_, k) => from + k * beat) }), `${name}, full mix, bars 5 and 6`)
}

// Gates (docs/design-cards/gates.md): one of each kind; Colour comes with the second fork.
table('Gates: what they leak', leakLevels(opts.samples).rows)
for (const [kind, fork] of [['pulse', 0], ['band', 0], ['dialect', 1]]) {
  const g = gateChecks(kind, { ...opts, fork })
  table(`Gate: ${kind}`, g.rows)
  const from = Math.round((g.at.from + 4 * g.at.beat) * g.sampleRate)
  const to = Math.min(g.mono.length, from + Math.round(20 * g.at.beat * g.sampleRate))
  picture(`gate-${kind}.png`, spectrogramPng(g.mono, g.sampleRate, { from, to, marks: [from + 8 * g.at.beat * g.sampleRate, g.at.to * g.sampleRate] }), `${kind} gate: two bars of leaks, the quiet cadence bar, then the new card (marks: leaks end, new phrase)`)
}

// Sway, Sweep and Stillness (docs/design-cards/sway-sweep-stillness.md).
const playRows = []
const playPictures = []
for (const [check, pulse, band] of [
  [swayChecks, 'swing', 'combo'], [swayChecks, 'four', 'machine'], [swayChecks, 'half', 'orchestra'],
  [sweepChecks, 'straight', 'orchestra'], [sweepChecks, 'swing', 'combo'], [sweepChecks, 'four', 'machine'],
  [dialChecks, 'straight', 'orchestra'], [dialChecks, 'swing', 'combo'], [dialChecks, 'four', 'machine'],
  [stillChecks, 'straight', 'orchestra'], [stillChecks, 'four', 'machine'], [stillChecks, 'swing', 'combo'],
]) {
  const r = check(pulse, band, opts)
  playRows.push(...r.rows)
  if (r.from === undefined || pulse === 'swing') continue
  const x = r.mix.left.map((v, i) => (v + r.mix.right[i]) / 2)
  const from = Math.max(0, r.from - 2 * r.mix.sampleRate)
  playPictures.push([`play-${check.name.replace('Checks', '')}-${pulse}.png`, spectrogramPng(x, r.mix.sampleRate, { from, to: Math.min(x.length, (r.to || r.from + 5 * r.mix.sampleRate) + 4 * r.mix.sampleRate), marks: [r.from, ...(r.to ? [r.to] : [])] }), `${check.name.replace('Checks', '')}, ${pulse}, ${band}: red marks where it starts${r.to ? ' and ends' : ''}`])
}
table('Sway, Sweep and Stillness', playRows)
for (const p of playPictures) picture(...p)

// The turn (docs/design-cards/the-turn.md).
table('The turn', [['straight', 'orchestra'], ['swing', 'combo'], ['four', 'machine'], ['drift', 'orchestra'], ['half', 'combo']].flatMap(([pulse, band]) => {
  const r = turnChecks(pulse, band, opts)
  if (r.levels) lines.push(`${pulse}, ${band}, dBFS RMS phrase by phrase to the peak: ${r.levels.map((x) => x.toFixed(1)).join(', ')}`, '')
  return r.rows
}))

const count = (s) => all.filter((r) => r.status === s).length
lines.splice(6, 0, `**Result: ${count('PASS')} pass, ${count('WARN')} warn, ${count('FAIL')} fail.**`, '')
writeFileSync(resolve(dir, 'report.md'), lines.join('\n'))
console.log(`out/audio-check/report.md: ${count('PASS')} pass, ${count('WARN')} warn, ${count('FAIL')} fail. Listening review: still the director's.`)
process.exitCode = count('FAIL') ? 1 : 0
