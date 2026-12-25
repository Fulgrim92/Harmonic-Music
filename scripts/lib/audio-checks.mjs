// What the agent can verify about the sound without hearing it: the rendered
// audio is measured and compared with the score that produced it. Used by
// scripts/audio-check.mjs (report and pictures) and tests/audio-check.test.mjs.
// Rows are { check, value, expect, status } with status PASS, WARN or FAIL.
// FAIL = the audio contradicts the score or is defective. WARN = outside the
// typical range for that kind of sound; a person should listen.
import { gatePlayer, forkTimes } from './player.mjs'
import { installPack, packAvailable } from './samples-node.mjs'
import { CARD_KINDS, CARD_VALUES, leakBeat, LEAK_MAX } from '../../src/music/gates.js'
import { runOffline } from './offline.mjs'
import { createEngine, enqueueEvents, renderBlock } from '../../src/audio/engine.js'
import { PATCHES, ROLES, EVENT_STRIDE } from '../../src/shared/ids.js'
import { SWING_TICK } from '../../src/music/pulse.js'
import { db, rms, spectrum, pitchOf, onsetFlux, onsetNear, decayTime, defects, peakOf, zeroCrossHz } from './audio-analysis.mjs'

export const KIT = ['kick', 'snare', 'hat', 'hat_open', 'ride']
const SR = 48000
const row = (check, value, expect, status) => ({ check, value, expect, status })
const within = (x, lo, hi) => x >= lo && x <= hi
const fmt = (x, d = 1) => (Number.isFinite(x) ? x.toFixed(d) : String(x))

// One note through the synthesizer, alone.
export function renderHit(patch, pitch, vel, seconds) {
  const eng = createEngine(SR)
  const ev = new Float64Array(EVENT_STRIDE)
  ev.set([0, Math.round(0.05 * SR), pitch, vel, PATCHES.indexOf(patch), ROLES.indexOf('perc'), 2])
  enqueueEvents(eng, ev, 1)
  const n = Math.round(seconds * SR)
  const L = new Float32Array(n)
  const R = new Float32Array(n)
  renderBlock(eng, 0, L, R, n)
  const mono = new Float32Array(n)
  for (let i = 0; i < n; i++) mono[i] = (L[i] + R[i]) * 0.5
  return { L, R, mono, sr: SR }
}

// Typical ranges for kit pieces (general drum acoustics, not measured from a
// reference recording). A WARN here means "probably does not sound like one".
export function kitChecks() {
  const rows = []
  const hits = {}
  const add = (name, cond, value, expect, soft = true) => rows.push(row(name, value, expect, cond ? 'PASS' : soft ? 'WARN' : 'FAIL'))
  for (const [name, pitch, vel, secs] of [['kick', 31, 100, 1], ['snare', 38, 90, 1], ['hat', 42, 70, 0.6], ['hat_open', 46, 70, 1.2], ['ride', 51, 70, 3]]) {
    const h = renderHit(name, pitch, vel, secs)
    hits[name] = h
    const x = h.mono
    const sp = spectrum(x, SR, 0, Math.round(0.25 * SR))
    const dec = decayTime(x, SR, 30)
    let top = 0
    let topAt = 0
    for (let i = 0; i < x.length; i++) if (Math.abs(x[i]) > top) { top = Math.abs(x[i]); topAt = i }
    add(`${name}: sounds`, top > 0.003, `peak ${fmt(db(top))} dBFS`, 'audible', false)
    let half = 0
    while (half < x.length && Math.abs(x[half]) < top * 0.5) half++
    // A low drum needs part of a cycle to rise; the bright pieces must be immediate.
    const quick = name === 'kick' ? 15 : 8
    add(`${name}: attack`, half / SR < quick / 1000, `${fmt((half / SR) * 1000)} ms to half its peak`, `under ${quick} ms`)
    if (name === 'kick') {
      add('kick: fundamental', within(sp.peakHz, 40, 80), `${fmt(sp.peakHz, 0)} Hz`, '40 to 80 Hz')
      add('kick: low energy', sp.share(20, 150) >= 0.6, `${fmt(sp.share(20, 150) * 100, 0)}% below 150 Hz`, 'at least 60%')
      add('kick: length', within(dec, 0.12, 0.6), `${fmt(dec, 2)} s to -30 dB`, '0.12 to 0.6 s')
      // A struck drum head starts sharp and falls: the punch of a kick.
      const early = zeroCrossHz(x, SR, Math.round(0.001 * SR), Math.round(0.02 * SR))
      const late = zeroCrossHz(x, SR, Math.round(0.08 * SR), Math.round(0.16 * SR))
      add('kick: pitch drop', late > 0 && early / late >= 1.25, `${fmt(early, 0)} Hz falling to ${fmt(late, 0)} Hz`, 'starts at least 25% above where it settles')
    } else if (name === 'snare') {
      add('snare: rattle', sp.share(2000, 12000) >= 0.25, `${fmt(sp.share(2000, 12000) * 100, 0)}% between 2 and 12 kHz`, 'at least 25%')
      add('snare: drum tone', sp.share(120, 320) >= 0.05, `${fmt(sp.share(120, 320) * 100, 0)}% between 120 and 320 Hz`, 'at least 5%')
      add('snare: length', within(dec, 0.06, 0.4), `${fmt(dec, 2)} s to -30 dB`, '0.06 to 0.4 s')
    } else {
      const lo = name === 'ride' ? 3500 : name === 'hat' ? 6000 : 5000
      add(`${name}: brightness`, sp.centroid >= lo, `centre ${fmt(sp.centroid, 0)} Hz`, `at least ${lo} Hz`)
      const range = name === 'hat' ? [0.01, 0.15] : name === 'hat_open' ? [0.15, 0.8] : [0.4, 2.5]
      add(`${name}: length`, within(dec, range[0], range[1]), `${fmt(dec, 2)} s to -30 dB`, `${range[0]} to ${range[1]} s`)
      add(`${name}: metal`, sp.share(10000, 20000) >= 0.1, `${fmt(sp.share(10000, 20000) * 100, 0)}% above 10 kHz`, 'at least 10% (real cymbals are broadband)')
    }
  }
  return { rows, hits }
}

