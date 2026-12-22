# The first two minutes: taught without words
Milestone: C (director, 2026-12-22: "a clear first two minutes: teach the ring, the peak and the dial through play, without text")   Status: built; playtest and visual gate pending. Replaces the text lines of [tutorial-and-effects.md](tutorial-and-effects.md); brings the game back to design doc §3 ("no text tutorial").

## Player experience
You press Play and a pale ring of light, a second hand, touches your light and swings it from side to side. You copy it. It rides the melody, it dives into a shape, and each time you do what it does it goes away. Everything you play sends sparks to a ring on the horizon, and the ring fills. If your phone can feel itself turn, an outline of a phone turns towards a golden mark, once. When the ring is full its lights pour into a sun, the hand reaches up to it, and you follow: the music bursts. No line of text appears until then.

## The order (measured for seed 1, the seed everyone starts with)
| Time | Phrase | What is taught | Learned when |
|---|---|---|---|
| 0 s | 1 | Move | half a screen of steering |
| 0 to 25 s | 1, 2 | Ride the melody | six notes met |
| 7, 32 s | 1, 3 | Dive into a shape; its sparks fly to the ring | one shape taken |
| 38 or 64 s | 4 or 6 | The dial, only with a sensor and Tilt on | one mark met |
| 96 s | 8 | The light of the full ring | taken |
| 102 s | 9 | The peak | |

## Rules
- **The guide shows only what is possible now and not yet learned.** It steps aside while the player is already doing it, and gives up after a few tries. Shapes are shown in turn, so none looks like the right one.
- **One thing at a time.** Until the first peak and its rest are over: no waiting sections, no answer bar, no sweep, no breakdown, no dim being, no travel ring. They come in the second turn with their captions, as before.
- **A ring that keeps pace.** In the first turn the ring fills towards a level that rises with the phrases, so a beginner who joins in has it full by the light, and a good player does not fill it long before.
- **The dial is extra.** Without a sensor, or with Tilt off, it never comes and nothing waits for it.
- **An idle player** sees the first gesture again and again, ever more rarely, and gets the gentle peak.
- Players who already finished the tutorial see only what they have not met. "Replay tutorial" brings all of it back.

## Musical effect
None by itself. The held-back sections play on instead of waiting for a cue.

## World effect
The guide; sparks from each deed to the ring (these stay for good: they show what fills it); the ring's lights pouring into the sun.

## Budget
At most 40 more sprites (cap 192), no shader changes, no allocation per frame.

## Proof and test
`tests/tutorial.test.mjs`: scripted beginners on the real director and world. A copying player reaches the peak in two minutes with and without a sensor; so does someone who only wanders and takes a shape now and then; an idle one is never stuck; no text before the first peak.

## Kill criterion
If a first-time player cannot say after two minutes what fills the ring and what the sun does, the guide is not enough: change the world, not the number of hints.
