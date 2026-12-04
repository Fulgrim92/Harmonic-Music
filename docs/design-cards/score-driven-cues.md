# Score-driven visual cues
Milestone: B (visual plan step 3; the director approved it with "yes")   Status: built; visual gate pending

## Player experience
The picture moves with the score's big moments and arrives exactly when they arrive, because every cue is timed by the phrase you hear (the audio clock), never by a timer.

| Technique or emotion | What the score does (src/music) | What you see |
|---|---|---|
| **Riser** | Timpani roll and cymbal swell over the last bar; tension climbs to 0.95 | Light builds over the last bar and a half, while the edges of the view close in like a held breath |
| **Hit** | Cymbal, bass drum and timpani on the downbeat of an arrival (triumph) | A flash of the realm's glow on the downbeat, dying away over about 1.5 s |
| **Lift** | The whole phrase is shifted up or down a major third | The sky's colours turn to a new hue with a short swell; they return slowly after the phrase |
| **Drop** | The orchestra falls away to the melody (subito) | The scene dims at once and the edges darken, then it recovers across the phrase |
| **Pedal** | A dominant pedal under tension | A slow throb of light on every beat |
| **Amen** | A plagal cadence into serene | A warm, golden glow settles over the last half of the phrase |
| Melancholy and mystery | Minor mode, slower, solo colour | A darker frame: vignette and dim, on top of the existing emotion tint |
| Triumph and wonder | Major mode, full ensemble | An open frame: almost no vignette |

## Musical effect
None. Cues only read the score: the heard phrase's `info.technique`, its `info.emotion`, and the phrase position from `soundingInto` at the heard frame.

## World effect
- **Light, hue and warmth** change the realm colours before they are uploaded. They move the sky, ground and scenery together; the beings and motes keep their own colours so they stay readable.
- **Flash, vignette and dim** come from one new full-screen grade pass at the end. It uses fixed-function blending (`src + dst × srcAlpha`), so it reads no texture and needs no extra render target.

## Pillar check
- **Score is the source:** every cue is a technique or emotion that the score already contains, timed by the heard frame.
- **Readability:** nothing hides the beings. Flash peaks at 0.35 and dims stay at or above 0.55.
- **Not melodramatic:** the director already limits triumph to every 8 or more phrases and lift to every 6 or more. Cues inherit that rarity.

## Budget
- One more full-screen draw. The fragment shader is a few ALU operations, but it is one more full-screen blend over the frame on the phone.
- The pass is skipped when it would do nothing (no flash, vignette or dim).
- Pure `src/game/cues.js` allocates nothing per frame.

## Proof and test
`tests/cues.test.mjs`:
- hit flashes on the downbeat and decays;
- riser light rises monotonically into the boundary;
- drop dims at once and recovers;
- lift turns the hue and returns it afterwards;
- pedal throbs on beats;
- amen warms toward the cadence;
- melancholy is darker than serene;
- every output is finite and bounded;
- the module is deterministic.

Then a browser check that the pass compiles, with screenshots of a flash and a vignette.

## Kill criterion
Kill any cue that the director's visual review finds distracting from steering or out of step with what is heard.
