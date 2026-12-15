import { PATCH_PARAMS } from './patches.js'
import { EVENT_STRIDE, ROLES, ARTICULATIONS, CONTROL_EXPRESSION, CONTROL_SPACE, CONTROL_PLAYER, CONTROL_PRESENCE, ZONE_STRIDE, SEAT_SHIFT } from '../shared/ids.js'

// Pure DSP core, shared by the AudioWorklet and Node offline rendering.
// Everything is allocated in createEngine; render paths only index typed arrays.
//
// Voice kinds (see patches.js): modal, ks, pad, bass, additive, noise.
// All phasor-based kinds share one bank: z = re + i*im is rotated by c each
// sample and contributes im * amp. Additive voices keep |z| = 1 and ramp amp
// per block (dynamics, vibrato, scoop, tremolo); modal voices decay through |c| < 1.
// Buses: dry, section (ensemble chorus), plucked-string body, early reflections +
// 8-line FDN hall whose size follows CONTROL_SPACE, DC blocker, soft limiter.

export const MAX_VOICES = 56
export const EVENT_CAP = 4096
const MAX_BLOCK = 1024
const HMAX = 16
const KS_LEN = 4096
const FDN_N = 8
const FDN_MS = [29.7, 37.1, 41.1, 43.7, 47.9, 53.3, 59.1, 67.3]
const FDN_MAX = 8192
const PRE_MAX = 8192
const CHORUS_MAX = 4096
const ER_MS = [7.1, 11.3, 17.9, 23.4, 31.7, 41.2]
const ER_GAIN = [0.5, -0.42, 0.36, -0.3, 0.25, -0.2]
const REVERB_DAMP = 0.3
const MASTER_GAIN = 0.6
const TWO_PI = Math.PI * 2
const PAD_FORMANT = [1, 1.35, 1.15, 0.8, 0.6, 0.45, 0.35, 0.28]
const BASS_AMPS = [1, 0.32, 0.1]
const MAX_PARTIAL_HZ = 9000

const K_MODAL = 0
const K_KS = 1
const K_PAD = 2
const K_BASS = 3
const K_ADD = 4
const K_NOISE = 5
const K_SAMPLE = 6
const ART_SUSTAIN = 0
const ART_MASK = (1 << SEAT_SHIFT) - 1
// Seats a note can ask for (gate leaks): off to one side, and further away.
const SEAT_PAN = [0, -0.8, 0, 0.8]
// and scaled evenly: their velocity is a distance (64 = as near as the player),
// not a softer touch, so every instrument fades alike.
const SEAT_REVERB = 0.18
const SEAT_TOUCH = 0.5
// Recorded instruments sit about 6 dB above the synthesized ones at equal
// score velocities (measured on the listening pack); this aligns the two.
const SAMPLE_LEVEL = 0.45
// Role balance for recorded voices only (measured per role on the listening
// scenarios): the orchestrator's velocities were tuned for the synthesizer, whose
// pads are lighter and leads brighter than real sections.
const SAMPLE_ROLE_GAIN = ROLES.map((r) => ({ lead: 2.0, counter: 1.6, pad: 0.7, inner: 0.7 })[r] ?? 1)
const KIND_IDS = { modal: K_MODAL, ks: K_KS, pad: K_PAD, bass: K_BASS, additive: K_ADD, noise: K_NOISE }
const KIND = PATCH_PARAMS.map((p) => KIND_IDS[p.kind])
const ART_LEGATO = ARTICULATIONS.indexOf('legato')
const ART_MARCATO = ARTICULATIONS.indexOf('marcato')
const ART_STACCATO = ARTICULATIONS.indexOf('staccato')
const ART_TREMOLO = ARTICULATIONS.indexOf('tremolo')

