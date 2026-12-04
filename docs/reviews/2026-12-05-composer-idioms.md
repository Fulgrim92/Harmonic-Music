# Review packet — Composer idioms, 2026-12-05

Card: [composer-idioms.md](../design-cards/composer-idioms.md). The director asked to "be inspired by the most famous composers and build through reverse engineering their patterns".

## What changed

Eleven documented techniques became rules the composer engine applies to its own original themes. No existing melody or score is reproduced.

| Idiom | After | Where it acts | Defining rule (tested) |
|---|---|---|---|
| tintinnabuli | Arvo Pärt | counter-voice | tonic-triad tone next to each melody note, alternating below and above |
| canon | J. S. Bach | counter-voice | imitation at a fixed delay (1 or ½ bar) and one interval (octave or diatonic fifth), choosing the strictest option |
| chorale | J. S. Bach | pad voicing | no parallel fifths or octaves between any voices, bass included |
| suspension | Bach, Corelli | pad voicing | prepared tone held over the change, resolving down by step to a chord tone |
| planing | Debussy | pad voicing | stacked diatonic fourths gliding in parallel under the melody |
| alberti | Mozart, Haydn | accompaniment | low–high–middle–high broken chords |
| nocturne | Chopin | accompaniment | wide left-hand arpeggio from the root, spanning more than an octave |
| additive | Glass, Reich | accompaniment | arpeggio cell grows one note per bar |
| ground | Purcell, Pachelbel | bass | descending tetrachord each bar, beats 1 and 3 chord tones |
| circleOfFifths | Vivaldi, Bach (Fortspinnung) | harmony | development roots fall by fifths |
| liquidation | Beethoven (after Schoenberg) | melody | motif reduced to its head, repeating and climbing |

**How the techniques are chosen:**
- **Realm styles:**
  - Lumen leans on Pärt, Debussy and Chopin.
  - River on Glass and Reich, the ground bass and Debussy.
  - Vault on Bach: chorale, canon, suspensions and the circle of fifths.
- **Intent bias:** each player intent triples the weight of its own techniques. Ornament favours canon, Alberti, additive and nocturne; Texture favours chorale, planing and suspension; Foundation favours ground and nocturne.
- **Limits:** at most one technique per category and at most two per phrase. A recently used technique is less likely. The first statement of each theme takes only accompaniment or voicing techniques, so themes are heard plainly first.

**Files:** `src/music/idioms.js` (new), `transform.js` (circle of fifths, liquidation), `arranger.js` (`chordSpans`), `theory.js` (voicing penalty hook, `parallelPerfects`), `director.js` (style selection), `scripts/idiom-showcase.mjs`, `tests/idioms.test.mjs`.

## Results (measured on the desktop)

| Check | Result |
|---|---|
| Unit tests | 105 pass, including 13 idiom tests: one per technique's defining rule, all techniques forced in all realms with no fallbacks, and realm-style preference |
| Choice causality | 24 of 24 paths differ structurally |
| Soak, 30 min, 60 intents | 0 late, dropped, out-of-order or non-finite; 0 validation fallbacks; 88% distinct phrases (previously 85%); peak −3.5 dBFS |
| Planning time | p50 0.9 ms, p99 1.9 ms, worst 2.3 ms per phrase after warm-up; first phrase 8.1 ms |
| Showcase | 11 renders; each technique used in every eligible phrase, 0 fallbacks, peaks −4.7 to −7.3 dBFS |
| Bundle | 182,228 bytes raw |

## Unverified

- **How any of it sounds,** in particular whether each technique reads as that composer's craft rather than as an imitation of a specific piece.
- **Audio-thread timing.** During this session the machine rendered about half as fast as in earlier runs (median block time 0.16 ms vs 0.08 ms), and the profile showed scattered slow blocks unrelated to voice starts, consistent with other load on the PC. The audio engine is unchanged by this work apart from an unrelated uncommitted change (below), so no new audio timing claim is made.

## Not part of this change

The working tree also holds uncommitted files from the discarded "interactive world" turns: `src/game/`, `src/gpu/`, `docs/design-cards/conducting-the-world.md`, and a small player-dynamics control in `src/audio/engine.js` and `src/shared/ids.js`. They were left untouched and are not in this commit.

## For the director

1. Run `npm run showcase`, then listen to `out/showcase/`: one file per technique, each in its home realm, each with a matching `.mid`. Say for each: keep, tune or drop.
2. Run `npm run listen` again to hear the techniques chosen by style and intent in context.
3. Taste question: should a realm stay faithful to its composers, or should techniques mix freely across realms?