// The recorded kettledrums against the written note, over the range the score
// uses: the strongest low partial must be the note. Empty without the pack.
export function timpaniChecks(samples = 'auto') {
  if (samples === 'off' || !packAvailable()) return { rows: [] }
  const rows = []
  for (let pitch = 40; pitch <= 51; pitch++) {
    const off = [60, 100].map((vel) => {
      const eng = createEngine(SR)
      installPack(eng)
      const ev = new Float64Array(EVENT_STRIDE)
      ev.set([0, 2 * SR, pitch, vel, PATCHES.indexOf('timpani'), ROLES.indexOf('perc'), 2])
      enqueueEvents(eng, ev, 1)
      const n = Math.round(1.5 * SR)
      const L = new Float32Array(n)
      renderBlock(eng, 0, L, null, n)
      // Energy every 5 cents within two semitones of the note, 0.2 to 1.4 s after the stroke.
      let best = 0
      let at = 0
      for (let cents = -200; cents <= 200; cents += 5) {
        const w = (2 * Math.PI * 440 * Math.pow(2, (pitch + cents / 100 - 69) / 12)) / SR
        let re = 0
        let im = 0
        const from = Math.round(0.2 * SR)
        const len = Math.round(1.2 * SR)
        for (let i = 0; i < len; i++) {
          const v = L[from + i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / len))
          re += v * Math.cos(w * i)
          im += v * Math.sin(w * i)
        }
        const e = re * re + im * im
        if (e > best) { best = e; at = cents }
      }
      return at
    })
    const worst = Math.max(...off.map(Math.abs))
    rows.push(row(`timpani: note ${pitch} in tune`, `${off.join(' and ')} cents (soft and loud)`, 'within 25 cents', worst <= 25 ? 'PASS' : worst <= 50 ? 'WARN' : 'FAIL'))
  }
  return { rows }
}

// A passage rendered by the real director, scheduler and engine, with every
// scheduled event kept at its absolute sample position.
export function renderPassage({ family = 'lumen', pulse = 'straight', band = 'orchestra', dialect = 'romantic', seconds = 40, samples = 'off', solo = null, seed = 1 }) {
  const events = []
  const r = runOffline({
    seed, seconds, family, pulse, band, dialect, samples, solo, autoTravel: false, collect: true,
    onEvents: (batch, n) => { for (let i = 0; i < n; i++) events.push(Array.from(batch.subarray(i * EVENT_STRIDE, (i + 1) * EVENT_STRIDE))) },
  })
  const mono = new Float32Array(r.frames)
  for (let i = 0; i < r.frames; i++) mono[i] = (r.left[i] + r.right[i]) * 0.5
  return { ...r, mono, events }
}

const isKit = (e) => e[4] < 250 && KIT.includes(PATCHES[e[4]])
const median = (a) => { const s = a.slice().sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : NaN }

