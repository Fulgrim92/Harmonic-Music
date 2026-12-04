# Milestone 0 — Harness
Milestone: 0   Status: built

## Player experience
None directly. The director can open one page on the Poco X3 NFC, tap once, hear a placeholder phrase and see a WebGPU scene pulse with it, and read off whether the phone supports everything the game needs.

## Musical effect
Placeholder only: two four-bar D Dorian phrases (the design doc §6.1 example and an answering phrase) played by one simple sine-plus-partial voice, chosen by a seeded stub planner. Not approved material; Milestone A replaces all of it.

## World effect
A full-screen WGSL sky and horizon whose glow is driven by committed note onsets from the score, delayed by the reported output latency. Proves the score → visual path, not the art.

## Pillar check
Serves "testable by construction" (design doc §1). Risks nothing in the pillars because it is not game content.

## Budget
One render pass, one draw call, 24 voices, no dependencies. Bundle size reported by `npm run build`.

## Proof and test
| Command | Proves |
|---|---|
| `npm test` | Unit tests: PRNG, transport, score compiler, scheduler, engine, bundler |
| `npm run build` | One self-contained `dist/index.html`, exact raw / gzip / Brotli bytes |
| `npm run render` | Same DSP code renders offline to `out/*.wav`, reports sample peak and clipping |
| `npm run soak` | 30 simulated minutes: queue bounds, late events, voice counts, phrase diversity |
| `npm run serve` | Localhost server for desktop and, via `adb reverse`, for the phone |

## Kill criterion
If the hand-rolled bundler cannot cope with the module structure Milestone A needs, replace it with a dev-only bundler (esbuild) rather than bending the source to fit it.
