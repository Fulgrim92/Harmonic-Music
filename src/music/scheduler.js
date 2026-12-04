import { framesPerTick } from './transport.js'
import { EVENT_STRIDE } from './score.js'
import { LIBRARY } from './library.js'
import { nextPhraseIndex } from './planner.js'

// Converts planned phrases into absolute sample-frame events, ahead of the
// audio clock. Output layout per event (stride 4):
// [startFrame, durationFrames, midiPitch, velocity].

export function createScheduler(planner, sampleRate, startFrame) {
  return {
    planner,
    sampleRate,
    phraseStart: startFrame, // frame at which the current phrase began
    phrase: null,            // compiled phrase currently being emitted
    phraseIndex: -1,
    cursor: 0,               // next event within the current phrase
    fpt: 0,                  // frames per tick for the current phrase
    phrasesStarted: 0,
  }
}

// Writes every not-yet-emitted event starting before untilFrame into out,
// up to maxEvents. Returns the number written. Never allocates.
export function scheduleUntil(s, untilFrame, out, maxEvents) {
  let n = 0
  for (;;) {
    if (s.phrase === null || s.cursor >= s.phrase.eventCount) {
      const nextStart = s.phrase === null ? s.phraseStart : s.phraseStart + s.phrase.lengthTicks * s.fpt
      if (nextStart >= untilFrame) return n
      s.phraseIndex = nextPhraseIndex(s.planner)
      s.phrase = LIBRARY[s.phraseIndex]
      s.phraseStart = nextStart
      s.fpt = framesPerTick(s.phrase.bpm, s.sampleRate)
      s.cursor = 0
      s.phrasesStarted++
    }
    const ev = s.phrase.events
    while (s.cursor < s.phrase.eventCount) {
      if (n >= maxEvents) return n
      const base = s.cursor * EVENT_STRIDE
      const start = s.phraseStart + ev[base] * s.fpt
      if (start >= untilFrame) return n
      const o = n * EVENT_STRIDE
      out[o] = start
      out[o + 1] = ev[base + 1] * s.fpt
      out[o + 2] = ev[base + 2]
      out[o + 3] = ev[base + 3]
      n++
      s.cursor++
    }
  }
}
