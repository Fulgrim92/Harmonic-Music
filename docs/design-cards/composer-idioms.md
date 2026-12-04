# Composer idioms
Milestone: A (director request: "be inspired by the most famous composers and build through reverse engineering their patterns")   Status: built; listening gate pending

## Player experience
The music keeps its own themes, but each realm now speaks with recognizable craft:
- Genesis has the bell-like stillness of Pärt and the gliding chords of Debussy.
- The Forest has minimalist pulses and a Baroque ground bass.
- The Cathedral has Bach's chorale voice-leading, canons and suspensions.

The player's choices steer which techniques appear.

## Approach: techniques, not tunes
Every idiom is a documented compositional *technique*, reverse-engineered into a rule and verified by a test. No existing melody, progression-specific hook or score is reproduced (design doc §6.3). Each technique is implemented as a function on the score and has a test that checks its defining property.

| Idiom | Inspired by | Rule implemented | Test checks |
|---|---|---|---|
| `tintinnabuli` | Arvo Pärt | A second voice sounds the nearest tonic-triad tone below each melody note, alternating with the nearest above | Every T-voice note is a tonic-triad tone next to its melody note, never a unison |
| `canon` | J. S. Bach, Pachelbel | The counter-voice imitates the melody one bar later, an octave lower; strong beats are repaired to chord tones only when needed | At least 70% of counter notes are exact delayed copies |
| `chorale` | J. S. Bach | Four-part voicing that rejects parallel fifths and octaves between any two voices across chord changes | No parallel perfect fifths or octaves |
| `suspension` | Bach, Corelli, Romantic strings | A chord tone is held over the chord change and resolves down by step on the next beat (4-3, 9-8, 7-6) | Each suspension is prepared, held over the change, then resolves down by step |
| `alberti` | Mozart, Haydn | Broken-chord accompaniment, low–high–middle–high in eighths | The pattern shape holds in every group of four |
| `nocturne` | Chopin | A wide left-hand arpeggio spanning more than an octave from the root | Each bar starts on the bass root and spans at least 12 semitones |
| `planing` | Debussy | Diatonic quartal chords moving in parallel under the melody | Each planed chord is stacked fourths topped by the melody note |
| `ground` | Purcell, Pachelbel (ground bass) | A descending-tetrachord bass walk per bar; beats 1 and 3 stay chord tones | Stepwise descent; strong beats are chord tones |
| `additive` | Philip Glass, Steve Reich | An arpeggio cell grows by one note per bar (additive process), shifting its accents | Cell length grows bar by bar |
| `circleOfFifths` | Baroque Fortspinnung (Vivaldi, Bach) | Development harmony descends by fifths | Roots in bars 1–2 fall by a fifth |
| `liquidation` | Beethoven (as described by Schoenberg) | The motif is reduced to its head and repeated, rising toward the cadence | Bars 1–2 contain only the motif's first two intervals, rising |

## Musical effect
- **Realm styles** (weighted, seeded):
  - Lumen: tintinnabuli, planing, nocturne, suspension.
  - River: additive, ground, planing, canon, alberti.
  - Vault: chorale, canon, suspension, circle of fifths, liquidation.
- **Intent bias:**
  - Ornament favours canon, alberti, additive and nocturne.
  - Texture favours chorale, planing and suspension.
  - Foundation favours ground and nocturne.
- **Limits:** at most one idiom per category (counter-voice, accompaniment, bass, harmony/voicing), and at most two per phrase. The first exposition of a theme takes only accompaniment and voicing idioms, so themes are heard plainly first.

## World effect
None directly; the idiom names are in phrase metadata for later visual mapping.

## Pillar check
Serves "every touch is compositional" (intents now also choose a craft) and "nothing sounds wrong" (every idiom output passes the same validator).

## Budget
Planning only (no DSP change). Measured planning time must stay under 10 ms per phrase on desktop.

## Proof and test
- `tests/idioms.test.mjs`: one test per row of the table above.
- The causality and soak tests still pass.
- A listening showcase in which each idiom is forced in turn.

## Kill criterion
If listening finds an idiom sounds like a pastiche of a specific piece rather than a technique, drop or loosen it.
