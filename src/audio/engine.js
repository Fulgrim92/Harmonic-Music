import { PATCH_PARAMS } from './patches.js'
import { EVENT_STRIDE, ROLES, PATCH_GLASS_PIANO, PATCH_HARP, PATCH_WARM_PAD, PATCH_FELT_BASS } from '../shared/ids.js'

// Pure DSP core, shared by the AudioWorklet and Node offline rendering.
// Everything is allocated in createEngine; render paths only index typed arrays.
//
// Patches (design doc §7):
//   glass_piano  damped modal partials (rotating phasors, no per-sample sin)
//   harp         Karplus–Strong string, fractional-delay tuning, body resonance
//   warm_pad     two detuned additive stacks with slow breathing
//   felt_bass    three partials with decay-to-sustain and soft saturation
// Bus: per-role smoothed gains, 8-line FDN reverb, DC blocker, soft limiter.

export const MAX_VOICES = 32
export const EVENT_CAP = 2048
const MAX_BLOCK = 1024
const NP = 7 // piano partials: 6 harmonic + strike
const NH = 8 // pad harmonics per stack
const NPAD = NH * 2
const NB = 3 // bass partials
const KS_LEN = 4096
const FDN_N = 8
const FDN_MS = [29.7, 37.1, 41.1, 43.7, 47.9, 53.3, 59.1, 67.3]
const FDN_MAX = 8192
const PREDELAY_MAX = 4096
const PREDELAY_S = 0.018
const RT60 = 2.6
const REVERB_DAMP = 0.32
const REVERB_WET = 0.55
const MASTER_GAIN = 1.1
const TWO_PI = Math.PI * 2
const PAD_FORMANT = [1, 1.35, 1.15, 0.8, 0.6, 0.45, 0.35, 0.28]
const BASS_AMPS = [1, 0.32, 0.1]

export function createEngine(sampleRate) {
  const sr = sampleRate
  const fdnLen = new Int32Array(FDN_N)
  const fdnG = new Float64Array(FDN_N)
  for (let j = 0; j < FDN_N; j++) {
    fdnLen[j] = Math.min(FDN_MAX - 1, Math.round((FDN_MS[j] / 1000) * sr))
    fdnG[j] = Math.pow(10, (-3 * fdnLen[j]) / (RT60 * sr))
  }
  return {
    sampleRate: sr,
    // Pending events; a slot is free when evUsed is 0.
    evStart: new Float64Array(EVENT_CAP), evDur: new Float64Array(EVENT_CAP),
    evPitch: new Float32Array(EVENT_CAP), evVel: new Float32Array(EVENT_CAP),
    evPatch: new Uint8Array(EVENT_CAP), evRole: new Uint8Array(EVENT_CAP),
    evUsed: new Uint8Array(EVENT_CAP), evCount: 0,
    // Voice state. vState: 0 idle, 1 attack, 2 sustain, 3 release.
    vState: new Uint8Array(MAX_VOICES), vPatch: new Uint8Array(MAX_VOICES), vRole: new Uint8Array(MAX_VOICES),
    vStart: new Float64Array(MAX_VOICES), vOff: new Float64Array(MAX_VOICES), vAge: new Float64Array(MAX_VOICES), vMaxAge: new Float64Array(MAX_VOICES),
    vEnv: new Float64Array(MAX_VOICES), vAttackInc: new Float64Array(MAX_VOICES), vRelCoef: new Float64Array(MAX_VOICES),
    vLevel: new Float64Array(MAX_VOICES), vLevelCoef: new Float64Array(MAX_VOICES), vSustain: new Float64Array(MAX_VOICES),
    vGainL: new Float64Array(MAX_VOICES), vGainR: new Float64Array(MAX_VOICES), vSend: new Float64Array(MAX_VOICES),
    vLfo: new Float64Array(MAX_VOICES), vLfoInc: new Float64Array(MAX_VOICES),
    // Phasor banks (piano, pad, bass): z = re + i*im, rotated by c each sample.
    pRe: new Float64Array(MAX_VOICES * NP), pIm: new Float64Array(MAX_VOICES * NP), pCr: new Float64Array(MAX_VOICES * NP), pCi: new Float64Array(MAX_VOICES * NP),
    hRe: new Float64Array(MAX_VOICES * NPAD), hIm: new Float64Array(MAX_VOICES * NPAD), hCr: new Float64Array(MAX_VOICES * NPAD), hCi: new Float64Array(MAX_VOICES * NPAD), hAmp: new Float64Array(MAX_VOICES * NPAD),
    bRe: new Float64Array(MAX_VOICES * NB), bIm: new Float64Array(MAX_VOICES * NB), bCr: new Float64Array(MAX_VOICES * NB), bCi: new Float64Array(MAX_VOICES * NB), bAmp: new Float64Array(MAX_VOICES * NB),
    // Karplus–Strong strings.
    ksBuf: new Float32Array(MAX_VOICES * KS_LEN), ksLen: new Int32Array(MAX_VOICES), ksPos: new Int32Array(MAX_VOICES),
    ksA: new Float64Array(MAX_VOICES), ksX1: new Float64Array(MAX_VOICES), ksY1: new Float64Array(MAX_VOICES), ksLast: new Float64Array(MAX_VOICES), ksG: new Float64Array(MAX_VOICES),
    noise: new Uint32Array([0x9e3779b9]),
    // Buses.
    mixL: new Float32Array(MAX_BLOCK), mixR: new Float32Array(MAX_BLOCK), send: new Float32Array(MAX_BLOCK), body: new Float32Array(MAX_BLOCK),
    bodyState: new Float64Array(8), bodyCoef: bodyCoefficients(sr),
    roleGain: new Float64Array(ROLES.length).fill(1), roleTarget: new Float64Array(ROLES.length).fill(1),
    preBuf: new Float32Array(PREDELAY_MAX), prePos: 0, preLen: Math.min(PREDELAY_MAX - 1, Math.round(PREDELAY_S * sr)),
    fdnBuf: new Float32Array(FDN_N * FDN_MAX), fdnLen, fdnPos: new Int32Array(FDN_N), fdnG, fdnLp: new Float64Array(FDN_N), fdnTmp: new Float64Array(FDN_N),
    dcX: new Float64Array(2), dcY: new Float64Array(2),
    stats: { dropped: 0, late: 0, stolen: 0, maxActive: 0, maxPending: 0, peakPreLimiter: 0, nonFinite: 0 },
  }
}

