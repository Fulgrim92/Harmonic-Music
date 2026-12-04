# Review packet — Score-driven visual cues (visual plan step 3), 2026-12-05

Card: [score-driven-cues.md](../design-cards/score-driven-cues.md). The director said "yes" to step 3: the score's big moments drive the picture.

## What changed

- **`src/game/cues.js`** (new, pure). It reads the heard phrase's `technique`, `emotion` and position, and outputs light, hue, warmth, flash, vignette and dim:

  | Technique | Picture |
  |---|---|
  | Riser | Light builds over the last 1.5 bars and the view closes in |
  | Hit | A flash of the realm's glow on the arrival downbeat |
  | Lift | The sky turns about 26° in hue with a short swell, and returns slowly after the phrase |
  | Drop | A sudden dim and vignette that recovers across the phrase |
  | Pedal | Light throbs on every beat |
  | Amen | A golden warmth toward the cadence |

  Emotions set the frame. Melancholy and mystery are darker with a vignette; triumph and wonder are open.
- **`src/gpu/renderer.js`:** a new grade pass, one full-screen triangle with fixed-function blending `src + dst × srcAlpha`. The flash adds light and the vignette and dim darken, with no texture read and no extra render target. The pass is skipped when it would do nothing.
- **`src/main.js`:**
  - Hue, light and warmth bend the realm colours (sky, ground, scenery) before upload. The beings keep their own colours.
  - Timing uses the heard audio time, the same clock as the world.
  - Review aid: `?cue=<technique>` applies that technique's visuals to every phrase. The music is unchanged.

## Results

| Check | Result |
|---|---|
| Unit tests | 162 pass, 8 of them new: hit flashes on the downbeat and decays; riser rises monotonically into the boundary; drop dims at once and recovers; lift turns the hue and returns it two phrases later; pedal is brighter on each beat than off it; amen warms toward the cadence; melancholy is darker than serene; every output stays finite and bounded, and runs are deterministic |
| Browser, `?cue=riser` (Forest, phone viewport) | No console errors. Screenshots across one phrase: the view's edges close in and the tree light rises toward the end, then it resets when the next phrase starts |
| Browser, `?cue=hit` (Cathedral), grade uniforms recorded per frame | Flash 0.30 at the phrase starts, 9.6 s apart; 0.05 one second later; 0.006 after two seconds |
| Bundle | `index.html` 266,456 bytes raw, 104% of the 250 KiB minified budget. No minifier exists yet; it is step 4 |

## Unverified

- **Whether a flash lands on the downbeat you hear.** It is timed by the heard audio time, including output latency, but only an ear and eye together can confirm it.
- **Frame timing.** The pane was hidden and recorded only about 12 frames per second. The grade pass adds one full-screen blend on the phone.
- **Lift, drop, pedal and amen** were not looked at in the browser; only unit tests cover them.
- **Your visual gate:** whether each cue reads as the music's gesture, and whether any of them distracts from steering.

## For the director

1. Run `npm run serve`.
2. Open each of these and watch for one or two phrases:
   - http://localhost:5173/?family=vault&cue=hit
   - `cue=riser`
   - `cue=lift`
   - `cue=drop`
   - `cue=pedal`
   - `cue=amen`
3. Then play normally without `cue`. Techniques are rare by design: a triumph comes about every 8 phrases and a lift about every 6.
4. Next is step 4: phone performance (frame timing on the Poco, quality tiers) and a minifier to get the bundle back under budget.
