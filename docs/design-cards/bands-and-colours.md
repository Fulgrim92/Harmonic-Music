# Bands and Colours (Infinite Score, increment 2; music only)
Milestone: Infinite Score (director, 2026-12-15: "continue")   Status: built; listening gate pending. Review: [2026-12-15-bands-and-colours.md](../reviews/2026-12-15-bands-and-colours.md). Parent: [infinite-score.md](infinite-score.md). Follows [pulse.md](pulse.md), whose listening gate is still open.

## Player experience
Nothing new to play yet. The same themes can now change who plays (Band) and how the harmony speaks (Colour), independently of the Pulse: 5 × 3 × 3 = 45 styles. The director switches them in the Audition panel or with `?pulse=`, `?band=` and `?colour=`, and hears the five named styles in the listening pack. Gates are increment 3.

| Style | Pulse | Band | Colour |
|---|---|---|---|
| Symphonic | straight | orchestra | romantic |
| Ambient | drift | machine | modal |
| Jazz | swing | combo | extended |
| House | four | machine | modal |
| Lo-fi | half | combo | extended |

## Musical effect: Colour
In code the card is called a *dialect*, because "colour" already names the orchestra's brass colours. It respells the chords of a planned phrase before it is voiced. It never moves a melody note: a respelling is used only if every melody note that belonged to the old chord belongs to the new one, and added tones stay in the key. Otherwise the chord is kept.

| Colour | Chords | Bass and voicing |
|---|---|---|
| **romantic** | as today | as today |
| **extended** | sevenths and ninths; a 6/9 chord where the melody holds the root (a major seventh would grate against it); a dominant bar split into ii and V where the melody allows | rootless voicings where the bass plays |
| **modal** | added ninths and suspended chords instead of plain thirds and dominants | the tonic stays in the bass wherever the chord contains it |

## Musical effect: Band
| Band | Melody | Harmony | Counter, arpeggio | Bass |
|---|---|---|---|---|
| **orchestra** | as today | as today | as today | as today |
| **combo** | vibraphone; flugelhorn in contrast phrases | electric piano, comping in the rhythm of the Pulse | clarinet; piano | upright bass, plucked |
| **machine** | saw lead | synth pad; with four on the floor it dips on every kick | synth pluck | sub bass |

- Comping per Pulse: straight on 1 and 3; swing on 1 and the "and" of 2, with an answering bar; four on every off-beat, short; half on 1 and the "and" of 3; drift holds the chord.
- The pad's dip is written in the score as dynamics, not as an audio effect.
- The machine does not slow down at cadences.
- The player's own harmony voice and the echo of the answer take the Band's instruments.
- Timpani and bass drum belong to the orchestra only.

## New instruments (synthesised; no change to the engine's code)
`epiano`, `vibes`, `upright`, `saw_lead`, `synth_pad`, `synth_pluck`, `sub_bass`, built from synthesis kinds the engine already has.

## World and visuals
None in this increment.

## Pillar check
- **The score is the source:** respelled chords are in the compiled score, so the player's harmony voice uses them without extra code.
- **Nothing sounds wrong:** every combination must validate in every family.
- **Restraint:** the number of layers is still the arrangement's; a band replaces players, it does not add them.

## Budget
Measured and reported; the 250 KiB target is lifted and a new one is still to be set.

## Proof and test
- `tests/style.test.mjs`:
  - orchestra and romantic are bit-identical to the default director;
  - all 45 combinations validate in all three families, with intents and travel, with no fallback;
  - the melody's pitch sequence is identical in every Band and every Colour;
  - extended and modal change most chords, add only tones of the key, and keep every melody chord tone;
  - each band plays only its own instruments, in range;
  - a journey that changes cards replays to identical events.
- `npm run audio-check` for the five named styles: melody pitch, balance, loudness against Symphonic, defects; tuning and tone of the new instruments.
- Listening pack: the five named styles on the same Lumen passage, plus three fusions.

## Kill criterion
- If a synthesised band sounds like a toy next to the recorded orchestra, it stays only as a layer inside the orchestra.
- If Extended blurs the themes, drop the ii-V split first, then the ninths.
