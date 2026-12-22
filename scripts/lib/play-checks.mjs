// What Sway, Sweep, Stillness and the dim being do to the rendered audio
// (docs/design-cards/sway-sweep-stillness.md). Evidence, not a listening gate.
import { runOffline } from './offline.mjs'
import { swayPlayer, sweepPlayer, restPlayer, turnPlayer } from './player.mjs'
import { db, rms, onsetFlux, onsetNear, defects } from './audio-analysis.mjs'
import { ROLES } from '../../src/shared/ids.js'
import { ACTION_SWAY, ACTION_SWEEP, ACTION_STILL, ACTION_RETURN, ACTION_DIAL } from '../../src/game/world.js'

const row = (check, value, expect, status) => ({ check, value, expect, status })
const mono = (r) => r.left.map((x, i) => (x + r.right[i]) / 2)
const level = (r, from, to) => db(Math.sqrt((rms(r.left, from, to) ** 2 + rms(r.right, from, to) ** 2) / 2))
const of = (r, type) => r.played.filter((p) => p.type === type)
const clean = (name, r) => {
  const d = defects(r.left, r.right, r.sampleRate)
  return row(`${name}: late, stolen, peak`, `${r.stats.late} late, ${r.stats.stolen} stolen, ${r.stats.maxActive} voices, ${db(r.samplePeak).toFixed(1)} dBFS`, 'none late or stolen, peak under -1 dBFS', r.stats.late || r.stats.stolen || r.samplePeak > 0.89 || d.nonFinite ? 'FAIL' : 'PASS')
}
const found = (r, events) => {
  const o = onsetFlux(mono(r))
  return events.filter((e) => onsetNear(o, e[0], r.sampleRate).found).length
}

// How much the sound at a note's own pitch rises when it starts (dB): ringing
// strings hide an attack from the onset detector, but not a new pitch.
function riseAt(x, sr, e) {
  const hz = 440 * 2 ** ((e[2] - 69) / 12)
  const at = (from) => {
    const n = Math.round(0.07 * sr)
    let re = 0
    let im = 0
    for (let i = 0; i < n; i++) {
      const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n)
      const v = (x[Math.round(from) + i] || 0) * w
      re += v * Math.cos((2 * Math.PI * hz * i) / sr)
      im += v * Math.sin((2 * Math.PI * hz * i) / sr)
    }
    return Math.hypot(re, im) / n + 1e-9
  }
  return db(at(e[0] + 0.015 * sr) / at(e[0] - 0.075 * sr))
}

export function swayChecks(pulse, band, opts) {
  const run = { family: opts.family, samples: opts.samples, pulse, band, seconds: 34, autoTravel: false, collect: true, steer: swayPlayer(3, 34) }
  const mix = runOffline({ ...run, plays: true })
  const plain = runOffline({ ...run, plays: false })
  const alone = runOffline({ ...run, plays: 'only' })
  const full = of(mix, ACTION_SWAY).filter((p) => p.c === 3 && p.events.length)
  const name = `sway, ${pulse}, ${band}`
  if (!full.length) return { rows: [row(name, 'three layers never reached', 'reached', 'FAIL')], mix }
  const hits = of(alone, ACTION_SWAY).flatMap((p) => p.events).filter((e) => e[3] >= 30 && e[0] < alone.frames - 4800)
  const n = found(alone, hits)
  const [a, b] = [Math.round(full[0].frame), Math.min(mix.frames, Math.round(full.at(-1).frame + 24000))]
  const under = level(alone, a, b) - level(plain, a, b)
  const more = level(mix, a, b) - level(plain, a, b)
  return {
    mix, from: a,
    rows: [
      row(`${name}: added hits present in the audio`, `${n} of ${hits.length}`, 'at least 95%', n >= 0.95 * hits.length ? 'PASS' : 'WARN'),
      row(`${name}: three layers against the music`, `${under.toFixed(1)} dB`, 'between -26 and -6 dB', under > -26 && under < -6 ? 'PASS' : 'WARN'),
      row(`${name}: the whole gets louder by`, `${more.toFixed(1)} dB`, 'at most 2 dB', more <= 2 ? 'PASS' : 'WARN'),
      clean(name, mix),
    ],
  }
}