export function createEngine(sampleRate) {
  const sr = sampleRate
  const V = MAX_VOICES
  const B = V * HMAX
  const fdnLen = new Int32Array(FDN_N)
  for (let j = 0; j < FDN_N; j++) fdnLen[j] = Math.min(FDN_MAX - 1, Math.round((FDN_MS[j] / 1000) * sr))
  const eng = {
    sampleRate: sr,
    quality: 1,
    evStart: new Float64Array(EVENT_CAP), evDur: new Float64Array(EVENT_CAP),
    evPitch: new Float32Array(EVENT_CAP), evVel: new Float32Array(EVENT_CAP),
    evPatch: new Uint8Array(EVENT_CAP), evRole: new Uint8Array(EVENT_CAP), evArt: new Uint8Array(EVENT_CAP),
    evUsed: new Uint8Array(EVENT_CAP), evCount: 0,
    // Voices. vState: 0 idle, 1 attack, 2 sustain, 3 release.
    vState: new Uint8Array(V), vPatch: new Uint8Array(V), vKind: new Uint8Array(V), vRole: new Uint8Array(V), vArt: new Uint8Array(V), vBus: new Uint8Array(V),
    vStart: new Float64Array(V), vOff: new Float64Array(V), vAge: new Float64Array(V), vMaxAge: new Float64Array(V),
    vEnv: new Float64Array(V), vAttackInc: new Float64Array(V), vRelCoef: new Float64Array(V),
    vLevel: new Float64Array(V), vLevelCoef: new Float64Array(V), vSustain: new Float64Array(V),
    vGainL: new Float64Array(V), vGainR: new Float64Array(V), vSend: new Float64Array(V), vVel: new Float64Array(V),
    vH: new Int32Array(V), vF0: new Float64Array(V),
    vVibPhase: new Float64Array(V), vVibInc: new Float64Array(V), vVibDepth: new Float64Array(V), vVibDelay: new Float64Array(V),
    vScoop: new Float64Array(V), vScoopCoef: new Float64Array(V), vTrem: new Float64Array(V), vAccent: new Float64Array(V),
    vLfo: new Float64Array(V), vLfoInc: new Float64Array(V),
    vNoiseAmp: new Float64Array(V), vNa1: new Float64Array(V), vNa2: new Float64Array(V), vNa3: new Float64Array(V), vN1: new Float64Array(V), vN2: new Float64Array(V),
    vMallet: new Float64Array(V), vMalletCoef: new Float64Array(V), vMalletLp: new Float64Array(V),
    // Shared phasor bank.
    zRe: new Float64Array(B), zIm: new Float64Array(B), cRe: new Float64Array(B), cIm: new Float64Array(B),
    pAmp: new Float64Array(B), pInc: new Float64Array(B), pPP: new Float64Array(B), pFF: new Float64Array(B),
    // Karplus–Strong strings.
    ksBuf: new Float32Array(V * KS_LEN), ksLen: new Int32Array(V), ksPos: new Int32Array(V),
    ksA: new Float64Array(V), ksX1: new Float64Array(V), ksY1: new Float64Array(V), ksLast: new Float64Array(V), ksG: new Float64Array(V),
    noise: new Uint32Array([0x9e3779b9]),
    // Buses.
    mixL: new Float32Array(MAX_BLOCK), mixR: new Float32Array(MAX_BLOCK), secL: new Float32Array(MAX_BLOCK), secR: new Float32Array(MAX_BLOCK),
    send: new Float32Array(MAX_BLOCK), body: new Float32Array(MAX_BLOCK),
    bodyState: new Float64Array(8), bodyCoef: bodyCoefficients(sr),
    roleGain: new Float64Array(ROLES.length).fill(1), roleTarget: new Float64Array(ROLES.length).fill(1),
    exprFrom: new Float64Array(ROLES.length).fill(0.6), exprTo: new Float64Array(ROLES.length).fill(0.6),
    exprT0: new Float64Array(ROLES.length), exprT1: new Float64Array(ROLES.length), exprNow: new Float64Array(ROLES.length).fill(0.6),
    // Player-owned presence per role (cues, responses): multiplies expression and level; 1 = as scored.
    presFrom: new Float64Array(ROLES.length).fill(1), presTo: new Float64Array(ROLES.length).fill(1),
    presT0: new Float64Array(ROLES.length), presT1: new Float64Array(ROLES.length), presNow: new Float64Array(ROLES.length).fill(1),
    chL: new Float32Array(CHORUS_MAX), chR: new Float32Array(CHORUS_MAX), chPos: 0, chPhase: 0,
    preBuf: new Float32Array(PRE_MAX), prePos: 0,
    fdnBuf: new Float32Array(FDN_N * FDN_MAX), fdnLen, fdnPos: new Int32Array(FDN_N), fdnG: new Float64Array(FDN_N), fdnLp: new Float64Array(FDN_N), fdnTmp: new Float64Array(FDN_N),
    space: 0.4, spaceTarget: 0.4, rt60: 0, wet: 0, preFrames: 0,
    player: 0.5, playerTarget: 0.5,
    dcX: new Float64Array(2), dcY: new Float64Array(2),
    // Sampled instruments, installed by setSamples (outside process()).
    smp: new Array(PATCH_PARAMS.length).fill(null), samplesOn: true,
    sPos: new Float64Array(V), sRate: new Float64Array(V), sEnd: new Float64Array(V), sLoopS: new Float64Array(V), sLoopE: new Float64Array(V),
    sGain: new Float64Array(V), sGainNow: new Float64Array(V), sLp: new Float64Array(V),
    stats: { dropped: 0, late: 0, stolen: 0, maxActive: 0, maxPending: 0, peakPreLimiter: 0, nonFinite: 0 },
  }
  updateSpace(eng, true)
  return eng
}

function updateSpace(eng, force) {
  const s = eng.space
  const rt = 1.3 + 3.7 * s
  if (!force && Math.abs(rt - eng.rt60) < 0.01) return
  eng.rt60 = rt
  eng.wet = 0.28 + 0.5 * s
  eng.preFrames = Math.round((0.012 + 0.02 * s) * eng.sampleRate)
  for (let j = 0; j < FDN_N; j++) eng.fdnG[j] = Math.pow(10, (-3 * eng.fdnLen[j]) / (rt * eng.sampleRate))
}

// Two band-pass resonances (RBJ constant-peak) that give plucked strings a body.
function bodyCoefficients(sr) {
  const out = new Float64Array(6)
  const set = (o, f, q) => {
    const w = (TWO_PI * f) / sr
    const alpha = Math.sin(w) / (2 * q)
    const a0 = 1 + alpha
    out[o] = alpha / a0
    out[o + 1] = (-2 * Math.cos(w)) / a0
    out[o + 2] = (1 - alpha) / a0
  }
  set(0, 190, 2.2)
  set(3, 440, 3.0)
  return out
}

// Exercises every patch, articulation and control on the given engine so the
// JavaScript engine compiles all render paths before real playback, then resets
// it to silence. Without it the first appearance of an instrument kind costs a
// few over-budget blocks. Warming the real engine (not a throwaway copy) means
// no large buffers become garbage later. Call once at startup, never from process().
export function warmUp(e, seconds = 0.6) {
  const sampleRate = e.sampleRate
  const n = PATCH_PARAMS.length * ARTICULATIONS.length + 2
  const batch = new Float64Array(n * EVENT_STRIDE)
  let k = 0
  const put = (start, dur, pitch, vel, patch, role, art) => batch.set([start, dur, pitch, vel, patch, role, art], EVENT_STRIDE * k++)
  put(0, sampleRate * 0.2, 0.5, 0, CONTROL_EXPRESSION, 0, 0)
  put(0, 0, 0.8, 0, CONTROL_SPACE, 0, 0)
  for (let p = 0; p < PATCH_PARAMS.length; p++) {
    for (let a = 0; a < ARTICULATIONS.length; a++) put((p * 7 + a) * 64, sampleRate * 0.15, 48 + ((p * 5 + a) % 24), 90, p, a % ROLES.length, a)
  }
  enqueueEvents(e, batch, k)
  const L = new Float32Array(128)
  const R = new Float32Array(128)
  for (let f = 0; f < seconds * sampleRate; f += 128) renderBlock(e, f, L, R, 128)
  resetEngine(e)
}

