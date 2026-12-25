# Every style has its own look (Infinite Score, increment 5)
Milestone: Infinite Score   Status: built; visual gate and phone speed pending. Parent: [infinite-score.md](infinite-score.md), "Visual design: one world, re-lit by the music". Follows [gates.md](gates.md).
Director, 2026-12-25: "Try to improve everything based on the initial design vision".

## Player experience
A gate shows the same place in the style behind it. Fly through, and that light grows out of the gate until it fills the world. You can tell a style with the sound off. High above, one thin ring for every turn you have finished.

## Musical effect
None. Notes, rules, saved pieces and links are untouched. Everything reads the heard phrase.

## World effect
| Card | What it owns | How |
|---|---|---|
| **Pulse** | how the world moves | Four on the floor: a ring from the horizon on every beat, things lift with the kick. Swing: two and four with a late answer, a slight lilt. Half-time: one heavy swell to the bar. Drift: a slow tide, everything sways. Straight: as before |
| **Band** | what light is made of | Orchestra: as before. Combo: warm haze, dust becomes lamps out of focus. Machine: dark bodies with bright outlines, thin lines, a grid on the ground |
| **Colour** | the grade | Romantic: as before. Extended: violet dark, rose light. Modal: almost one colour, that of the chord's root |

- **Gate:** the ring is a frame with the card's sign on it; inside, the real place is drawn in that style, with its own waves.
- **Passing through:** the new look spreads from the gate over the transition bar. Without a gate it spreads from the horizon.
- **Sky rings:** tinted by Band and Colour, broken into arcs by Pulse; the newest is widest; twelve at most.

## Pillar check
"See it before you choose it" (the window). "The reward is the music and the world" (the rings are a record, not a counter). Risk: tinting away the realms; shapes, landmarks and the beings' colours stay.

## Budget
- The plain style must cost nothing: it uses shaders built without any of this.
- No extra passes, textures or sprites. The window is a choice per pixel, not a second picture.

## Comfort
Light pulses at most three times a second. The system's "reduce motion" setting (or `?calm=1`) cuts lift, sway, lilt and surge to a quarter.

## Proof and test
`tests/styleview.test.mjs`; the plain style compared pixel by pixel with the build before.

## Kill criterion
If `?bench=1` on the phone shows the looks costing a rung of sharpness, drop the ground wave and grid first, then the window.

## Left of increment 5
The dive after a bloom, the constellation, echoes falling from the rings.