// Two band-pass resonances (RBJ constant-peak) that give the harp a wooden body.
function bodyCoefficients(sr) {
  const out = new Float64Array(10)
  const set = (o, f, q) => {
    const w = (TWO_PI * f) / sr
    const alpha = Math.sin(w) / (2 * q)
    const a0 = 1 + alpha
    out[o] = alpha / a0 // b0 (b1 = 0, b2 = -b0)
    out[o + 1] = (-2 * Math.cos(w)) / a0 // a1
    out[o + 2] = (1 - alpha) / a0 // a2
  }
  set(0, 190, 2.2)
  set(3, 440, 3.0)
  return out
}

export function setRoleMute(eng, role, muted) {
  if (role >= 0 && role < ROLES.length) eng.roleTarget[role] = muted ? 0 : 1
}

export function enqueueEvents(eng, batch, count) {
  let slot = 0
  for (let i = 0; i < count; i++) {
    while (slot < EVENT_CAP && eng.evUsed[slot] !== 0) slot++
    if (slot === EVENT_CAP) {
      eng.stats.dropped += count - i
      break
    }
    const b = i * EVENT_STRIDE
    eng.evStart[slot] = batch[b]
    eng.evDur[slot] = batch[b + 1]
    eng.evPitch[slot] = batch[b + 2]
    eng.evVel[slot] = batch[b + 3]
    eng.evPatch[slot] = batch[b + 4]
    eng.evRole[slot] = batch[b + 5]
    eng.evUsed[slot] = 1
    eng.evCount++
  }
  if (eng.evCount > eng.stats.maxPending) eng.stats.maxPending = eng.evCount
}

function noise(eng) {
  let x = eng.noise[0]
  x ^= x << 13
  x ^= x >>> 17
  x ^= x << 5
  eng.noise[0] = x >>> 0
  return (eng.noise[0] / 4294967296) * 2 - 1
}

function allocVoice(eng) {
  let best = -1
  let bestScore = Infinity
  for (let v = 0; v < MAX_VOICES; v++) {
    if (eng.vState[v] === 0) return v
    const loud = eng.vEnv[v] * eng.vLevel[v]
    const score = loud * (eng.vState[v] === 3 ? 0.25 : 1)
    if (score < bestScore) {
      bestScore = score
      best = v
    }
  }
  eng.stats.stolen++
  return best
}

