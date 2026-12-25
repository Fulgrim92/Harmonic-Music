# Review packet: Every style has its own look

Design card: [style-look.md](../design-cards/style-look.md). Nothing in the music, the rules of play, saved pieces or links changed (`src/music`, `src/audio`, `share.js` and `pieces.js` are untouched).

## How to try it
`?family=river&awake=0.6&pulse=swing&band=combo&colour=extended` (Jazz), `pulse=four&band=machine&colour=modal` (House), `pulse=drift&...` (Ambient), `pulse=half&band=combo&colour=extended` (Lo-fi). `?fork=3` brings three gates in the third phrase. `?off=style` shows any of it in the plain look.

## Evidence (desktop, software GPU; none of it is a phone result)
| Check | Result |
|---|---|
| Tests | 409 pass (9 new) |
| Plain style | 3 scenes identical pixel for pixel to the build before |
| Shaders | no WebGPU errors in the three places, the tunnel, at gates and while a look spreads |
| Frame cost, plain style | no measurable difference (736 and 761 ms against 754 and 744) |
| Frame cost, House | about 11 to 18% more on the software GPU |
| Bundle | see DECISIONS.md |

## Not verified (needs the director)
- The look and the motion; comfort of the lift, the sway and the lilt.
- **Speed on the Poco.** `?bench=1&family=river&pulse=four&band=machine&colour=modal` has a new row, "no style look": its distance to "all on" is what the looks cost there.

## Known limits
- The looks compile in the background after loading. A journey started in another style by link can show the plain look for its first moments.
- Reflections of a gate show its frame, not its window.
- Not built from increment 5: the dive, the constellation, echoes.

## Questions
1. Can you name the style with the sound off? 2. Does the window make you curious? 3. Is any style tiring to look at? 4. Do the sky rings read as a record of the turns?
