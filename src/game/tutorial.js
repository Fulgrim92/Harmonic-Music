import { ACTION_CHOSEN, ACTION_STRIDE, KIND_GATE, KIND_STYLE, KIND_DIM, KIND_SECTION, KIND_CONDUCTOR, KIND_LIGHT, KIND_MOTE, GUIDE_TRAIL } from './world.js'

// The first two minutes are the tutorial, and it has no words (design card
// docs/design-cards/first-two-minutes.md). A guide, a pale hand of light, shows
// the gesture that is possible now and not yet learned; the world shows what
// comes of it. Pure: reads the world, never steers the music; what it shows is
// drawn from w.guide, and w.first keeps everything else back until the first
// peak and its rest are over. Lines of text begin after that peak.

// Learned in the first turn (tut.learned). The light and the dial are bits of `known`: they outlive it.
export const LEARN_MOVE = 1
export const LEARN_MELODY = 2
export const LEARN_SHAPE = 4
const LEARN_ALL = 7
export const GUIDE_NONE = 0
export const GUIDE_MOVE = 1
export const GUIDE_MELODY = 2
export const GUIDE_SHAPE = 3
export const GUIDE_LIGHT = 4
export const GUIDE_DIAL = 5
const GUIDE_BARS = [1, 2, 2, 0.5, 1, 0.5] // length of one showing
const GUIDE_TRIES = [0, Infinity, 5, 12, 6, 8] // showings before it gives up
const MOVE_PATH = 0.9 // player-plane units of deliberate steering
const MELODY_NOTES = 6
const MOVE_OFTEN = 5 // after this many showings to someone who only listens, one in four
const GUIDE_STEP = 0.045 // seconds
// Kind bits to ring per guide: what the gesture is about.
const GUIDE_EMPHASIS = [0, 1 << KIND_CONDUCTOR, 1 << KIND_MOTE, 0b111, 0, 0]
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
export const ROOM_CAPTION = 'The band has room for four. A new layer takes the place of the oldest.'
const KNOWN_SWEEP = 1
const KNOWN_SWAY = 2
const KNOWN_STILL = 4
const KNOWN_DIM = 8
export const KNOWN_LIGHT = 16
export const KNOWN_ROOM = 32
const KNOWN_FIT = 64
export const KNOWN_DIAL = 128
export const KNOWN_ALL = 255
export const FIT_CAPTION = 'The larger gate answers how you just played. The others lead elsewhere.'
const CAPTION_SECONDS = 4.5

// Conducting lessons (docs/design-cards/conducting-lessons.md): the first time a
// section waits and the first quiet bar, after the first turn.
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
    // quiet: no text yet. finished: the first turn is over.
    active, quiet: active, finished: !active, learned: active ? 0 : LEARN_ALL,
    path: 0, lastX: 0, lastY: 0, harmonies: 0,
    // The guide: what it shows, which showing, how often each was shown, where it set out, its trail's clock.
    guide: GUIDE_NONE, loop: -1, shown: new Uint16Array(GUIDE_BARS.length), fromX: 0, fromY: 0, trailT: 0,
    seenChoices: 0, gateExplained: false, forkExplained: false, caption: null, captionUntil: -Infinity,
    text: null, textId: 0, lastT: -1,
    // Lessons: which one is running, what it watches, and how it went.
    lessons, lessonsDone: !lessons, lesson: LESSON_NONE, lessonMark: 0,
    cueTaught: false, cueTries: 0, respTaught: false, respTries: 0,
    feedback: null, feedbackUntil: -Infinity,
  }
}

function setText(tut, text) {
  if (text !== tut.text) {
    tut.text = text
    tut.textId++
  }
}

// What the player has done, from this frame of the world.
function learn(tut, w) {
  if (w.lastFrame - w.touchedAt < 0.3 * w.sr) tut.path += Math.abs(w.cx - tut.lastX) + Math.abs(w.cy - tut.lastY)
  if (tut.path >= MOVE_PATH) tut.learned |= LEARN_MOVE
  if (w.stats.harmonies - tut.harmonies >= MELODY_NOTES) tut.learned |= LEARN_MELODY
  for (let i = 0; i < w.actionCount; i++) {
    const o = i * ACTION_STRIDE
    if (w.actions[o] !== ACTION_CHOSEN) continue
    if (w.actions[o + 1] < 3) tut.learned |= LEARN_SHAPE
    else if (w.actions[o + 1] === KIND_LIGHT) tut.known |= KNOWN_LIGHT
  }
  if (w.dial && w.dialGrade[0] + w.dialGrade[1] > 0) tut.known |= KNOWN_DIAL
}

