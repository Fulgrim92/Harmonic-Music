import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createDirector, nextCompiled } from '../src/music/director.js'
import { pcHue, hueRgb, createSynesthesia, updateSynesthesia } from '../src/game/synesthesia.js'

const hueDist = (a, b) => { const d = Math.abs(a - b) % 1; return Math.min(d, 1 - d) }

test('the circle of fifths goes round the colour wheel', () => {
  for (let pc = 0; pc < 12; pc++) assert.ok(Math.abs(hueDist(pcHue(pc), pcHue((pc + 7) % 12)) - 1 / 12) < 1e-9, `fifth above ${pc}`)
  assert.equal(pcHue(0), 0)
  const rgb = new Float32Array(3)
  hueRgb(pcHue(0), 1, 1, rgb, 0)
  assert.deepEqual(Array.from(rgb), [1, 0, 0], 'C is red')
  hueRgb(pcHue(2), 1, 1, rgb, 0)
  assert.ok(rgb[0] > 0.99 && rgb[1] > 0.99 && rgb[2] < 0.01, 'D is yellow')
})

test('the colours change exactly at the chord changes of a real phrase', () => {
  const d = createDirector({ seed: 4 })
  const compiled = nextCompiled(d)
  const tl = compiled.chordTimeline
  assert.ok(tl.length >= 2)
  const s = createSynesthesia()
  const targetAt = (tick) => { updateSynesthesia(s, 0, compiled, tick, 0.5); return Array.from(s.target) }
  const expect = (pcs) => { const o = new Float32Array(9); for (let k = 0; k < 3; k++) hueRgb(pcHue(pcs[k % pcs.length]), 0.85, 1, o, k * 3); return Array.from(o) }
  for (let i = 0; i < tl.length; i++) {
    assert.deepEqual(targetAt(tl[i].tick), expect(tl[i].pcs), `at chord ${i}`)
    if (i + 1 < tl.length && tl[i + 1].tick - 1 > tl[i].tick) assert.deepEqual(targetAt(tl[i + 1].tick - 1), expect(tl[i].pcs), `still chord ${i} just before the change`)
  }
})

test('the colours flow to a new chord within half a second and hold without a phrase', () => {
  const d = createDirector({ seed: 4 })
  const compiled = nextCompiled(d)
  const tl = compiled.chordTimeline
  const s = createSynesthesia()
  updateSynesthesia(s, 0.1, compiled, tl[1].tick, 0.5)
  for (let f = 0; f < 30; f++) updateSynesthesia(s, 1 / 60, compiled, tl[1].tick, 0.5)
  for (let i = 0; i < 9; i++) assert.ok(Math.abs(s.colours[i] - s.target[i]) < 0.02, `channel ${i}`)
  const held = Array.from(s.target)
  for (let f = 0; f < 60; f++) updateSynesthesia(s, 1 / 60, null, 0, 0.5)
  assert.deepEqual(Array.from(s.target), held, 'no phrase heard: the last chord stays')
  for (let i = 0; i < 9; i++) assert.ok(Math.abs(s.colours[i] - held[i]) < 1e-3)
  for (const v of s.colours) assert.ok(Number.isFinite(v) && v >= 0 && v <= 1)
})

test('abstraction follows the awakening, within 0.15..1, and can be pinned', () => {
  const s = createSynesthesia()
  let prev = 0
  for (let a = 0; a <= 1.0001; a += 0.05) {
    updateSynesthesia(s, 0, null, 0, a)
    assert.ok(s.abstract >= prev - 1e-12 && s.abstract >= 0.15 && s.abstract <= 1)
    prev = s.abstract
  }
  updateSynesthesia(s, 0, null, 0, 0.12)
  assert.ok(Math.abs(s.abstract - 0.15) < 1e-9, 'the misty start is still a place')
  updateSynesthesia(s, 0, null, 0, 1)
  assert.ok(Math.abs(s.abstract - 1) < 1e-9, 'radiant is pure colour')
  updateSynesthesia(s, 0, null, 0, 0.12, 0.7)
  assert.equal(s.abstract, 0.7)
})
