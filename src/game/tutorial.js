import { ACTION_CHOSEN, ACTION_STRIDE, KIND_GATE, KIND_STYLE, KIND_DIM, KIND_SECTION, KIND_CONDUCTOR, KIND_LIGHT } from './world.js'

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
export const FORK_CAPTION = 'The way forks. Steer toward a ring to hear it, through it to play on in its style, or pass between.'
// Sway, Sweep, Stillness and the dim being (docs/design-cards/sway-sweep-stillness.md):
// each line once, ever; `known` (a bit per line) is kept by the caller.
export const SWEEP_CAPTION = 'A string of rings. Draw your light through them: they answer in your order.'
export const SWAY_CAPTION = 'This music has a beat. Sway from side to side, and more drums join in.'
export const STILL_CAPTION = 'You rest, and the rhythm rests with you. Move, and it comes back.'
export const DIM_CAPTION = 'A hollow being: it takes a layer away again.'
export const LIGHT_CAPTION = 'The ring is full. Steer into the light, and everything you built plays at once.'
export const ROOM_CAPTION = 'The band has room for four. A new layer takes the place of the oldest.'
const KNOWN_SWEEP = 1
const KNOWN_SWAY = 2
const KNOWN_STILL = 4
const KNOWN_DIM = 8
const KNOWN_LIGHT = 16
export const KNOWN_ROOM = 32
const KNOWN_FIT = 64
const KNOWN_DIAL = 128
export const KNOWN_ALL = 255
export const DIAL_CAPTION = 'Turn your phone like a dial. Bring the light to each golden mark on the beat.'
export const FIT_CAPTION = 'The larger gate answers how you just played. The others lead elsewhere.'
const CAPTION_SECONDS = 4.5

// Conducting lessons (docs/design-cards/conducting-lessons.md): the first time a
// section waits and the first quiet bar, after the first-minute tutorial.
export const CUE_LINE = 'A section waits in the glowing corner. Be there as its light quickens, and it comes in.'
export const CUE_PRAISE = 'It came in on your cue.'
export const CUE_MISSED = 'It came in on its own. Next time, meet it as its light quickens.'
export const RESP_LINE = 'The melody pauses for you next. Move up and down: you play.'
export const ECHO_LINE = 'Listen: the violins answer with your shape.'
const CUE_TRIES = 3
const RESP_TRIES = 2
const RESP_NOTES = 3
const FEEDBACK_SECONDS = 3.5
const LESSON_NONE = 0
const LESSON_CUE = 1
const LESSON_RESP = 2

