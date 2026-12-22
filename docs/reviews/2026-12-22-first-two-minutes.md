# Review: the first two minutes, taught without words

Design card: [first-two-minutes.md](../design-cards/first-two-minutes.md). Director: "Do all" (2026-12-22), to "teach the ring, the peak and the dial through play, without text".

## What changed
- `src/game/tutorial.js`: a guide of green light shows each gesture until the player does it. The five tutorial lines and the captions for the light and the dial are gone; other captions begin after the first peak.
- `src/game/world.js`: lights fly from every deed to the ring (in all turns); a full ring pours into its sun; in a player's first turn nothing else is asked, and the ring fills at the pace of the phrases.
- The start screen and the hidden hint line no longer explain the controls.

## How to check
"Replay tutorial" on the start screen, or `?tutorial=1`. On a computer add `&tilt=1` and turn with A and D.

## Measured (desktop, scripted players, seed 1 unless said)
| Player | First peak |
|---|---|
| Copies the guide, with or without a sensor (seeds 1 to 7) | set off by the player, about 1:44 |
| Wanders about and never aims | comes by itself, about 2:10 |
| Does nothing | comes by itself, about 2:12; the first gesture is shown again and again, more rarely |

- `node --test`: 354 pass, 0 fail. All 24 choice paths still differ.
- No text before the first peak for any of these players.
- At most 119 sprites of 192. Size: 374 KB minified (368 KB before; the 250 KiB budget was already exceeded).
- Real page in Chromium with a software GPU and a stepped clock, 13 pictures: no console errors.

## Unverified
- **Whether a person understands it: the director's, ideally with someone who has never seen the game.** The scripted beginner copies perfectly; people do not.
- The look, the feel, frame time and the phone's rotation on a real phone.

## Questions for the director
1. Did you know what to do at each moment without reading?
2. Is it clear what fills the ring, and that the sun is to be steered into?
3. Does the phone outline make you turn the phone?
4. Is the guide too much for someone who already gets it?
