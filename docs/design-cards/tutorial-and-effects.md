# Tutorial in the world, effects and a fuller environment
> The tutorial part is replaced by [first-two-minutes.md](first-two-minutes.md): no text before the first peak. The effects and the environment stand.

Milestone: B/C (director: "integrate a tutorial and improve visual quality by effects where you see fit", then "add more environment to make the experience full and whole as a submerged continuation, fully immersed in the world, guided by music")   Status: built; playtest and visual gate pending

## Player experience: the tutorial
There are no tutorial screens or buttons. The first minute of play is the tutorial: one short line at a time, and the world shows you what the line means by ringing the thing it talks about. Each step ends when you have *done* it, not when you have read it.

| Step | Line | What rings | Done when | Gives up after |
|---|---|---|---|---|
| 1. Move | "Drag anywhere to move your light." | Your light | You have steered about half a screen | (waits) |
| 2. Melody | "The melody flows toward you. Touch its lights to add harmony." | The melody lights | Two harmony notes are played | 35 s |
| 3. Choose | "Steer into a shape before it reaches you. It changes what the orchestra plays next." | The three beings | A being is chosen | 60 s |
| 4. Swell | "Reach higher, or hold your finger down: the orchestra swells." | Your light | Dynamics are held above 0.78 for half a second | 25 s |
| 5. Done | "You are conducting." | | 3.5 s pass | |

- **Captions after the tutorial:** the first time each being is chosen, a caption says what it did, for example "Foundation: the low orb deepens bass and harmony". The first time a gate appears, a line explains it.
- **Persistence:** completion is stored in `localStorage`, so a returning player is not taught twice. `?tutorial=1` forces the tutorial; `?tutorial=0` skips it.
- **Never blocking:** the music and the choices run normally during the tutorial. A step only waits; when it gives up, it moves on.

## Player experience: the effects
- **Trail:** your light leaves a short fading trail, so steering reads as a gesture.
- **Sparks:** a chosen being bursts into sparks of its colour on the downbeat where the music changes.
- **Ripples:** a touched melody light sends out a ring on the exact note.
- **Light shafts:** soft rays fan up from the horizon glow. They are strongest in Genesis and the Cathedral, and slowly turn with time and swell with the music's pulse.
- **Fireflies:** small warm lights drift low on the Forest banks. They stay outside the play lanes and look different from melody lights, so nobody tries to touch them.
- **Dither:** a tiny noise removes the colour banding in the sky's gradients, which shows on phone screens.

## Player experience: a fuller, continuous world
The world should feel like one place that goes on around you and breathes with the music, not a stage set in front of a sky.
- **Air:** every realm has drifting particles in the air, which give depth and a sense of speed:
  - Genesis: luminous dust;
  - Forest: pollen and fireflies on the banks;
  - Cathedral: glints of light in the shafts.
- **Ground detail close to you, at the sides:**
  - Forest: reeds and ferns;
  - Cathedral: small crystals growing from the floor;
  - Genesis: glowing pebbles.

  These pass quickly near the edges, giving parallax and speed without entering the lanes.
- **Sky features:**
  - Genesis: a large, soft, low sun with a halo;
  - Forest: slow aurora ribbons;
  - Cathedral: a huge, slowly turning ring of stars, like a rose window in the sky.
- **Landmarks and foreshadowing:** each realm has one landmark on the horizon:
  - Genesis: a tall column of light;
  - Forest: a giant tree;
  - Cathedral: a spire.

  When a journey is coming (a gate is offered, a travel is chosen, or the transition phrase plays), the *next* realm's landmark rises on the horizon before you get there. The world continues instead of cutting.
- **The world is guided by the music:**
  - Lanterns, arch edges, crystals and fireflies brighten on note onsets (the existing score pulse).
  - The light shafts swell with the pulse.
  - The sky features follow the emotion tint already in place.

## Musical effect
None. The tutorial only reads world state, and the effects only read the world and the score.

## Pillar check
- **Teaching by doing:** each step ends on the action, and every hint points at something in the world.
- **Readability:** effects stay small and outside the play lanes (fireflies) or short-lived (sparks 0.9 s, ripples 0.6 s). The rays sit behind everything.
- **Nothing sounds wrong:** the tutorial never forces a choice or a sound.

## Budget
- **World:** a trail ring of 10 dots, 48 sparks and 8 ripples, all preallocated, drawn in the existing sprite draw. The world's `MAX_SPRITES` is 128; this adds at most 66 sprites.
- **Sky shader:** a few more ALU operations for rays and dither.
- **Fireflies, air and ground detail:** scenery quads. The cap rises from 64 to 96 instances, all drawn in the existing scenery draw.
- **Sky features and landmarks:** analytic shapes in the sky shader. The sky uniform grows from 80 to 96 bytes (landmark weights).
- **Tutorial:** pure `src/game/tutorial.js`, which allocates nothing per frame.

## Proof and test
`tests/tutorial.test.mjs` drives the real director, scheduler and world:
- steps advance on the action;
- an idle player stays on step 1;
- give-up timers move on;
- a choice caption names the chosen being;
- the gate is explained once;
- completed state skips the tutorial.

World tests add:
- sparks on a choice, on its downbeat;
- a ripple on the harmony note's frame;
- trail dots bounded and fading;
- instances bounded.

Scenery tests check that fireflies and ground detail stay outside the play lanes, that every realm has air particles, and that the cap holds. Then a browser check with screenshots.

## Kill criterion
- **Tutorial:** if playtesters still cannot say what steering into a being does after the tutorial, rewrite the lines before adding any more steps.
- **Effects:** cut any effect the visual review finds noisy.