// Drums: is every scored hit in the audio, at its time? What swing does the audio have?
export function drumChecks(pulse, opts = {}) {
  const rows = []
  const p = renderPassage({ ...opts, pulse, solo: 'perc' })
  const end = p.frames - Math.round(0.1 * p.sampleRate)
  // Hits in the first 50 ms are left out: the analysis window has no audio before them.
  const kit = p.events.filter((e) => isKit(e) && e[0] < end)
  const measured = kit.filter((e) => e[0] > 0.05 * p.sampleRate)
  if (pulse === 'straight' || pulse === 'drift') {
    rows.push(row(`${opts.name || pulse}: no kit`, kit.length, '0 kit hits scheduled', kit.length === 0 ? 'PASS' : 'FAIL'))
    return { rows, passage: p }
  }
  const o = onsetFlux(p.mono)
  const got = measured.map((e) => ({ e, ...onsetNear(o, e[0], p.sampleRate) }))
  // Soft hats under a ringing cymbal can be real but hard to detect; hits at
  // velocity 40 or more must all be there.
  const strong = got.filter((g) => g.e[3] >= 40)
  const missing = strong.filter((g) => !g.found)
  rows.push(row(`${opts.name || pulse}: scored drum hits present in the audio`, `${strong.length - missing.length} of ${strong.length}`, 'all hits of velocity 40 or more', missing.length === 0 ? 'PASS' : missing.length <= strong.length * 0.03 ? 'WARN' : 'FAIL'))
  const off = strong.filter((g) => g.found).map((g) => g.offsetMs)
  const worst = off.reduce((a, b) => Math.max(a, Math.abs(b)), 0)
  rows.push(row(`${opts.name || pulse}: drum timing against the score`, `median ${fmt(median(off))} ms, worst ${fmt(worst)} ms`, 'within 8 ms', worst <= 8 ? 'PASS' : 'FAIL'))
  const at = SWING_TICK[pulse]
  if (at) {
    // Measured from the audio alone: where the off-beat hit falls between two beats.
    const patch = PATCHES.indexOf(pulse === 'swing' ? 'ride' : 'hat')
    const line = got.filter((g) => g.e[4] === patch && g.found).map((g) => g.e[0] + (g.offsetMs / 1000) * p.sampleRate).sort((a, b) => a - b)
    const beat = (p.sampleRate * 60) / p.phrases[0].bpm
    const ratios = []
    for (let i = 1; i + 1 < line.length; i++) {
      const span = line[i + 1] - line[i - 1]
      if (Math.abs(span - beat) < beat * 0.04) ratios.push((line[i] - line[i - 1]) / span)
    }
    const m = median(ratios)
    rows.push(row(`${opts.name || pulse}: swing measured in the audio`, `${fmt(m * 100, 1)}% (${ratios.length} off-beats)`, `${fmt((at / 480) * 100, 1)}% ± 2`, ratios.length >= 4 && Math.abs(m - at / 480) <= 0.02 ? 'PASS' : 'FAIL'))
  }
  return { rows, passage: p }
}

// Melody: does the audio play the pitches the score wrote?
export function leadChecks(pulse, opts = {}) {
  const p = renderPassage({ ...opts, pulse, solo: 'lead' })
  const sr = p.sampleRate
  const lead = p.events.filter((e) => e[4] < 250 && ROLES[e[5]] === 'lead' && e[1] >= 0.3 * sr && e[0] + 0.35 * sr < p.frames).sort((a, b) => a[0] - b[0])
  let ok = 0
  let voiced = 0
  let checked = 0
  for (let i = 0; i < lead.length; i++) {
    const e = lead[i]
    // Skip notes doubled or overlapped by another lead note: one pitch at a time.
    if (lead.some((x) => x !== e && x[0] < e[0] + 0.3 * sr && x[0] + x[1] > e[0] + 0.08 * sr && x[2] % 12 !== e[2] % 12)) continue
    checked++
    const f = pitchOf(p.mono, sr, Math.round(e[0] + 0.12 * sr), 4096, 80, 2200)
    if (!f) continue
    voiced++
    const cents = 1200 * Math.log2(f / (440 * Math.pow(2, (e[2] - 69) / 12)))
    const folded = ((cents % 1200) + 1800) % 1200 - 600
    if (Math.abs(folded) <= 60) ok++
  }
  const share = checked ? ok / checked : 0
  return {
    rows: [row(`${opts.name || pulse}: melody pitches in the audio match the score`, `${ok} of ${checked} held notes (${voiced} with a clear pitch)`, 'at least 90% within 60 cents (any octave)', share >= 0.9 ? 'PASS' : share >= 0.7 ? 'WARN' : 'FAIL')],
    passage: p,
  }
}

