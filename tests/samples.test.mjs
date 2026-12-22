import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createEngine, enqueueEvents, renderBlock, setSamples, setSamplesEnabled } from '../src/audio/engine.js'
import { PATCHES, ARTICULATIONS, ZONE_STRIDE } from '../src/shared/ids.js'
import { parseKey, parseSfz, makeLoop, readWav, attackStart } from '../scripts/lib/pack-tools.mjs'
import { encodeWav } from '../scripts/lib/wav.mjs'
import { zonesToArray, tunedZones, TIMPANI_PITCH } from '../src/audio/sample-loader.js'

const SR = 48000
const VIOLINS = PATCHES.indexOf('violins')
const LEGATO = ARTICULATIONS.indexOf('legato')

// A synthetic "recording": a 220 Hz tone with a soft attack, 2 s long, looped.
function fakeZoneSet() {
  const len = 2 * SR
  const data = new Float32Array(len + 8)
  for (let i = 0; i < len; i++) data[i + 4] = 0.5 * Math.sin((2 * Math.PI * 220 * i) / SR) * Math.min(1, i / 2000)
  const loop = makeLoop(data.subarray(4, 4 + len).slice(), SR)
  const buf = new Float32Array(loop.data.length + 8)
  buf.set(loop.data, 4)
  const zones = new Float64Array(ZONE_STRIDE)
  zones.set([57, 40, 90, 1, 127, 4, loop.data.length, loop.loopStart, loop.loopEnd, 1, 0])
  return { buf, zones }
}

function render(eng, seconds) {
  const frames = Math.ceil((seconds * SR) / 128) * 128
  const L = new Float32Array(frames)
  const bl = new Float32Array(128)
  const br = new Float32Array(128)
  for (let f = 0; f < frames; f += 128) {
    renderBlock(eng, f, bl, br, 128)
    L.set(bl, f)
  }
  return L
}

function pitchOf(x, from, len) {
  let crossings = 0
  for (let i = from + 1; i < from + len; i++) if (x[i - 1] < 0 && x[i] >= 0) crossings++
  return (crossings * SR) / len
}

test('parseKey reads MIDI numbers and note names', () => {
  assert.equal(parseKey('60'), 60)
  assert.equal(parseKey('c4'), 60)
  assert.equal(parseKey('A4'), 69)
  assert.equal(parseKey('f#3'), 54)
  assert.equal(parseKey('bb2'), 46)
})

test('parseSfz applies group inheritance, default_path and keys', () => {
  const dir = mkdtempSync(join(tmpdir(), 'qualia-sfz-'))
  const file = join(dir, 'x.sfz')
  writeFileSync(file, `<control> default_path=Samples/
// a comment
<group> lovel=1 hivel=80 trigger=attack
<region> sample=Violin A3 p.wav pitch_keycenter=a3 lokey=g3 hikey=b3
<group> lovel=81 hivel=127
<region> sample=Violin A3 f.wav key=57`)
  const r = parseSfz(file)
  assert.equal(r.length, 2)
  assert.match(r[0].sample.replace(/\\/g, '/'), /Samples\/Violin A3 p\.wav$/)
  assert.deepEqual([r[0].root, r[0].lo, r[0].hi, r[0].velLo, r[0].velHi], [57, 55, 59, 1, 80])
  assert.deepEqual([r[1].root, r[1].lo, r[1].hi, r[1].velLo], [57, 57, 57, 81])
})

test('readWav decodes PCM to mono floats', () => {
  const dir = mkdtempSync(join(tmpdir(), 'qualia-wav-'))
  const L = new Float32Array(100).map((_, i) => (i % 10) / 20)
  const R = new Float32Array(100).map((_, i) => -(i % 10) / 20)
  writeFileSync(join(dir, 'a.wav'), encodeWav(L, R, 44100))
  const w = readWav(join(dir, 'a.wav'))
  assert.equal(w.rate, 44100)
  assert.equal(w.data.length, 100)
  assert.ok(w.data.every((x) => Math.abs(x) < 1e-4), 'L and R cancel in the mono mix')
})

test('attackStart skips leading silence but keeps the attack', () => {
  const d = new Float32Array(1000)
  for (let i = 500; i < 1000; i++) d[i] = 0.5
  const s = attackStart(d, SR)
  assert.ok(s > 380 && s <= 500)
})

test('makeLoop bakes a seamless loop: the seam is no rougher than the sound itself', () => {
  const { buf, zones } = fakeZoneSet()
  const ls = 4 + zones[7]
  const le = 4 + zones[8]
  let maxStep = 0
  for (let i = ls + 1; i < le; i++) maxStep = Math.max(maxStep, Math.abs(buf[i] - buf[i - 1]))
  const seam = Math.abs(buf[ls] - buf[le - 1])
  assert.ok(seam <= maxStep * 1.05, `seam ${seam.toFixed(4)} vs max step ${maxStep.toFixed(4)}`)
})