// The gesture to show now, or none: possible, not learned, not given up on, and not what the player is doing already.
function chooseGuide(tut, w) {
  if (w.dial) return !(tut.known & KNOWN_DIAL) && w.lastFrame >= w.dialAt[0] - w.gateBar && w.lastFrame < w.dialAt[1] ? GUIDE_DIAL : GUIDE_NONE
  if (!w.gResolved && !w.gates && (w.light || w.shapes)) {
    if (w.gTarget >= 0 || (w.light ? tut.known & KNOWN_LIGHT : tut.learned & LEARN_SHAPE)) return GUIDE_NONE
    return w.light ? GUIDE_LIGHT : GUIDE_SHAPE
  }
  if (tut.finished) return GUIDE_NONE
  if (!(tut.learned & LEARN_MOVE)) return GUIDE_MOVE
  return !(tut.learned & LEARN_MELODY) && w.pathOn && w.riding < 0.5 ? GUIDE_MELODY : GUIDE_NONE
}

// The being the guide goes to: the light, or the shapes one after another, so that none looks like the right one.
function guideTarget(w, loop) {
  let count = 0
  for (let i = 0; i < w.kind.length; i++) if (w.inGroup[i] && w.state[i] === 1 && (w.kind[i] < 3 || w.kind[i] === KIND_LIGHT)) count++
  if (count === 0) return -1
  let k = loop % count
  for (let i = 0; i < w.kind.length; i++) if (w.inGroup[i] && w.state[i] === 1 && (w.kind[i] < 3 || w.kind[i] === KIND_LIGHT) && k-- === 0) return i
  return -1
}

const smooth = (u) => { const x = Math.max(0, Math.min(1, u)); return x * x * (3 - 2 * x) }

function updateGuide(tut, w, dt) {
  const g = w.guide
  let want = w.lastPhraseStart < 0 ? GUIDE_NONE : chooseGuide(tut, w)
  if (tut.shown[want] > GUIDE_TRIES[want]) {
    // Shown often enough: these are not shown again, ever.
    if (want === GUIDE_LIGHT) tut.known |= KNOWN_LIGHT
    if (want === GUIDE_DIAL) tut.known |= KNOWN_DIAL
    want = GUIDE_NONE
  }
  const at = (w.lastFrame - w.lastPhraseStart) / w.gateBar / GUIDE_BARS[want]
  const loop = Math.floor(at)
  const u = at - loop
  if (want !== tut.guide || loop !== tut.loop) {
    // A gesture begun half-way would not read: it waits for its next start.
    if (want !== tut.guide && u > 0.3 && want !== GUIDE_MELODY) want = GUIDE_NONE
    if (want !== GUIDE_NONE) tut.shown[want]++
    tut.guide = want
    tut.loop = loop
    if (want !== GUIDE_NONE) {
      tut.fromX = w.cx
      tut.fromY = w.cy
      g.n = 0
      g.alpha = 0
    }
  }
  const mode = tut.guide
  w.emphasis = GUIDE_EMPHASIS[mode]
  if (mode === GUIDE_NONE || mode === GUIDE_DIAL) g.alpha = Math.max(0, g.alpha - 4 * dt)
  if (mode === GUIDE_DIAL) {
    let k = 0
    while (k < w.dial - 1 && w.dialGrade[k] >= 0) k++
    // From how the phone is held to how it should be, arriving on the beat.
    g.turn = (w.dialTo[k] - w.roll) * smooth((u - 0.15) / 0.75)
    g.phone = 0.5 * Math.min(1, u / 0.15) * Math.min(1, (1 - u) / 0.08)
    return
  }
  g.phone = 0
  if (mode === GUIDE_NONE) return
  const resting = mode === GUIDE_MOVE && (w.lastFrame - w.touchedAt < w.sr || (tut.shown[mode] > MOVE_OFTEN && tut.shown[mode] % 4 !== 0))
  const s = smooth((u - 0.12) / 0.63)
  if (mode === GUIDE_MOVE) {
    // One bar of swinging to both sides, one of rest.
    const v = smooth((2 * u - 0.12) / 0.8)
    g.x = Math.max(-0.8, Math.min(0.8, tut.fromX)) + 0.6 * Math.sin(2 * Math.PI * v)
    g.y = tut.fromY + 0.16 * Math.sin(4 * Math.PI * v)
  } else if (mode === GUIDE_MELODY) {
    g.x = tut.fromX + (w.pathX - tut.fromX) * smooth(u * 8)
    g.y = tut.fromY + (w.pathY - tut.fromY) * smooth(u * 8)
  } else {
    const i = guideTarget(w, tut.loop)
    if (i >= 0) {
      g.x = tut.fromX + (w.x[i] - tut.fromX) * s
      g.y = tut.fromY + (w.y[i] - tut.fromY) * s
    }
  }
  const v = mode === GUIDE_MOVE ? 2 * u : u
  g.press = Math.max(0, 1 - v / 0.12)
  g.alpha = resting ? 0 : 0.9 * Math.min(1, v / 0.08) * Math.max(0, Math.min(1, (1 - v) / 0.12))
  tut.trailT += dt
  if (g.n === 0 || tut.trailT >= GUIDE_STEP) {
    tut.trailT = 0
    for (let j = Math.min(g.n, GUIDE_TRAIL - 1); j > 0; j--) { g.tx[j] = g.tx[j - 1]; g.ty[j] = g.ty[j - 1] }
    g.tx[0] = g.x
    g.ty[0] = g.y
    if (g.n < GUIDE_TRAIL) g.n++
  }
}

