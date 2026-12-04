// Choice causality (design doc §14): for several seeds, compare the score after
// each intent with the score after doing nothing, over the same phrases.
// Counts as different only if active roles, chord sequence or lead contour
// differ (patch, velocity and effect differences do not count).
// Usage: npm run causality -- [--seeds 1,2,3,4,5] [--at 1] [--window 4]
import { parseArgs } from 'node:util'
import { createDirector, nextCompiled, setIntent, INTENTS } from '../src/music/director.js'
import { contourOf } from '../src/music/validator.js'

const { values } = parseArgs({ options: { seeds: { type: 'string', default: '1,2,3,4,5,6,7,8' }, at: { type: 'string', default: '1' }, window: { type: 'string', default: '4' } } })
const seeds = values.seeds.split(',').map(Number)
const at = Number(values.at)
const win = Number(values.window)

function run(seed, intent) {
  const d = createDirector({ seed })
  const out = []
  for (let i = 0; i < at + win; i++) {
    if (i === at && intent) setIntent(d, intent)
    const c = nextCompiled(d)
    if (i >= at) out.push(c)
  }
  return out
}

const describe = (c) => {
  const lead = c.plan.tracks.find((t) => t.role === 'lead')
  return {
    roles: c.plan.tracks.map((t) => t.role).sort().join(','),
    chords: c.plan.chords.map((x) => x.symbol).join(' '),
    contour: lead ? contourOf(lead.notes.map((n) => n[2])).join(',') : '',
  }
}

let failures = 0
const rows = []
for (const seed of seeds) {
  const base = run(seed, null).map(describe)
  for (const intent of INTENTS) {
    const path = run(seed, intent).map(describe)
    const dims = new Set()
    path.forEach((p, i) => {
      if (p.roles !== base[i].roles) dims.add('roles')
      if (p.chords !== base[i].chords) dims.add('chords')
      if (p.contour !== base[i].contour) dims.add('lead contour')
    })
    const firstDiff = path.findIndex((p, i) => p.roles !== base[i].roles || p.chords !== base[i].chords || p.contour !== base[i].contour)
    if (!dims.size) failures++
    rows.push(`seed ${String(seed).padEnd(3)} ${intent.padEnd(10)} ${dims.size ? 'DIFFERENT' : 'SAME     '}  ${[...dims].join(', ') || '-'}${firstDiff >= 0 ? `  (from phrase ${at + firstDiff})` : ''}`)
  }
}
console.log(`Choice causality: intent submitted before phrase ${at}, compared over ${win} phrases`)
for (const r of rows) console.log('  ' + r)
console.log(failures ? `FAIL: ${failures} intent paths sounded structurally the same as doing nothing` : `OK: all ${rows.length} intent paths differ structurally from doing nothing`)
if (failures) process.exitCode = 1
