# QUALIA

Mobile-first procedural musical exploration game. Spec: [QUALIA_design.md](QUALIA_design.md). Process: [WORKFLOW.md](WORKFLOW.md). Log: [DECISIONS.md](DECISIONS.md).

## Rules that are easy to break

- Follow the increment loop in WORKFLOW.md: design card before code, music proof before visuals, review packet before calling anything done.
- You cannot hear audio or judge visuals. Never report a listening, visual or playtest gate as passed; report evidence and mark it as needing the director.
- Anything not actually run is **unverified**. Never invent a measurement, byte size or device result. Desktop numbers are labelled desktop.
- No runtime dependencies, no engines, no downloaded assets or samples. Dev tooling only, and prefer Node built-ins (`node:test`) over installing packages.
- `src/music/` and the DSP core are pure: no DOM, no Web Audio globals, no wall clock, seeded PRNG only. The same code runs in the AudioWorklet and in Node for offline rendering and tests.
- No allocations or logging in `process()` or the frame loop.
- The audio transport is the only musical clock. Visuals read committed score state.
- Changes to design doc §1 constraints, pillars, milestone exit criteria or acceptance tests need the director's approval (WORKFLOW.md §6).
- Append to DECISIONS.md at the end of every working session.
- The saved workflows in `.claude/workflows/` run only when the director asks for them by name.
