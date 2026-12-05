import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createDirector, nextCompiled } from '../src/music/director.js'
import { createScheduler, scheduleUntil, soundingInto } from '../src/music/scheduler.js'
import { EVENT_STRIDE } from '../src/shared/ids.js'
import {
  createWorld, updateWorld, writeInstances, project, unproject, ACTION_STRIDE,
  ACTION_INTENT, ACTION_CANCEL, ACTION_HARMONY, ACTION_PREVIEW, ACTION_CHOSEN, KIND_INTENT, KIND_MOTE,
} from '../src/game/world.js'

const SR = 48000
const FRAME = SR / 60 // one video frame

// Drives director, scheduler and world together, frame by frame, as the browser
// does. steer(t, w) returns the player's input for that moment.
function simulate(seconds, steer, seed = 1) {
  const d = createDirector({ seed })
  const s = createScheduler(() => nextCompiled(d), SR, 0)
  const w = createWorld({ seed, sampleRate: SR })
  const batch = new Float64Array(256 * EVENT_STRIDE)
  const snd = { phrase: null, start: 0, fpt: 0, tick: 0 }
  const wp = { compiled: null, start: 0, fpt: 0 }
  const log = []
  const latency = 0.05 * SR
  for (let ahead = 0; ahead < seconds * SR; ahead += FRAME) {
    while (scheduleUntil(s, ahead + 0.2 * SR, batch, 256) === 256);
    const ok = soundingInto(s, ahead, snd)
    wp.compiled = ok ? snd.phrase : null
    wp.start = snd.start
    wp.fpt = snd.fpt
    const heard = ahead - latency
    updateWorld(w, heard, ahead, ok ? wp : null, false, steer(heard / SR, w))
    for (let i = 0; i < w.actionCount; i++) {
      const o = i * ACTION_STRIDE
      log.push({ t: heard / SR, ahead, type: w.actions[o], a: w.actions[o + 1], b: w.actions[o + 2], c: w.actions[o + 3], pending: d.pending })
      if (w.actions[o] === ACTION_INTENT) d.pending = KIND_INTENT[w.actions[o + 1]]
      if (w.actions[o] === ACTION_CANCEL && d.pending === KIND_INTENT[w.actions[o + 1]]) d.pending = null
    }
  }
  return { d, w, log }
}

const idle = () => ({ x: 0, y: -0.35, active: false, held: false })

test('project and unproject agree at the player plane', () => {
  const out = new Float64Array(3)
  const back = new Float64Array(2)
  for (const [x, y] of [[0, 0], [0.5, -0.4], [-0.8, 0.7]]) {
    project(x, y, 0, out)
    unproject(out[0], out[1], back)
    assert.ok(Math.abs(back[0] - x) < 1e-9 && Math.abs(back[1] - y) < 1e-9)
  }
})

test('choice groups rise before each phrase boundary and preview once per bar', () => {
  const { log, w } = simulate(40, idle)
  assert.ok(w.stats.groups >= 2)
  const previews = log.filter((e) => e.type === ACTION_PREVIEW)
  assert.ok(previews.length >= 6)
  // Each preview is scheduled ahead of the audio clock and exactly on a bar line it names.
  for (const p of previews) assert.ok(p.a > p.ahead)
  const byFrame = new Map()
  for (const p of previews) byFrame.set(p.a, (byFrame.get(p.a) || 0) + 1)
  for (const n of byFrame.values()) assert.equal(n, 3, 'each of the three beings sounds once per bar')
})

test('an idle player chooses nothing and adds no harmony', () => {
  const { log } = simulate(40, idle)
  assert.equal(log.filter((e) => e.type === ACTION_INTENT || e.type === ACTION_HARMONY || e.type === ACTION_CHOSEN).length, 0)
})

test('steering into a being chooses it; steering to another replaces the choice before it locks', () => {
  // Find where the beings will be by watching a first idle pass.
  const probe = simulate(30, idle).w
  const targets = []
  for (let i = 0; i < probe.kind.length; i++) if (probe.inGroup[i]) targets.push({ kind: probe.kind[i], x: probe.x[i], y: probe.y[i] })
  assert.ok(targets.length >= 3)
  const first = targets[0]
  const second = targets[1]
  // Sit on the first being, then move to the second shortly before the lock.
  const steer = (t, w) => {
    const late = w.gArrive > 0 && w.lastFrame > w.gArrive - 0.8 * SR
    const g = late ? second : first
    return { x: g.x, y: g.y, active: true, held: false }
  }
  const { log } = simulate(30, steer)
  const intents = log.filter((e) => e.type === ACTION_INTENT)
  assert.ok(intents.some((e) => e.a === first.kind), 'first being chosen')
  assert.ok(log.some((e) => e.type === ACTION_CANCEL), 'the earlier choice is cancelled when steering away')
  const chosen = log.filter((e) => e.type === ACTION_CHOSEN)
  assert.ok(chosen.length >= 1)
  assert.ok(chosen.some((e) => e.a === second.kind), 'the being reached at the lock is the one that commits')
})

