import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createDirector, nextCompiled, setIntent, releaseTarget, saveJourney, replayJourney, RELEASE } from '../src/music/director.js'
import { PULSES, swingTick, SWING_TICK } from '../src/music/pulse.js'
import { BANDS } from '../src/music/band.js'
import { DIALECTS } from '../src/music/dialect.js'
import { FAMILY_ORDER } from '../src/music/families.js'
import { RANGES } from '../src/music/orchestrator.js'
import { chordAt } from '../src/music/score.js'
import { swayBeat, sweepRun, pickup, breakdown, canSway, runStep, PLAY_MAX, SWEEP_N, STILL_ROLES } from '../src/music/plays.js'
import { PATCHES, ROLES, EVENT_STRIDE, CONTROL_PRESENCE } from '../src/shared/ids.js'
import { ACTION_SWAY, ACTION_SWEEP, ACTION_STILL, ACTION_RETURN, ACTION_SECTION, ACTION_INTENT, ACTION_CHOSEN, ACTION_STRIDE, KIND_DIM, KIND_FOUNDATION, createWorld, updateWorld, writeInstances } from '../src/game/world.js'
import { createScheduler, scheduleUntil, soundingInto } from '../src/music/scheduler.js'
import { swayPlayer, sweepPlayer, restPlayer } from '../scripts/lib/player.mjs'

// Proof for docs/design-cards/sway-sweep-stillness.md.
const SR = 48000
const KIT_IDS = ['kick', 'snare', 'hat', 'hat_open', 'ride'].map((p) => PATCHES.indexOf(p))
const out = new Float64Array(PLAY_MAX * EVENT_STRIDE)
const read = (n) => Array.from({ length: n }, (_, k) => Array.from(out.subarray(k * EVENT_STRIDE, (k + 1) * EVENT_STRIDE)))
const styles = []
for (const family of FAMILY_ORDER) for (const pulse of PULSES) for (const band of BANDS) for (const dialect of DIALECTS) styles.push({ family, pulse, band, dialect })

test('sway: drums on the pulse\'s own grid, never doubling the score, more with every layer', () => {
  for (const { family, pulse, band, dialect } of styles) {
    const d = createDirector({ seed: 2, family, pulse, band, dialect })
    const total = [0, 0, 0, 0]
    for (let i = 0; i < 12; i++) {
      const c = nextCompiled(d)
      for (let beat = 0; beat < c.bars * 4; beat++) {
        for (let layers = 0; layers <= 3; layers++) {
          const hits = read(swayBeat(out, c, 0, 1, beat, layers))
          total[layers] += hits.length
          for (const h of hits) {
            assert.ok(KIT_IDS.includes(h[4]) && h[3] > 0 && h[3] <= 100)
            const x = h[0] - beat * 480
            const at = SWING_TICK[pulse]
            const grid = at ? [0, 160, 320, swingTick(120, at), swingTick(240, at), swingTick(360, at)] : [0, 120, 240, 360]
            assert.ok(grid.includes(x), `${pulse}: ${x}`)
            for (let e = 0; e < c.eventCount; e++) if (c.events[e * 7 + 4] === h[4]) assert.ok(Math.abs(c.events[e * 7] - h[0]) > 20, 'doubles the score')
          }
        }
      }
    }
    if (pulse === 'straight' || pulse === 'drift') assert.deepEqual(total, [0, 0, 0, 0])
    else assert.ok(total[0] === 0 && total[1] > 0 && total[2] > total[1] && total[3] > total[2], `${pulse}: ${total}`)
  }
})

