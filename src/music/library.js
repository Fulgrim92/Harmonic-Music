import { compilePhrase } from './score.js'

// HARNESS PLACEHOLDER — not approved musical material. Milestone A replaces
// this file with the composed theme families.

const QUESTION = {
  // The design doc §6.1 example passage.
  version: 1, bars: 4, ppq: 480, meter: [4, 4], bpm: 84, tonicMidi: 62, mode: 'dorian',
  motifId: 'river-a', formRole: 'question',
  chords: [
    { bar: 0, symbol: 'Dm9', pitches: [53, 57, 60, 64] },
    { bar: 1, symbol: 'G6', pitches: [55, 59, 62, 64] },
    { bar: 2, symbol: 'Dm9', pitches: [53, 57, 60, 64] },
    { bar: 3, symbol: 'Cadd9', pitches: [55, 60, 62, 64] },
  ],
  tracks: [
    { role: 'bass', patch: 'felt_bass', notes: [[0, 1440, 38, 64], [1920, 1440, 43, 61], [3840, 1440, 38, 66], [5760, 1440, 36, 57]] },
    { role: 'lead', patch: 'glass_piano', notes: [[0, 720, 69, 75], [960, 480, 72, 69], [1440, 420, 76, 77], [1920, 720, 74, 72], [2880, 480, 71, 66], [3360, 420, 69, 63], [3840, 720, 69, 70], [4800, 480, 72, 67], [5280, 420, 76, 74], [5760, 960, 74, 64], [6960, 720, 67, 56]] },
  ],
}

const ANSWER = {
  // Placeholder answer: the motif rhythm sequenced over G6 – Am7 – C – Dm, closing on D.
  version: 1, bars: 4, ppq: 480, meter: [4, 4], bpm: 84, tonicMidi: 62, mode: 'dorian',
  motifId: 'river-a', formRole: 'answer',
  chords: [
    { bar: 0, symbol: 'G6', pitches: [55, 59, 62, 64] },
    { bar: 1, symbol: 'Am7', pitches: [55, 57, 60, 64] },
    { bar: 2, symbol: 'C6', pitches: [55, 60, 64, 69] },
    { bar: 3, symbol: 'Dm9', pitches: [53, 57, 60, 64] },
  ],
  tracks: [
    { role: 'bass', patch: 'felt_bass', notes: [[0, 1440, 43, 62], [1920, 1440, 45, 60], [3840, 1440, 48, 62], [5760, 1680, 38, 64]] },
    { role: 'lead', patch: 'glass_piano', notes: [[0, 720, 67, 70], [960, 480, 71, 66], [1440, 420, 74, 74], [1920, 720, 72, 72], [2880, 480, 69, 66], [3360, 420, 67, 62], [3840, 720, 72, 70], [4800, 480, 71, 66], [5280, 420, 67, 68], [5760, 1440, 62, 58]] },
  ],
}

export const LIBRARY = [compilePhrase(QUESTION), compilePhrase(ANSWER)]
