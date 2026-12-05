# Review packet: Conducting lessons
Design card: [conducting-lessons.md](../design-cards/conducting-lessons.md). Director: "Yes, extend it" (teach cueing a section and answering in the quiet bar).

## What was built
- **Two lessons after the first-minute tutorial,** each taught the first time its musical moment comes, as one line in the existing hint slot (`src/game/tutorial.js`):
  - **Cue:** when the score plans a waiting section: "A section waits in the glowing corner. Be there as its light quickens, and it comes in." The section's light grows by 40% and brightens while the line is up. Cued: "It came in on your cue." It came in by itself: "It came in on its own. Next time, meet it as its light quickens." It asks at most 3 times.
  - **Answer:** one bar before the quiet bar: "The melody pauses for you next. Move up and down: you play." Your light is rung. With 3 or more notes played: "Listen: the violins answer with your shape." It asks at most 2 times.
- **The music will not wait:** a lesson line wins over a being or gate caption and over a feedback line.
- **Returning players** get the lessons once too: their own `localStorage` key, `qualia.conductingTaught`, separate from `qualia.tutorialDone`. `?tutorial=1` forces them; `?tutorial=0` skips them.
- The lessons only read the world's cue and response state; the music is unchanged.

## Evidence (measured)
| Check | Result |
|---|---|
| Tests | 225 pass. New in `tests/tutorial.test.mjs` (4): cue taught on the first try by a player at the corner, with the section rung; answer line before the quiet bar and echo line after; an absent player gets the "on its own" line, is asked exactly 3 times, gets no praise or echo line; no lesson before the first-minute tutorial finishes, nothing new when lessons are off. The 5 older tutorial tests pass unchanged |
| Timing (offline, seed 1) | Cue line 3.4 s before bar 2 (and 3.2 s, 3.4 s for the next waiting sections); answer line 3.1 s before the quiet bar. Tests require more than 2 s |
| Fix found by measuring | Built first behind captions and feedback lines: the cue line then appeared 0.7 s *after* bar 2 (a being caption held it back) and 4 s late after a missed cue. Changed so the lesson starts on its moment |
| Browser (desktop, pane hidden, swaying player who never visits a corner) | Cue line at 0.2 s, "on its own" at 6.8 s, again at 13.4 s and 20.0 s, the third ask at 26.6 s ended silently, the answer line at 33.8 s, no echo line (the player did not move up and down). No console errors |
| Build | Minified 236,380 bytes, 92.3% of the 250 KiB budget (was 233,887) |

## Not verified (needs the director)
- **Playtest:** whether the lines can be read and acted on in time on a phone (the hint fades in after 0.45 s), and whether the wording is clear.
- **Visual:** the rung section light was not seen in a screenshot; the diagnostics panel covered the corner during the browser run.
- **Known trade-off:** a being caption that a lesson interrupts is not shown again if its time runs out during the lesson (seen live: the Texture caption showed for 0.2 s).
- For a returning player the cue lesson can start in the very first phrase, before they have touched the screen.