test('touching melody motes adds harmony exactly on their notes, ahead of the audio clock', () => {
  // Follow the motes: steer to whichever mote arrives next.
  const steer = (t, w) => {
    let best = -1
    let bestT = Infinity
    for (let i = 0; i < w.kind.length; i++) {
      if (w.state[i] !== 1 || w.kind[i] !== KIND_MOTE) continue
      const dt = w.arrive[i] - w.lastFrame
      if (dt > 0 && dt < bestT) { bestT = dt; best = i }
    }
    return best < 0 ? { x: 0, y: 0, active: true, held: false } : { x: w.x[best], y: w.y[best], active: true, held: false }
  }
  const { log } = simulate(25, steer)
  const harmonies = log.filter((e) => e.type === ACTION_HARMONY)
  assert.ok(harmonies.length >= 5, `${harmonies.length} harmonies`)
  for (const h of harmonies) {
    assert.ok(h.a > h.ahead, 'scheduled before the audio clock reaches the note')
    assert.ok(h.b >= 48 && h.b <= 100, 'carries the melody pitch')
  }
})

test('reaching higher and holding raise the live dynamics', () => {
  const low = simulate(6, () => ({ x: 0, y: -0.9, active: true, held: false })).w.dynamics
  const high = simulate(6, () => ({ x: 0, y: 0.9, active: true, held: true })).w.dynamics
  assert.ok(high > low + 0.3, `${low.toFixed(2)} -> ${high.toFixed(2)}`)
})

test('sprite instances are bounded, finite and include the conductor', () => {
  const { w } = simulate(20, (t) => ({ x: Math.sin(t), y: Math.cos(t * 0.7) * 0.5, active: true, held: false }))
  const out = new Float32Array(128 * 12)
  const n = writeInstances(w, w.lastFrame, out, 128, new Float32Array(18).fill(1), 1)
  assert.ok(n >= 1 && n <= 128)
  for (let i = 0; i < n * 12; i++) assert.ok(Number.isFinite(out[i]))
  assert.equal(out[(n - 1) * 12 + 8], 5, 'the conductor is drawn last, on top')
})

test('the world is deterministic for a seed and input', () => {
  const steer = (t) => ({ x: Math.sin(t * 1.3) * 0.6, y: Math.cos(t) * 0.5, active: true, held: false })
  const a = simulate(20, steer).log.map((e) => [e.type, e.a, e.b])
  const b = simulate(20, steer).log.map((e) => [e.type, e.a, e.b])
  assert.deepEqual(a, b)
})

test('a chosen being bursts into sparks on its downbeat; a touched mote ripples on its note', async () => {
  const { KIND_SPARK, KIND_RIPPLE, KIND_TRAIL } = await import('../src/game/world.js')
  const probe = simulate(30, idle).w
  const target = []
  for (let i = 0; i < probe.kind.length; i++) if (probe.inGroup[i]) target.push({ x: probe.x[i], y: probe.y[i] })
  const g = target[0]
  const { w, log } = simulate(30, () => ({ x: g.x, y: g.y, active: true, held: false }))
  const chosen = log.find((e) => e.type === ACTION_CHOSEN)
  assert.ok(chosen)
  // Sparks were born on the chosen frame, at the being.
  const born = [...w.spBorn].filter((b) => Number.isFinite(b))
  assert.ok(born.length >= 12)
  assert.ok(born.some((b) => Math.abs(b - (chosen.ahead - 0.05 * SR)) < FRAME + 1))
  // A ripple starts on its note's frame, never earlier.
  const steerMotes = (t, ww) => {
    let best = -1
    let bestT = Infinity
    for (let i = 0; i < ww.kind.length; i++) {
      if (ww.state[i] !== 1 || ww.kind[i] !== KIND_MOTE) continue
      const dt = ww.arrive[i] - ww.lastFrame
      if (dt > 0 && dt < bestT) { bestT = dt; best = i }
    }
    return best < 0 ? { x: 0, y: 0, active: true, held: false } : { x: ww.x[best], y: ww.y[best], active: true, held: false }
  }
  const m = simulate(20, steerMotes)
  const harmonyFrames = m.log.filter((e) => e.type === ACTION_HARMONY).map((e) => e.a)
  // A centred catch rings a second time 0.09 s after its note.
  for (const s of m.w.rpStart) if (Number.isFinite(s)) assert.ok(harmonyFrames.includes(s) || harmonyFrames.includes(s - 0.09 * SR), `ripple at ${s}`)
  // Effects are drawn, bounded and finite, with the conductor still last.
  const out = new Float32Array(128 * 12)
  const n = writeInstances(m.w, m.w.lastFrame, out, 128, new Float32Array(18).fill(1), 1)
  const kinds = new Set()
  for (let i = 0; i < n; i++) { kinds.add(out[i * 12 + 8]); for (let k = 0; k < 12; k++) assert.ok(Number.isFinite(out[i * 12 + k])) }
  assert.ok(kinds.has(KIND_TRAIL), 'a moving conductor leaves a trail')
  assert.equal(out[(n - 1) * 12 + 8], 5)
  void KIND_SPARK
  void KIND_RIPPLE
})

