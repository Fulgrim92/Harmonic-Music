import test from 'node:test'
import assert from 'node:assert/strict'
import { graceColour } from '../src/game/looks.js'
import { hueRgb, pcHue } from '../src/game/synesthesia.js'

const hueOf = (c) => { const m = Math.max(...c); const d = m - Math.min(...c); const h = m === c[0] ? (c[1] - c[2]) / d : m === c[1] ? 2 + (c[2] - c[0]) / d : 4 + (c[0] - c[1]) / d; return ((h / 6) % 1 + 1) % 1 }

test('graced chord colours stay in range and twelve pitch classes stay distinct', () => {
  const hues = []
  for (let pc = 0; pc < 12; pc++) {
    const c = [0, 0, 0, 9]
    hueRgb(pcHue(pc), 0.85, 1, c, 0)
    graceColour(c, 0)
    assert.ok(c.slice(0, 3).every((x) => x >= 0 && x <= 1.2), `pitch class ${pc}: ${c}`)
    assert.equal(c[3], 9)
    hues.push(hueOf(c.slice(0, 3)))
  }
  const s = [...hues].sort((a, b) => a - b)
  for (let k = 0; k < 12; k++) assert.ok(((s[(k + 1) % 12] - s[k] + 1) % 1) > 0.01, 'distinct hues')
})
