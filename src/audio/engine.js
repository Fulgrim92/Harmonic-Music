// Pure DSP core: runs inside the AudioWorklet and in Node for offline renders.
// No allocation after createEngine. HARNESS VOICE: one sine-plus-partial tone;
// the real patch families arrive in Milestone A.

export const MAX_VOICES = 24
export const EVENT_CAP = 2048
const EV_STRIDE = 4
const TAU = Math.PI * 2
const ATTACK_SECONDS = 0.006
const RELEASE_SECONDS = 0.18
const MASTER_GAIN = 1.0

export function createEngine(sampleRate) {
  return {
    sampleRate,
    attackInc: 1 / (ATTACK_SECONDS * sampleRate),
    releaseCoef: Math.exp(-1 / (RELEASE_SECONDS * sampleRate)),
    // Pending note events; a slot is free when evUsed is 0.
    evStart: new Float64Array(EVENT_CAP),
    evDur: new Float64Array(EVENT_CAP),
    evPitch: new Float32Array(EVENT_CAP),
    evVel: new Float32Array(EVENT_CAP),
    evUsed: new Uint8Array(EVENT_CAP),
    evCount: 0,
    // Voices. vState: 0 idle, 1 attack, 2 decay, 3 release.
    vState: new Uint8Array(MAX_VOICES),
    vPhase: new Float64Array(MAX_VOICES),
    vInc: new Float64Array(MAX_VOICES),
    vEnv: new Float64Array(MAX_VOICES),
    vDecay: new Float64Array(MAX_VOICES),
    vPartialDecay: new Float64Array(MAX_VOICES),
    vPartial: new Float64Array(MAX_VOICES),
    vGain: new Float64Array(MAX_VOICES),
    vPanL: new Float64Array(MAX_VOICES),
    vPanR: new Float64Array(MAX_VOICES),
    vStartFrame: new Float64Array(MAX_VOICES),
    vOffFrame: new Float64Array(MAX_VOICES),
    // Diagnostics, read by tests, soak and the dev overlay.
    stats: { dropped: 0, late: 0, stolen: 0, maxActive: 0, maxPending: 0, peakPreLimiter: 0, nonFinite: 0 },
  }
}

// Accepts a batch laid out [startFrame, durFrames, pitch, velocity] * count.
// Called from the worklet's message handler, not from process().
export function enqueueEvents(eng, batch, count) {
  let slot = 0
  for (let i = 0; i < count; i++) {
    while (slot < EVENT_CAP && eng.evUsed[slot] !== 0) slot++
    if (slot === EVENT_CAP) {
      eng.stats.dropped += count - i
      break
    }
    const b = i * EV_STRIDE
    eng.evStart[slot] = batch[b]
    eng.evDur[slot] = batch[b + 1]
    eng.evPitch[slot] = batch[b + 2]
    eng.evVel[slot] = batch[b + 3]
    eng.evUsed[slot] = 1
    eng.evCount++
  }
  if (eng.evCount > eng.stats.maxPending) eng.stats.maxPending = eng.evCount
}

function allocVoice(eng) {
  let best = -1
  let bestScore = Infinity
  for (let v = 0; v < MAX_VOICES; v++) {
    if (eng.vState[v] === 0) return v
    // Prefer stealing the quietest voice, releasing voices first.
    const score = eng.vEnv[v] * (eng.vState[v] === 3 ? 0.25 : 1)
    if (score < bestScore) {
      bestScore = score
      best = v
    }
  }
  eng.stats.stolen++
  return best
}

function startVoice(eng, v, slot) {
  const pitch = eng.evPitch[slot]
  const vel = eng.evVel[slot] / 127
  const sr = eng.sampleRate
  eng.vState[v] = 1
  eng.vPhase[v] = 0
  eng.vInc[v] = (TAU * 440 * Math.pow(2, (pitch - 69) / 12)) / sr
  eng.vEnv[v] = 0
  // Lower notes ring longer; partial fades faster than the fundamental.
  const decaySeconds = 0.9 + 2.2 * Math.max(0, Math.min(1, (84 - pitch) / 48))
  eng.vDecay[v] = Math.exp(-1 / (decaySeconds * sr))
  eng.vPartialDecay[v] = Math.exp(-1 / (decaySeconds * 0.25 * sr))
  eng.vPartial[v] = 0.35 * vel
  eng.vGain[v] = 0.5 * Math.pow(vel, 1.6)
  const pan = Math.max(-0.6, Math.min(0.6, (pitch - 62) / 40))
  eng.vPanL[v] = Math.cos((pan + 1) * Math.PI * 0.25)
  eng.vPanR[v] = Math.sin((pan + 1) * Math.PI * 0.25)
  eng.vStartFrame[v] = eng.evStart[slot]
  eng.vOffFrame[v] = eng.evStart[slot] + eng.evDur[slot]
}

// Renders frames samples starting at absolute frame blockFrame.
// outR may be null for mono output.
export function renderBlock(eng, blockFrame, outL, outR, frames) {
  outL.fill(0, 0, frames)
  if (outR !== null) outR.fill(0, 0, frames)
  const blockEnd = blockFrame + frames
  const stats = eng.stats

  // Start voices for events whose onset falls before the end of this block.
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
    let state = eng.vState[v]
    let phase = eng.vPhase[v]
    let env = eng.vEnv[v]
    let partial = eng.vPartial[v]
    const inc = eng.vInc[v]
    const decay = eng.vDecay[v]
    const pDecay = eng.vPartialDecay[v]
    const gain = eng.vGain[v]
    const gl = gain * eng.vPanL[v]
    const gr = gain * eng.vPanR[v]
    const offFrame = eng.vOffFrame[v]
    let i = Math.max(0, Math.ceil(eng.vStartFrame[v] - blockFrame))
    for (; i < frames; i++) {
      if (state !== 3 && blockFrame + i >= offFrame) state = 3
      if (state === 1) {
        env += eng.attackInc
        if (env >= 1) { env = 1; state = 2 }
      } else if (state === 2) {
        env *= decay
      } else {
        env *= eng.releaseCoef
        if (env < 1e-4) { state = 0; break }
      }
      const s = (Math.sin(phase) + partial * Math.sin(2 * phase)) * env
      partial *= pDecay
      phase += inc
      if (phase > TAU) phase -= TAU
      outL[i] += s * gl
      if (outR !== null) outR[i] += s * gr
    }
    eng.vState[v] = state
    eng.vPhase[v] = phase
    eng.vEnv[v] = env
    eng.vPartial[v] = partial
    eng.vStartFrame[v] = -Infinity
  }
  if (active > stats.maxActive) stats.maxActive = active

  // Master gain and soft limiter (rational tanh approximation, clamped).
  for (let i = 0; i < frames; i++) {
    outL[i] = limit(outL[i] * MASTER_GAIN, stats)
    if (outR !== null) outR[i] = limit(outR[i] * MASTER_GAIN, stats)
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
