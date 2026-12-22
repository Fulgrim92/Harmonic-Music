# Luminous depth: real 3D places, light and reflection
Milestone: B (visual gate) and E (phone cost)   Status: built; visual gate and phone measurement pending
Director, 2026-12-22: "improve visual style by moving also to three.js if needed"

## Player experience
The places become solid. Trees, arches and crystals have volume and pass you with real parallax, light glows instead of washing out, the ground mirrors what stands on it, and your own light falls on the things you fly past.

## Why the old picture looked flat
Every object was a flat quad, light was added in display space (so many faint layers turned grey), nothing brighter than white could bloom, and the picture had no true darks.

## three.js: not needed
| | Now | With three.js r0.188 |
|---|---|---|
| Minified code | 286 KiB, whole game | about 840 KiB more, for the engine alone (esbuild, WebGPU renderer + TSL + bloom) |
| Look | custom WGSL | the same custom shaders, rewritten in TSL |

What was missing is depth, HDR light and bloom, not an engine. All three fit in the existing renderer. The rule in design doc §1 (no Three.js) stands.

## World effect
- **Geometry:** meshes built in code at startup (`src/gpu/meshkit.js`), drawn instanced, growing with the score's growth value. Dust, fireflies and beings stay light sprites.
- **Light:** one light direction per realm (from the horizon, so things are backlit), sky ambient, and the conductor as a moving point light.
- **Reflection:** meshes and beings are drawn a second time mirrored under the ground, which lets them through where it is wet or polished.
- **Picture:** linear HDR target, bloom chain, filmic tone curve, grain. The grade (flash, vignette, dim) moves into this last pass.
- **Camera:** the horizon leans slightly with steering and along the path. The player plane does not move, so touch stays exact.
- **Abstraction:** bodies no longer vanish in the tunnel; they turn into dark shapes edged in the chord's colours.

## Musical effect
None. All drivers are the existing score state (pulse, chord colours, growth, awakening, cues).

## Pillar check
Serves "hear it before you see it" (depth, landmarks) and "restraint" (true darks). Risk: a neon visualizer. Avoided by keeping light on few things and the lanes calm.

## Budget (estimates; the phone decides)
- Triangles: at most 1,500 per mesh, about 100k per frame with reflections.
- Passes: field, main (4x MSAA on high rungs only), 5 down + 4 up bloom passes from half size, composite.
- Code: +40 KiB minified (measured: +32.0 KiB).

## Proof and test
Mesh tests (finite, unit normals, valid indices, triangle budget), the existing suite, and before/after frames at the same seed and state from a software GPU. Frame times there mean nothing; `?bench=1` on the Poco gives the real ones.

## Kill criterion
If the Poco cannot hold 60 FPS at the medium rung, drop reflections first, then MSAA, then bloom size, before touching geometry.