export function sweepChecks(pulse, band, opts) {
  const run = { family: opts.family, samples: opts.samples, pulse, band, seconds: 60, autoTravel: false, collect: true, steer: sweepPlayer() }
  const mix = runOffline({ ...run, plays: true })
  const plain = runOffline({ ...run, plays: false })
  const alone = runOffline({ ...run, plays: 'only' })
  const name = `sweep, ${pulse}, ${band}`
  const p = of(mix, ACTION_SWEEP)[0]
  if (!p) return { rows: [row(name, 'no run', 'a run', 'FAIL')], mix }
  const notes = [...new Map(p.events.filter((e) => ROLES[e[5]] === 'accent').map((e) => [e[0], e])).values()]
  const x = mono(alone)
  const rises = notes.map((e) => riseAt(x, alone.sampleRate, e))
  const n = rises.filter((r) => r >= 6).length
  const end = Math.round(Math.max(...p.events.map((e) => e[0])) + 0.3 * mix.sampleRate)
  const under = level(alone, Math.round(p.frame), end) - level(plain, Math.round(p.frame), end)
  return {
    mix, from: Math.round(p.frame),
    rows: [
      row(`${name}: the run's notes present in the audio`, `${n} of ${notes.length}, at least ${Math.min(...rises).toFixed(1)} dB up at their own pitch`, 'each rises by 6 dB or more', n === notes.length ? 'PASS' : 'WARN'),
      row(`${name}: the run against the music`, `${under.toFixed(1)} dB`, 'between -12 and +2 dB', under > -12 && under < 2 ? 'PASS' : 'WARN'),
      clean(name, mix),
    ],
  }
}

export function stillChecks(pulse, band, opts) {
  const run = { family: opts.family, samples: opts.samples, pulse, band, seconds: 60, autoTravel: false, collect: true, steer: restPlayer(18, 38) }
  const mix = runOffline({ ...run, plays: true })
  const plain = runOffline({ ...run, plays: false })
  const name = `stillness, ${pulse}, ${band}`
  const off = of(mix, ACTION_STILL)[0]
  const on = of(mix, ACTION_RETURN)[0]
  if (!off || !on) return { rows: [row(name, 'no breakdown', 'a breakdown', 'FAIL')], mix }
  const sr = mix.sampleRate
  const [a, b] = [Math.round(off.frame + 0.6 * sr), Math.round(on.frame - sr)]
  const [c, d] = [Math.round(on.frame + 0.3 * sr), Math.min(mix.frames, Math.round(on.frame + 8 * sr))]
  const rows = []
  const drop = level(mix, a, b) - level(plain, a, b)
  const back = level(mix, c, d) - level(plain, c, d)
  for (const solo of ['bass', ...(pulse === 'straight' ? [] : ['perc'])]) {
    const s = runOffline({ ...run, plays: true, solo })
    const p = runOffline({ ...run, plays: false, solo })
    const gone = level(s, a, b) - level(p, a, b)
    const again = level(s, c, d) - level(p, c, d)
    rows.push(row(`${name}: ${solo} during the breakdown`, `${gone.toFixed(1)} dB`, 'at least 15 dB down', gone <= -15 ? 'PASS' : 'FAIL'))
    rows.push(row(`${name}: ${solo} after the return`, `${again.toFixed(1)} dB`, 'within 1.5 dB', Math.abs(again) <= 1.5 ? 'PASS' : 'WARN'))
  }
  rows.push(row(`${name}: the whole during the breakdown`, `${drop.toFixed(1)} dB`, 'quieter, but not silent (-14 to -0.5 dB)', drop <= -0.5 && drop >= -14 ? 'PASS' : 'WARN'))
  rows.push(row(`${name}: the whole after the return`, `${back.toFixed(1)} dB`, 'within 1.5 dB', Math.abs(back) <= 1.5 ? 'PASS' : 'WARN'))
  rows.push(clean(name, mix))
  return { rows, mix, from: Math.round(off.frame), to: Math.round(on.frame) }
}

