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

- Director: answer §17 where possible (at least the reference phone).
- Milestone 0: harness.
