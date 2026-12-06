# Pulse cards and the drum kit (Infinite Score, increment 1; music only)
Milestone: Infinite Score (director, 2026-12-06: "Yes" to raising the 250 KiB target and starting with Pulses and the drum kit, music only)   Status: in progress. Parent: [infinite-score.md](infinite-score.md)

## Player experience
Nothing new to play yet. The same themes can be heard in five rhythmic feels. The director can switch them in the Audition panel or with `?pulse=`, and hears them in a listening pack. Gates, which will let play choose the Pulse, are increment 3.

## Musical effect
A Pulse is applied to a phrase after it is planned. The melody's pitches, the harmony and the form never change.

| Pulse | Timing | Bass | Drums | Other |
|---|---|---|---|---|
| **straight** | as today | as today | none | bit-identical to today's game |
| **drift** | as today | one note per chord | none | no arpeggio; each melody note is held to the next (no gaps, no beat) |
| **swing** | off-beats late, 2:1 | walking quarters (the arranger's existing walk), pizzicato in the orchestra | ride (beats plus the swung skip note), hi-hat on 2 and 4, a feathered kick on 1, an occasional ghost snare | |
| **four** | as today | root on every off-beat eighth, octave up at the end of the bar | kick on every beat, open hat on every off-beat, snare on 2 and 4 when tension is at least 0.5, soft sixteenth hats when tension is at least 0.7 | |
| **half** | off-beats slightly late (58%) | one note per chord | kick on 1 and a second kick before 3 in alternate bars, snare on 3, closed hats on eighths, an open hat before the bar line now and then | |

- **Form:** connective and transition phrases play hats and ride only (no kick or snare), so the music still breathes. A "drop" phrase has no drums. Contrast and development phrases end with a short snare fill.
- **Dynamics:** drum velocities follow the phrase's tension curve, so drums build with the orchestra.
- **Tempo:** unchanged in this increment (76, 84 and 96 BPM). Whether "four" needs a faster tempo is a listening question; tempo ramps come with gates.
- **Swing as a time warp:** inside each beat, the first half is stretched to 2/3 (or 58%) and the second half squeezed. Applied to starts and ends of all pitched notes, so sixteenths swing consistently. Orchestral percussion (timpani rolls, cymbals) is not warped.
- **Determinism:** drum humanisation draws from its own seeded stream. With `straight`, no extra random numbers are drawn.

## The kit (synthesised; the sample rule is unchanged)
Six new patches built from synthesis kinds the engine already has, so the DSP core's code does not change:
- `kick` (two fast-decaying low partials and a click);
- `snare` (band-passed noise) with `drum_body` (a short pitched drum tone) under it;
- `hat`, `hat_open`, `ride` (band-passed noise with short, medium and long rings).

## World and visuals
None in this increment. The orchestra view already draws compiled notes, so nothing breaks; drum visuals come in increment 5.

## Pillar check
- **The score is the source:** drums and the swung timing are in the compiled score, so the melody path and the harmony voice follow the swung notes without extra code.
- **Nothing sounds wrong:** every pulse must pass the validator on every phrase.
- **Restraint:** drums rest in connective and transition phrases and in drops.

## Budget
- Bundle: over 250 KiB (approved by the director, 2026-12-06). The measured size is reported; a new target is to be set with the director after this increment.
- Audio: a full bar of "four" adds up to about 20 drum events; voices are short. Voice count and CPU to be measured offline (desktop) and on the Poco.

## Proof and test
- `tests/pulse.test.mjs` (offline):
  - `straight` is bit-identical to a director that has never heard of pulses, over all three families;
  - every pulse passes validation for 60 phrases in each family, with intents;
  - the melody's pitch sequence is identical in every pulse;
  - swing: every off-beat eighth of the melody starts at 2/3 of its beat (58% for half), and no note starts before its straight time;
  - drums sit on each pulse's grid: four has a kick on every beat of every full phrase; half has its snare on beat 3; swing has hats on 2 and 4;
  - no drums in a drop; no kick or snare in connective or transition phrases;
  - a journey with pulse changes saves and replays to identical events.
- Offline render: peak level and maximum voices per pulse (desktop).
- Listening pack: the same Lumen passage in all five pulses, plus River in swing and Vault in four, with MIDI.

## Kill criterion
- If a pulse makes the theme unrecognisable in the listening pack, drop it.
- If the synthesised kit sounds like a toy next to the recorded orchestra, try orchestral percussion for the same patterns (pizzicato, timpani, soft cymbal) before asking for a sampled kit.
