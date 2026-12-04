# Review packet — Milestone A (Music-first proof), 2026-12-04

Card: [mA-music-first.md](../design-cards/mA-music-first.md). Built overnight in "nightshift mode"; nothing here has been listened to by a human yet.

## What changed

| Area | Files | What it does |
|---|---|---|
| Theme families | `src/music/families.js` | Three original families, five 4-bar phrases each, written in scale degrees: **Lumen** (E♭ major, 76 BPM), **River** (D Dorian, 84 BPM, continues the design doc §6.1 passage), **Vault** (B minor, 96 BPM, Picardy close) |
| Theory | `src/music/theory.js` | Modes, 19 chord qualities, key-aware spelling, borrowed chords, voice-leading search with low-register cluster rules |
| Score contract | `src/music/validator.js`, `score.js` | Strict v1 schema (no unknown keys, bounded sizes, JSON-only parsing), stale-revision and boundary checks, deterministic repairs, musical checks (mode coherence, strong-beat consonance, leaps, ranges, polyphony, density, motif presence) |
| Transformations | `src/music/transform.js` | Diminution, sequence, inversion, fragmentation, reharmonization, register shift, breath, displacement, augmentation, harmonic rhythm. Each is followed by a repair that keeps strong beats consonant |
| Director | `src/music/director.js` | Form grammar (exposition → varied cycle → development → reprise → connective), motif memory (avoids repeating a slot's recent transforms; quotes earlier realms' motifs in development), intents with commitment at the phrase boundary, intent decay, layer restraint, realm transitions via a pivot chord with the next motif foreshadowed, validation with fallbacks, random baseline |
| Arranger | `src/music/arranger.js` | Voice-led pad, bass patterns (pedal / pulse / walk with chromatic approach), harp arpeggio (3+3+2 or running eighths), counter-line in the lead's gaps, seeded late-only humanization |
| Instruments | `src/audio/engine.js`, `patches.js` | Glass piano (damped modal phasors), harp (Karplus–Strong, triangle pick excitation, fractional tuning, body resonance), warm pad (detuned additive stacks), felt bass (3 partials, soft saturation), 8-line FDN reverb, per-role mute, soft limiter. 32 voices, no allocation after start |
| Browser | `src/main.js`, `index.html`, `style.css` | Foundation / Texture / Ornament / Travel buttons. Each tap plays an immediate chord-tone acknowledgement and vibrates; the choice goes pending and can be replaced or cancelled until the phrase boundary. Audition panel (live phrase info, role mutes, realm jumps, seed, baseline, hide scene). Keys 1/2/3/T/Space |
| Tools | `scripts/` | `render` (any family, intents, solo, baseline), `listen` (listening pack), `causality`, `soak` (with a seeded virtual player) |

## How to launch

```
npm run serve
```
Open http://localhost:5173 and tap to begin. Add `?audition=1` for the audition panel with the scene hidden, `&family=river|vault`, `&seed=N` or `&baseline=1`.

```
npm run listen
```
This writes the listening pack to `out/listen/` (eight WAVs plus a README with what each one demonstrates).

## Results (measured)

All on Node 24.22.3, Windows 11 desktop, unless noted.

| Check | Result |
|---|---|
| Unit tests | 43 pass, 0 fail |
| Bundle | 118,001 bytes raw · 36,415 gzip · 31,441 Brotli · minified not measured |
| Choice causality | 24 of 24 paths (8 seeds × 3 intents) differ structurally from doing nothing, from the very next phrase. Foundation and Texture change the chord sequence; Ornament changes roles and lead contour |
| Soak, 30 min, 60 intents (seed 1) | 159 phrases, 12 transitions; queue max 9 of 2,048; 26 of 32 voices; 0 late, dropped, out-of-order or non-finite; 0 validation fallbacks; 83% distinct phrases, most repeated ×4; 526 distinct 4-chord sequences |
| Soak, 30 min, no input (seed 2) | 158 phrases, 13 transitions; 23 voices; 0 late, dropped or fallbacks; 68% distinct phrases (measured before connectives gained variations) |
| Planning cost | 0.4–0.6 ms per phrase on average, 3.6 ms max, on the main thread on this desktop |
| Offline render speed | 57–65× real time on this desktop. The phone figure is unknown |
| Levels (listening pack) | Sample peaks −3.5 to −5.7 dBFS (ceiling −1); RMS about −20 dBFS. In the densest 30-minute soak moments the pre-limiter peak reached +0.45 dBFS before a 1 dB master trim (output −1.9 dBFS) |
| Score vs random baseline | Motif recurrence: composed 56–83%, baseline 0%. Strong-beat consonance: composed 88–100%, baseline 48% |
| Browser (desktop Chromium 156, pane hidden) | Boot, intents (pending → committed at the boundary), travel and transitions all work. 0 late or stolen voices, no console errors |

## Bugs found and fixed during the milestone

- Release times were time constants, not time-to-silence, so pad tails held voices for about 14 s and voices were being stolen. Fixed; now 17–26 voices with no stealing.
- The validator judged melody notes against the pad's reduced voicing instead of the full chord. Chord pitches now carry every chord tone.
- Humanization could nudge a note before its chord change. Onsets now only lag.
- Pulse bass played a perfect fifth over diminished chords.
- The harp clicked each period (the noise burst was not continuous across the loop wrap, and the filter state started cold). It now uses a triangle pick-shape excitation with steady-state filter seeding; the onset step dropped from 0.83 to 0.10.
- A transition from B major into E♭ major failed validation and had no fallback. Chord tones of borrowed or pivot chords no longer count as random chromaticism, and transitions retry with a thinner arrangement.
- The diagnostics panel covered the conductor buttons.

## Unverified

- **Everything audible.** The agent cannot hear: timbre quality, mix, musicality and whether anything clicks in practice are all unjudged.
- Anything on the Poco X3 NFC: worklet CPU headroom with 32 voices, latency, and the feel of the buttons.
- Frame timings (the browser pane was hidden).
- Pause/resume and backgrounding in real use.
- The motif-recurrence metric is a proxy (interval match within a semitone). It shows the theme is present, not that it is memorable.

## For the director

1. **Listening gate (rubric 5.1):** run `npm run listen`, then play `out/listen/` with the screen off, phone speaker and headphones. Suggested order: 02 (River alone), 08 (baseline), then 04/05/06 (same start, three choices), 01 and 03, then 07 (the five-minute journey). Score each rubric line 1–5.
2. **Play it:** `npm run serve`, open it, press Foundation, Texture and Ornament at different moments. Does the immediate acknowledgement feel connected to the music? Is waiting for the phrase boundary acceptable or too slow?
3. **Phone:** same as Milestone 0 (README). Report the diagnostics line `voices max … late …` after two minutes; a `late` count above 0 means the phone's audio thread is struggling.
4. **Taste questions:** are the three families different enough in character? Should the realms change on their own (every ~10 phrases now) or only when the player travels?