// Flow (docs/design-cards/flow-and-tunnel.md): steer to the next mote with an offset.
function follower(offX, offY) {
  return (t, w) => {
    let best = -1
    let bestT = Infinity
    for (let i = 0; i < w.kind.length; i++) {
      if (w.state[i] !== 1 || w.kind[i] !== KIND_MOTE) continue
      const dt = w.arrive[i] - w.lastFrame
      if (dt > 0 && dt < bestT) { bestT = dt; best = i }
    }
    return best < 0 ? { x: 0, y: 0, active: true, held: false } : { x: w.x[best] + offX, y: w.y[best] + offY, active: true, held: false }
  }
}

test('accuracy and side: a centred catch from above, an off-centre one from below', () => {
  const centred = simulate(25, follower(0, 0.03)).log.filter((e) => e.type === ACTION_HARMONY)
  assert.ok(centred.length >= 5)
  for (const h of centred) assert.ok(h.c > 0.75 && h.c < 2, `centred from above: ${h.c}`)
  // Off-centre from below (the gentle magnet pulls the light part of the way in).
  const edge = simulate(25, follower(0, -0.22)).log.filter((e) => e.type === ACTION_HARMONY)
  assert.ok(edge.length >= 3)
  for (const h of edge) assert.ok(h.c >= 2 && h.c - 2 < 0.6, `off-centre from below: ${h.c}`)
})

test('combo counts catches in a row, a miss resets it, and the mood follows the rate of success', () => {
  const good = simulate(25, follower(0, 0))
  assert.ok(good.w.bestCombo >= 5, `best ${good.w.bestCombo}`)
  assert.ok(good.w.mood > 0.4, `mood after catching well ${good.w.mood}`)
  assert.ok(good.w.flow > 0.1)
  // Steering always to the wrong place: every note is missed while playing.
  const bad = simulate(25, () => ({ x: 0.95, y: -0.95, active: true, held: false }))
  assert.equal(bad.w.combo, 0)
  assert.equal(bad.w.bestCombo, 0)
  assert.ok(bad.w.flowStats.missed >= 5)
  assert.ok(bad.w.mood < -0.4, `mood after missing ${bad.w.mood}`)
  // An idle listener misses nothing that counts against the mood.
  const quiet = simulate(25, idle)
  assert.equal(quiet.w.flowStats.missed, 0)
  assert.equal(quiet.w.mood, 0)
})

test('the path: beads flow between linked notes, a held note is a bright stretch, no approach rings', () => {
  const w = createWorld({ seed: 1, sampleRate: SR })
  // Two notes 1 s apart, the first held for 0.5 s, placed by hand and linked.
  const spawn = (x, y, at, dur) => {
    for (let i = 0; i < w.kind.length; i++) {
      if (w.state[i] !== 0) continue
      w.kind[i] = KIND_MOTE; w.state[i] = 1; w.x[i] = x; w.y[i] = y; w.pitch[i] = 72; w.alt[i] = 0
      w.spawn[i] = at - 3 * SR; w.arrive[i] = at; w.span[i] = 3 * SR; w.link[i] = -1; w.dur[i] = dur
      return i
    }
  }
  const a = spawn(0, 0, 4 * SR, 0.5 * SR)
  const b = spawn(0.3, 0.2, 5 * SR, 0.2 * SR)
  w.link[a] = b
  const out = new Float32Array(192 * 12)
  const palette = new Float32Array(18).fill(1)
  const n = writeInstances(w, 3 * SR, out, 192, palette, 0)
  const beads = []
  let rings = 0
  for (let k = 0; k < n; k++) {
    if (out[k * 12 + 8] === 8) beads.push({ x: out[k * 12], d: out[k * 12 + 2], size: out[k * 12 + 3], a: out[k * 12 + 7] })
    if (out[k * 12 + 8] === 7) rings++
  }
  assert.equal(rings, 0, 'no approach rings')
  assert.ok(beads.length >= 7, `beads ${beads.length}`)
  // Beads lie between the two notes, in depth and across.
  for (const bd of beads) assert.ok(bd.x >= -1e-6 && bd.x <= 0.3 + 1e-6 && bd.d > 1 / 3 - 1e-6 && bd.d < 2 / 3 + 1e-6)
  // The held part (the first 0.5 s after the first note) is brighter and wider.
  const held = beads.filter((bd) => bd.d < 1 / 3 + 0.5 / 3)
  const rest = beads.filter((bd) => bd.d > 1 / 3 + 0.5 / 3 + 0.01)
  assert.ok(held.length && rest.length)
  assert.ok(Math.min(...held.map((bd) => bd.a)) > Math.max(...rest.map((bd) => bd.a)))
  assert.ok(held[0].size > rest[0].size)
})
