# Sampled orchestra (VSCO 2 CE)
Milestone: A (director decision: "use VSCO 2 CE")   Status: built; listening gate pending

## Player experience
The same compositions, played by recordings of real musicians instead of synthesis. The game starts instantly with the synthesized orchestra. As soon as the sample pack has loaded, new notes use the recordings, with no restart and no gap.

## Musical effect
- **What changes:** only the sound source. Score, orchestrator, dynamics, articulations and intents are unchanged.
- **Instrument mapping:** each orchestral patch maps to a VSCO 2 CE instrument and articulation (sustain, staccato, pizzicato, tremolo where the library has them).
- **Fallback:** instruments the library lacks stay synthesized, starting with the choir.

## Sound
- **Sampler voice kind in the engine:**
  - nearest recorded note, resampled (cubic interpolation);
  - loudness layer chosen by velocity;
  - seamless loop baked into sustains so long notes hold;
  - release fade at note-off; one-shots (pizzicato, percussion) play to their natural end;
  - dynamics darken soft notes with a one-pole low-pass and scale level.
- **Sample pack, built offline by `npm run samples` from the git-ignored source in `.samples/`:**
  - per instrument, a subset of recorded notes and up to two loudness layers;
  - trimmed, peak-matched across notes, mono, 32 kHz;
  - compressed to Ogg Opus with ffmpeg (a development tool);
  - written as one manifest plus one file per instrument in `dist/samples/`.
- **Loading:**
  - Browser: the pack is fetched after start, decoded with `decodeAudioData`, and its PCM is transferred to the worklet once per instrument.
  - Node: offline renders decode the same Opus files through ffmpeg, so renders and tests hear exactly what ships.

## Constraints (design doc §1, amended in 1.4)
- `index.html` stays self-contained and small. The pack is a separate, optional download, and the game is fully playable without it.
- The CC0 licence allows shipping the pack in the web build and the APK. An attribution note credits Versilian Studios anyway.
- No allocation in `process()`: sample buffers are handed over once, and voices only index them.

## Budget
- **Pack size:** target at most 60 MB, measured and reported.
- **Phone memory:** decoded PCM at 32 kHz mono Float32 is 128 KB per second of audio; the decoded total is measured and reported.
- **Audio CPU:** the sampler should cost less per voice than additive synthesis; measured.

## Proof and test
- **Pack tool:**
  - manifest structure;
  - every zone's root note and range are consistent;
  - loops are seamless (the step at the loop seam is no larger than within the sample).
- **Engine:**
  - a sampled note plays at the right pitch, with no click at onset or loop;
  - the voice is freed after release;
  - the synth fallback is used before the pack loads.
- **Renders:** the listening pack re-rendered with samples, plus a synth-versus-sample A/B of the same score.

## Kill criterion
If the pack cannot stay under about 100 MB with acceptable quality, or decoding exceeds the phone's memory, ship a smaller "core" pack (strings, harp, horn, flute, timpani) and leave the rest synthesized.