test('sweep: a run of chord tones in range, shaped by height and order, in every style', () => {
  const order = (a) => a.reduce((x, r, k) => x | (r << (3 * k)), 0)
  for (const { family, pulse, band, dialect } of styles) {
    const d = createDirector({ seed: 3, family, pulse, band, dialect })
    for (let i = 0; i < 8; i++) {
      const c = nextCompiled(d)
      if (c.bars < 3) continue
      const up = read(sweepRun(out, c, 0, 1, 7 * 480, 8, order([0, 1, 2, 3, 4, 5, 6, 7])))
      const pitched = up.filter((e) => ROLES[e[5]] === 'accent')
      assert.equal(pitched.length, SWEEP_N + 2, 'eight notes and the landing octave')
      for (const e of up) {
        if (KIT_IDS.includes(e[4])) { assert.ok(canSway(c)); continue }
        const [lo, hi] = RANGES[PATCHES[e[4]]]
        assert.ok(e[2] >= lo && e[2] <= hi, `${PATCHES[e[4]]} ${e[2]}`)
        assert.ok(chordAt(c, e[0]).pcs.includes(e[2] % 12), 'chord tone')
      }
      const run = pitched.slice(0, 8)
      const still = new Set(run.map((e) => chordAt(c, e[0]).symbol)).size === 1
      for (let k = 0; k < 8; k++) assert.equal(run[k][0], 7 * 480 + k * runStep(c))
      if (!still) continue
      for (let k = 1; k < 8; k++) assert.ok(run[k][2] > run[k - 1][2], 'rising rings rise')
      const down = read(sweepRun(out, c, 0, 1, 7 * 480, 8, order([7, 6, 5, 4, 3, 2, 1, 0]))).filter((e) => ROLES[e[5]] === 'accent')
      if (chordAt(c, 7 * 480).symbol === chordAt(c, down[7][0]).symbol) assert.deepEqual(down.slice(0, 8).map((e) => e[2]), run.map((e) => e[2]).reverse(), 'swept back, it runs back')
    }
  }
})

test('stillness: hushes the rhythm section only; the pickup leads into the bar line', () => {
  const off = read(breakdown(out, 1000, true, SR))
  assert.deepEqual(off.map((e) => ROLES[e[5]]), STILL_ROLES)
  assert.ok(off.every((e) => e[4] === CONTROL_PRESENCE && e[2] === 0) && !STILL_ROLES.includes('pad') && !STILL_ROLES.includes('lead'))
  assert.ok(read(breakdown(out, 1000, false, SR)).every((e) => e[2] === 1))
  for (const { family, pulse, band, dialect } of styles) {
    const c = nextCompiled(createDirector({ seed: 1, family, pulse, band, dialect }))
    const all = read(pickup(out, c, 0, 1, 2 * 1920, 0))
    assert.ok(all.length >= 4)
    for (const e of all) assert.ok(e[0] >= 2 * 1920 - 480 && e[0] < 2 * 1920)
    const late = read(pickup(out, c, 0, 1, 2 * 1920, 2 * 1920 - 200))
    assert.ok(late.length < all.length && late.every((e) => e[0] >= 2 * 1920 - 200), 'what is already past is left out')
  }
})

test('the dim being: takes the layer built up most, for four phrases or until it is chosen again', () => {
  for (const { family, pulse, band, dialect } of styles) {
    const d = createDirector({ seed: 4, family, pulse, band, dialect })
    assert.equal(releaseTarget(d), null, 'nothing of yours yet')
    for (const x of ['foundation', 'ornament', 'ornament', 'texture']) { setIntent(d, x); nextCompiled(d) }
    assert.equal(releaseTarget(d), 'ornament')
    setIntent(d, RELEASE)
    for (let i = 0; i < 4; i++) {
      const c = nextCompiled(d)
      assert.equal(c.info.released, i === 0 ? 'ornament' : null)
      assert.ok(!c.plan.tracks.some((t) => t.role === 'arp'), `${pulse} ${band} ${c.info.slot}`)
    }
    assert.equal(d.quiet.ornament, 0)
    assert.equal(releaseTarget(d), 'texture')
    // The foundation: no bass, and the drums only keep time.
    d.levels.foundation = 2
    setIntent(d, RELEASE)
    const c = nextCompiled(d)
    assert.equal(c.info.released, 'foundation')
    if (c.info.slot !== 'T') assert.ok(!c.plan.tracks.some((t) => t.role === 'bass' || t.patch === 'kick' || t.patch === 'snare'), `${pulse} ${band}`)
    setIntent(d, 'foundation')
    nextCompiled(d)
    assert.equal(d.quiet.foundation, 0)
    assert.equal(d.diagnostics.length, 0)
  }
})

test('a journey with released layers replays exactly', () => {
  const d = createDirector({ seed: 9, family: 'river', pulse: 'swing', band: 'combo' })
  const heard = []
  for (let i = 0; i < 40; i++) {
    if (i % 5 === 1) setIntent(d, 'texture')
    if (i % 5 === 2) setIntent(d, 'foundation')
    if (i % 5 === 4) setIntent(d, RELEASE)
    heard.push(Array.from(nextCompiled(d).events))
  }
  const again = replayJourney(JSON.parse(JSON.stringify(saveJourney(d))))
  assert.deepEqual(again.map((c) => Array.from(c.events)), heard)
})