function startVoice(eng, v, slot) {
  const sr = eng.sampleRate
  const pitch = eng.evPitch[slot]
  const vel = Math.max(0.01, Math.min(1, eng.evVel[slot] / 127))
  const patch = eng.evPatch[slot] < PATCH_PARAMS.length ? eng.evPatch[slot] : PATCH_GLASS_PIANO
  const P = PATCH_PARAMS[patch]
  const f = 440 * Math.pow(2, (pitch - 69) / 12)
  const nyq = 0.45 * sr
  eng.vPatch[v] = patch
  eng.vRole[v] = eng.evRole[slot]
  eng.vStart[v] = eng.evStart[slot]
  eng.vOff[v] = eng.evStart[slot] + eng.evDur[slot]
  eng.vAge[v] = 0
  eng.vMaxAge[v] = Infinity
  eng.vEnv[v] = 0
  eng.vState[v] = 1
  eng.vAttackInc[v] = P.attack > 0 ? 1 / (P.attack * sr) : 1
  eng.vRelCoef[v] = Math.exp(-6.9078 / (P.release * sr)) // release = seconds to -60 dB
  eng.vLevel[v] = 1
  eng.vLevelCoef[v] = 1
  eng.vSustain[v] = 1
  const pan = Math.max(-1, Math.min(1, (pitch - 64) / 30)) * P.pan
  const gain = P.gain * Math.pow(vel, 1.5)
  eng.vGainL[v] = gain * Math.cos((pan + 1) * Math.PI * 0.25)
  eng.vGainR[v] = gain * Math.sin((pan + 1) * Math.PI * 0.25)
  eng.vSend[v] = P.reverb

  if (patch === PATCH_GLASS_PIANO) {
    const t1 = Math.max(0.5, Math.min(10, P.decay * Math.pow(2, -(pitch - 60) / 30)))
    const bright = Math.min(0.92, P.brightness * (0.55 + 0.6 * vel))
    for (let k = 1; k <= NP; k++) {
      const i = v * NP + k - 1
      let fk
      let amp
      let t
      if (k < NP) {
        fk = f * k * Math.sqrt(1 + P.inharmonicity * k * k)
        amp = Math.pow(k, -1.35) * Math.pow(bright, k - 1)
        t = t1 / (1 + 0.55 * Math.pow(k - 1, 1.3))
      } else {
        fk = f * 11.3 // inharmonic strike component, gone in ~30 ms
        amp = 0.06 * vel
        t = 0.03
      }
      if (fk >= nyq) amp = 0
      const r = Math.exp(-6.9078 / (t * sr))
      const w = (TWO_PI * fk) / sr
      eng.pCr[i] = r * Math.cos(w)
      eng.pCi[i] = r * Math.sin(w)
      eng.pRe[i] = amp
      eng.pIm[i] = 0
    }
    eng.vMaxAge[v] = t1 * 1.2 * sr
  } else if (patch === PATCH_HARP) {
    const t60 = Math.max(0.4, P.t60 * Math.pow(2, -(pitch - 60) / 36))
    const d = Math.min(KS_LEN - 2, sr / f - 0.5)
    let D = Math.floor(d)
    let frac = d - D
    if (frac < 0.1) { D -= 1; frac += 1 }
    eng.ksLen[v] = D
    eng.ksPos[v] = 0
    eng.ksA[v] = (1 - frac) / (1 + frac)
    eng.ksX1[v] = 0
    eng.ksY1[v] = 0
    eng.ksLast[v] = 0
    eng.ksG[v] = Math.pow(10, -3 / (f * t60))
    // Excitation: the string's initial displacement, a triangle peaking at the
    // pick position (continuous across the loop wrap, so no per-period click),
    // plus a little windowed noise for finger texture. Then a periodic one-pole
    // low-pass whose cutoff rises with velocity. Zero mean, unit peak.
    const base = v * KS_LEN
    const beta = P.pickPosition
    const grit = 0.08 * P.brightness
    for (let n = 0; n < D; n++) {
      const x = n / D
      const tri = x < beta ? x / beta : (1 - x) / (1 - beta)
      eng.ksBuf[base + n] = tri + grit * noise(eng) * Math.sin(Math.PI * x)
    }
    const c = 0.15 + 0.5 * vel * P.brightness
    let y = eng.ksBuf[base + D - 1]
    for (let pass = 0; pass < 2; pass++) {
      for (let n = 0; n < D; n++) {
        y += c * (eng.ksBuf[base + n] - y)
        if (pass === 1) eng.ksBuf[base + n] = y
      }
    }
    let mean = 0
    for (let n = 0; n < D; n++) mean += eng.ksBuf[base + n]
    mean /= D
    let peak = 1e-9
    for (let n = 0; n < D; n++) {
      eng.ksBuf[base + n] -= mean
      const a = Math.abs(eng.ksBuf[base + n])
      if (a > peak) peak = a
    }
    for (let n = 0; n < D; n++) eng.ksBuf[base + n] /= peak
    // Start the loop filters in their periodic steady state (no glitch at the first wrap).
    eng.ksLast[v] = eng.ksBuf[base + D - 1]
    eng.ksX1[v] = eng.ksBuf[base + D - 1]
    eng.ksY1[v] = eng.ksBuf[base + D - 1]
    eng.vMaxAge[v] = t60 * 1.1 * sr
  } else if (patch === PATCH_WARM_PAD) {
    const bright = 0.6 + 0.4 * vel
    for (let s = 0; s < 2; s++) {
      const detune = Math.pow(2, ((s === 0 ? -0.5 : 0.5) * P.detuneCents) / 1200)
      for (let k = 1; k <= NH; k++) {
        const i = v * NPAD + s * NH + k - 1
        const fk = f * k * detune
        let amp = (Math.pow(k, -P.tilt) * PAD_FORMANT[k - 1] * Math.pow(bright, k - 1)) / 2
        if (k > P.harmonics || fk >= nyq) amp = 0
        const w = (TWO_PI * fk) / sr
        const phase = k * 1.7 + s * 2.3 + v * 0.61
        eng.hCr[i] = Math.cos(w)
        eng.hCi[i] = Math.sin(w)
        eng.hRe[i] = amp * Math.cos(phase)
        eng.hIm[i] = amp * Math.sin(phase)
        eng.hAmp[i] = amp
      }
    }
    eng.vLfo[v] = v * 0.9
    eng.vLfoInc[v] = (TWO_PI * (0.13 + 0.01 * (v % 8))) / sr
  } else {
    for (let k = 1; k <= NB; k++) {
      const i = v * NB + k - 1
      const fk = f * k
      const amp = fk < nyq ? BASS_AMPS[k - 1] * (k === 1 ? 1 : 0.6 + 0.4 * vel) : 0
      const w = (TWO_PI * fk) / sr
      eng.bCr[i] = Math.cos(w)
      eng.bCi[i] = Math.sin(w)
      eng.bRe[i] = amp
      eng.bIm[i] = 0
      eng.bAmp[i] = amp
    }
    eng.vSustain[v] = P.sustain
    eng.vLevelCoef[v] = Math.exp(-1 / (P.decay * sr))
  }
}