// Returns an engine to silence without reallocating anything.
export function resetEngine(e) {
  e.vState.fill(0)
  e.evUsed.fill(0)
  e.evCount = 0
  for (const buf of [e.ksBuf, e.chL, e.chR, e.preBuf, e.fdnBuf, e.fdnLp, e.bodyState, e.dcX, e.dcY]) buf.fill(0)
  e.exprFrom.fill(0.6)
  e.exprTo.fill(0.6)
  e.exprNow.fill(0.6)
  e.exprT0.fill(0)
  e.exprT1.fill(0)
  e.presFrom.fill(1)
  e.presTo.fill(1)
  e.presNow.fill(1)
  e.presT0.fill(0)
  e.presT1.fill(0)
  e.space = e.spaceTarget = 0.4
  e.player = e.playerTarget = 0.5
  updateSpace(e, true)
  const s = e.stats
  s.dropped = s.late = s.stolen = s.maxActive = s.maxPending = s.peakPreLimiter = s.nonFinite = 0
}

export function setRoleMute(eng, role, muted) {
  if (role >= 0 && role < ROLES.length) eng.roleTarget[role] = muted ? 0 : 1
}

// 1 = full partial counts, 0 = economy (at most 8 partials per voice).
// Installs (or with data === null removes) recorded zones for one patch. Data is
// mono Int16 (scaled by 1/32768) or Float32 at dataRate; zone positions are in
// frames of that data, laid out per ZONE_STRIDE. Call from the message handler,
// never from process().
export function setSamples(eng, patch, data, zones, dataRate = eng.sampleRate) {
  if (patch < 0 || patch >= PATCH_PARAMS.length) return
  if (data === null) {
    for (let v = 0; v < MAX_VOICES; v++) if (eng.vKind[v] === K_SAMPLE && eng.vPatch[v] === patch) eng.vState[v] = 0
    eng.smp[patch] = null
    return
  }
  eng.smp[patch] = { data, zones, count: Math.floor(zones.length / ZONE_STRIDE), scale: data instanceof Int16Array ? 1 / 32768 : 1, ratio: dataRate / eng.sampleRate }
}

// Picks the zone for a note: matching articulation (falling back to sustain),
// key range containing the pitch (else nearest root), velocity layer.
function pickZone(set, pitch, vel127, art) {
  const z = set.zones
  const want = art <= ART_MARCATO ? ART_SUSTAIN : art
  let best = -1
  let bestScore = Infinity
  for (let pass = 0; pass < 2 && best < 0; pass++) {
    const a = pass === 0 ? want : ART_SUSTAIN
    for (let k = 0; k < set.count; k++) {
      const o = k * ZONE_STRIDE
      if (z[o + 10] !== a) continue
      const inKey = pitch >= z[o + 1] && pitch <= z[o + 2]
      const inVel = vel127 >= z[o + 3] && vel127 <= z[o + 4]
      const score = (inKey ? 0 : 100) + (inVel ? 0 : 10) + Math.abs(pitch - z[o])
      if (score < bestScore) { bestScore = score; best = k }
    }
  }
  return best
}

function startSampled(eng, v, slot, pitch, vel, art) {
  const set = eng.smp[eng.vPatch[v]]
  const k = pickZone(set, pitch, eng.evArt[slot] >> SEAT_SHIFT ? 127 * SEAT_TOUCH : eng.evVel[slot], art)
  if (k < 0) return false
  const z = set.zones
  const o = k * ZONE_STRIDE
  eng.vKind[v] = K_SAMPLE
  eng.vBus[v] = 0 // recordings already sound like sections: no ensemble chorus
  eng.sPos[v] = z[o + 5]
  eng.sRate[v] = set.ratio * (z[o] < 0 ? 1 : Math.pow(2, (pitch - z[o]) / 12)) // root -1: unpitched, never transposed
  eng.sEnd[v] = z[o + 5] + z[o + 6] - 3
  eng.sLoopS[v] = z[o + 7] < 0 ? -1 : z[o + 5] + z[o + 7]
  eng.sLoopE[v] = z[o + 7] < 0 ? -1 : z[o + 5] + z[o + 8]
  // The recordings carry their own soft and loud layers; velocity only trims within a layer.
  eng.sGain[v] = z[o + 9] * (0.6 + 0.4 * vel)
  eng.sGainNow[v] = 0
  eng.sLp[v] = 0
  // Recordings carry their own attack; a 3 ms ramp only guards against a hard first sample.
  eng.vAttackInc[v] = 1 / (0.003 * eng.sampleRate)
  eng.vMaxAge[v] = Infinity
  return true
}

// Lets `patch` play the recordings installed for `from` (no extra memory).
export function aliasSamples(eng, patch, from) {
  if (patch < 0 || patch >= PATCH_PARAMS.length || from < 0 || from >= PATCH_PARAMS.length) return
  eng.smp[patch] = eng.smp[from]
}

// A/B switch: recorded instruments on, or the synthesized orchestra only.
export function setSamplesEnabled(eng, on) {
  eng.samplesOn = !!on
}

export function setQuality(eng, q) {
  eng.quality = q ? 1 : 0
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
    eng.evArt[slot] = batch[b + 6]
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
    const score = eng.vEnv[v] * eng.vLevel[v] * (eng.vState[v] === 3 ? 0.25 : 1)
    if (score < bestScore) {
      bestScore = score
      best = v
    }
  }
  eng.stats.stolen++
  return best
}

function setNoiseFilter(eng, v, fc, q) {
  const g = Math.tan((Math.PI * Math.min(fc, 0.45 * eng.sampleRate)) / eng.sampleRate)
  const k = 1 / q
  const a1 = 1 / (1 + g * (g + k))
  eng.vNa1[v] = a1
  eng.vNa2[v] = g * a1
  eng.vNa3[v] = g * g * a1
  eng.vN1[v] = 0
  eng.vN2[v] = 0
}

function formantGain(P, f) {
  let e = P.floor
  for (const [F, g, bw] of P.formants) {
    const x = (f - F) / bw
    e += g / (1 + x * x)
  }
  return e
}

