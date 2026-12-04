# Decision and progress log

Newest entries at the bottom. Record decisions, measured results (with environment), cuts and unverified items.

## 2026-12-04 — Project setup, workflow, design doc 1.1

**Done**

- Repository initialised; remote `Fulgrim92/Harmonic-Music` (private, empty at the time).
- Added `WORKFLOW.md`, `CLAUDE.md`, two saved Claude Code workflows in `.claude/workflows/`.
- Design doc amended from 1.0 to 1.1. No code yet.

**Design doc changes in 1.1, and why**

| Change | Reason |
|---|---|
| §1: music and DSP core must be pure modules runnable in Node | 1.0 required a 30-minute soak test, offline previews and objective audio checks but did not require the architecture that makes them possible. An agent cannot hear, so everything it can verify about the music depends on this. |
| §3: design pillars and anti-pillars | 1.0 had a priority order for engineering conflicts but nothing to settle design conflicts. |
| §3: choice economy with initial numbers | 1.0 described choices qualitatively; cadence, option count, preview time and the commitment boundary were undefined, so "playable loop" was not testable. Values are starting points for tuning. |
| §4.3: input-to-sound latency budget | Android output latency makes instant audible feedback unreliable; 1.0 assumed it. Acknowledgement is now visual and haptic first, and timing-critical tap mechanics are ruled out. |
| §13: Milestone 0 (harness) | 1.0 started with composition; bundling, size reporting, offline render and soak scripts were implied by later milestones and acceptance tests but scheduled nowhere. |
| §14: automated proxy for choice causality; new First contact and Doing nothing tests | "Different audible structures" needed a definition an agent can check; onboarding and the zero-input path were stated as goals in §3 and §10 but had no test. |
| §17: open decisions for the director | Reference phone, title, reviewers, provider use and haptics were left implicit. |

**Decisions**

- The source chat export (`Game concept analysis.pdf`, 3.3 MB) is git-ignored: its content is fully absorbed into the design doc and a binary of that size should not live in history. Remove the ignore line to change this.
- `*.wav` is git-ignored: development previews are never committed (design doc §7).

**Unverified**

- The two saved workflows have been syntax-checked but not run.

**Next**

- Milestone 0: harness.

## 2026-12-04 — Reference phone (provisional)

- Director proposed the Poco X3 as the reference phone. Recorded in design doc §17 as provisional.
- Variant confirmed by the director: Poco X3 NFC (Snapdragon 732G, Adreno 618).
- Open: its Android version, and whether Chrome on it exposes WebGPU. Chrome for Android's WebGPU support requires Android 12 or later, so this has to be checked on the actual device before it is treated as the target. Unverified.
- Expectation, not a measurement: this is a mid-range GPU behind a 1080×2400 display, so the 60 FPS target will most likely depend on rendering below native resolution and on the quality tiers in design doc §11. Milestone 0 should include a one-page WebGPU capability check that can be opened on the phone.

## 2026-12-04 — Milestone 0 harness built

**Done**

- Pure music core, pure DSP engine, AudioWorklet shell, WebGPU shell with device check, bundler, build, serve, render and soak scripts, 16 unit tests. See the [design card](docs/design-cards/m0-harness.md) and [review packet](docs/reviews/2026-12-04-m0-harness.md).

**Measured** (Node 24.22.3 on Windows 11; browser numbers from the Claude desktop browser pane, Chromium 156, desktop)

- `dist/index.html`: 27,150 bytes raw, 10,079 gzip -9, 8,608 Brotli 11. Minified: not measured.
- Offline render: sample peak −8.01 dBFS, RMS −20.6 dBFS, no non-finite samples.
- 30-minute soak: max 6 pending events, 13 voices, 0 late, 0 dropped.
- Browser: WebGPU and AudioWorklet up, 48 kHz, base latency 10 ms, output latency 40 ms, no console errors.

**Decisions**

- Bundler is a ~70-line dependency-free script with strict rules: relative named imports only, `export <declaration>` only, unique top-level names across the bundle. If Milestone A outgrows it, switch to esbuild as a dev-only tool.
- `dist/` and `out/` are generated and git-ignored. `npm run build` recreates the deliverable.
- Gain staging set so the placeholder music peaks around −8 dBFS; the soft limiter catches the rest. To be retuned with the real patches.
- Phone testing uses `adb reverse` so the phone sees `localhost` (a secure context); plain LAN http would disable WebGPU and AudioWorklet.
- Diagnostics refresh on a timer rather than per frame, so the panel stays live when frames are throttled and the frame loop builds no strings.

**Unverified**

- Frame-time percentiles (the browser pane was hidden during the run).
- Anything on the Poco X3 NFC.
- Pause/resume and backgrounding.
- The two saved Claude Code workflows still have not been run.
- Seeds 1–3 give identical first 46 seconds: the 2-phrase stub planner makes the same early choices. Expected for the stub; real diversity is a Milestone A requirement.

**Next**

- Director: run the phone check (review packet, item 1) and send the report.
- Milestone A: compose the three theme families, then the real planner, validator and three patches. Start with a design card via the `design-increment` workflow if wanted.
