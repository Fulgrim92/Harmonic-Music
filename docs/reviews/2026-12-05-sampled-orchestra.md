# Review packet — Recorded orchestra and brass band (VSCO 2 CE), 2026-12-05

Card: [sampled-orchestra.md](../design-cards/sampled-orchestra.md). The director found the synthesized sound "too synthetic", approved changing design doc §1 to allow samples, chose VSCO 2 CE, and asked for a brass band as well.

## What changed

- **Design doc 1.4, §1:** recorded samples are allowed from VSCO 2 CE (CC0) only. They ship as a separate pack beside `index.html`, never inside it. The synthesizer remains the instant-start, offline and missing-instrument fallback.
- **Pack builder (`npm run samples`):** reads the git-ignored source in `.samples/VSCO-2-CE`, then:
  - assigns each take's pitch. Note names are checked against YIN pitch detection, and files without an audible pitch follow their folder's octave convention. The piano uses the library's `MappingChart.txt`, timpani are measured per drum, and the glockenspiel names are corrected (they are written an octave low).
  - keeps the softest and loudest take per note, with the soft layer set 6 dB under the loud one;
  - level-matches notes within each layer, which fixes the library's known unevenness;
  - bakes seamless loops into sustains;
  - encodes mono Ogg Opus at 72 kbps;
  - verifies alignment after an Opus round trip, writing `ATTRIBUTION.txt`.
- **Engine sampler voice:**
  - zone choice by articulation, key and velocity;
  - cubic interpolation and looping;
  - dynamics as level plus a darkening low-pass;
  - recordings stored as 16-bit PCM at 32 kHz;
  - aliases, so cornet and flugelhorn share the trumpet and horn recordings at no memory cost;
  - per-instrument level and brightness, and a recorded-only role balance.
- **Loaders:**
  - Browser: fetch, `decodeAudioData`, and a one-time transfer to the worklet. Each instrument switches over when it arrives.
  - Node: ffmpeg, so renders use exactly the shipped files.
  - The dev server serves `/samples/*` (whitelisted names).
- **A/B switch:** the Audition panel's **Recorded instruments** switch, `?samples=0`, and `npm run render --synth`. Listening-pack file 09 is the synthesized twin of 02.
- **Brass band ensemble:** cornet, flugelhorn, tenor horn (horn), euphonium (from the vibrato trombone), trombone and tuba, with timpani, glockenspiel, cymbal and bass drum.
  - Per-realm band palettes in three tiers; brass arpeggios are short notes on the main pulses only.
  - Available via `?ensemble=brass`, the Audition panel's Ensemble selector, `npm run render -- --ensemble brass`, and listening-pack files 10 and 11.
  - Synthesized fallbacks exist for the new instruments, and MIDI programs map them.

## Results (measured on the desktop)

| Check | Result |
|---|---|
| Pack | 21 instruments (19 recording files plus 2 aliases); **11.75 MB** download; **73.5 MB** decoded in memory (16-bit, 32 kHz); worst Opus round-trip zone correlation 0.961 with no zone shifted (the bass drum's −4-sample best lag is its low-frequency content) |
| Tuning | Strings, woodwinds, brass, piano, harp and glockenspiel within ±16 cents of the written note; timpani +30 cents (drum tunings are measured, not named) |
| Levels | Single notes per instrument at −22 to −26 dB (glockenspiel −32); in context the melody leads in every realm (River −29 lead vs −31 pad; Lumen −26 vs −30; brass band −23 vs −28); Vault's synthesized choir pad remains close to the lead (−27 vs −30 before the choir trim) |
| Listening pack | 11 files, peaks −1.5 to −11 dBFS, ceiling −1 respected |
| Tests | 125 pass, including sampler pitch, looping without clicks, voice release, A/B switch, 16-bit and other-rate storage, aliases, the brass band's instrument set and ranges, and identical composition across ensembles |
| Choice causality | 24 of 24 |
| Soak, 30 min, recorded | 0 late, dropped or non-finite; at most 39 of 56 voices; audio block p99 0.082 ms (cheaper than synthesis); 44× real time on this desktop |
| Browser (desktop Chromium) | Pack served and decoded: "orchestra recorded (VSCO 2 CE, 19 instruments)"; brass band in Vault playing with 0 late or stolen; no console errors |
| Bundle | `index.html` 201,856 bytes raw; the pack is separate |

## Unverified

- **How it sounds,** especially the loop seams on real recordings (tested on a synthetic tone, and the seam cross-fade is 150 ms), the soft-to-loud layer switch, and whether the cornet and flugelhorn substitutes are convincing.
- **The phone:** pack download time, decode time and memory (73.5 MB decoded plus decode-time peaks) on the Poco X3 NFC.
- **Deployment:** the pack is a build product in `dist/samples/` (git-ignored). Shipping it on a web host or in an APK is the next distribution step; the CC0 licence allows it.

## For the director

1. Run `npm run listen` and listen to 02 against 09 (the same score, recorded and synthesized), then 03, 07, 10 (brass band Vault) and 11 (the brass band journey).
2. Live: `npm run serve`, then open `?audition=1` and toggle **Recorded instruments** and **Ensemble** while it plays.
3. Taste: should the brass band be a player choice, belong to one realm, or appear as an occasional colour within the orchestra?