// The finished mix: defects, and how loud each part is against the others.
export function mixChecks(pulse, opts = {}, reference = null) {
  const rows = []
  const full = renderPassage({ ...opts, pulse })
  const d = defects(full.left, full.right, full.sampleRate)
  rows.push(row(`${opts.name || pulse}: no clipping`, `${d.clipped} clipped samples, peak ${fmt(d.peakDb)} dBFS`, 'none; peak under -1 dBFS', d.clipped ? 'FAIL' : d.peakDb > -1 ? 'WARN' : 'PASS'))
  rows.push(row(`${opts.name || pulse}: no clicks`, `largest sample step ${fmt(d.maxStep, 3)}`, 'under 0.5', d.maxStep < 0.5 ? 'PASS' : 'WARN'))
  rows.push(row(`${opts.name || pulse}: no DC offset`, `${fmt(d.dcDb)} dBFS`, 'under -50 dBFS', d.dcDb < -50 ? 'PASS' : 'WARN'))
  rows.push(row(`${opts.name || pulse}: left and right balanced`, `${fmt(d.balanceDb)} dB`, 'within 3 dB', Math.abs(d.balanceDb) <= 3 ? 'PASS' : 'WARN'))
  rows.push(row(`${opts.name || pulse}: no dropouts`, `longest silence ${fmt(d.longestSilence)} s`, 'under 1.5 s', d.longestSilence < 1.5 ? 'PASS' : 'FAIL'))
  rows.push(row(`${opts.name || pulse}: no late or dropped events`, `late ${full.stats.late}, non-finite ${full.stats.nonFinite}`, '0', full.stats.late === 0 && full.stats.nonFinite === 0 ? 'PASS' : 'FAIL'))
  if (reference !== null) rows.push(row(`${opts.name || pulse}: loudness against straight`, `${fmt(d.rmsDb - reference, 1)} dB`, 'within 2.5 dB', Math.abs(d.rmsDb - reference) <= 2.5 ? 'PASS' : 'WARN'))
  const level = {}
  for (const role of ROLES) {
    const s = renderPassage({ ...opts, pulse, solo: role })
    const r = Math.sqrt((rms(s.left) ** 2 + rms(s.right) ** 2) / 2)
    if (r > 1e-5) level[role] = db(r)
  }
  const sum = (roles) => db(Math.sqrt(roles.reduce((a, r) => a + (level[r] === undefined ? 0 : Math.pow(10, level[r] / 10)), 0)))
  const others = ROLES.filter((r) => r !== 'lead' && r !== 'perc')
  if (level.lead !== undefined) {
    const gap = level.lead - sum(others)
    rows.push(row(`${opts.name || pulse}: melody against the accompaniment`, `${fmt(gap)} dB`, 'not more than 10 dB below', gap >= -10 ? 'PASS' : 'WARN'))
  }
  if (level.bass !== undefined && level.lead !== undefined) {
    const gap = level.bass - level.lead
    rows.push(row(`${opts.name || pulse}: bass against the melody`, `${fmt(gap)} dB`, 'not more than 2 dB above', gap <= 2 ? 'PASS' : 'WARN'))
    // A phone speaker plays little below about 250 Hz: what is left of the bass line there?
    const b = renderPassage({ ...opts, pulse, solo: 'bass' })
    const above = 10 * Math.log10(Math.max(1e-9, spectrum(b.mono, b.sampleRate, 0, b.frames).share(250, 8000))) + level.bass - level.lead
    rows.push(row(`${opts.name || pulse}: bass line on a phone speaker (above 250 Hz)`, `${fmt(above)} dB against the melody`, 'not more than 30 dB below', above >= -30 ? 'PASS' : 'WARN'))
  }
  if (level.perc !== undefined && pulse !== 'straight' && pulse !== 'drift') {
    const gap = level.perc - sum(ROLES.filter((r) => r !== 'perc'))
    rows.push(row(`${opts.name || pulse}: drums against everything else`, `${fmt(gap)} dB`, 'between -18 and -3 dB', within(gap, -18, -3) ? 'PASS' : 'WARN'))
  }
  return { rows, passage: full, rmsDb: d.rmsDb, level }
}

