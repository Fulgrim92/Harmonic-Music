# Conducting the world
Milestone: B/C (director request: "fluidly changing on the fly, not with buttons, through interactive game elements")   Status: built; playtest pending

## Player experience
No buttons. You drag anywhere to steer a point of light (the conductor) through the space ahead.
- **Choices are beings that fly toward you.** Two bars before each phrase boundary, three of them rise from the horizon, and sometimes a gate. You can hear each one before it arrives. You choose by steering toward one, and you can change your mind until it reaches you. Steering clear of all of them is a valid choice: the music continues on its own.
- **The melody is visible.** It streams toward you as a ribbon of motes whose height follows its contour. Touching a mote adds a harmony note exactly on that beat.
- **Your movement is dynamics.** The higher you reach, the more the orchestra opens up; holding your finger down swells it, and letting go lets it settle.

## Musical effect
| World element | Shape and colour | Preview sound (repeats each bar, louder as it nears) | Effect when chosen |
|---|---|---|---|
| Foundation | Deep orb, low | Timpani on the chord root | Foundation intent: bass-driven harmony, fuller bass |
| Texture | Crystal, mid height | Harp chord tone | Texture intent: reharmonization, richer sections |
| Ornament | Star, high | Celesta figure | Ornament intent: diminution, arpeggios |
| Gate (every few phrases) | Ring | Low cymbal shimmer | Travel to the next realm |

- **Motes:** a harmony tone (celesta or harp) a third to a sixth above the melody note, in the current chord, scheduled on the note's own sample frame.
- **Conductor height and hold:** player dynamics from 0.8× to 1.2×, applied immediately to every voice, plus brightness on sustained sections.

Timescales follow design doc §4.3:
- **Beat:** motes and dynamics act at once.
- **Phrase:** choices commit at the boundary. The selection locks 0.5 s before it, ahead of the 200 ms commitment point.

## World effect
- The sky's colours follow the realm: Lumen a warm dawn, River a teal bioluminescence, Vault a violet crystal light.
- The horizon glow follows score onsets.
- A chosen being bursts into light at the moment the music changes.

## Pillar check
- Every touch is compositional: steering is a choice, height is dynamics, and motes add harmony.
- Nothing sounds wrong: motes only add chord tones, and an idle player chooses nothing.
- "Hear it before you see it": previews start on the being's first bar.

## Budget
- One extra instanced draw call (up to 128 sprites), all sharing one instance buffer that is uploaded once per frame.
- The world simulation uses preallocated typed arrays and an action ring, so there is no allocation per frame.

## Proof and test
`tests/world.test.mjs`:
- groups spawn two bars before the boundary;
- steering selects, replaces and cancels;
- an idle player selects nothing;
- a mote touched on time yields a harmony action on its exact frame;
- previews arrive once per bar;
- the simulation is deterministic.

Then a browser check with simulated pointer input.

## Kill criterion
Kill it if playtesters cannot tell, within a minute, that steering into a being changed the music.