export function createTutorial({ active = true, lessons = false, known = 0 } = {}) {
  return {
    known,
    active, step: active ? 0 : TUTORIAL_LINES.length, finished: !active,
    stepStart: -1, path: 0, lastX: 0, lastY: 0, baseHarmonies: 0, swellSince: -1,
    seenChoices: 0, gateExplained: false, forkExplained: false, caption: null, captionUntil: -Infinity,
    text: null, textId: 0, lastT: -1,
    // Lessons: which one is running, what it watches, and how it went.
    lessons, lessonsDone: !lessons, lesson: LESSON_NONE, lessonMark: 0,
    cueTaught: false, cueTries: 0, respTaught: false, respTries: 0,
    feedback: null, feedbackUntil: -Infinity,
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

  if (!tut.forkExplained && w.gates > 0) {
    for (let i = 0; i < w.kind.length; i++) {
      if (w.kind[i] === KIND_STYLE && w.state[i] === 1) {
        tut.forkExplained = true
        tut.caption = FORK_CAPTION
        tut.captionUntil = t + CAPTION_SECONDS + 2
        break
      }
    }
  }

  if (!(tut.known & KNOWN_DIAL) && w.dial > 0 && tut.finished) firstTime(tut, t, KNOWN_DIAL, DIAL_CAPTION)
  if (!(tut.known & KNOWN_LIGHT) && w.light && tut.finished) {
    // It comes with nothing else, so its line does not wait for another.
    for (let i = 0; i < w.kind.length; i++) if (w.kind[i] === KIND_LIGHT && w.state[i] === 1) { firstTime(tut, t, KNOWN_LIGHT, LIGHT_CAPTION); break }
  } else if (tut.finished && t >= tut.captionUntil && tut.lesson === LESSON_NONE) {
    if (!(tut.known & KNOWN_SWEEP) && w.rings > 0 && w.ringFire < 0 && w.lastFrame < w.ringW0) firstTime(tut, t, KNOWN_SWEEP, SWEEP_CAPTION)
    else if (!(tut.known & KNOWN_STILL) && w.still) firstTime(tut, t, KNOWN_STILL, STILL_CAPTION)
    else if (!(tut.known & KNOWN_SWAY) && w.beatOn && w.swayLayers === 0 && !w.gates && !w.rings) firstTime(tut, t, KNOWN_SWAY, SWAY_CAPTION)
    else if (!(tut.known & KNOWN_DIM)) {
      for (let i = 0; i < w.kind.length; i++) if (w.kind[i] === KIND_DIM && w.state[i] === 1) { firstTime(tut, t, KNOWN_DIM, DIM_CAPTION); break }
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
  if (!tut.lessonsDone && tut.finished) updateLessons(tut, t, w)
  w.teaching = !tut.finished || tut.lesson !== LESSON_NONE
  if (tut.lesson === LESSON_CUE) { w.emphasis = 1 << KIND_SECTION; setText(tut, CUE_LINE) }
  else if (tut.lesson === LESSON_RESP) { w.emphasis = 1 << KIND_CONDUCTOR; setText(tut, RESP_LINE) }
  else if (t < tut.captionUntil) setText(tut, tut.caption)
  else if (t < tut.feedbackUntil) setText(tut, tut.feedback)
  else setText(tut, tut.finished ? null : TUTORIAL_LINES[tut.step])
}

// The band was full and a layer made room, for the first time.
export function explainRoom(tut, t) {
  if (!(tut.known & KNOWN_ROOM)) firstTime(tut, t, KNOWN_ROOM, ROOM_CAPTION)
}

// One gate answers how the player built, for the first time.
export function explainFit(tut, t) {
  if (!(tut.known & KNOWN_FIT)) firstTime(tut, t, KNOWN_FIT, FIT_CAPTION)
}

function firstTime(tut, t, bit, text) {
  tut.known |= bit
  tut.caption = text
  tut.captionUntil = t + CAPTION_SECONDS
}

// A one-off line from outside the tutorial (a discovery), shown like a caption.
export function announce(tut, t, text, seconds = CAPTION_SECONDS + 1) {
  tut.caption = text
  tut.captionUntil = t + seconds
}

function giveFeedback(tut, t, text, seconds) {
  tut.feedback = text
  tut.feedbackUntil = text === null ? -Infinity : t + seconds
}

// The two conducting lessons. Pure: reads the world's committed cue and
// response state (frames), never changes it.
function updateLessons(tut, t, w) {
  const now = t * w.sr
  if (tut.lesson === LESSON_CUE) {
    // Resolved when the cue was taken or the section came in by itself (or a
    // new phrase replaced it before we saw either).
    const same = w.secStart === tut.lessonMark && w.secIdx >= 0
    if (!same || w.secDone >= 2) {
      tut.lesson = LESSON_NONE
      if (same && w.secCued) {
        tut.cueTaught = true
        giveFeedback(tut, t, CUE_PRAISE, FEEDBACK_SECONDS)
      } else {
        tut.cueTries++
        if (tut.cueTries >= CUE_TRIES) tut.cueTaught = true
        giveFeedback(tut, t, tut.cueTaught ? null : CUE_MISSED, FEEDBACK_SECONDS)
      }
    }
  } else if (tut.lesson === LESSON_RESP) {
    if (w.respStart !== tut.lessonMark) {
      tut.lesson = LESSON_NONE
      if (w.respCount >= RESP_NOTES) {
        tut.respTaught = true
        giveFeedback(tut, t, ECHO_LINE, FEEDBACK_SECONDS + 1)
      } else {
        tut.respTries++
        if (tut.respTries >= RESP_TRIES) tut.respTaught = true
        giveFeedback(tut, t, null, 0)
      }
    }
  }
  if (tut.lesson === LESSON_NONE) {
    // The music will not wait: a lesson starts on its moment and its line wins
    // over a caption or a feedback line (which shows again only if time is left).
    if (!tut.respTaught && w.respStart >= 0 && now >= w.respStart - 8 * w.respGrid && now < w.respStart) {
      tut.lesson = LESSON_RESP
      tut.lessonMark = w.respStart
      giveFeedback(tut, t, null, 0)
    } else if (!tut.cueTaught && w.secIdx >= 0 && w.secDone < 2 && w.secStart !== tut.lessonMark) {
      tut.lesson = LESSON_CUE
      tut.lessonMark = w.secStart
      giveFeedback(tut, t, null, 0)
    }
  }
  if (tut.cueTaught && tut.respTaught && tut.lesson === LESSON_NONE) tut.lessonsDone = true
}
