import { framesPerTick } from './transport.js'
import { EVENT_STRIDE } from '../shared/ids.js'
import { chordAt } from './score.js'

// Converts compiled phrases into absolute sample-frame events, ahead of the
// audio clock. `source()` returns the next compiled phrase; it is called only
// when the previous phrase is fully emitted, which is the commitment boundary
// for pending player intents. Output layout per event (stride 6):
// [startFrame, durationFrames, ...the compiled event's remaining fields].

export function createScheduler(source, sampleRate, startFrame) {
  return {
    source,
    sampleRate,
    phraseStart: startFrame,
    phrase: null,
    cursor: 0,
    fpt: 0,
    phrasesStarted: 0,
    // The two most recent phrases, for "what is sounding now" queries.
    history: [null, null],
  }
}

export function scheduleUntil(s, untilFrame, out, maxEvents) {
  let n = 0
  for (;;) {
    if (s.phrase === null || s.cursor >= s.phrase.eventCount) {
      const nextStart = s.phrase === null ? s.phraseStart : s.phraseStart + s.phrase.lengthTicks * s.fpt
      if (nextStart >= untilFrame) return n
      s.phrase = s.source()
      s.phraseStart = nextStart
      s.fpt = framesPerTick(s.phrase.bpm, s.sampleRate)
      s.cursor = 0
      s.phrasesStarted++
      s.history[0] = s.history[1]
      s.history[1] = { phrase: s.phrase, start: s.phraseStart, fpt: s.fpt }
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
      for (let k = 2; k < EVENT_STRIDE; k++) out[o + k] = ev[base + k]
      n++
      s.cursor++
    }
  }
}

// The phrase, tick and chord sounding at an absolute frame, or null.
export function soundingAt(s, frame) {
  for (let i = 1; i >= 0; i--) {
    const h = s.history[i]
    if (h && frame >= h.start) {
      const tick = (frame - h.start) / h.fpt
      if (tick < h.phrase.lengthTicks || i === 1) return { phrase: h.phrase, tick, start: h.start, fpt: h.fpt, chord: chordAt(h.phrase, tick) }
    }
  }
  return null
}

// Allocation-free variant of soundingAt for per-frame use: fills `out`
// ({ phrase, start, fpt, tick }) and returns true, or false if nothing sounds.
export function soundingInto(s, frame, out) {
  for (let i = 1; i >= 0; i--) {
    const h = s.history[i]
    if (h && frame >= h.start) {
      const tick = (frame - h.start) / h.fpt
      if (tick < h.phrase.lengthTicks || i === 1) {
        out.phrase = h.phrase
        out.start = h.start
        out.fpt = h.fpt
        out.tick = tick
        return true
      }
    }
  }
  return false
}