// Renders `frames` samples starting at absolute frame blockFrame into outL/outR
// (outR may be null). Splits into MAX_BLOCK chunks without allocating.
export function renderBlock(eng, blockFrame, outL, outR, frames) {
  for (let off = 0; off < frames; off += MAX_BLOCK) {
    renderChunk(eng, blockFrame + off, outL, outR, off, Math.min(MAX_BLOCK, frames - off))
  }
}

function renderChunk(eng, blockFrame, outL, outR, off, n) {
  const sr = eng.sampleRate
  const stats = eng.stats
  const mixL = eng.mixL
  const mixR = eng.mixR
  const send = eng.send
  const body = eng.body
  for (let i = 0; i < n; i++) { mixL[i] = 0; mixR[i] = 0; send[i] = 0; body[i] = 0 }
  for (let r = 0; r < eng.roleGain.length; r++) {
    const g = eng.roleGain[r] + (eng.roleTarget[r] - eng.roleGain[r]) * 0.25
    eng.roleGain[r] = Math.abs(g - eng.roleTarget[r]) < 1e-4 ? eng.roleTarget[r] : g
  }

  const blockEnd = blockFrame + n
  if (eng.evCount > 0) {
    for (let slot = 0; slot < EVENT_CAP; slot++) {
      if (eng.evUsed[slot] === 0 || eng.evStart[slot] >= blockEnd) continue
      if (eng.evStart[slot] < blockFrame - 1) stats.late++
      startVoice(eng, allocVoice(eng), slot)
      eng.evUsed[slot] = 0
      eng.evCount--
    }
  }

  let active = 0
  for (let v = 0; v < MAX_VOICES; v++) {
    if (eng.vState[v] === 0) continue
    active++
    const patch = eng.vPatch[v]
    const rg = eng.roleGain[eng.vRole[v]]
    const gl = eng.vGainL[v] * rg
    const gr = eng.vGainR[v] * rg
    const sendAmt = eng.vSend[v]
    let state = eng.vState[v]
    let env = eng.vEnv[v]
    let level = eng.vLevel[v]
    const attackInc = eng.vAttackInc[v]
    const relCoef = eng.vRelCoef[v]
    const levelCoef = eng.vLevelCoef[v]
    const sustain = eng.vSustain[v]
    const offFrame = eng.vOff[v]
    let age = eng.vAge[v]
    const maxAge = eng.vMaxAge[v]
    let i = Math.max(0, Math.ceil(eng.vStart[v] - blockFrame))
    if (i >= n) continue

    if (patch === PATCH_HARP) {
      const base = v * KS_LEN
      const D = eng.ksLen[v]
      let pos = eng.ksPos[v]
      const a = eng.ksA[v]
      let x1 = eng.ksX1[v]
      let y1 = eng.ksY1[v]
      let last = eng.ksLast[v]
      const g = eng.ksG[v]
      for (; i < n; i++) {
        if (state !== 3 && blockFrame + i >= offFrame) state = 3
        if (state === 1) {
          env += attackInc
          if (env >= 1) { env = 1; state = 2 }
        } else if (state === 3) {
          env *= relCoef
          if (env < 1e-3) { state = 0; break }
        }
        const x = eng.ksBuf[base + pos]
        const lp = 0.5 * (x + last)
        last = x
        const y = a * lp + x1 - a * y1
        x1 = lp
        y1 = y
        eng.ksBuf[base + pos] = y * g
        if (++pos >= D) pos = 0
        const s = x * env
        mixL[i] += s * gl
        mixR[i] += s * gr
        body[i] += s * (gl + gr) * 0.5
        send[i] += s * (gl + gr) * 0.5 * sendAmt
        if (++age > maxAge) { state = 0; break }
      }
      eng.ksPos[v] = pos
      eng.ksX1[v] = x1
      eng.ksY1[v] = y1
      eng.ksLast[v] = last
    } else {
      // Phasor-bank patches.
      let re
      let im
      let cr
      let ci
      let first
      let count
      if (patch === PATCH_GLASS_PIANO) { re = eng.pRe; im = eng.pIm; cr = eng.pCr; ci = eng.pCi; first = v * NP; count = NP }
      else if (patch === PATCH_WARM_PAD) { re = eng.hRe; im = eng.hIm; cr = eng.hCr; ci = eng.hCi; first = v * NPAD; count = NPAD }
      else { re = eng.bRe; im = eng.bIm; cr = eng.bCr; ci = eng.bCi; first = v * NB; count = NB }
      const last = first + count
      let lfoGain = 1
      if (patch === PATCH_WARM_PAD) {
        eng.vLfo[v] += eng.vLfoInc[v] * n
        if (eng.vLfo[v] > TWO_PI) eng.vLfo[v] -= TWO_PI
        lfoGain = 1 + PATCH_PARAMS[PATCH_WARM_PAD].breath * Math.sin(eng.vLfo[v])
      }
      const drive = patch === PATCH_FELT_BASS ? PATCH_PARAMS[PATCH_FELT_BASS].drive : 0
      for (; i < n; i++) {
        if (state !== 3 && blockFrame + i >= offFrame) state = 3
        if (state === 1) {
          env += attackInc
          if (env >= 1) { env = 1; state = 2 }
        } else if (state === 3) {
          env *= relCoef
          if (env < 1e-3) { state = 0; break }
        }
        if (levelCoef !== 1) level = sustain + (level - sustain) * levelCoef
        let s = 0
        for (let k = first; k < last; k++) {
          const r0 = re[k]
          const i0 = im[k]
          re[k] = r0 * cr[k] - i0 * ci[k]
          im[k] = r0 * ci[k] + i0 * cr[k]
          s += i0
        }
        if (drive > 0) s = (s * (1 + drive)) / (1 + drive * (s < 0 ? -s : s))
        s *= env * level * lfoGain
        mixL[i] += s * gl
        mixR[i] += s * gr
        send[i] += s * (gl + gr) * 0.5 * sendAmt
        if (++age > maxAge) { state = 0; break }
      }
      // Undamped phasors drift in magnitude over time; renormalize per block.
      if (patch !== PATCH_GLASS_PIANO && state !== 0) {
        const amps = patch === PATCH_WARM_PAD ? eng.hAmp : eng.bAmp
        for (let k = first; k < last; k++) {
          const m = Math.sqrt(re[k] * re[k] + im[k] * im[k])
          if (m > 1e-12) {
            const fix = amps[k] / m
            re[k] *= fix
            im[k] *= fix
          }
        }
      }
    }
    eng.vState[v] = state
    eng.vEnv[v] = env
    eng.vLevel[v] = level
    eng.vAge[v] = age
    eng.vStart[v] = -Infinity
  }
  if (active > stats.maxActive) stats.maxActive = active

  // Harp body resonance (two parallel band-passes), mixed to both channels.
  const bc = eng.bodyCoef
  const bs = eng.bodyState
  const bodyAmt = PATCH_PARAMS[PATCH_HARP].body
  for (let i = 0; i < n; i++) {
    const x = body[i]
    let y = 0
    for (let f = 0; f < 2; f++) {
      const c = f * 3
      const z = f * 4
      const out = bc[c] * x - bc[c] * bs[z + 1] - bc[c + 1] * bs[z + 2] - bc[c + 2] * bs[z + 3]
      bs[z + 1] = bs[z]
      bs[z] = x
      bs[z + 3] = bs[z + 2]
      bs[z + 2] = out
      y += out
    }
    mixL[i] += y * bodyAmt
    mixR[i] += y * bodyAmt
  }

  // Reverb: pre-delay into an 8-line FDN with Hadamard feedback and damping.
  const pre = eng.preBuf
  const fdn = eng.fdnBuf
  const lp = eng.fdnLp
  const tmp = eng.fdnTmp
  for (let i = 0; i < n; i++) {
    pre[eng.prePos] = send[i]
    let rp = eng.prePos - eng.preLen
    if (rp < 0) rp += PREDELAY_MAX
    const x = pre[rp]
    if (++eng.prePos >= PREDELAY_MAX) eng.prePos = 0
    for (let j = 0; j < FDN_N; j++) {
      const d = fdn[j * FDN_MAX + eng.fdnPos[j]]
      lp[j] += REVERB_DAMP * (d - lp[j])
      tmp[j] = lp[j]
    }
    const yl = tmp[0] + tmp[2] + tmp[4] + tmp[6]
    const yr = tmp[1] + tmp[3] + tmp[5] + tmp[7]
    // Fast Walsh–Hadamard transform, normalized.
    for (let h = 1; h < FDN_N; h <<= 1) {
      for (let k = 0; k < FDN_N; k += h << 1) {
        for (let m = k; m < k + h; m++) {
          const u = tmp[m]
          const w = tmp[m + h]
          tmp[m] = u + w
          tmp[m + h] = u - w
        }
      }
    }
    for (let j = 0; j < FDN_N; j++) {
      const p = j * FDN_MAX + eng.fdnPos[j]
      fdn[p] = 0.3535533906 * tmp[j] * eng.fdnG[j] + x * ((j & 1) ? -0.5 : 0.5)
      if (++eng.fdnPos[j] >= eng.fdnLen[j]) eng.fdnPos[j] = 0
    }
    mixL[i] += yl * REVERB_WET * 0.5
    mixR[i] += yr * REVERB_WET * 0.5
  }

  // DC blocker, master gain, soft limiter.
  for (let i = 0; i < n; i++) {
    let l = mixL[i]
    let r = mixR[i]
    const yl = l - eng.dcX[0] + 0.9995 * eng.dcY[0]
    eng.dcX[0] = l
    eng.dcY[0] = yl
    const yr = r - eng.dcX[1] + 0.9995 * eng.dcY[1]
    eng.dcX[1] = r
    eng.dcY[1] = yr
    l = limit(yl * MASTER_GAIN, stats)
    r = limit(yr * MASTER_GAIN, stats)
    if (outR !== null) {
      outL[off + i] = l
      outR[off + i] = r
    } else outL[off + i] = 0.5 * (l + r)
  }
}

function limit(x, stats) {
  if (!(x === x) || x === Infinity || x === -Infinity) {
    stats.nonFinite++
    return 0
  }
  const a = x < 0 ? -x : x
  if (a > stats.peakPreLimiter) stats.peakPreLimiter = a
  if (a >= 3) return x < 0 ? -1 : 1
  const x2 = x * x
  return (x * (27 + x2)) / (27 + 9 * x2)
}