test('a sampled note plays at the requested pitch, loops past its recording and frees after release', () => {
  const eng = createEngine(SR)
  const { buf, zones } = fakeZoneSet()
  setSamples(eng, VIOLINS, buf, zones)
  // A fifth above the 220 Hz root (330 Hz), held for 4 s: twice the recording.
  enqueueEvents(eng, new Float64Array([0, 4 * SR, 64, 110, VIOLINS, 0, LEGATO]), 1)
  const L = render(eng, 5.5)
  assert.ok(Math.abs(pitchOf(L, SR, SR) - 329.6) < 4, `pitch ${pitchOf(L, SR, SR)}`)
  assert.ok(Math.abs(pitchOf(L, 3 * SR, SR) - 329.6) < 4, 'still sounding and in tune after the loop point')
  let maxStep = 0
  for (let i = 1; i < 4 * SR; i++) maxStep = Math.max(maxStep, Math.abs(L[i] - L[i - 1]))
  assert.ok(maxStep < 0.08, `no clicks (largest step ${maxStep.toFixed(3)})`)
  assert.equal(eng.vState.reduce((a, x) => a + x, 0), 0, 'voice freed after release')
  assert.equal(eng.stats.nonFinite, 0)
})

test('recorded instruments can be switched off: the synthesized patch plays instead', () => {
  const eng = createEngine(SR)
  const { buf, zones } = fakeZoneSet()
  setSamples(eng, VIOLINS, buf, zones)
  setSamplesEnabled(eng, false)
  enqueueEvents(eng, new Float64Array([0, SR, 64, 110, VIOLINS, 0, LEGATO]), 1)
  render(eng, 0.1)
  const v = eng.vState.findIndex((s) => s !== 0)
  assert.ok(v >= 0)
  assert.notEqual(eng.vKind[v], 6, 'not the sampler kind')
})

test('zonesToArray scales frame positions to the playback rate', () => {
  const z = zonesToArray([{ root: 60, lo: 58, hi: 62, velLo: 1, velHi: 127, start: 1000, length: 48000, loopStart: 20000, loopEnd: 40000, gain: 0.8, art: 0 }], 44100 / 48000)
  assert.deepEqual(Array.from(z), [60, 58, 62, 1, 127, 919, 44100, 18375, 36750, 0.8, 0])
})

test('the recorded timpani is tuned to what it sounds, and nothing else is touched', () => {
  const zones = [42, 46, 49, 52, 53, 47].map((root) => ({ root, lo: root, hi: root, gain: 1 }))
  assert.equal(tunedZones('horn', zones), zones)
  assert.deepEqual(tunedZones('timpani', zones).map((z) => z.root), [...Object.values(TIMPANI_PITCH), 47])
  assert.deepEqual(zones.map((z) => z.root), [42, 46, 49, 52, 53, 47], 'the manifest is not changed')
})

test('an alias plays another patch\'s recordings without copying them', async () => {
  const { aliasSamples } = await import('../src/audio/engine.js')
  const eng = createEngine(SR)
  const { buf, zones } = fakeZoneSet()
  setSamples(eng, PATCHES.indexOf('trumpet'), buf, zones)
  aliasSamples(eng, PATCHES.indexOf('cornet'), PATCHES.indexOf('trumpet'))
  assert.equal(eng.smp[PATCHES.indexOf('cornet')], eng.smp[PATCHES.indexOf('trumpet')])
  enqueueEvents(eng, new Float64Array([0, SR, 64, 100, PATCHES.indexOf('cornet'), 0, LEGATO]), 1)
  const L = render(eng, 0.5)
  assert.ok(Math.abs(pitchOf(L, 0.1 * SR, 0.3 * SR) - 329.6) < 6)
})

test('16-bit sample storage at another rate plays at the right pitch', () => {
  const eng = createEngine(SR)
  const rate = 32000
  const len = 2 * rate
  const data = new Int16Array(len + 8)
  for (let i = 0; i < len; i++) data[i + 4] = Math.round(16000 * Math.sin((2 * Math.PI * 220 * i) / rate))
  const zones = new Float64Array(ZONE_STRIDE)
  zones.set([57, 40, 90, 1, 127, 4, len, -1, -1, 1, 0])
  setSamples(eng, VIOLINS, data, zones, rate)
  enqueueEvents(eng, new Float64Array([0, SR, 57, 110, VIOLINS, 0, LEGATO]), 1)
  const L = render(eng, 0.6)
  assert.ok(Math.abs(pitchOf(L, 0.1 * SR, 0.4 * SR) - 220) < 3, `pitch ${pitchOf(L, 0.1 * SR, 0.4 * SR)}`)
})
