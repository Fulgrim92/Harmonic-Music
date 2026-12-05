import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createDirector, nextCompiled } from '../src/music/director.js'
import { createScheduler, scheduleUntil, soundingInto } from '../src/music/scheduler.js'
import { EVENT_STRIDE } from '../src/shared/ids.js'
import { createWorld, updateWorld, writeInstances, KIND_MOTE, KIND_TRAIL, RECIPE_COUNTERPOINT, RECIPE_MIRROR, RECIPE_OPENING } from '../src/game/world.js'

// The world side of the discovery recipes (docs/design-cards/discovery-recipes.md).
const SR = 48000
const FRAME = SR / 60

function run(seconds, recipe, watch) {
  const d = createDirector({ seed: 2, recipe })
  const s = createScheduler(() => nextCompiled(d), SR, 0)
  const w = createWorld({ seed: 2, sampleRate: SR })
  const batch = new Float64Array(256 * EVENT_STRIDE)
  const snd = { phrase: null, start: 0, fpt: 0, tick: 0 }
  const wp = { compiled: null, start: 0, fpt: 0 }
  const inst = new Float32Array(512 * 12)
  const pal = new Float32Array(18).fill(0.5)
  for (let ahead = 0; ahead < seconds * SR; ahead += FRAME) {
    while (scheduleUntil(s, ahead + 0.2 * SR, batch, 256) === 256);
    const ok = soundingInto(s, ahead, snd)
    wp.compiled = ok ? snd.phrase : null
    wp.start = snd.start
    wp.fpt = snd.fpt
    const heard = ahead - 0.05 * SR
    updateWorld(w, heard, ahead, ok ? wp : null, false, { x: 0, y: -0.3, active: false, held: false })
    const n = writeInstances(w, heard, inst, 512, pal, heard / SR)
    watch(w, inst, n, heard)
  }
}

function moteSides(recipe) {
  const xs = []
  run(30, recipe, (w) => {
    for (let i = 0; i < w.kind.length; i++) if (w.state[i] === 1 && w.kind[i] === KIND_MOTE && !w.alt[i] && w.spawn[i] >= 0 && !xs.some((e) => e[0] === w.spawn[i])) xs.push([w.spawn[i], w.x[i], w.recipe])
  })
  return xs
}

test('mirror: the melody lights come from the mirrored side', () => {
  const plain = moteSides(null)
  const mirror = moteSides('mirror')
  let flipped = 0
  let compared = 0
  for (const [sp, x, r] of mirror) {
    const p = plain.find((e) => e[0] === sp)
    if (!p || Math.abs(x) < 1e-6) continue
    compared++
    if (r === RECIPE_MIRROR && Math.sign(x) === -Math.sign(p[1])) flipped++
  }
  assert.ok(compared > 5, `compared ${compared}`)
  assert.ok(flipped > 0, 'flipped in mirror phrases')
  assert.ok(mirror.some((e) => e[2] === RECIPE_MIRROR))
})

test('counterpoint: the braid shows only while a counterpoint phrase sounds', () => {
  let braidFrames = 0
  let braidOutside = 0
  run(40, 'counterpoint', (w, inst, n, heard) => {
    let trails = 0
    for (let k = 0; k < n; k++) if (inst[k * 12 + 8] === KIND_TRAIL) trails++
    const on = w.recipe === RECIPE_COUNTERPOINT && heard >= w.recipeStart && heard < w.recipeEnd
    if (trails >= 20) { if (on) braidFrames++; else braidOutside++ }
  })
  assert.ok(braidFrames > 60, `braid frames ${braidFrames}`)
  assert.equal(braidOutside, 0)
  // Without the recipe only the player's own short trail is drawn.
  let most = 0
  run(20, null, (w, inst, n) => { let c = 0; for (let k = 0; k < n; k++) if (inst[k * 12 + 8] === KIND_TRAIL) c++; most = Math.max(most, c) })
  assert.ok(most < 20, `no braid without the recipe (${most} trail sprites)`)
})

test('opening: the tunnel opens over the last bar of the phrase, smoothly', () => {
  let maxOpen = 0
  let maxStep = 0
  let prev = 0
  let openOutsideLastBar = 0
  // The opening is computed before the next phrase is read in the same update,
  // so it belongs to the phrase that was sounding at the start of the frame.
  const was = { recipe: -1, end: 0, bar: 0 }
  run(60, 'opening', (w, inst, n, heard) => {
    maxOpen = Math.max(maxOpen, w.open)
    maxStep = Math.max(maxStep, Math.abs(w.open - prev))
    prev = w.open
    const r = w.recipeStart > heard ? was : { recipe: w.recipe, end: w.recipeEnd, bar: w.recipeBar }
    if (w.open > 0 && (r.recipe !== RECIPE_OPENING || heard < r.end - r.bar)) openOutsideLastBar++
    if (w.recipeStart <= heard) { was.recipe = w.recipe; was.end = w.recipeEnd; was.bar = w.recipeBar }
  })
  assert.ok(maxOpen > 0.95, `opens fully (${maxOpen})`)
  assert.ok(maxStep < 0.05, `no jump (${maxStep})`)
  assert.equal(openOutsideLastBar, 0)
})
