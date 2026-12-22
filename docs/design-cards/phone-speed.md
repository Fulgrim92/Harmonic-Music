# Phone speed: the same picture for less, and a rung that fits
Milestone: E groundwork (director: "Do all in swarm mode", item 1, phone speed)   Status: built; the Poco is still unmeasured

## Player experience
The picture looks as before. It should stutter less while the recorded instruments load, keep the phone cooler, and settle on a fitting sharpness within seconds, then start there next time.

## What changes
1. **60 pictures a second on faster screens** (`src/game/pacer.js`). A 120 Hz screen drew twice the pictures the budget was made for. Now every second refresh is drawn; 90 Hz screens keep every one, because an uneven 60 would judder. `?fps=max` switches it off.
2. **Nothing is shaded where it will be covered.** Solid meshes are drawn first; the mirror world, the sky and the ground fill in what is left. Slices of the depth range keep the layers apart (`src/gpu/renderer.js`).
3. **Half the vertex traffic:** 16-bit vertices and indices.
4. **Skipped where it adds nothing:** aurora, stars, moon, strata, landmark interiors, the river's reflected sky on dry land, the corners of the beings' quads.
5. **Loading in slices** (`src/shared/steps.js`). Converting one recorded instrument blocked the game in one piece; now it works about 4 ms at a time. The Sound Smith renders one layer at a time.
6. **The quality ladder** (`src/game/quality.js`) steps down by as many rungs as the frame time asks for, judges very slow frames after one second, and remembers the rung (`qualia.gfx`). A remembered rung waits a minute before trying higher. A new lowest rung (scale 0.38) is the last resort.
7. **Bench:** two new steps, without reflections and without smoothing. It measures at the full picture and every refresh. It takes 54 s.
8. **Smaller build:** local names are shortened (`scripts/lib/compact.mjs`).

## Musical effect
None. Samples and smithed sounds are bit-identical.

## Proof and test
`tests/pacer.test.mjs`, `tests/steps.test.mjs`, `tests/quality.test.mjs`, `tests/meshes.test.mjs`, `tests/minify.test.mjs`; the same scenes drawn by the old and the new renderer and compared pixel by pixel.

## Kill criterion
If the bench on the Poco shows reflections or smoothing as the largest cost, move them down the ladder before touching anything else. If 60 feels worse than 120 to the director, make `?fps=max` the default.
