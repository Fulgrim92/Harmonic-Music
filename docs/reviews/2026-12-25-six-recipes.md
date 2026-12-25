# Review: six recipes
Card: [six-recipes.md](../design-cards/six-recipes.md)

## How to launch
`npm run serve`, then `?recipe=echoes`, `?recipe=undertow` or `?recipe=return` plays one in every phrase. Offline: `npm run render -- --recipe echoes`.

## Evidence (desktop)
| Check | Result |
|---|---|
| Tests | 409 pass (10 new) |
| 60 old journeys of 60 phrases, all styles, both ensembles | all 60 replay the same notes as the build before |
| 60 simulated random players, 60 phrases each | no failed phrase; Echoes found by 54, Undertow by 57, Return by 45 |
| Audio check, Lumen, recorded orchestra | 239 pass, 3 warn, 0 fail. It does not play the recipes |
| Five-minute soak, causality | pass |
| Rendered passages of each recipe | no clipping, no late or dropped notes |
| Sprites, two seeds, 150 s each | at most 113 of 192 |
| Headless Chromium (software WebGPU), each recipe forced | no console errors; arches and changed colours visible, the pull is subtle in a still |
| Bundle, minified | 305,480 bytes (298.32 KiB), 19% over 250 KiB; it was 299,547 |

## Unverified
How anything sounds or feels; the phone; the earlier landmark rising in a running game (needs a journey through two places).

## Questions for the director
1. Echoes: do the repeats read as an echo, or as a busier harp?
2. Undertow: does the bass pull, or does it sound late?
3. Return: do you recognise the theme, and does it feel changed?
