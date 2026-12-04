# Synesthesia: the world dissolves into the colours of the harmony
Milestone: C (director: "can we further improve this into the most abstract kind of colorful experience")   Status: built; visual gate pending

## Player experience
As the world wakes, it stops looking like a place and becomes music made visible. At the Mist start you see the realm as a place, muted. As awakening rises, colour takes over: flowing, mirrored fields of vivid colour fill the sky and are reflected in the ground. The trees, arches and shards lose their dark bodies and become pure lines of coloured light. At Radiant the picture is almost entirely abstract: colour, light and motion, all of it coming from the score.

**The colours are the harmony.** Every pitch class has a colour, from the circle of fifths laid around the colour wheel:
- C red, G orange, D yellow, A yellow-green, E green;
- B teal, F♯ cyan, D♭ blue, A♭ violet, E♭ purple, B♭ magenta, F rose.

Related keys therefore have related colours, and the sounding chord's tones make the three colours of the field. When the chord changes, the colours flow to the new chord over about a third of a second. A modulation (the lift technique) shifts the whole palette. A drone holds it. Over time you can learn to *see* the harmony.

- **Motion follows the music:** the fields drift slowly, swell with note onsets (score pulse) and with your dynamics, and are mirrored around your path like a kaleidoscope.
- **Your stars take their notes' colours:** each star is the colour of the pitch class you played, so the sky becomes a colourful record of your melody's harmony.

## How abstract, when
- Abstraction = 0.15 + 0.85 × smoothstep(0.3, 0.95, awakening). The Mist start stays a recognisable place with a hint of colour, and Radiant is nearly pure colour.
- `?abstract=0..1` pins it for review and comparison.

## Musical effect
None. The colours read the heard phrase's chord timeline (`compiled.chordTimeline`) at the heard tick.

## Pillar check
- **The score is the source:** every colour is a sounding pitch class, at the heard tick.
- **Readability:** the beings, motes and conductor keep their own colours and shapes, drawn on top with additive glow. The field is drawn as distinct colour zones with marbled contour lines (no muddy averages); its mirror on the ground, where the beings arrive, is at half brightness. *This needs your eye.*
- **Gradual:** abstraction is part of the awakening; it never jumps.

## Budget
- **Sky uniform:** grows from 112 to 160 bytes (three chord colours; abstraction in `c0.w`).
- **Colour field:** one uniform branch.
  - High and medium: two levels of domain-warped value noise, about 5 noise lookups per pixel.
  - Low: one lookup.
  - Computed once per pixel: mirrored for the ground, direct for the sky.
- **Synesthesia:** pure `src/game/synesthesia.js`, which allocates nothing per frame.

## Proof and test
`tests/synesthesia.test.mjs`:
- fifths are 30° apart on the wheel, and C, G, D are neighbours;
- with a real director phrase, the colour targets change exactly at the chord timeline's ticks;
- the smoothed colours reach a new chord's colours within 0.5 s;
- the colours hold when no phrase is heard;
- abstraction follows awakening, is pinned by the override, and stays within 0.15..1;
- outputs are finite.

`tests/starfield.test.mjs` adds: stars of the same pitch class share a colour, and different ones differ.

Browser: screenshots at abstraction 0.15, 0.6 and 1 in each realm.

## Kill criterion
If the abstract field makes the beings or melody lights hard to find (visual review or playtest), lower its brightness behind the lanes before reducing abstraction. If it still fails, cap abstraction at 0.6.
