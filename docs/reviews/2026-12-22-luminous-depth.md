# Review packet: Luminous depth

Design card: [luminous-depth.md](../design-cards/luminous-depth.md). Nothing in the music, the rules of play or the touch mapping changed.

## How to try it
`npm run build`, `npm run serve`, then for example `?family=lumen&awake=0.7&grow=1`, `?family=river&...`, `?family=vault&...`; add `abstract=1` for the tunnel and `fork=3` for the style gates.

## What was built
- **Render base:** linear HDR world with depth and 4x antialiasing on the high rungs, mirrored second draw for reflections, five-step bloom, filmic composite with the old grade in it.
- **Genesis:** dawn over mirror water, light flowers that open with growth, wet stones.
- **Forest:** curved trees with light veins, leaves and lantern pods, a mirroring river, aurora, moon, world tree.
- **Cathedral:** clustered crystal piers, ribs, rose windows glazed in the chord's colours, polished marble.
- **Tunnel:** dark glass with veils in the chord's colours instead of contour lines; faint aurora at low abstraction.
- **Beings:** crisp cores, small halos; same shapes and sizes.
- **Camera:** the horizon leans slightly with steering and along the path.

## Evidence
| Check | Result |
|---|---|
| Tests | 302 pass (2 new: mesh soundness and budget) |
| Shaders | no WebGPU errors in all three realms, the tunnel, landscape and `?gfx=0`, on Chromium's software GPU |
| Meshes | at most 1,340 triangles each |
| Bundle | 325,587 bytes minified (317.96 KiB), from 292,825; gzip 103.43 KiB |
| three.js | not used; a minimal bundle of r0.188 with bloom measured 860,329 bytes minified |

## Not verified (needs the director)
- The look itself, and everything in motion: only still frames were inspected.
- **Speed on the Poco.** This picture costs more than the old one. Run `?bench=1`. The quality ladder lowers resolution, then antialiasing and reflections, by itself.
- The packed HDR format on a real phone GPU.
- Comfort of the leaning horizon.

## Known limits (first pass; its three visual ones are fixed in the second pass below)

## Questions (rubric 5.2)
1. Do the realms read as places? 2. Is the palette coherent? 3. Do changes land on the music without flashing? 4. Is portrait comfortable with the lean? 5. Would a still work as a screenshot?

## Second pass, same day
**Director:** "improve further and also the style".

- **Chord colours** lean toward colours of light (yellow to gold, red to rose, green to jade); hue order and pitch mapping stay. The tunnel's closed contour loops became silk fibres along the flight, on night-blue glass.
- **Start menu:** opens on the awake dawn instead of grey mist, with new type and buttons; the world falls asleep over four seconds when play begins.
- **The turn (PR 3):** own shapes for its light (sprite kind 14) and ring segments (kind 15), and gold rays over the sky for its peak (`skyData[43]`, from `info.peak`). Without PR 3 they simply never appear.
- **Chosen beings** thin to an outline as they open, instead of whiting out the view.
- The world tree reads as a tree; the wide view no longer stretches things at the sides.
- **Not verified:** the look, motion and comfort (director); the Poco.
