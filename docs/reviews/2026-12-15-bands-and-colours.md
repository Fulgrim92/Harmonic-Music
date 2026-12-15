# Review packet: Bands and Colours (Infinite Score, increment 2)

Design card: [bands-and-colours.md](../design-cards/bands-and-colours.md). Music only; no new play, no new visuals. Built while the listening gate of [increment 1](2026-12-06-pulse.md) is still open.

## What was built
- **Bands** (`src/music/band.js`): orchestra (unchanged), combo (vibraphone, electric piano, upright bass, clarinet, flugelhorn) and machine (saw lead, synth pad and pluck, sub bass).
- **Colours** (`src/music/dialect.js`): romantic (unchanged), extended, modal. A chord is respelled only if no melody note loses its place in the chord and every added tone is in the key.
- **Seven synthesised instruments** from existing synthesis kinds; the engine's code did not change.
- **Comping** per Pulse in the combo; the machine's pad dips on every kick in four on the floor, written as score dynamics (validator limit for dynamics breakpoints 32 → 64).
- The player's harmony voice, answer and echo use the sounding band's instruments.
- **Switching:** `?band=`, `?colour=` and two menus in the Audition panel, from the next planned phrase. Saved and replayed with the journey.

## Evidence (desktop)
| Check | Result |
|---|---|
| Tests | 281 pass (6 new in `tests/style.test.mjs`; the rest are per-instrument engine tests) |
| Plain game unchanged | identical events with orchestra and romantic, 30 phrases per family |
| Validation | all 45 styles × 3 families × 40 phrases, with intents and travel: no fallback |
| Melody | same line and timing in every band and colour (whole-octave shifts allowed), 24 phrases per family |
| Colours | at least 18 of 24 phrases respelled per family; no tone outside the key added; every melody chord tone kept |
| Save and replay | 50 phrases with card changes replay to identical events |
| Audio check, Lumen | 140 pass, 0 warn, 0 fail: five pulses and five named styles; all held melody notes at pitch; loudness within 2.5 dB of Symphonic |
| Browser | jazz, then switched live to house cards; the next phrase used them; console clean. The scene was hidden in this check |
| Bundle | 265,500 bytes minified = 259.28 KiB, **103.7% of the former target**; +8.5 KiB; gzip 83.56 KiB |

**Found by the audio check's levels, and fixed:** the machine's sub bass was 5 dB louder than its melody in House and its pad 6 dB quieter than the orchestra's. Now the bass is 1.3 dB under the melody and the pad within 2 dB of the orchestra's. The check passed this at first; it now has a rule for bass against melody, and one for what remains of the bass above 250 Hz (a rough stand-in for a phone speaker, with a threshold I chose).

## Listening pack (`npm run listen`, in `out/listen/`)
- `21` to `25`: Symphonic, Ambient, Jazz, House, Lo-fi on the same Lumen score.
- `26` to `28`: fusions (swinging orchestra; the Cathedral theme on synthesizers; the combo without a beat).
- `29`: one card changing at a time, as gates will do it.

## Not verified (needs the director)
- Whether each style sounds like its name, and whether the theme stays recognisable.
- Whether the synthesised instruments hold up next to the recorded orchestra.
- The Poco: audio CPU, and the sub bass on its speaker.

## Known limits
- **The ii-V split is rare:** 17 of 720 phrases (2%). The melody rarely allows it, so Extended is mostly richer chords, not jazz progressions. Reworking the harmony further would need melody-aware substitutions.
- **Modal is mild** where the theme already uses ninths; its main effect there is the tonic held in the bass.
- House runs at 72 to 96 BPM. Tempo changes come with gates.
- The vibraphone has no motor tremolo and the electric piano no tremolo.

## Questions for the director
1. Which of the five styles pass by ear?
2. Is the combo or the machine good enough to carry a whole turn, or only as a layer in the orchestra?
3. May increment 3 (gates and turns) start, or should the sound be reworked first?
4. The new bundle target (now 259 KiB, with gates, play elements and visuals still to come).
