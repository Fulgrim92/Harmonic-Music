# Orchestra
Milestone: A (rework requested by the director)   Status: built; listening gate pending

## Player experience
The music sounds like an orchestra, not a synth demo: a quiet theme on celesta and muted strings opens into violins doubled by flute; horns answer; the cathedral swells with choir and brass over timpani. Every choice still changes the composition, and now also who plays it.

## Musical effect
- **Instruments, all synthesized** (no samples, design doc §1):
  - Strings: violins, violas, cellos, contrabasses, pizzicato.
  - Woodwinds: flute, oboe, clarinet.
  - Brass: horn, trumpet, trombone.
  - Choir: "aah" and "ooh".
  - Percussion: timpani, celesta, glockenspiel, suspended cymbal, bass drum.
  - Kept from before: glass piano, harp, pad, felt bass.
- **Synthesis method:** one additive engine with a source-filter model. Each instrument is a recipe made of a spectral slope at pianissimo and at fortissimo, body or vowel formants, vibrato, bow or breath noise, attack per articulation, and a brass pitch scoop. Dynamics cross-fade the spectrum, so loud brass gets brighter rather than just louder. Struck instruments use damped inharmonic modes. Pizzicato uses the plucked-string model.
- **Orchestrator:** maps the arranger's functional lines (lead, counter, pad, arp, bass) to sections, with three intensity tiers per realm palette. Pad notes are split across sections by register; lines are doubled at the octave only within range. Percussion appears only at structural moments (cadences, development climaxes, transitions).
- **Expression:** hairpin dynamics from the tension curve, ritardando into cadences, and reverb sized per realm. The cathedral gets the longest decay.

## World effect
The `space` value and the dynamics curves are score data, so Milestone B can map them to light and scale.

## MIDI
- **Standard MIDI File export:** a type 1 file with a tempo map and ritardandi, one channel per section with General MIDI programs, and dynamics on CC1 and CC11 (the controllers orchestral libraries use for dynamics).
- **Live Web MIDI output:** where the browser supports it, the game can drive any orchestral library in a DAW in real time.
- **Accuracy:** the score is identical either way; only the timbre changes.

## Pillar check
"Restraint": percussion and brass are rare, tier-gated events. Choices remain compositional (no choice merely swaps instruments).

## Budget
56 voices. Additive voices with at most 16 partials; vibrato and dynamics update per block; partials above about 9 kHz are skipped. The target is at least 15× real time offline on the development desktop, as a proxy until the phone is measured.

## Proof and test
- Per-instrument engine tests: in tune, bounded, clean onsets, voices freed.
- Orchestrator range tests, and MIDI file structure tests.
- Listening pack v2 with `.mid` files.
- 30-minute soak.

## Kill criterion
If a synthesized section cannot be made to sound acceptable by ear, drop it from the palettes rather than ship it. MIDI output remains the high-fidelity path, and a sample pack is the director's decision.