// Do all cards leak equally loud? One bar pair each, at the same distance.
export function leakLevels(samples = 'auto') {
  const sr = 48000
  const fpt = (sr * 60) / (72 * 480)
  const levels = []
  for (const kind of CARD_KINDS) for (const value of CARD_VALUES[kind]) for (const band of kind === 'dialect' ? CARD_VALUES.band : ['orchestra']) {
    const eng = createEngine(sr)
    if (samples !== 'off' && packAvailable()) installPack(eng)
    const out = new Float64Array(LEAK_MAX * EVENT_STRIDE)
    for (let b = 0; b < 8; b++) enqueueEvents(eng, out, leakBeat(out, { kind, value }, b % 4, 100 + b * 480 * fpt, fpt, 2, 0.6, { pcs: [3, 7, 10], root: 3 }, { tonicMidi: 63, mode: 'major' }, band))
    const L = new Float32Array(128)
    const R = new Float32Array(128)
    let e = 0
    let n = 0
    for (let f = 0; f < 3840 * fpt; f += 128) {
      renderBlock(eng, f, L, R, 128)
      for (let i = 0; i < 128; i++) { e += (L[i] ** 2 + R[i] ** 2) / 2; n++ }
    }
    levels.push({ name: kind === 'dialect' ? `${value} (${band})` : value, db: 10 * Math.log10(e / n) })
  }
  levels.sort((a, b) => a.db - b.db)
  const [lo, hi] = [levels[0], levels[levels.length - 1]]
  return { rows: [row('all cards leak equally loud', `${lo.name} ${fmt(lo.db)} to ${hi.name} ${fmt(hi.db)} dBFS`, 'within 4 dB of each other', hi.db - lo.db <= 4 ? 'PASS' : 'WARN')] }
}

// A gate, heard: the leaks' level under the music, and the passage into the new card.
export function gateChecks(kind, opts = {}) {
  const rows = []
  const run = (leaks, seconds) => runOffline({ seed: opts.seed || 1, family: opts.family || 'lumen', samples: opts.samples || 'off', autoTravel: false, seconds, collect: true, leaks, steer: gatePlayer(kind, opts.fork || 0) })
  const plan = runOffline({ seed: opts.seed || 1, family: opts.family || 'lumen', autoTravel: false, seconds: opts.fork ? 420 : 180, render: false, steer: gatePlayer(kind, opts.fork || 0) })
  const at = forkTimes(plan.phrases, opts.fork || 0)
  const seconds = at.to + 16
  const on = run(true, seconds)
  const off = run(false, seconds)
  const alone = run('only', seconds) // not on minus off: the engine's random phases differ between renders
  const sr = on.sampleRate
  const a = Math.round((at.from + 4 * at.beat) * sr)
  const b = Math.round((at.from + 12 * at.beat) * sr)
  let music = 0
  let leak = 0
  for (let i = a; i < b; i++) {
    music += off.left[i] ** 2 + off.right[i] ** 2
    leak += alone.left[i] ** 2 + alone.right[i] ** 2
  }
  const gap = 10 * Math.log10(leak / music)
  rows.push(row(`${kind} gate: leaks against the music, two bars`, `${fmt(gap)} dB`, 'between -18 and -3 dB', within(gap, -18, -3) ? 'PASS' : 'WARN'))
  const tail = Math.round(Math.max(0, at.from - 2) * sr)
  const d = defects(on.left.subarray(tail), on.right.subarray(tail), sr)
  rows.push(row(`${kind} gate: no clipping or clicks through the gate`, `${d.clipped} clipped, peak ${fmt(d.peakDb)} dBFS, largest step ${fmt(d.maxStep, 3)}`, 'none; under -1 dBFS; under 0.5', d.clipped || d.peakDb > -1 || d.maxStep >= 0.5 ? 'FAIL' : 'PASS'))
  rows.push(row(`${kind} gate: no silence across the change`, `longest ${fmt(d.longestSilence)} s`, 'under 1.5 s', d.longestSilence < 1.5 ? 'PASS' : 'FAIL'))
  rows.push(row(`${kind} gate: voices and late events`, `at most ${on.stats.maxActive} voices, stolen ${on.stats.stolen}, late ${on.stats.late}`, 'none late', on.stats.late === 0 ? 'PASS' : 'FAIL'))
  const next = on.phrases[at.index + 1].info
  rows.push(row(`${kind} gate: the next phrase plays the new card`, `${next.arrive}: ${next[kind]}`, kind, next.arrive === kind ? 'PASS' : 'FAIL'))
  const mono = new Float32Array(on.frames)
  for (let i = 0; i < on.frames; i++) mono[i] = (on.left[i] + on.right[i]) * 0.5
  return { rows, mono, sampleRate: sr, at, stats: on.stats }
}

export { peakOf }
