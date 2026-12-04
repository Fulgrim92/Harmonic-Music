import { ACTION_CHOSEN, ACTION_STRIDE, KIND_GATE } from './world.js'

// The tutorial is the first minute of play (design card
// docs/design-cards/tutorial-and-effects.md). Pure: reads the world, never
// steers the music. Each step ends when the player has done it, or gives up
// after a while; the world rings what the line talks about (w.emphasis).
// Captions explain each being the first time it is chosen, and the first gate.

export const TUTORIAL_LINES = [
  'Drag anywhere to move your light.',
  'The melody flows toward you. Touch its lights to add harmony.',
  'Steer into a shape before it reaches you. It changes what the orchestra plays next.',
  'Reach higher, or hold your finger down: the orchestra swells.',
  'You are conducting.',
]
// Kind bits to ring per step (bit 5 is the conductor, 4 the melody motes, 0..2 the beings).
const STEP_EMPHASIS = [1 << 5, 1 << 4, 0b111, 1 << 5, 0]
const STEP_GIVE_UP = [Infinity, 35, 60, 25, 3.5]
const MOVE_PATH = 0.9 // player-plane units of deliberate steering
const SWELL_LEVEL = 0.78
const SWELL_HOLD = 0.5
const MIN_LINE = 2.5 // seconds every line stays up, even if the player is ahead of it
export const CHOICE_CAPTIONS = [
  'Foundation: the low orb grounds the music in deeper bass.',
  'Texture: the crystal reharmonizes and fills out the strings.',
  'Ornament: the star adds flowing figures and arpeggios.',
]
export const GATE_CAPTION = 'A ring: steer through it to journey to the next realm.'
const CAPTION_SECONDS = 4.5

export function createTutorial({ active = true } = {}) {
  return {
    active, step: active ? 0 : TUTORIAL_LINES.length, finished: !active,
    stepStart: -1, path: 0, lastX: 0, lastY: 0, baseHarmonies: 0, swellSince: -1,
    seenChoices: 0, gateExplained: false, caption: null, captionUntil: -Infinity,
    text: null, textId: 0, lastT: -1,
  }
}

function enterStep(tut, step, t, w) {
  tut.step = step
  tut.stepStart = t
  tut.baseHarmonies = w.stats.harmonies
  tut.swellSince = -1
  if (step >= TUTORIAL_LINES.length) tut.finished = true
}

function setText(tut, text) {
  if (text !== tut.text) {
    tut.text = text
    tut.textId++
  }
}

// t: heard time in seconds. w: the world after updateWorld for this frame.
export function updateTutorial(tut, t, w) {
  if (tut.lastT < 0) { tut.stepStart = t; tut.lastX = w.cx; tut.lastY = w.cy; tut.lastT = t }
  const dt = Math.max(0, t - tut.lastT)
  tut.lastT = t

  // Captions: what a being did the first time it is chosen; the first gate.
  for (let i = 0; i < w.actionCount; i++) {
    const o = i * ACTION_STRIDE
    if (w.actions[o] !== ACTION_CHOSEN) continue
    const k = w.actions[o + 1]
    if (k < 3 && !(tut.seenChoices & (1 << k))) {
      tut.seenChoices |= 1 << k
      tut.caption = CHOICE_CAPTIONS[k]
      tut.captionUntil = t + CAPTION_SECONDS
    }
  }
  if (!tut.gateExplained && t >= tut.captionUntil) {
    for (let i = 0; i < w.kind.length; i++) {
      if (w.kind[i] === KIND_GATE && w.state[i] === 1) {
        tut.gateExplained = true
        tut.caption = GATE_CAPTION
        tut.captionUntil = t + CAPTION_SECONDS + 1.5
        break
      }
    }
  }

  if (!tut.finished && t < tut.captionUntil) {
    // A caption is on screen: the step waits, so its own line is always seen.
    tut.stepStart += dt
    tut.swellSince = -1
  } else if (!tut.finished) {
    const since = t - tut.stepStart
    const steering = w.lastFrame - w.touchedAt < 0.3 * w.sr
    let done = since >= STEP_GIVE_UP[tut.step]
    if (tut.step === 0) {
      if (steering) tut.path += Math.abs(w.cx - tut.lastX) + Math.abs(w.cy - tut.lastY)
      done = done || tut.path >= MOVE_PATH
    } else if (tut.step === 1) {
      done = done || w.stats.harmonies - tut.baseHarmonies >= 2
    } else if (tut.step === 2) {
      done = done || (tut.seenChoices & 0b111) !== 0
    } else if (tut.step === 3) {
      if (w.dynamics > SWELL_LEVEL) { if (tut.swellSince < 0) tut.swellSince = t } else tut.swellSince = -1
      done = done || (tut.swellSince >= 0 && t - tut.swellSince >= SWELL_HOLD)
    }
    if (done && since >= MIN_LINE) enterStep(tut, tut.step + 1, t, w)
  }
  tut.lastX = w.cx
  tut.lastY = w.cy

  w.emphasis = tut.finished ? 0 : STEP_EMPHASIS[tut.step]
  if (t < tut.captionUntil) setText(tut, tut.caption)
  else setText(tut, tut.finished ? null : TUTORIAL_LINES[tut.step])
}
