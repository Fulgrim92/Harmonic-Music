// Original theme families, composed for QUALIA (build-time composition, design
// doc §4.1). Written in scale degrees so the local director can sequence,
// invert, reharmonize and quote motifs across keys.
//
// Lead note: [startTick, durationTicks, degree, velocity, alter?]
//   degree 0 = tonic at tonicMidi, 7 = octave above, negative = below.
// Chord: { bar, beat?, deg, alt?, q, inv? }  (q: theory.js QUALITIES key)
// Phrases are four bars of 4/4 at 480 PPQ. Slots:
//   Aq antecedent (question), Aa consequent (answer), B contrast,
//   R reprise with cadence, C connective (breathing, loopable).

export const FAMILIES = {
  lumen: {
    id: 'lumen',
    name: 'Lumen',
    realm: 'genesis',
    mood: 'serene, open, first light',
    bpm: 76,
    tonicMidi: 63, // E-flat 4
    mode: 'major',
    patches: { lead: 'glass_piano', counter: 'harp', pad: 'warm_pad', arp: 'harp', bass: 'felt_bass' },
    // Rising major sixth, then a stepwise fall: longing that settles.
    motifs: { a: [0, 5, 4, 3, 2], b: [7, 8, 9, 8] },
    base: { bass: 1, pad: 1, arp: 0, counter: 0 },
    phrases: {
      Aq: {
        role: 'question', motif: 'a',
        chords: [{ bar: 0, deg: 0, q: '6' }, { bar: 1, deg: 3, q: 'maj9' }, { bar: 2, deg: 1, q: 'm6' }, { bar: 3, deg: 4, q: 'dom9' }],
        lead: [[0, 720, 0, 70], [720, 1200, 5, 78], [1920, 480, 4, 72], [2400, 480, 3, 66], [2880, 960, 2, 68],
          [3840, 720, 1, 68], [4560, 1200, 6, 76], [5760, 480, 5, 70], [6240, 480, 4, 64], [6720, 960, 3, 62]],
      },
      Aa: {
        role: 'answer', motif: 'a',
        chords: [{ bar: 0, deg: 5, q: 'min7' }, { bar: 1, deg: 3, q: 'maj9' }, { bar: 2, deg: 3, q: 'maj7' }, { bar: 2, beat: 2, deg: 4, q: 'maj' }, { bar: 3, deg: 0, q: 'add9' }],
        lead: [[0, 720, 0, 70], [720, 1200, 5, 76], [1920, 480, 4, 70], [2400, 480, 3, 64], [2880, 960, 2, 66],
          [3840, 720, 2, 66], [4560, 240, 3, 60], [4800, 960, 1, 64], [5760, 1920, 0, 62]],
      },
      B: {
        role: 'contrast', motif: 'b',
        chords: [{ bar: 0, deg: 5, q: 'min9' }, { bar: 1, deg: 2, q: 'min7' }, { bar: 2, deg: 3, q: 'maj7' }, { bar: 3, deg: 4, q: 'sus4' }, { bar: 3, beat: 2, deg: 4, q: 'dom7' }],
        lead: [[0, 240, 7, 72], [240, 240, 8, 68], [480, 960, 9, 80], [1440, 480, 8, 70],
          [1920, 240, 6, 70], [2160, 240, 7, 66], [2400, 960, 8, 78], [3360, 480, 7, 68],
          [3840, 240, 5, 70], [4080, 240, 6, 66], [4320, 960, 7, 76], [5280, 480, 9, 72],
          [5760, 960, 8, 74], [6720, 480, 6, 66], [7200, 480, 4, 62]],
      },
      R: {
        role: 'reprise', motif: 'a',
        // Borrowed minor iv (A-flat minor 6) before the final tonic: a plagal sigh.
        chords: [{ bar: 0, deg: 0, q: '6' }, { bar: 1, deg: 3, q: 'maj9' }, { bar: 2, deg: 3, q: 'm6' }, { bar: 3, deg: 0, q: 'add9' }],
        lead: [[0, 720, 0, 68], [720, 1200, 5, 74], [1920, 480, 4, 70], [2400, 480, 3, 64], [2880, 960, 2, 64],
          [3840, 960, 3, 64], [4800, 960, 1, 60], [5760, 1920, 2, 58]],
      },
      C: {
        role: 'connective', motif: 'a',
        chords: [{ bar: 0, deg: 0, q: 'add9' }, { bar: 1, deg: 3, q: 'maj7' }, { bar: 2, deg: 0, q: 'add9' }, { bar: 3, deg: 3, q: 'maj7' }],
        lead: [[0, 720, 0, 58], [720, 1680, 5, 64], [3840, 720, 4, 56], [4560, 1680, 9, 62]],
      },
    },
  },

  river: {
    id: 'river',
    name: 'River',
    realm: 'forest',
    mood: 'flowing, curious, modal',
    bpm: 84,
    tonicMidi: 62, // D4
    mode: 'dorian',
    patches: { lead: 'glass_piano', counter: 'harp', pad: 'warm_pad', arp: 'harp', bass: 'felt_bass' },
    // The design doc §6.1 passage is the antecedent; the rest continues it home to D.
    motifs: { a: [4, 6, 8, 7, 5, 4], b: [2, 4, 3, 6] },
    base: { bass: 1, pad: 1, arp: 1, counter: 0 },
    phrases: {
      Aq: {
        role: 'question', motif: 'a',
        chords: [{ bar: 0, deg: 0, q: 'min9' }, { bar: 1, deg: 3, q: '6' }, { bar: 2, deg: 0, q: 'min9' }, { bar: 3, deg: 6, q: 'add9' }],
        lead: [[0, 720, 4, 75], [960, 480, 6, 69], [1440, 420, 8, 77], [1920, 720, 7, 72], [2880, 480, 5, 66], [3360, 420, 4, 63],
          [3840, 720, 4, 70], [4800, 480, 6, 67], [5280, 420, 8, 74], [5760, 960, 7, 64], [6960, 720, 3, 56]],
      },
      Aa: {
        role: 'answer', motif: 'a',
        chords: [{ bar: 0, deg: 0, q: 'min9' }, { bar: 1, deg: 3, q: '69' }, { bar: 2, deg: 2, q: 'maj7' }, { bar: 2, beat: 2, deg: 4, q: 'min7' }, { bar: 3, deg: 0, q: 'madd9' }],
        lead: [[0, 720, 4, 72], [960, 480, 6, 68], [1440, 420, 9, 78], [1920, 720, 8, 74], [2880, 480, 7, 68], [3360, 420, 5, 62],
          [3840, 720, 6, 68], [4560, 240, 5, 60], [4800, 960, 4, 66], [5760, 1440, 7, 66]],
      },
      B: {
        role: 'contrast', motif: 'b',
        chords: [{ bar: 0, deg: 2, q: 'maj7' }, { bar: 1, deg: 6, q: 'add9' }, { bar: 2, deg: 3, q: '69' }, { bar: 2, beat: 2, deg: 4, q: 'min7' },
          { bar: 3, deg: 1, q: 'min7' }, { bar: 3, beat: 2, deg: 4, q: 'sus4' }],
        lead: [[0, 240, 2, 66], [240, 480, 4, 72], [720, 240, 3, 62], [960, 960, 6, 74],
          [1920, 240, 3, 66], [2160, 480, 5, 70], [2640, 240, 4, 62], [2880, 960, 7, 74],
          [3840, 240, 4, 66], [4080, 480, 6, 72], [4560, 240, 5, 62], [4800, 960, 8, 78],
          [5760, 960, 8, 70], [6720, 480, 7, 64], [7200, 480, 4, 60]],
      },
      R: {
        role: 'reprise', motif: 'a',
        // Reharmonized opening (F major 7 under the motif) and a borrowed B-flat major 7 (Aeolian bVI) cadence.
        chords: [{ bar: 0, deg: 2, q: 'maj7' }, { bar: 1, deg: 3, q: '6' }, { bar: 2, deg: 5, alt: -1, q: 'maj7' }, { bar: 3, deg: 0, q: 'madd9' }],
        lead: [[0, 720, 4, 70], [960, 480, 6, 66], [1440, 420, 8, 74], [1920, 720, 7, 70], [2880, 480, 5, 64], [3360, 420, 4, 60],
          [3840, 960, 4, 64], [4800, 960, 2, 60], [5760, 1920, 0, 58]],
      },
      C: {
        role: 'connective', motif: 'a',
        chords: [{ bar: 0, deg: 0, q: 'min9' }, { bar: 1, deg: 3, q: '6' }, { bar: 2, deg: 0, q: 'min9' }, { bar: 3, deg: 3, q: '6' }],
        lead: [[0, 720, 4, 56], [960, 960, 6, 60], [3840, 720, 8, 54], [4560, 1440, 7, 58]],
      },
    },
  },

  vault: {
    id: 'vault',
    name: 'Vault',
    realm: 'cathedral',
    mood: 'vast, luminous, ceremonial',
    bpm: 96,
    tonicMidi: 59, // B3
    mode: 'minor',
    patches: { lead: 'glass_piano', counter: 'glass_piano', pad: 'warm_pad', arp: 'harp', bass: 'felt_bass' },
    // A falling line answered by a rising arpeggio: architecture folding open.
    motifs: { a: [11, 10, 9, 8, 7, 9, 11], b: [4, 6, 8, 7] },
    base: { bass: 2, pad: 1, arp: 1, counter: 0 },
    phrases: {
      Aq: {
        role: 'question', motif: 'a',
        chords: [{ bar: 0, deg: 0, q: 'min9' }, { bar: 1, deg: 5, q: 'maj7' }, { bar: 2, deg: 3, q: 'min9' }, { bar: 3, deg: 4, q: '7sus4' }, { bar: 3, beat: 2, deg: 4, q: 'dom7' }],
        lead: [[0, 960, 11, 78], [960, 240, 10, 68], [1200, 240, 9, 66], [1440, 480, 8, 70],
          [1920, 720, 7, 72], [2640, 240, 9, 66], [2880, 960, 11, 76],
          [3840, 960, 12, 80], [4800, 240, 11, 68], [5040, 240, 10, 66], [5280, 480, 9, 70],
          [5760, 720, 8, 72], [6480, 240, 7, 64], [6720, 1200, 6, 74, 1]],
      },
      Aa: {
        role: 'answer', motif: 'a',
        chords: [{ bar: 0, deg: 0, q: 'min9' }, { bar: 1, deg: 5, q: 'maj9' }, { bar: 2, deg: 2, q: 'maj' }, { bar: 2, beat: 2, deg: 4, q: 'dom7' }, { bar: 3, deg: 0, q: 'madd9' }],
        lead: [[0, 960, 11, 76], [960, 240, 10, 66], [1200, 240, 9, 64], [1440, 480, 7, 68],
          [1920, 720, 9, 72], [2640, 240, 11, 68], [2880, 960, 14, 84],
          [3840, 480, 13, 78], [4320, 480, 11, 70], [4800, 480, 10, 70], [5280, 480, 8, 66],
          [5760, 1920, 7, 66]],
      },
      B: {
        role: 'contrast', motif: 'b',
        chords: [{ bar: 0, deg: 2, q: 'maj' }, { bar: 1, deg: 6, q: 'add9' }, { bar: 2, deg: 5, q: 'maj9' }, { bar: 3, deg: 3, q: 'min9' }, { bar: 3, beat: 2, deg: 4, q: 'dom7' }],
        lead: [[0, 1440, 4, 70], [1440, 480, 6, 66], [1920, 960, 8, 72], [2880, 960, 7, 68],
          [3840, 1440, 6, 74], [5280, 480, 4, 64], [5760, 960, 5, 68], [6720, 960, 6, 72, 1]],
      },
      R: {
        role: 'reprise', motif: 'a',
        // Ends on B major with D-sharp on top: the Picardy third as a quiet revelation.
        chords: [{ bar: 0, deg: 0, q: 'min9' }, { bar: 1, deg: 5, q: 'maj7' }, { bar: 2, deg: 3, q: 'min9' }, { bar: 3, deg: 0, q: 'add9' }],
        lead: [[0, 960, 11, 74], [960, 240, 10, 64], [1200, 240, 9, 62], [1440, 480, 8, 66],
          [1920, 720, 7, 70], [2640, 240, 9, 64], [2880, 960, 11, 74],
          [3840, 960, 12, 72], [4800, 480, 11, 66], [5280, 480, 10, 64],
          [5760, 1920, 9, 62, 1]],
      },
      C: {
        role: 'connective', motif: 'a',
        chords: [{ bar: 0, deg: 0, q: 'min9' }, { bar: 1, deg: 5, q: 'maj7' }, { bar: 2, deg: 0, q: 'min9' }, { bar: 3, deg: 5, q: 'maj7' }],
        lead: [[0, 960, 11, 58], [960, 240, 10, 52], [1200, 720, 9, 56], [3840, 960, 9, 54], [4800, 240, 8, 50], [5040, 720, 7, 54]],
      },
    },
  },

  // The Impossible Garden: a melody that is its own reflection. The question
  // reads the same from either end; the answer is the question upside down,
  // note for note; the contrast climbs a staircase that ends where it began.
  knot: {
    id: 'knot',
    name: 'Knot',
    realm: 'garden',
    mood: 'curious, weightless, turning back on itself',
    bpm: 88,
    tonicMidi: 65, // F4
    mode: 'lydian',
    patches: { lead: 'glass_piano', counter: 'harp', pad: 'warm_pad', arp: 'harp', bass: 'felt_bass' },
    motifs: { a: [4, 5, 6, 9, 8, 10], b: [1, 2, 3, 5] },
    base: { bass: 1, pad: 1, arp: 1, counter: 0 },
    phrases: {
      Aq: {
        role: 'question', motif: 'a',
        chords: [{ bar: 0, deg: 0, q: 'maj7' }, { bar: 1, deg: 4, q: 'maj7' }, { bar: 2, deg: 1, q: 'dom7' }, { bar: 3, deg: 0, q: 'maj7' }],
        lead: [[0, 480, 4, 70], [480, 480, 5, 66], [960, 720, 6, 72], [1680, 240, 9, 70], [1920, 960, 8, 74], [2880, 960, 10, 78],
          [3840, 960, 10, 76], [4800, 960, 8, 72], [5760, 240, 9, 68], [6000, 720, 6, 68], [6720, 480, 5, 64], [7200, 480, 4, 60]],
      },
      Aa: {
        role: 'answer', motif: 'a',
        chords: [{ bar: 0, deg: 0, q: '69' }, { bar: 1, deg: 1, q: 'dom9' }, { bar: 2, deg: 4, q: 'maj7' }, { bar: 3, deg: 0, q: 'add9' }],
        lead: [[0, 480, 7, 72], [480, 480, 6, 66], [960, 720, 5, 70], [1680, 240, 2, 64], [1920, 960, 3, 70], [2880, 960, 1, 68],
          [3840, 960, 1, 66], [4800, 960, 3, 68], [5760, 240, 2, 62], [6000, 720, 5, 68], [6720, 480, 6, 66], [7200, 480, 7, 64]],
      },
      B: {
        role: 'contrast', motif: 'b',
        chords: [{ bar: 0, deg: 1, q: 'maj' }, { bar: 1, deg: 2, q: 'min7' }, { bar: 2, deg: 4, q: 'maj7' }, { bar: 3, deg: 5, q: 'min9' }],
        lead: [[0, 480, 1, 68], [480, 240, 2, 62], [720, 240, 3, 64], [960, 960, 5, 74],
          [1920, 480, 2, 68], [2400, 240, 3, 62], [2640, 240, 4, 64], [2880, 960, 6, 76],
          [3840, 480, 4, 70], [4320, 240, 5, 64], [4560, 240, 6, 66], [4800, 960, 8, 80],
          [5760, 480, 5, 72], [6240, 240, 6, 66], [6480, 240, 7, 66], [6720, 960, 9, 76]],
      },
      R: {
        role: 'reprise', motif: 'a',
        // The question under a darker sixth, closing through the raised fourth: G major to F.
        chords: [{ bar: 0, deg: 5, q: 'min9' }, { bar: 1, deg: 4, q: 'maj7' }, { bar: 2, deg: 1, q: 'dom7' }, { bar: 3, deg: 0, q: 'add9' }],
        lead: [[0, 480, 4, 68], [480, 480, 5, 64], [960, 720, 6, 70], [1680, 240, 9, 66], [1920, 960, 8, 72], [2880, 960, 10, 76],
          [3840, 960, 10, 72], [4800, 960, 8, 66], [5760, 1920, 7, 62]],
      },
      C: {
        role: 'connective', motif: 'a',
        chords: [{ bar: 0, deg: 0, q: 'maj7' }, { bar: 1, deg: 4, q: 'maj7' }, { bar: 2, deg: 0, q: 'maj7' }, { bar: 3, deg: 4, q: 'maj7' }],
        lead: [[0, 480, 4, 56], [480, 480, 5, 52], [960, 1440, 6, 58], [3840, 480, 6, 56], [4320, 480, 5, 52], [4800, 1440, 4, 54]],
      },
    },
  },

  // The Singularity: one tone, and everything leans on it. The flat second
  // chord pulls down; the contrast is the moment the weight lets go.
  abyss: {
    id: 'abyss',
    name: 'Abyss',
    realm: 'singularity',
    mood: 'heavy, patient, pulled toward one point',
    bpm: 66,
    tonicMidi: 61, // C-sharp 4
    mode: 'minor',
    patches: { lead: 'glass_piano', counter: 'harp', pad: 'warm_pad', arp: 'harp', bass: 'felt_bass' },
    motifs: { a: [0, 2, 3, 5, 7], b: [4, 6, 8, 7, 9] },
    base: { bass: 2, pad: 1, arp: 0, counter: 0 },
    phrases: {
      Aq: {
        role: 'question', motif: 'a',
        chords: [{ bar: 0, deg: 0, q: 'madd9' }, { bar: 1, deg: 1, alt: -1, q: 'maj7' }, { bar: 2, deg: 3, q: 'min9' }, { bar: 3, deg: 4, q: '7sus4' }, { bar: 3, beat: 2, deg: 4, q: 'dom7' }],
        lead: [[0, 1440, 0, 72], [1440, 480, 2, 66], [1920, 1440, 3, 74], [3360, 480, 5, 68],
          [3840, 960, 7, 80], [4800, 960, 4, 70], [5760, 960, 3, 68], [6720, 960, 1, 64]],
      },
      Aa: {
        role: 'answer', motif: 'a',
        chords: [{ bar: 0, deg: 0, q: 'madd9' }, { bar: 1, deg: 5, q: 'maj7' }, { bar: 2, deg: 1, alt: -1, q: 'maj7' }, { bar: 2, beat: 2, deg: 4, q: 'dom7' }, { bar: 3, deg: 0, q: 'madd9' }],
        lead: [[0, 1440, 0, 70], [1440, 480, 2, 64], [1920, 1440, 4, 74], [3360, 480, 5, 68],
          [3840, 960, 5, 72], [4800, 480, 3, 66], [5280, 480, 1, 60], [5760, 960, 2, 64], [6720, 960, 0, 60]],
      },
      B: {
        role: 'contrast', motif: 'b',
        chords: [{ bar: 0, deg: 2, q: 'maj7' }, { bar: 1, deg: 5, q: 'maj9' }, { bar: 2, deg: 6, q: 'add9' }, { bar: 3, deg: 4, q: '7sus4' }, { bar: 3, beat: 2, deg: 4, q: 'dom7' }],
        lead: [[0, 480, 4, 68], [480, 480, 6, 70], [960, 960, 8, 76], [1920, 480, 7, 70], [2400, 480, 8, 68], [2880, 960, 9, 78],
          [3840, 480, 8, 72], [4320, 480, 9, 72], [4800, 960, 10, 82], [5760, 960, 11, 80], [6720, 960, 8, 70]],
      },
      R: {
        role: 'reprise', motif: 'a',
        // The pull resolves into C-sharp major: the space opens.
        chords: [{ bar: 0, deg: 0, q: 'madd9' }, { bar: 1, deg: 5, q: 'maj7' }, { bar: 2, deg: 1, alt: -1, q: 'maj7' }, { bar: 3, deg: 0, q: 'add9' }],
        lead: [[0, 1440, 0, 72], [1440, 480, 2, 66], [1920, 1440, 4, 76], [3360, 480, 6, 70],
          [3840, 960, 5, 74], [4800, 960, 3, 68], [5760, 1920, 2, 66, 1]],
      },
      C: {
        role: 'connective', motif: 'a',
        chords: [{ bar: 0, deg: 0, q: 'madd9' }, { bar: 1, deg: 5, q: 'maj7' }, { bar: 2, deg: 0, q: 'madd9' }, { bar: 3, deg: 5, q: 'maj7' }],
        lead: [[0, 1440, 0, 56], [1440, 960, 2, 52], [3840, 1440, 4, 54], [5280, 960, 2, 50]],
      },
    },
  },

  // The Infinite Mind: a theme that steps in threes over a bar of four, made to
  // be answered by itself. The contrast lays three even notes over each bar.
  weave: {
    id: 'weave',
    name: 'Weave',
    realm: 'mind',
    mood: 'bright, many-voiced, always in motion',
    bpm: 104,
    tonicMidi: 67, // G4
    mode: 'major',
    patches: { lead: 'glass_piano', counter: 'harp', pad: 'warm_pad', arp: 'harp', bass: 'felt_bass' },
    motifs: { a: [0, 4, 5, 7, 5, 4], b: [9, 8, 6, 7, 9, 11] },
    base: { bass: 1, pad: 1, arp: 1, counter: 1 },
    phrases: {
      Aq: {
        role: 'question', motif: 'a',
        chords: [{ bar: 0, deg: 0, q: 'maj9' }, { bar: 1, deg: 5, q: 'min9' }, { bar: 2, deg: 1, q: 'min9' }, { bar: 3, deg: 4, q: '7sus4' }],
        lead: [[0, 720, 0, 72], [720, 720, 4, 76], [1440, 480, 5, 70], [1920, 720, 7, 78], [2640, 720, 5, 72], [3360, 480, 4, 66],
          [3840, 720, 3, 70], [4560, 720, 8, 80], [5280, 480, 6, 70], [5760, 720, 4, 72], [6480, 720, 3, 66], [7200, 480, 1, 62]],
      },
      Aa: {
        role: 'answer', motif: 'a',
        chords: [{ bar: 0, deg: 0, q: 'maj9' }, { bar: 1, deg: 5, q: 'min9' }, { bar: 2, deg: 1, q: 'min9' }, { bar: 2, beat: 2, deg: 4, q: 'dom7' }, { bar: 3, deg: 0, q: '69' }],
        lead: [[0, 720, 0, 72], [720, 720, 4, 76], [1440, 480, 5, 70], [1920, 720, 7, 78], [2640, 720, 9, 80], [3360, 480, 8, 70],
          [3840, 720, 5, 72], [4560, 720, 4, 68], [5280, 480, 1, 62], [5760, 1440, 0, 64]],
      },
      B: {
        role: 'contrast', motif: 'b',
        chords: [{ bar: 0, deg: 2, q: 'min7' }, { bar: 1, deg: 5, q: 'min7' }, { bar: 2, deg: 3, q: 'maj9' }, { bar: 3, deg: 4, q: '7sus4' }, { bar: 3, beat: 2, deg: 4, q: 'dom7' }],
        lead: [[0, 640, 9, 74], [640, 640, 8, 70], [1280, 640, 6, 68], [1920, 640, 7, 72], [2560, 640, 9, 76], [3200, 640, 11, 80],
          [3840, 640, 10, 78], [4480, 640, 9, 72], [5120, 640, 7, 68], [5760, 640, 8, 72], [6400, 640, 6, 66], [7040, 640, 4, 62]],
      },
      R: {
        role: 'reprise', motif: 'a',
        chords: [{ bar: 0, deg: 0, q: 'maj9' }, { bar: 1, deg: 3, q: 'maj9' }, { bar: 2, deg: 3, q: 'm6' }, { bar: 3, deg: 0, q: 'add9' }],
        lead: [[0, 720, 0, 72], [720, 720, 4, 76], [1440, 480, 5, 70], [1920, 720, 7, 76], [2640, 720, 5, 70], [3360, 480, 4, 64],
          [3840, 960, 3, 68], [4800, 960, 1, 62], [5760, 1920, 2, 62]],
      },
      C: {
        role: 'connective', motif: 'a',
        chords: [{ bar: 0, deg: 0, q: 'add9' }, { bar: 1, deg: 3, q: 'maj7' }, { bar: 2, deg: 0, q: 'add9' }, { bar: 3, deg: 3, q: 'maj7' }],
        lead: [[0, 720, 0, 56], [720, 720, 4, 60], [1440, 960, 5, 54], [3840, 720, 7, 58], [4560, 1440, 4, 54]],
      },
    },
  },

  // Transcendence: the first theme comes home, broader and a half step higher.
  // Its contrast remembers the way: the river's motif, then the vault's.
  home: {
    id: 'home',
    name: 'Home',
    realm: 'transcendence',
    mood: 'golden, wide, arrived',
    bpm: 70,
    tonicMidi: 64, // E4
    mode: 'major',
    patches: { lead: 'glass_piano', counter: 'harp', pad: 'warm_pad', arp: 'harp', bass: 'felt_bass' },
    motifs: { a: [0, 5, 4, 3, 2], b: [4, 6, 8, 7, 5, 4] },
    base: { bass: 1, pad: 2, arp: 0, counter: 1 },
    phrases: {
      Aq: {
        role: 'question', motif: 'a',
        chords: [{ bar: 0, deg: 3, q: 'maj9' }, { bar: 1, deg: 0, q: '69' }, { bar: 2, deg: 2, q: 'min7' }, { bar: 3, deg: 4, q: '7sus4' }],
        lead: [[0, 960, 0, 74], [960, 960, 5, 82], [1920, 960, 4, 76], [2880, 480, 3, 70], [3360, 480, 2, 68],
          [3840, 960, 1, 70], [4800, 960, 6, 80], [5760, 960, 5, 74], [6720, 480, 4, 68], [7200, 480, 3, 64]],
      },
      Aa: {
        role: 'answer', motif: 'a',
        chords: [{ bar: 0, deg: 5, q: 'min9' }, { bar: 1, deg: 3, q: 'maj9' }, { bar: 2, deg: 1, q: 'min7' }, { bar: 2, beat: 2, deg: 4, q: 'dom7' }, { bar: 3, deg: 0, q: 'add9' }],
        lead: [[0, 960, 0, 72], [960, 960, 5, 80], [1920, 960, 4, 74], [2880, 480, 3, 68], [3360, 480, 2, 66],
          [3840, 960, 3, 70], [4800, 960, 1, 64], [5760, 1920, 0, 64]],
      },
      B: {
        role: 'contrast', motif: 'b',
        chords: [{ bar: 0, deg: 2, q: 'min7' }, { bar: 1, deg: 5, q: 'min9' }, { bar: 2, deg: 3, q: 'maj9' }, { bar: 3, deg: 4, q: '7sus4' }, { bar: 3, beat: 2, deg: 4, q: 'dom7' }],
        lead: [[0, 480, 4, 70], [480, 480, 6, 70], [960, 960, 8, 78], [1920, 960, 7, 74], [2880, 480, 5, 68], [3360, 480, 4, 64],
          [3840, 480, 11, 80], [4320, 240, 10, 70], [4560, 240, 9, 68], [4800, 480, 8, 70], [5280, 480, 7, 68], [5760, 960, 8, 74], [6720, 960, 6, 66]],
      },
      R: {
        role: 'reprise', motif: 'a',
        // The plagal sigh of the very first reprise, now the last word.
        chords: [{ bar: 0, deg: 0, q: '6' }, { bar: 1, deg: 3, q: 'maj9' }, { bar: 2, deg: 3, q: 'm6' }, { bar: 3, deg: 0, q: 'add9' }],
        lead: [[0, 960, 0, 72], [960, 960, 5, 80], [1920, 960, 4, 74], [2880, 480, 3, 68], [3360, 480, 2, 66],
          [3840, 960, 3, 68], [4800, 960, 1, 62], [5760, 1920, 0, 62]],
      },
      C: {
        role: 'connective', motif: 'a',
        chords: [{ bar: 0, deg: 0, q: 'add9' }, { bar: 1, deg: 3, q: 'maj7' }, { bar: 2, deg: 0, q: 'add9' }, { bar: 3, deg: 3, q: 'maj7' }],
        lead: [[0, 960, 0, 58], [960, 1680, 5, 64], [3840, 960, 4, 56], [4800, 1440, 9, 62]],
      },
    },
  },
}

// The journey's order. Pieces and links made while only the first three worlds
// existed go on circling through those (the director's worlds option).
export const FAMILY_ORDER = ['lumen', 'river', 'vault', 'knot', 'abyss', 'weave', 'home']
export const FIRST_WORLDS = 3
export const SLOTS = ['Aq', 'Aa', 'B', 'R', 'C']
export function nextFamily(id, worlds = FAMILY_ORDER.length) {
  const i = FAMILY_ORDER.indexOf(id)
  return FAMILY_ORDER[(i + 1) % Math.max(worlds, i + 1)]
}
