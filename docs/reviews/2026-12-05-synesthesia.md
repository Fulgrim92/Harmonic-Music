# Review packet: Synesthesia, the world dissolves into the colours of the harmony
Design card: [synesthesia.md](../design-cards/synesthesia.md). Director request: "can we further improve this into the most abstract kind of colorful experience".

## What was built
- **Harmony as colour** (`src/game/synesthesia.js`):
  - Every pitch class gets a hue around the circle of fifths (C red, G orange, D yellow … F rose).
  - The chord heard at the heard tick (`compiled.chordTimeline`) gives three colours, which flow to each new chord in about a third of a second.
- **Abstraction** follows the awakening: 0.15 at the Mist start, rising to 1 at Radiant (`?abstract=0..1` pins it).
- **Sky:** a mirrored, kaleidoscopic colour field replaces the place:
  - domain-warped noise in distinct zones of the chord colours;
  - marbled contour lines that swell with note onsets, and veins where the flows meet;
  - mirrored on the ground at half brightness.
- **Scenery:** trees, arches, shards and the rest lose their dark bodies (down to 25%), and their light takes the chord's colours.
- **Stars:** each takes the colour of its note's pitch class, blended by abstraction.
- **Graphics level low:** the field drops the warp layer.

## Evidence (measured)
| Check | Result |
|---|---|
| Tests | 193 pass. New: `tests/synesthesia.test.mjs` (4), star colour test (1) |
| Colour follows the score | With a real director phrase, the colour targets change exactly at every chord-timeline tick and hold just before |
| Smoothness | Colours within 0.02 of a new chord after 0.5 s; the last chord holds when no phrase is heard; all finite in 0..1 |
| Abstraction | Rises with awakening; 0.15 at Mist, 1 at Radiant; pinnable |
| Build | Minified 205,814 bytes, 80.4% of the budget |
| Browser (desktop, 412×915 emulation) | Forest at abstraction 0.6 and 1, Cathedral at 1. The palette changed with the chord between two screenshots 4 s apart. No console or WGSL errors |

## Fixed while checking
The first field was soft blobs, and opposite colours averaged into grey-brown. It is now distinct zones plus contour lines, and at full abstraction the realm colour no longer mixes in.

## Unverified
- **The visual gate:** whether this is the abstract experience you want, and whether the beings and melody lights stay easy to find over the field. The screenshots suggest they do, but that is your call.
- **Frame time.** The field costs about 5 noise lookups per sky pixel at high. The pane was hidden; nothing was measured. The Poco measurement matters more now.
- **Seeing harmony:** whether players notice that the colours are the harmony.
- **Stars and the rush in live play** (as before).

## Director: what to try
- `?awake=1&abstract=1` in each realm (`&family=lumen|river|vault`), listening while you watch the colours change with the chords.
- Play from the start to see the gradual dissolve from place to colour.

## Open taste questions
- Should the very start already be more abstract (e.g. 0.4), or should the place come first as now?
- Kaleidoscope mirror: always, or only at full abstraction?