// The real director, scheduler and world, as the browser runs them.
function simulate(seconds, steer, { release = false, ...opt } = {}) {
  const d = createDirector({ seed: 1, autoTravel: false, ...opt })
  const s = createScheduler(() => nextCompiled(d), SR, 0)
  const w = createWorld({ seed: 1, sampleRate: SR })
  const batch = new Float64Array(256 * EVENT_STRIDE)
  const inst = new Float32Array(192 * 12)
  const snd = { phrase: null, start: 0, fpt: 0, tick: 0 }
  const log = []
  let most = 0
  for (let ahead = 0; ahead < seconds * SR; ahead += 800) {
    while (scheduleUntil(s, ahead + 0.2 * SR, batch, 256) === 256);
    const ok = soundingInto(s, ahead, snd)
    const heard = ahead - 0.05 * SR
    if (release) w.release = 2
    updateWorld(w, heard, ahead, ok ? { compiled: snd.phrase, start: snd.start, fpt: snd.fpt } : null, false, steer(heard / SR, w))
    for (let i = 0; i < w.actionCount; i++) {
      const [type, a, b, c, e] = w.actions.slice(i * ACTION_STRIDE, (i + 1) * ACTION_STRIDE)
      log.push({ t: heard / SR, ahead, type, a, b, c, e, bar: (a - snd.start) / (snd.fpt * 1920), bars: snd.phrase.bars, end: snd.start + snd.phrase.lengthTicks * snd.fpt, gates: !!snd.phrase.info.gates, slot: snd.phrase.info.slot })
    }
    if (ahead % 8000 === 0) {
      const n = writeInstances(w, heard, inst, 192, new Float32Array(18).fill(0.5), heard / SR)
      most = Math.max(most, n)
      for (let k = 0; k < n * 12; k++) assert.ok(Number.isFinite(inst[k]), 'finite sprite')
    }
  }
  return { w, log, most }
}
const of = (log, type) => log.filter((x) => x.type === type)
const idle = () => ({ x: 0, y: -0.35, active: false, held: false })
// Follows the melody's path point: the gentlest way to play.
const glide = (t, w) => ({ x: w.pathOn ? w.pathX : 0, y: w.pathOn ? w.pathY : 0, active: true, held: false })
const onBar = (x) => Math.abs(x.bar - Math.round(x.bar)) < 1e-6 || Math.abs(x.a - x.end) < 1

test('in the world, sway: layers join one per bar and leave again; gliding and idling bring none', () => {
  for (const pulse of ['swing', 'four', 'half']) {
    const { log } = simulate(60, swayPlayer(4, 40), { pulse })
    const beats = of(log, ACTION_SWAY)
    assert.ok(beats.length > 20, `${pulse}: ${beats.length}`)
    assert.ok(beats.some((b) => b.c === 3), 'all three layers')
    let prev = 0
    for (const b of beats) {
      assert.ok(b.a > b.ahead, 'ahead of the audio clock')
      assert.ok(Math.abs(b.c - prev) <= 1 || b.b === 0, 'one layer at a time')
      prev = b.c
    }
    assert.ok(!beats.some((b) => b.t > 54), `gone after stopping (last ${beats.at(-1).t})`)
    assert.equal(of(simulate(60, glide, { pulse }).log, ACTION_SWAY).length, 0, 'gliding')
    assert.equal(of(simulate(40, idle, { pulse }).log, ACTION_SWAY).length, 0, 'idle')
  }
  assert.equal(of(simulate(40, swayPlayer(4, 40)).log, ACTION_SWAY).length, 0, 'no beat, no drums')
  // Any steady weaving counts, on the beat or off it.
  for (const beat of [0.5, 0.9, 1.2]) assert.ok(of(simulate(40, swayPlayer(4.3, 40, beat), { pulse: 'four' }).log, ACTION_SWAY).length > 10, `weaving every ${beat} s`)
})

