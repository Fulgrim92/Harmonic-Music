# Review packet: Safe pause and resume (milestone C gate, C3)
Gate packet: [2026-12-05-milestone-C-gate.md](2026-12-05-milestone-C-gate.md) (C3 failed: no pause/resume test, and suspending cut the waveform).

## What was built
- **A fade on pause:** the worklet now plays through a gain stage. Pausing (button, Space, or the page going to the background) lets the gain fall with a 10 ms time constant for 50 ms, then suspends the context. Resuming starts the context and lets the gain rise the same way. `PAUSE_FADE_TAU` and `PAUSE_FADE_MS` live in `src/shared/ids.js`.
- **No races:** each pause or resume request has a sequence number; a newer one cancels an older one still fading, so rapid toggling always ends in the state the button shows.
- **`tests/pause.test.mjs` (2):**
  - the real director, scheduler and engine, with the main thread's look-ahead and top-up cadence, paused for 60 s and for 5 s while bursts of intents arrive (40 while paused, 60 just after resuming): event order identical, audio sample-identical to the run without the pauses, no late, dropped or non-finite events, queue bounded, no clipping;
  - the fade, modelled on the rendered music at three points: below 1% of the peak (−40 dB) when the context suspends, and no sample step larger than the music's own.

## Evidence (measured)
| Check | Result |
|---|---|
| Tests | 227 pass (2 new) |
| Browser (desktop) | Pause, then three rapid clicks: the button and the context agree (suspended → running); no console errors |
| Build | 237,075 bytes minified, 92.6% of the budget |

## Not verified (needs the director)
- **Listening, on the phone and desktop:** no click on pause or resume after 5 s and 60 s; clean return after switching apps, locking the screen or a call; rapid pause taps and intent keys without crackle (gate packet, item 6).
- The model assumes the browser freezes the audio clock while suspended, as the Web Audio spec says; not observed on the Poco.