function exprAt(eng, role, frame) {
  const t1 = eng.exprT1[role]
  if (frame >= t1) return eng.exprTo[role]
  const t0 = eng.exprT0[role]
  if (frame <= t0) return eng.exprFrom[role]
  return eng.exprFrom[role] + ((eng.exprTo[role] - eng.exprFrom[role]) * (frame - t0)) / (t1 - t0)
}

function presAt(eng, role, frame) {
  const t1 = eng.presT1[role]
  if (frame >= t1) return eng.presTo[role]
  const t0 = eng.presT0[role]
  if (frame <= t0) return eng.presFrom[role]
  return eng.presFrom[role] + ((eng.presTo[role] - eng.presFrom[role]) * (frame - t0)) / (t1 - t0)
}

function applyControl(eng, slot) {
  const kind = eng.evPatch[slot]
  if (kind === CONTROL_EXPRESSION) {
    const r = eng.evRole[slot]
    if (r >= ROLES.length) return
    const t0 = eng.evStart[slot]
    eng.exprFrom[r] = exprAt(eng, r, t0)
    eng.exprTo[r] = Math.max(0, Math.min(1, eng.evPitch[slot]))
    eng.exprT0[r] = t0
    eng.exprT1[r] = t0 + Math.max(1, eng.evDur[slot])
  } else if (kind === CONTROL_PRESENCE) {
    const r = eng.evRole[slot]
    if (r >= ROLES.length) return
    const t0 = eng.evStart[slot]
    eng.presFrom[r] = presAt(eng, r, t0)
    eng.presTo[r] = Math.max(0, Math.min(1.3, eng.evPitch[slot]))
    eng.presT0[r] = t0
    eng.presT1[r] = t0 + Math.max(1, eng.evDur[slot])
  } else if (kind === CONTROL_SPACE) {
    eng.spaceTarget = Math.max(0, Math.min(1, eng.evPitch[slot]))
  } else if (kind === CONTROL_PLAYER) {
    eng.playerTarget = Math.max(0, Math.min(1, eng.evPitch[slot]))
  }
}

function setDecayingPartial(eng, i, fk, amp, t60) {
  const r = Math.exp(-6.9078 / (t60 * eng.sampleRate))
  const w = (TWO_PI * fk) / eng.sampleRate
  eng.cRe[i] = r * Math.cos(w)
  eng.cIm[i] = r * Math.sin(w)
  eng.zRe[i] = amp
  eng.zIm[i] = 0
  eng.pAmp[i] = 1
  eng.pInc[i] = 0
}

function setUnitPartial(eng, i, fk, phase) {
  const w = (TWO_PI * fk) / eng.sampleRate
  eng.cRe[i] = Math.cos(w)
  eng.cIm[i] = Math.sin(w)
  eng.zRe[i] = Math.cos(phase)
  eng.zIm[i] = Math.sin(phase)
  eng.pInc[i] = 0
}