// The dial (docs/design-cards/dial.md): are its chords heard over the music, and do three grades differ?
export function dialChecks(pulse, band, opts) {
  const run = (plays, off) => runOffline({ family: opts.family, samples: opts.samples, pulse, band, seconds: 100, collect: true, turn: true, plays, steer: (() => { const out = { x: 0, y: -0.35, active: true, held: false, tilt: true, roll: 0 }; return (t, w) => { w.dialSoon = true; let k = 0; while (k < w.dial && w.dialGrade[k] >= 0) k++; out.x = 0.2 * Math.sin(t * 0.6); out.roll = k < w.dial ? w.dialTo[k] + off : 0; return out } })() })
  const name = `dial, ${pulse}, ${band}`
  const mix = run(true, 0.02)
  const plain = run(false, 0.02)
  const alone = run('only', 0.02)
  const near = run('only', 0.2)
  const hits = of(alone, ACTION_DIAL)
  if (!hits.length) return { rows: [row(name, 'no dial', 'a dial', 'FAIL')], mix }
  const avg = (r, list) => list.reduce((n, p) => n + level(r, Math.round(p.frame), Math.round(p.frame + 0.6 * r.sampleRate)), 0) / list.length
  const under = avg(alone, hits) - avg(plain, hits)
  const less = avg(near, of(near, ACTION_DIAL)) - avg(alone, hits)
  return { mix, rows: [
    row(`${name}: the chord against the music`, `${under.toFixed(1)} dB`, 'between -12 and +2 dB', under > -12 && under < 2 ? 'PASS' : 'WARN'),
    row(`${name}: a near miss against a perfect turn`, `${less.toFixed(1)} dB`, 'softer', less < 0 ? 'PASS' : 'WARN'),
    clean(name, mix),
  ] }
}

// The turn (docs/design-cards/the-turn.md): does it build, does the rhythm hold
// its breath before the peak, and is the peak its loudest phrase?
export function turnChecks(pulse, band, opts) {
  const mix = runOffline({ family: opts.family, samples: opts.samples, pulse, band, seconds: 175, collect: true, turn: true, steer: turnPlayer((n) => n % 3) })
  const name = `turn, ${pulse}, ${band}`
  const sr = mix.sampleRate
  const at = []
  let t = 0
  for (const c of mix.phrases) { at.push(Math.round(t * sr)); t += (c.lengthTicks * 60) / (c.bpm * 480) }
  const p = mix.phrases.findIndex((c) => c.info.peak === 'set')
  if (p < 3 || (at[p + 1] ?? Infinity) > mix.frames) return { rows: [row(name, 'no peak was set off', 'a peak', 'FAIL')], mix }
  const beat = (60 / mix.phrases[p - 1].bpm) * sr
  const of = (i) => level(mix, at[i], at[i + 1])
  const before = Math.max(...Array.from({ length: p }, (_, i) => of(i)))
  const breath = level(mix, Math.round(at[p] - 1.5 * beat), Math.round(at[p] - 0.1 * beat)) - of(p - 2)
  const arrival = level(mix, at[p], Math.round(at[p] + 4 * beat)) - level(mix, Math.round(at[p] - 1.5 * beat), Math.round(at[p] - 0.1 * beat))
  const grown = of(p - 2) - of(0)
  return {
    mix, from: at[p], levels: Array.from({ length: p + 1 }, (_, i) => of(i)),
    rows: [
      row(`${name}: from the bare start to the full band`, `${grown.toFixed(1)} dB`, 'louder', grown > 0 ? 'PASS' : 'WARN'),
      row(`${name}: the breath before the peak`, `${breath.toFixed(1)} dB`, 'quieter than the band', breath < 0 ? 'PASS' : 'WARN'),
      row(`${name}: the arrival after the breath`, `${arrival.toFixed(1)} dB`, 'at least 3 dB up', arrival >= 3 ? 'PASS' : 'WARN'),
      row(`${name}: the peak against the loudest phrase before it`, `${(of(p) - before).toFixed(1)} dB`, 'louder', of(p) > before ? 'PASS' : 'WARN'),
      clean(name, mix),
    ],
  }
}
