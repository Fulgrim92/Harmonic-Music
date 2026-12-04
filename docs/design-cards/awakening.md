# Awakening: the world comes alive as you play
Milestone: C (director: "further go on on the vfx and visuals to make this as a most immersive experience with gradual progression")   Status: built; visual and playtest gate pending

## Player experience
You arrive in a muted, misty world. Nothing tells you it will change, but everything you do with the music wakes it up a little more, and it never goes back to sleep in a session:

| Awakening | Stage | What you notice |
|---|---|---|
| 0.12 (start) | **Mist** | Colours nearly grey, fog close around you, the far ridges lost in it. Only the horizon glow, the sun and your light are clear |
| ~0.25 | **Dawn** | Colour seeps in. Distant lights flicker above the horizon. The ground's glitter and the river start to glow |
| ~0.5 | **Bloom** | The fog lifts to show the far ridges. Light shafts rise; the aurora and the Cathedral's star ring fade in |
| ~0.8 and up | **Radiant** | Full colour and full sky. The sky above you is full of the stars you made |

- **Your music becomes the sky.** Every harmony note you play launches a light from your touch. It arcs up into the sky and stays there as a star, placed by its pitch (higher notes sit higher) and spread across the sky. Up to 48 stay; the oldest fade as new ones come. The stars twinkle with the music's onsets. The sky becomes a record of what you played.
- **Journeys rush.** During the transition phrase into a new realm, the air particles stretch into streaks pointing away from the horizon and the world moves up to four times faster, building toward the arrival. The horizon brightens. After the arrival it settles over about a second.

## What wakes it
Awakening rises when you engage with the music, never by a timer alone:
- each new phrase: +0.012;
- each harmony note: +0.005, at most +0.015 per phrase (touching every light is not faster than playing along);
- each being chosen: +0.02;
- each realm reached for the first time: +0.15.

The shown value follows at most 0.04 per second, so even a big step, like reaching a new realm, unfolds over a few seconds. Measured with a perfect scripted player (Node, real director and world): Dawn at 37 s, Bloom at 100 s, Radiant at 186 s; a real player will be slower. An idle player is still below Bloom after 3 minutes, and journeys (realm discoveries) wake the world too.

## Musical effect
None. Awakening, stars and rush only read the score and the world's actions.

## Pillar check
- **The music is the source:** the progression is driven by musical acts, and the stars are the notes you played, at their pitches and on their beats (each launches on its note's frame).
- **Readability:** beings, motes and the conductor keep full colour at every stage. Only the place is muted. Stars sit behind the scenery and are smaller and dimmer than melody lights.
- **Gradual, not gamified:** no meters, numbers or unlock messages.

## Budget
- **Awakening and rush:** pure `src/game/awakening.js`, which allocates nothing per frame.
- **Stars:** pure `src/game/starfield.js`, 48 preallocated stars. They are drawn with the sprite pipeline from their own small instance buffer, in one extra draw call between the sky and the scenery, so trees pass in front of them.
- **Sky uniform:** grows from 96 to 112 bytes (`fx`: awakening, rush).
- **Shader cost:** the fog and stage terms are multiplies of existing values. The dust streak is a few vertex operations, only while rushing.

## Proof and test
- `tests/awakening.test.mjs`:
  - starts at Mist;
  - phrases, harmonies, choices and new realms raise it, and revisiting a realm does not;
  - the shown value never moves faster than 0.04/s and never falls;
  - an active scripted player (the tutorial test's diligent player through the real director and world) reaches Bloom within 3 minutes, while an idle one stays below Bloom over the same time;
  - rush builds through the transition phrase and settles after the arrival;
  - `?awake` fixes the value.
- `tests/starfield.test.mjs`:
  - a harmony action creates a star that launches on its note's frame and lands at a height ordered by pitch;
  - the cap of 48 holds, with the oldest fading;
  - instances are finite;
  - placement is deterministic.
- Browser: screenshots at Mist, Bloom and Radiant (`?awake=`), stars after play, and a rush (`?cue` does not cover it; use the real transition or `?rush=1`).

## Kill criterion
- If playtesters find the Mist start dull or confusing rather than inviting, start higher (0.3) before cutting the stage system.
- If the stars read as melody lights, make them smaller or cooler before removing them.