// t: heard time in seconds. w: the world after updateWorld for this frame.
export function updateTutorial(tut, t, w) {
  if (tut.lastT < 0) { tut.lastX = w.cx; tut.lastY = w.cy; tut.lastT = t; tut.harmonies = w.stats.harmonies }
  const dt = Math.max(0, t - tut.lastT)
  tut.lastT = t

  learn(tut, w)
  tut.lastX = w.cx
  tut.lastY = w.cy
  updateGuide(tut, w, dt)
  if (!tut.finished) {
    // The first peak ends the silence, the rest after it the first turn. Under
    // the rules before the turn there is neither: the first shape ends both.
    if (w.peak || (w.phrases > 1 && !w.turn && tut.learned & LEARN_SHAPE)) tut.quiet = false
    if (!tut.quiet && tut.learned & LEARN_MOVE && (w.gates || !w.turn)) tut.finished = true
  }
  w.first = !tut.finished
  w.ripe = (tut.learned & LEARN_MOVE) > 0 && ((tut.learned & LEARN_SHAPE) > 0 || w.turnPhrase >= 5)
  if (!tut.quiet) updateCaptions(tut, t, w)

  if (!tut.lessonsDone && tut.finished) updateLessons(tut, t, w)
  w.teaching = tut.lesson !== LESSON_NONE
  if (tut.lesson === LESSON_CUE) { w.emphasis = 1 << KIND_SECTION; setText(tut, CUE_LINE) }
  else if (tut.lesson === LESSON_RESP) { w.emphasis = 1 << KIND_CONDUCTOR; setText(tut, RESP_LINE) }
  else if (tut.quiet) setText(tut, null)
  else if (t < tut.captionUntil) setText(tut, tut.caption)
  else if (t < tut.feedbackUntil) setText(tut, tut.feedback)
  else setText(tut, null)
}

// Lines that explain each being the first time it is chosen, the first gate, and the plays of the later turns.
function updateCaptions(tut, t, w) {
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

  if (tut.finished && t >= tut.captionUntil && tut.lesson === LESSON_NONE) {
    if (!(tut.known & KNOWN_SWEEP) && w.rings > 0 && w.ringFire < 0 && w.lastFrame < w.ringW0) firstTime(tut, t, KNOWN_SWEEP, SWEEP_CAPTION)
    else if (!(tut.known & KNOWN_STILL) && w.still) firstTime(tut, t, KNOWN_STILL, STILL_CAPTION)
    else if (!(tut.known & KNOWN_SWAY) && w.beatOn && w.swayLayers === 0 && !w.gates && !w.rings) firstTime(tut, t, KNOWN_SWAY, SWAY_CAPTION)
    else if (!(tut.known & KNOWN_DIM)) {
      for (let i = 0; i < w.kind.length; i++) if (w.kind[i] === KIND_DIM && w.state[i] === 1) { firstTime(tut, t, KNOWN_DIM, DIM_CAPTION); break }
    }
  }
}

// The band was full and a layer made room, for the first time.
export function explainRoom(tut, t) {
  if (!tut.quiet && !(tut.known & KNOWN_ROOM)) firstTime(tut, t, KNOWN_ROOM, ROOM_CAPTION)
}

// One gate answers how the player built, for the first time.
export function explainFit(tut, t) {
  if (!tut.quiet && !(tut.known & KNOWN_FIT)) firstTime(tut, t, KNOWN_FIT, FIT_CAPTION)
}

function firstTime(tut, t, bit, text) {
  tut.known |= bit
  tut.caption = text
  tut.captionUntil = t + CAPTION_SECONDS
}

// A one-off line from outside the tutorial (a discovery), shown like a caption.
export function announce(tut, t, text, seconds = CAPTION_SECONDS + 1) {
  if (tut.quiet) return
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
