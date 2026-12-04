# Review packet — Orchestra and MIDI, 2026-12-05

Card: [orchestra.md](../design-cards/orchestra.md).

The director asked for "a proper orchestra with MIDI if needed, or solutions that use the full spectrum of music generation".

## What changed

| Area | Files | What it does |
|---|---|---|
| Instruments | `src/audio/patches.js`, `engine.js` | 18 new synthesized instruments (strings, woodwinds, brass, choir, timpani, mallets, cymbal, bass drum) alongside the 4 originals. Sustained ones use a source-filter additive model: separate pianissimo and fortissimo spectra cross-faded by dynamics, formants, vibrato, brass scoop, bow/breath noise, and an attack per articulation. 56 voices |
| Hall | `engine.js` | Section bus with ensemble chorus, early reflections, and an 8-line FDN whose size (decay about 1.3–5 s) is driven by the score |
| Orchestration | `src/music/orchestrator.js` | Per-realm palettes at three intensity tiers. Range-checked doublings. Pad split across sections by register. Pizzicato basses when the bass pulses. Hairpin dynamics. Timpani rolls into cadences, cymbal swells into transitions and climaxes. Ritardando and hall size per phrase |
| Score contract | `validator.js`, `score.js` | Optional `articulation` and `dynamics` per track, `ritardando` and `space` per phrase, new roles `inner` and `perc`; ritardando is compiled by warping the last bar |
| MIDI | `src/music/midi.js` | Standard MIDI File export (type 1, General MIDI programs, CC1 and CC11 dynamics, tempo map with ritardandi); live Web MIDI output |
| Browser | `main.js`, `index.html` | Audition panel: Download score (.mid), Live MIDI out with port choice, Built-in orchestra on/off, Economy sound. Intent acknowledgements are now timpani (Foundation), harp (Texture) and celesta (Ornament) |
| Robustness | `engine.js`, `worklet.js` | The worklet exercises every instrument path once at start (`warmUp`), then resets, so first appearances don't stutter |

## Realm palettes

| Realm | Quiet | Middle | Full |
|---|---|---|---|
| Lumen (E♭ major) | Glass piano, strings pad, flute counter, harp, cellos | + flute an octave up, clarinet counter, cellos and basses | Violins and flute melody, strings with "ooh" choir, horn counter, harp and celesta |
| River (D Dorian) | Clarinet, strings pad, horn counter, harp, basses | Flute, harp with pizzicato, pizzicato basses when pulsing | Violins and flute, strings with horns, cello counter |
| Vault (B minor) | Oboe over "aah" choir, harp, cellos and basses | Violins, choir and strings, glockenspiel sparkle | Violins with trumpet, choir with brass chorale, trombone in the bass, timpani, bass drum at the cadence |

## How to listen

```
npm run listen
```

This writes `out/listen/*.wav` (built-in orchestra) and a matching `.mid` file for each. To hear the same score with sampled instruments, drag a `.mid` into any DAW with an orchestral library: each track carries its General MIDI program and name, and dynamics are on CC1 and CC11. Free options exist, for example Spitfire LABS or BBC Symphony Orchestra Discover; they are not bundled or required.

Live: run `npm run serve`, open the Audition panel, then press **Live MIDI out** (desktop Chrome or Edge; on Windows a virtual port such as loopMIDI routes it into a DAW). Untick **Built-in orchestra** to hear only the external one.

## Results (measured; Node 24.22.3, Windows 11 desktop)

| Check | Result |
|---|---|
| Unit tests | 92 pass. These include per-instrument tests (sounds, bounded, clean onset, voice freed), tuning for 17 pitched instruments, brass brightening with dynamics, cymbal swell, hall size, orchestration ranges, and MIDI file structure with every note accounted for |
| Choice causality | 24 of 24 paths still differ structurally |
| Soak, 30 min, 60 intents | 0 late, dropped, out-of-order or non-finite; 0 fallbacks; at most 37 of 56 voices; peak −3.8 dBFS |
| Audio thread cost (10 min, per 128-frame block, 2.67 ms budget) | p50 0.08 ms, p99 0.19 ms, p99.9 0.31 ms, worst 2.53 ms; 0 blocks over budget. Before the in-place warm-up there were 17 |
| Offline speed | About 30× real time, down from about 60× before the orchestra |
| Bundle | 164,812 bytes raw (64% of the 250 KiB target) |
| Levels | Listening pack peaks −4.4 to −8.4 dBFS. Per-role RMS puts the melody on top in all realms (lead about −26 dBFS, pad −26 to −28, bass −26 to −31, arpeggio −28 to −30) |
| Browser (desktop Chromium, pane hidden) | Boots, plays Vault with 17 voices, 0 late or stolen, no console errors |

## Unverified

- **How it sounds.** Additive strings, brass and choir can approach an orchestra but will not match sampled libraries, and I cannot hear them. Your ear decides which instruments are good enough. Any that are not should come out of the palettes (kill criterion on the card).
- **Phone CPU.** Desktop p99 is 7% of the block budget. A mid-range phone is perhaps 5–10× slower, which would be 35–70%: probably fine, but untested. **Economy sound** halves the partials if needed.
- **MIDI in a real DAW.** The file structure is verified by a parser in the tests. Live MIDI was not exercised, because it needs a permission prompt and a MIDI port.

## For the director

1. Listen to 03 (Vault, choir and brass) and 07 (the journey) first. For each instrument family, say keep, tune or drop.
2. Drag `07-journey-5min.mid` into a DAW with any orchestral library and compare. That shows how much of what you hear is composition and how much is synthesis.
3. Decide whether the shipped game should ever include sampled instruments. This needs a change to design doc §1.
