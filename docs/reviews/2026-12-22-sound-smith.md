# Review packet: Smithed turning points

Design card: [sound-smith.md](../design-cards/sound-smith.md). Built while the listening gates of Infinite Score increments 1 to 4 are still open.

## How to try it
- Fly through any gate (`?fork=1` brings one early): the new card begins with a soft strike.
- Travel to another realm: the gather leads into it.
- Big arrivals come by themselves, more often when you play well.
- The sounds alone: `npm run smith` writes them to `out/smith/`, with pictures.

## Evidence (desktop)
| Check | Result |
|---|---|
| Tests | 320 pass: 8 in `tests/smith.test.mjs`, 12 from the engine's per-instrument tests, 300 as before |
| The tool's rules | all six sounds keep them |
| Against the original tool | the same recipes through `smith.py` give similar peak time, crest and frequency balance; the strikes' fall times differ more, because the random noise differs |
| Other notes | 2,160 phrases (3 realms, 3 bands, 3 pulses) identical to the previous version apart from the new notes |
| Audio check, Lumen, recorded orchestra | 196 pass, 0 warn, 0 fail, as before the change (its sections run separately, side by side) |
| Level at an arrival | strikes 4 to 10 dB under the band, gathers 4 to 15 dB; before a new realm the music can be very quiet, and the gather is between level with it and 10 dB under it |
| Peak in the phrases measured | at most -1.3 dBFS (the target is -1; the loudest is an arrival in Vault, -2.0 without the strike) |
| Time to render | about 0.1 s for all six in Node |
| Browser (headless Chromium) | all six handed to the audio thread within about 0.3 s, before the recorded orchestra. The GPU was not available there, so the game itself was not played |
| Bundle | 305,025 bytes minified = 297.88 KiB (+11.9 KiB) |

**Found by an independent code review, and fixed:** most sounds were not on the chord's root (a plan's chord pitches are sorted, so the lowest is not the root); in MIDI export the gathers could take an instrument's channel; the stand-ins for the gathers were nearly silent.

## Not verified (needs the director)
- How any of it sounds, on headphones and on a phone speaker.
- The Poco: start-up time with the extra rendering.

## Known limits
- With `?samples=0` or the Recorded instruments switch off, simple stand-ins play instead of the smithed sounds.
- The timpani finds its root the same wrong way as the first version here did, since before this change. Not touched: it would change the plain game's sound.
- In the orchestra the strike joins cymbal, bass drum and timpani, so it is felt more than heard.

## Questions for the director
1. Does the arrival land, or does it sound like an effect on top?
2. Do light, wood and electricity fit their bands?
3. Should the drum kit be smithed next?