test('in the world, sweep: rings answer once, on a beat, in the order touched; nothing else in that bar', () => {
  const { log, w, most } = simulate(130, sweepPlayer())
  const runs = of(log, ACTION_SWEEP)
  assert.ok(runs.length >= 2, `${runs.length} sweeps`)
  for (const r of runs) {
    assert.ok(r.a > r.ahead && Math.abs(r.bar * 4 - r.b) < 1e-6 && r.bar >= 1 && r.bar <= 2, `bar ${r.bar}`)
    assert.equal(r.c, SWEEP_N, 'every ring')
    assert.equal(new Set(Array.from({ length: 8 }, (_, k) => (r.e >> (3 * k)) & 7)).size, 8)
  }
  assert.equal(w.playStats.sweeps, runs.length)
  assert.ok(most <= 192)
  const back = of(simulate(130, sweepPlayer(true)).log, ACTION_SWEEP)[0]
  const ranks = (e) => Array.from({ length: 8 }, (_, k) => (e >> (3 * k)) & 7)
  assert.deepEqual(ranks(back.e), ranks(runs[0].e).reverse(), 'swept back')
  const few = of(simulate(130, sweepPlayer(false, 4)).log, ACTION_SWEEP)
  assert.ok(few.length && few.every((r) => r.c >= 3 && r.c < 8), 'part of the string is enough')
  assert.equal(of(simulate(130, idle).log, ACTION_SWEEP).length, 0)
})

test('in the world, stillness: starts and ends on bar lines, only for someone who has played', () => {
  const { log, w } = simulate(70, restPlayer(20, 34))
  const off = of(log, ACTION_STILL)
  const on = of(log, ACTION_RETURN)
  assert.equal(off.length, 1)
  assert.equal(on.length, 1)
  assert.ok(onBar(off[0]) && onBar(on[0]) && off[0].a > off[0].ahead && on[0].a > on[0].ahead)
  const bar = off[0].fpt || 0
  assert.ok(off[0].t - 20 > 5, 'two bars of rest first')
  assert.ok(on[0].t - 34 < 0.2, 'answers the first movement')
  assert.equal(w.still, false)
  assert.equal(bar, 0)
  // Putting the phone down: one breakdown, then the music goes on by itself.
  const away = simulate(130, (t, x) => (t < 20 ? restPlayer(99, 99)(t, x) : { x: 0, y: 0, active: false, held: false })).log
  assert.equal(of(away, ACTION_STILL).length, 1)
  assert.equal(of(away, ACTION_RETURN).length, 1)
  assert.equal(of(simulate(130, idle).log, ACTION_STILL).length, 0, 'never for a listener')
  // Someone who keeps resting and playing: never at a fork, every breakdown ends.
  const often = simulate(400, (t, x) => restPlayer((Math.floor(t / 22) + 0.4) * 22, (Math.floor(t / 22) + 1) * 22)(t, x)).log
  const stills = of(often, ACTION_STILL)
  assert.ok(stills.length >= 5, `${stills.length}`)
  assert.ok(stills.every((s) => !s.gates && onBar(s)))
  assert.ok(Math.abs(of(often, ACTION_RETURN).length - stills.length) <= 1)
  // While the band rests no section is brought in behind its back.
  for (const s of stills) {
    const back = of(often, ACTION_RETURN).find((r) => r.a > s.a) || { a: Infinity }
    for (const x of of(often, ACTION_SECTION)) if (x.ahead > s.a && x.ahead < back.ahead) assert.ok(['lead', 'pad'].includes(ROLES[x.b]), ROLES[x.b])
  }
})

test('in the world, the dim being: comes only when there is a layer to take, and is chosen like the others', () => {
  const seek = (t, w) => {
    for (let i = 0; i < w.kind.length; i++) if (w.inGroup[i] && w.state[i] === 1 && w.kind[i] === KIND_DIM) return { x: w.x[i], y: w.y[i], active: true, held: false }
    return { x: 0.2 * Math.sin(t), y: -0.2, active: true, held: false }
  }
  const { log } = simulate(40, seek, { release: true })
  assert.ok(log.some((x) => x.type === ACTION_INTENT && x.a === KIND_DIM))
  assert.ok(log.some((x) => x.type === ACTION_CHOSEN && x.a === KIND_DIM && x.b === 2), 'carries the layer')
  assert.ok(!simulate(40, seek).log.some((x) => x.a === KIND_DIM && x.type === ACTION_INTENT))
  // It never stands in the foundation's lane.
  const w = createWorld({ seed: 1 })
  assert.ok(w.release === -1 && KIND_FOUNDATION === 0)
})