function startVoice(eng, v, slot) {
  const sr = eng.sampleRate
  const pitch = eng.evPitch[slot]
  const far = eng.evArt[slot] >> SEAT_SHIFT
  const vel = far > 0 ? SEAT_TOUCH : Math.max(0.01, Math.min(1, eng.evVel[slot] / 127))
  const near = far > 0 ? eng.evVel[slot] / 64 : 1
  const patch = eng.evPatch[slot] < PATCH_PARAMS.length ? eng.evPatch[slot] : 0
  const P = PATCH_PARAMS[patch]
  const kind = KIND[patch]
  const art = eng.evArt[slot] & ART_MASK
  const f = P.fixedHz || 440 * Math.pow(2, (pitch - 69) / 12)
  const nyq = Math.min(0.45 * sr, MAX_PARTIAL_HZ)
  const base = v * HMAX
  eng.vPatch[v] = patch
  eng.vKind[v] = kind
  eng.vRole[v] = eng.evRole[slot]
  eng.vArt[v] = art
  eng.vBus[v] = P.bus === 'section' ? 1 : 0
  eng.vStart[v] = eng.evStart[slot]
  eng.vOff[v] = eng.evStart[slot] + eng.evDur[slot]
  eng.vAge[v] = 0
  eng.vMaxAge[v] = Infinity
  eng.vEnv[v] = 0
  eng.vState[v] = 1
  eng.vVel[v] = vel
  eng.vF0[v] = f
  eng.vH[v] = 0
  eng.vNoiseAmp[v] = 0
  eng.vMallet[v] = 0
  eng.vAccent[v] = 0
  eng.vScoop[v] = 0
  eng.vScoopCoef[v] = 1
  eng.vLevel[v] = 1
  eng.vLevelCoef[v] = 1
  eng.vSustain[v] = 1
  let attack = P.attack
  let release = P.release
  if (kind === K_ADD) {
    attack = P.attack[ARTICULATIONS[art]] || P.attack.legato
    if (art === ART_STACCATO) release = Math.min(release, 0.09)
  }
  eng.vAttackInc[v] = attack > 0 ? 1 / (attack * sr) : 1
  eng.vRelCoef[v] = Math.exp(-6.9078 / (release * sr))
  const seat = P.panSpread !== undefined
  const pos = Math.max(-1, Math.min(1, (pitch - 64) / 30))
  const pan = far > 0 && far < 4 ? SEAT_PAN[far] : Math.max(-1, Math.min(1, seat ? P.pan + pos * P.panSpread : pos * P.pan))
  const gain = near * (kind === K_ADD || kind === K_NOISE ? P.gain : P.gain * Math.pow(vel, kind === K_MODAL && !P.harmonicPiano ? 1.3 : 1.5))
  eng.vGainL[v] = gain * Math.cos((pan + 1) * Math.PI * 0.25)
  eng.vGainR[v] = gain * Math.sin((pan + 1) * Math.PI * 0.25)
  const send = far > 0 ? P.reverb + SEAT_REVERB : P.reverb
  eng.vSend[v] = send
  if (eng.samplesOn && eng.smp[patch] !== null && startSampled(eng, v, slot, pitch, vel, art)) {
    eng.vSend[v] = send * 0.7 // the recordings already contain some room
    const sg = near * SAMPLE_LEVEL * SAMPLE_ROLE_GAIN[eng.vRole[v]] * (P.sampleGain === undefined ? 1 : P.sampleGain)
    eng.vGainL[v] = sg * Math.cos((pan + 1) * Math.PI * 0.25)
    eng.vGainR[v] = sg * Math.sin((pan + 1) * Math.PI * 0.25)
    return
  }

  if (kind === K_MODAL) {
    let count
    let maxT = 0
    if (P.harmonicPiano) {
      count = 7
      const t1 = Math.max(0.5, Math.min(10, P.decay * Math.pow(2, -(pitch - 60) / 30)))
      const bright = Math.min(0.92, P.brightness * (0.55 + 0.6 * vel))
      for (let k = 1; k <= count; k++) {
        let fk
        let amp
        let t
        if (k < count) {
          fk = f * k * Math.sqrt(1 + P.inharmonicity * k * k)
          amp = Math.pow(k, -1.35) * Math.pow(bright, k - 1)
          t = t1 / (1 + 0.55 * Math.pow(k - 1, 1.3))
        } else {
          fk = f * 11.3 // inharmonic strike component, gone in ~30 ms
          amp = 0.06 * vel
          t = 0.03
        }
        if (fk >= 0.45 * sr) amp = 0
        setDecayingPartial(eng, base + k - 1, fk, amp, t)
        if (t > maxT) maxT = t
      }
    } else {
      count = P.ratios.length
      const pitchScale = P.fixedHz ? 1 : Math.pow(2, -(pitch - 60) / 48)
      const bright = 0.5 + 0.5 * vel
      for (let k = 0; k < count; k++) {
        const fk = f * P.ratios[k]
        let amp = P.amps[k] * (k === 0 ? 1 : Math.pow(bright, k))
        if (fk >= 0.45 * sr) amp = 0
        const t = P.decays[k] * pitchScale
        setDecayingPartial(eng, base + k, fk, amp, t)
        if (t > maxT) maxT = t
      }
      eng.vMallet[v] = P.mallet[0] * vel
      eng.vMalletCoef[v] = Math.exp(-1 / (P.mallet[1] * sr))
      eng.vMalletLp[v] = 0
    }
    eng.vH[v] = count
    eng.vMaxAge[v] = maxT * 1.2 * sr
  } else if (kind === K_KS) {
    const t60 = Math.max(0.3, P.t60 * Math.pow(2, -(pitch - 60) / 36))
    const d = Math.min(KS_LEN - 2, sr / f - 0.5)
    let D = Math.floor(d)
    let frac = d - D
    if (frac < 0.1) { D -= 1; frac += 1 }
    eng.ksLen[v] = D
    eng.ksPos[v] = 0
    eng.ksA[v] = (1 - frac) / (1 + frac)
    eng.ksG[v] = Math.pow(10, -3 / (f * t60))
    // Excitation: triangle displacement at the pick point (continuous across
    // the loop wrap) plus a little windowed noise, then a periodic one-pole
    // low-pass whose cutoff rises with velocity. Zero mean, unit peak.
    const kb = v * KS_LEN
    const beta = P.pickPosition
    const grit = 0.08 * P.brightness
    for (let n = 0; n < D; n++) {
      const x = n / D
      const tri = x < beta ? x / beta : (1 - x) / (1 - beta)
      eng.ksBuf[kb + n] = tri + grit * noise(eng) * Math.sin(Math.PI * x)
    }
    const c = 0.15 + 0.5 * vel * P.brightness
    let y = eng.ksBuf[kb + D - 1]
    for (let pass = 0; pass < 2; pass++) {
      for (let n = 0; n < D; n++) {
        y += c * (eng.ksBuf[kb + n] - y)
        if (pass === 1) eng.ksBuf[kb + n] = y
      }
    }
    let mean = 0
    for (let n = 0; n < D; n++) mean += eng.ksBuf[kb + n]
    mean /= D
    let peak = 1e-9
    for (let n = 0; n < D; n++) {
      eng.ksBuf[kb + n] -= mean
      const a = Math.abs(eng.ksBuf[kb + n])
      if (a > peak) peak = a
    }
    for (let n = 0; n < D; n++) eng.ksBuf[kb + n] /= peak
    // Start the loop filters in their periodic steady state (no glitch at the first wrap).
    eng.ksLast[v] = eng.ksBuf[kb + D - 1]
    eng.ksX1[v] = eng.ksBuf[kb + D - 1]
    eng.ksY1[v] = eng.ksBuf[kb + D - 1]
    eng.vMaxAge[v] = t60 * 1.1 * sr
  } else if (kind === K_PAD) {
    const bright = 0.6 + 0.4 * vel
    const nh = 8
    for (let s = 0; s < 2; s++) {
      const detune = Math.pow(2, ((s === 0 ? -0.5 : 0.5) * P.detuneCents) / 1200)
      for (let k = 1; k <= nh; k++) {
        const i = base + s * nh + k - 1
        const fk = f * k * detune
        let amp = (Math.pow(k, -P.tilt) * PAD_FORMANT[k - 1] * Math.pow(bright, k - 1)) / 2
        if (k > P.harmonics || fk >= 0.45 * sr) amp = 0
        setUnitPartial(eng, i, fk, k * 1.7 + s * 2.3 + v * 0.61)
        eng.pAmp[i] = amp
      }
    }
    eng.vH[v] = 2 * nh
    eng.vLfo[v] = v * 0.9
    eng.vLfoInc[v] = (TWO_PI * (0.13 + 0.01 * (v % 8))) / sr
  } else if (kind === K_BASS) {
    for (let k = 1; k <= 3; k++) {
      const i = base + k - 1
      const fk = f * k
      setUnitPartial(eng, i, fk, 0)
      eng.pAmp[i] = fk < 0.45 * sr ? BASS_AMPS[k - 1] * (k === 1 ? 1 : 0.6 + 0.4 * vel) : 0
    }
    eng.vH[v] = 3
    eng.vSustain[v] = P.sustain
    eng.vLevelCoef[v] = Math.exp(-1 / (P.decay * sr))
  } else if (kind === K_ADD) {
    // Source-filter spectrum at pp and ff; amplitudes ramp from 0 under the envelope.
    let count = Math.min(P.partials, eng.quality ? HMAX : 8)
    while (count > 1 && f * count > nyq) count--
    let sumPP = 0
    let sumFF = 0
    for (let k = 1; k <= count; k++) {
      const i = base + k - 1
      const fk = f * k
      let shape = formantGain(P, fk)
      if (P.evenLow !== undefined && k % 2 === 0) shape *= pitch < P.evenSplit ? P.evenLow : P.evenHigh
      const pp = Math.pow(k, -P.slopePP) * shape
      const ff = Math.pow(k, -P.slopeFF) * shape
      eng.pPP[i] = pp
      eng.pFF[i] = ff
      sumPP += pp * pp
      sumFF += ff * ff
      setUnitPartial(eng, i, fk, k * 0.83 + v * 1.37)
      eng.pAmp[i] = 0
    }
    const nPP = 1 / Math.sqrt(sumPP || 1)
    const nFF = 1 / Math.sqrt(sumFF || 1)
    for (let k = 0; k < count; k++) {
      eng.pPP[base + k] *= nPP
      eng.pFF[base + k] *= nFF
    }
    eng.vH[v] = count
    const vib = P.vibrato
    eng.vVibDepth[v] = vib[0]
    eng.vVibInc[v] = (TWO_PI * vib[1] * (0.96 + (0.08 * ((v * 7) % 5)) / 4)) / sr
    eng.vVibPhase[v] = v * 1.9
    eng.vVibDelay[v] = vib[2] * sr
    if (P.scoop) {
      eng.vScoop[v] = art === ART_LEGATO ? P.scoop[0] * 0.4 : P.scoop[0]
      eng.vScoopCoef[v] = Math.exp(-1 / (P.scoop[1] * sr))
    }
    eng.vAccent[v] = art === ART_MARCATO ? 0.45 : 0
    eng.vTrem[v] = 0
    if (P.noise) {
      eng.vNoiseAmp[v] = P.noise[0]
      setNoiseFilter(eng, v, P.noise[1], P.noise[2])
    }
  } else {
    // Noise (cymbal): roll/swell when tremolo, otherwise a crash.
    const swell = art === ART_TREMOLO ? Math.max(0.05, eng.evDur[slot] / sr) : P.attack
    eng.vAttackInc[v] = 1 / (swell * sr)
    eng.vOff[v] = eng.evStart[slot] + Math.max(eng.evDur[slot], swell * sr) + P.ring * sr * 0.5
    eng.vLevelCoef[v] = Math.exp(-6.9078 / (P.ring * sr))
    eng.vNoiseAmp[v] = vel
    setNoiseFilter(eng, v, P.center, P.q)
    eng.vMaxAge[v] = (swell + P.ring * 1.5) * sr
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
  const secL = eng.secL
  const secR = eng.secR
  const send = eng.send
  const body = eng.body
  for (let i = 0; i < n; i++) { mixL[i] = 0; mixR[i] = 0; secL[i] = 0; secR[i] = 0; send[i] = 0; body[i] = 0 }
  const mid = blockFrame + n * 0.5
  for (let r = 0; r < ROLES.length; r++) {
    const g = eng.roleGain[r] + (eng.roleTarget[r] - eng.roleGain[r]) * 0.25
    eng.roleGain[r] = Math.abs(g - eng.roleTarget[r]) < 1e-4 ? eng.roleTarget[r] : g
    const pres = presAt(eng, r, mid)
    eng.presNow[r] = pres
    eng.exprNow[r] = Math.min(1.2, exprAt(eng, r, mid) * pres)
  }
  eng.space += (eng.spaceTarget - eng.space) * Math.min(1, n / (1.5 * sr))
  // Live player dynamics: fast enough to feel immediate, smooth enough not to zipper.
  eng.player += (eng.playerTarget - eng.player) * Math.min(1, n / (0.06 * sr))
  const playerGain = 0.8 + 0.4 * eng.player
  const playerDyn = 0.75 + 0.5 * eng.player
  updateSpace(eng, false)

  const blockEnd = blockFrame + n
  if (eng.evCount > 0) {
    for (let slot = 0; slot < EVENT_CAP; slot++) {
      if (eng.evUsed[slot] === 0 || eng.evStart[slot] >= blockEnd) continue
      if (eng.evPatch[slot] >= 250) applyControl(eng, slot)
      else {
        if (eng.evStart[slot] < blockFrame - 1) stats.late++
        startVoice(eng, allocVoice(eng), slot)
      }
      eng.evUsed[slot] = 0
      eng.evCount--
    }
  }

  const zRe = eng.zRe
  const zIm = eng.zIm
  const cRe = eng.cRe
  const cIm = eng.cIm
  const pAmp = eng.pAmp
  const pInc = eng.pInc
  let active = 0
  for (let v = 0; v < MAX_VOICES; v++) {
    if (eng.vState[v] === 0) continue
    active++
    const kind = eng.vKind[v]
    const role = eng.vRole[v]
    // A hushed role keeps a floor, but presence 0 is silence (a breakdown).
    const pr = Math.min(1, eng.presNow[role])
    const rg = eng.roleGain[role] * (0.25 + 0.75 * pr) * Math.min(1, pr / 0.08)
    const gl = eng.vGainL[v] * rg * playerGain
    const gr = eng.vGainR[v] * rg * playerGain
    const sendAmt = eng.vSend[v]
    const toSection = eng.vBus[v] === 1
    const dL = toSection ? secL : mixL
    const dR = toSection ? secR : mixR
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
    const span = n - i

    if (kind === K_SAMPLE) {
      const set = eng.smp[eng.vPatch[v]]
      if (set === null) { eng.vState[v] = 0; continue }
      const data = set.data
      let pos = eng.sPos[v]
      const rate = eng.sRate[v]
      const end = eng.sEnd[v]
      const ls = eng.sLoopS[v]
      const le = eng.sLoopE[v]
      // Dynamics: level follows expression and velocity; softer is also darker.
      const expr = eng.exprNow[role]
      const dyn = Math.max(0.05, Math.min(1, eng.vVel[v] * (0.45 + 0.75 * expr) * playerDyn))
      const target = eng.sGain[v] * (0.6 + 0.4 * dyn) * set.scale
      let g = eng.sGainNow[v]
      const gInc = (target - g) / span
      const fc = (900 + 14000 * dyn * dyn) * PATCH_PARAMS[eng.vPatch[v]].sampleBright
      const a = 1 - Math.exp((-TWO_PI * Math.min(fc, 0.45 * sr)) / sr)
      let lp = eng.sLp[v]
      for (; i < n; i++) {
        if (state !== 3 && blockFrame + i >= offFrame) state = 3
        if (state === 1) {
          env += attackInc
          if (env >= 1) { env = 1; state = 2 }
        } else if (state === 3) {
          env *= relCoef
          if (env < 1e-3) { state = 0; break }
        }
        const ip = pos | 0
        const f = pos - ip
        // 4-point cubic Hermite interpolation.
        const xm = data[ip - 1]
        const x0 = data[ip]
        const x1 = data[ip + 1]
        const x2 = data[ip + 2]
        const c1 = 0.5 * (x1 - xm)
        const c2 = xm - 2.5 * x0 + 2 * x1 - 0.5 * x2
        const c3 = 0.5 * (x2 - xm) + 1.5 * (x0 - x1)
        const x = ((c3 * f + c2) * f + c1) * f + x0
        lp += a * (x - lp)
        g += gInc
        const s = lp * g * env
        dL[i] += s * gl
        dR[i] += s * gr
        send[i] += s * (gl + gr) * 0.5 * sendAmt
        pos += rate
        if (ls >= 0) {
          if (pos >= le) pos -= le - ls
        } else if (pos >= end) { state = 0; break }
      }
      eng.sPos[v] = pos
      eng.sGainNow[v] = g
      eng.sLp[v] = lp
    } else if (kind === K_KS) {
      const kb = v * KS_LEN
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
        const x = eng.ksBuf[kb + pos]
        const lp = 0.5 * (x + last)
        last = x
        const y = a * lp + x1 - a * y1
        x1 = lp
        y1 = y
        eng.ksBuf[kb + pos] = y * g
        if (++pos >= D) pos = 0
        const s = x * env
        dL[i] += s * gl
        dR[i] += s * gr
        body[i] += s * (gl + gr) * 0.5
        send[i] += s * (gl + gr) * 0.5 * sendAmt
        if (++age > maxAge) { state = 0; break }
      }
      eng.ksPos[v] = pos
      eng.ksX1[v] = x1
      eng.ksY1[v] = y1
      eng.ksLast[v] = last
    } else if (kind === K_NOISE) {
      const a1 = eng.vNa1[v]
      const a2 = eng.vNa2[v]
      const a3 = eng.vNa3[v]
      let ic1 = eng.vN1[v]
      let ic2 = eng.vN2[v]
      const amp = eng.vNoiseAmp[v]
      for (; i < n; i++) {
        if (state !== 3 && blockFrame + i >= offFrame) state = 3
        if (state === 1) {
          env += attackInc
          if (env >= 1) { env = 1; state = 2 }
        } else if (state === 2) env *= levelCoef
        else {
          env *= relCoef
          if (env < 1e-3) { state = 0; break }
        }
        const x = noise(eng)
        const v3 = x - ic2
        const v1 = a1 * ic1 + a2 * v3
        const v2 = ic2 + a2 * ic1 + a3 * v3
        ic1 = 2 * v1 - ic1
        ic2 = 2 * v2 - ic2
        const s = v1 * env * amp
        dL[i] += s * gl
        dR[i] += s * gr
        send[i] += s * (gl + gr) * 0.5 * sendAmt
        if (++age > maxAge) { state = 0; break }
      }
      eng.vN1[v] = ic1
      eng.vN2[v] = ic2
    } else {
      const first = v * HMAX
      const last = first + eng.vH[v]
      let lfoGain = 1
      let noiseAmp = 0
      if (kind === K_PAD) {
        eng.vLfo[v] += eng.vLfoInc[v] * n
        if (eng.vLfo[v] > TWO_PI) eng.vLfo[v] -= TWO_PI
        lfoGain = 1 + PATCH_PARAMS[eng.vPatch[v]].breath * Math.sin(eng.vLfo[v])
      } else if (kind === K_ADD) {
        // Per-block expression: vibrato, scoop, dynamics, tremolo, accent.
        const vibDepth = eng.vVibDepth[v] * Math.min(1, age / Math.max(1, eng.vVibDelay[v]))
        eng.vVibPhase[v] += eng.vVibInc[v] * n
        if (eng.vVibPhase[v] > TWO_PI) eng.vVibPhase[v] -= TWO_PI
        const scoop = eng.vScoop[v]
        eng.vScoop[v] = scoop * Math.pow(eng.vScoopCoef[v], n)
        const cents = vibDepth * Math.sin(eng.vVibPhase[v]) + scoop
        const w0 = (TWO_PI * eng.vF0[v] * Math.pow(2, cents / 1200)) / sr
        const c1r = Math.cos(w0)
        const c1i = Math.sin(w0)
        const expr = eng.exprNow[role]
        const dyn = Math.max(0, Math.min(1, eng.vVel[v] * (0.45 + 0.75 * expr) * playerDyn))
        const loud = 0.1 + 0.9 * Math.pow(dyn, 1.5)
        let trem = 1
        if (eng.vArt[v] === ART_TREMOLO) {
          eng.vTrem[v] += (TWO_PI * 12.5 * n) / sr
          if (eng.vTrem[v] > TWO_PI) eng.vTrem[v] -= TWO_PI
          trem = 1 - 0.4 * (0.5 + 0.5 * Math.sin(eng.vTrem[v]))
        }
        const accent = eng.vAccent[v]
        eng.vAccent[v] = accent * Math.exp(-n / (0.12 * sr))
        const g = loud * trem * (1 + accent)
        let kr = c1r
        let ki = c1i
        const inv = 1 / span
        for (let k = first; k < last; k++) {
          cRe[k] = kr
          cIm[k] = ki
          const nr = kr * c1r - ki * c1i
          ki = kr * c1i + ki * c1r
          kr = nr
          const target = g * (eng.pPP[k] + (eng.pFF[k] - eng.pPP[k]) * dyn)
          pInc[k] = (target - pAmp[k]) * inv
        }
        noiseAmp = eng.vNoiseAmp[v] * g
      }
      const drive = kind === K_BASS ? PATCH_PARAMS[eng.vPatch[v]].drive : 0
      let mallet = eng.vMallet[v]
      const malletCoef = eng.vMalletCoef[v]
      let malletLp = eng.vMalletLp[v]
      const a1 = eng.vNa1[v]
      const a2 = eng.vNa2[v]
      const a3 = eng.vNa3[v]
      let ic1 = eng.vN1[v]
      let ic2 = eng.vN2[v]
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
          const r0 = zRe[k]
          const i0 = zIm[k]
          zRe[k] = r0 * cRe[k] - i0 * cIm[k]
          zIm[k] = r0 * cIm[k] + i0 * cRe[k]
          s += i0 * pAmp[k]
          pAmp[k] += pInc[k]
        }
        if (noiseAmp > 0) {
          const v3 = noise(eng) - ic2
          const v1 = a1 * ic1 + a2 * v3
          const v2 = ic2 + a2 * ic1 + a3 * v3
          ic1 = 2 * v1 - ic1
          ic2 = 2 * v2 - ic2
          s += v1 * noiseAmp
        }
        if (mallet > 1e-5) {
          malletLp += 0.35 * (noise(eng) - malletLp)
          s += malletLp * mallet
          mallet *= malletCoef
        }
        if (drive > 0) s = (s * (1 + drive)) / (1 + drive * (s < 0 ? -s : s))
        s *= env * level * lfoGain
        dL[i] += s * gl
        dR[i] += s * gr
        send[i] += s * (gl + gr) * 0.5 * sendAmt
        if (++age > maxAge) { state = 0; break }
      }
      // Ramps are recomputed every block; clear them so a voice that ended mid-block cannot drift.
      if (kind === K_ADD) for (let k = first; k < last; k++) pInc[k] = 0
      eng.vMallet[v] = mallet
      eng.vMalletLp[v] = malletLp
      eng.vN1[v] = ic1
      eng.vN2[v] = ic2
      // Unit phasors drift slightly in magnitude; renormalize once per block.
      if (state !== 0 && kind !== K_MODAL) {
        for (let k = first; k < last; k++) {
          const m2 = zRe[k] * zRe[k] + zIm[k] * zIm[k]
          const fix = 1.5 - 0.5 * m2
          zRe[k] *= fix
          zIm[k] *= fix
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

  // Plucked-string body resonance (two parallel band-passes) into both channels.
  const bc = eng.bodyCoef
  const bs = eng.bodyState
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
    mixL[i] += y * 0.25
    mixR[i] += y * 0.25
  }

  // Ensemble chorus on the section bus: one slowly modulated tap per side, cross-fed.
  const chL = eng.chL
  const chR = eng.chR
  const ph0 = eng.chPhase
  const ph1 = ph0 + (TWO_PI * 0.37 * n) / sr
  eng.chPhase = ph1 > TWO_PI ? ph1 - TWO_PI : ph1
  for (let i = 0; i < n; i++) {
    chL[eng.chPos] = secL[i]
    chR[eng.chPos] = secR[i]
    const ph = ph0 + ((ph1 - ph0) * i) / n
    const dl = (0.013 + 0.0035 * Math.sin(ph)) * sr
    const dr = (0.016 + 0.0035 * Math.sin(ph + 1.9)) * sr
    let rl = eng.chPos - dl
    if (rl < 0) rl += CHORUS_MAX
    let rr = eng.chPos - dr
    if (rr < 0) rr += CHORUS_MAX
    const il = rl | 0
    const ir = rr | 0
    const fl = rl - il
    const fr = rr - ir
    const tl = chL[il] + (chL[(il + 1) & (CHORUS_MAX - 1)] - chL[il]) * fl
    const tr = chR[ir] + (chR[(ir + 1) & (CHORUS_MAX - 1)] - chR[ir]) * fr
    if (++eng.chPos >= CHORUS_MAX) eng.chPos = 0
    mixL[i] += 0.72 * secL[i] + 0.5 * tr
    mixR[i] += 0.72 * secR[i] + 0.5 * tl
  }

  // Hall: pre-delay, early reflections, then an 8-line FDN with Hadamard feedback.
  const pre = eng.preBuf
  const fdn = eng.fdnBuf
  const lp = eng.fdnLp
  const tmp = eng.fdnTmp
  const wet = eng.wet
  const erScale = (0.6 + eng.space) * sr * 0.001
  for (let i = 0; i < n; i++) {
    pre[eng.prePos] = send[i]
    let erL = 0
    let erR = 0
    for (let t = 0; t < ER_MS.length; t++) {
      let p = eng.prePos - ((ER_MS[t] * erScale) | 0)
      if (p < 0) p += PRE_MAX
      if (t & 1) erR += pre[p] * ER_GAIN[t]
      else erL += pre[p] * ER_GAIN[t]
    }
    let rp = eng.prePos - eng.preFrames
    if (rp < 0) rp += PRE_MAX
    const x = pre[rp]
    if (++eng.prePos >= PRE_MAX) eng.prePos = 0
    for (let j = 0; j < FDN_N; j++) {
      const d = fdn[j * FDN_MAX + eng.fdnPos[j]]
      lp[j] += (1 - REVERB_DAMP) * (d - lp[j])
      tmp[j] = lp[j]
    }
    const yl = tmp[0] + tmp[2] + tmp[4] + tmp[6]
    const yr = tmp[1] + tmp[3] + tmp[5] + tmp[7]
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
    mixL[i] += (yl * 0.5 + erL * 0.6) * wet
    mixR[i] += (yr * 0.5 + erR * 0.6) * wet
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
