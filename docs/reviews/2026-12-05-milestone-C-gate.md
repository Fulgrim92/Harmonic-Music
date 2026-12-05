# QUALIA Milestone C: Review Packet

> **Update, later the same day:** the three failing criteria have since been built: C3 in [pause-resume](2026-12-05-pause-resume.md), C2 and C6 in [discovery-recipes](2026-12-05-discovery-recipes.md). The verdicts below are the gate run as it was; rerun the gate for new verdicts.

## Status

Milestone C is **not ready to pass**. Of 8 criteria, **0 pass, 3 fail, 0 unverified and 5 need the director**.

- **Fails:** C2 (persistent unlocks and the save/replay round-trip), C3 (no pause/resume test committed) and C6 (no discovery recipes exist).
- **Need the director:** C1, C4, C5, C7 and C8. All their objective checks passed, but each still needs listening, looking or play judgement.
- **Measurements:** every figure below comes from desktop runs (Windows 11, Node). Nothing was measured on a phone.
- **Repo state:** no project files were changed. `git status` still shows only the existing ` M README.md` and `?? docs/playtest/`.

## Criteria

| Criterion | Source | Verdict | Evidence |
|---|---|---|---|
| **C1** Choice causality: with the same seed, different choice paths give different musical structure (roles, chords or lead contour) and world changes beyond colour or filter | design §13 C; design §14 Choice causality; WORKFLOW §4 C | needs_human | `npm run causality`: "OK: all 24 intent paths differ structurally from doing nothing" (seeds 1-8). `tests/director.test.mjs`: 7/7 pass, including the choice-causality test. A scratch script compared paths A and B over phrases 0-7 using the real updateWorld, updateCues and updateScenery: 120 pairs, 0 failures. All 120 pairs differ in music structure. All 120 differ in world mote layout, 119 differ in the waiting section and 104 differ in phrase length. Realm and scenery growth never differed. Limits: intents were set directly on the director, not through the touch flow, and input was idle. The cue differences (technique, emotion) only change lighting. Whether the world *looks* different still needs the director. |
| **C2** Progression and persistence: unlocks persist across sessions and can be reused; save, reload and replay reproduces identical accepted symbolic events | design §13 C; design §14 Progression; WORKFLOW §4 C | **fail** | Not implemented. `node --test`: 225/225 pass, but no test covers progression or persistence and there is no `tests/progression.test.mjs`. localStorage holds only the tutorial and lessons "seen" flags (`src/main.js:148, 761, 765`). The director's in-memory `log` (`director.js:76, 418`) is never serialized, reloaded or replayed. Nothing saves unlocks or discovered techniques. |
| **C3** Safe pause/resume and audio stability: no clicks, overload, clipping, underruns or desync; music resumes on the committed timeline | design §13 C; design §14 Audio stability; WORKFLOW §4 C | **fail** | The pause/resume test that WORKFLOW §4 requires is not in the repo. `node --test` is 225/225, but nothing drives suspend, idle and resume or a burst of intents. DECISIONS.md:70 and :117 still list pause/resume as open. `main.js:981-993` suspends and resumes the context with no gain fade. A scratch simulation (desktop) showed: dropped, late and nonFinite all 0; max sample difference against the unpaused run 0; 213 events in identical order; max step at the resume boundary 0.00648. That result assumes the browser freezes the context while it is suspended. Real-device clicks need the director's ears. |
| **C4** Branching choices, immediate gestures and phrase-boundary commitment; a pending choice can be replaced or cancelled | design §13 C | needs_human | Director, conducting and flow tests: 18/18 pass, including "a pending intent can be replaced or cancelled before it commits". World tests: 12/12 pass. In code, `setIntent` and `cancelIntent` only touch `d.pending`, and only `nextCompiled` consumes it, at the scheduler's phrase boundary. A scratch check showed phrase 0 stayed intent null while phrase 1 compiled with the replacement intent `ornament`. The accent and gesture paths post straight to the worklet and never touch the scheduler or plans. Accent latency was not measured: 0.03 s and 0.15 s are constants in the code. Whether the feedback feels immediate needs the director. |
| **C5** Doing nothing and endless continuation: 5 min with no input forms a coherent piece with a cadence; 30 min continues with variation, bounded queues and no transport failure | design §13 C; design §14 Doing nothing, Continuation | needs_human | 30-min soak with input: queue max 27/4096; late, dropped, out-of-order and non-finite all 0; 89% distinct phrases; longest identical run 1. 30-min idle soak: queue max 25/4096, all counts 0, 78% distinct. 5-min idle soak: 96% distinct. Every reprise ends on the home chord. The last cadence is at phrase 19 (about 4:00 to 4:15, estimated). The 5:00 mark falls mid-contrast phrase. Engine and director tests: 73/73 pass. Worst audio blocks were 37.6-108.2 ms (offline desktop, possibly contended), with p99 0.19-0.33 ms. `out/listen` predates the latest commits, so fresh renders were made in the scratchpad. Coherence and natural cadences are a listening judgement. |
| **C6** Two or three distinct discovery recipes, each triggerable with a distinct musical and world result | design §13 C; design §9 | **fail** | Not implemented. Searching for recipe, discover and unlock finds only instrument patch recipes (`src/audio/patches.js`) and the awakening realm bonus (`awakening.js:46`). There is no atlas, combination mechanic or persisted unlock. DECISIONS.md:104 calls "Pad + counterpoint" a later discovery. `node --test`: 225/225 pass, but no test covers recipes. |
| **C7** Cathedral realm and the five-minute slice (Genesis, then Forest, then Cathedral with choices) playable end to end; all scores pass validation | design §13 C; design §10; design §14 Score correctness | needs_human | Director, scenery and validator tests: 26/26 pass, including requestTravel, "200 phrases ... all valid" and "texture choices unfold the cathedral". The `07-journey-5min` entry was rendered offline in the scratchpad: 27 phrases, 0 invalid, 4 warnings (not inspected). All six actions applied, and the family order was lumen > river > vault. Peak -1.4 dBFS, late 0. Seeds 2, 3 and 7 also gave 0 invalid. A build made in memory came to 236380 bytes. A dev server spawned from Node returned HTTP 200. Fetches from separate shells could not connect. Whether the slice plays end to end needs the director. |
| **C8** Playtest gate (rubric 5.3) | WORKFLOW §4 C; WORKFLOW §5.3; design §14 First contact | needs_human | `npm run check` exited 0: 225/225 tests; build 236380 bytes (92.3% of 250 KiB); causality 24/24; 5-min soak clean, 100% distinct phrases, 96% strong-beat consonance. The serve smoke test returned HTTP 200. No 5.3 playtest has been recorded. DECISIONS.md lists it as open, and `docs/playtest/2026-12-05-poco-checklist.md` is untracked with its boxes unticked. |

## For the director

1. **C8: Playtest, rubric 5.3.** In `H:\Harmony_music`, run `npm run serve` and open http://localhost:5173/.
   - For the phone, run `adb reverse tcp:5173 tcp:5173`, open the page in Chrome and use headphones.
   - Ideally use a tester who has not seen the game. Give no instructions and watch for five minutes.
   - Score each line from 1 to 5 (2 or lower means rework):
     - (a) Within 60 s, do they realise their input changes the music? Note the second it clicks.
     - (b) Can they tell the three beings apart before choosing?
     - (c) Does any choice feel punishing?
     - (d) Is there a moment of delight, and do they want to continue at the cadence?
     - (e) Put the device down for about a minute. Is doing nothing still pleasant?
     - (f) In a second run with different choices, does it feel like a different piece?
   - Record the scores in DECISIONS.md. Use `?tutorial=1` only to replay the tutorial for a returning player.
2. **C5: Listening, rubric 5.1.** Listen to two fresh renders made with seed 1 and no input.
   - `C:\Users\Christian\AppData\Local\Temp\claude\s\515918577760\scratchpad\idle-5min-lumen.wav` (5:00). Check:
     - whether it forms one coherent piece;
     - whether the reprises land as natural cadences (estimated at about 0:45, 1:45, 3:05 and 4:00-4:15);
     - whether the move from Lumen to River (about 3:10) feels natural;
     - whether it ever feels like one phrase repeating.
     It stops mid-phrase at 5:00. Judge whether that matters.
   - `C:\Users\Christian\AppData\Local\Temp\claude\s\515918577760\scratchpad\03-vault-no-input.wav` (100 s, Cathedral).
   - `npm run listen` regenerates the official pack in `out/listen`, which is out of date and will be overwritten.
   - In game: run `npm run serve`, tap start once and leave it alone for five minutes.
3. **C7: Listening (5.1) and playtest (5.3), with visuals (5.2).**
   - Listen to `C:/Users/Christian/AppData/Local/Temp/claude/s/515918577760/scratchpad/gateC/07-journey-5min.wav`. Ornament comes at 0:25, travel to Forest at 0:60, Texture at 1:50, Foundation at 2:30, travel to Cathedral at 3:05 and Texture at 3:50. Do the transitions feel earned, is each choice audible, and does the Cathedral sound like its own place?
   - Then run `npm run serve`, open http://localhost:5173/ in a browser that supports WebGPU, and play Genesis, then Forest, then Cathedral with at least six choices. Does it play end to end without getting stuck? Judge the cathedral visuals and the game feel.
4. **C1: Visual (5.2) and listening (5.1).** Run `npm run build`, then `npm run serve`. Play the same seed twice for about 8 phrases: Run A always steers to foundation (the low being), Run B always to ornament (the high being). In phrases 1-3, compare:
   - the count and height pattern of the melody lights (ornament should give more and denser motes);
   - which orchestra section waits at the corners;
   - the light effects;
   - whether the two runs sound structurally different, not just different in tone.
   Forest and cathedral scenery will look the same early on, because growth did not differ within 8 phrases. Objective diff: run `node pathdiff.mjs [seeds]` from `C:/Users/Christian/AppData/Local/Temp/claude/s/515918577760/scratchpad/`.
5. **C4: Playtest feel (5.3) and listening (5.1).** Serve the repo and open the game on a phone, then tap Start.
   - Tap Foundation, Texture or Ornament mid-phrase. Do you get an immediate accent in harmony, plus a short vibration?
   - Does the musical change arrive only at the next phrase?
   - Tap a second intent before the phrase ends. Does the new one win?
   - Tap the pending button again to cancel. The debug line should show `intent -`.
   - In the world, fly into a choice being and pull away before the lock. Does the cancel behave the same?
   - Overall: does the feedback feel immediate, and does the change read as a consequence of your choice?
6. **C3: Listening on phone and desktop (5.1), after the blocking fix below.** Run `npm run build`, then `npm run serve`, and tap to start audio.
   - (a) Pause mid-phrase (Space on desktop) and resume after about 5 s and about 60 s. Listen for clicks, and check that playback continues from the same point.
   - (b) Switch tabs or apps, lock the screen, take a call or alarm, then return. It should resume cleanly, and stay paused if it was paused before.
   - (c) Tap Pause rapidly, and press 1, 2 and 3 rapidly. Listen for clicks or crackle, and watch the late, dropped and nonFinite counts in the diagnostics panel.
7. **C2 and C6:** nothing to listen to or play until they are built.

## Blocking

- **C2: Progression and persistence (fail).** Two pieces are missing:
  - A progression store for discovered techniques and unlocks that persists across sessions and can be reused in a later journey.
  - A round-trip test, for example `tests/progression.test.mjs`. It should save state including the director's committed intent log and PRNG state, reload it, replay the intents through `src/music/director.js`, and assert that the compiled event logs are identical.

  After that, the director plays a session, unlocks something, reloads and confirms the unlock is still usable.
- **C3: Pause/resume (fail).** Add a Node pause/resume test under `tests/`, modelled on the scratch script `C:/Users/Christian/AppData/Local/Temp/claude/s/515918577760/scratchpad/pause.mjs`. It should drive the engine, scheduler and director through suspend, idle and resume plus a burst of intents, and assert:
  - no late or dropped events;
  - a bounded peak;
  - no discontinuity at the resume boundary;
  - unchanged event order.

  Optionally add a short gain fade before `ctx.suspend()` to avoid a cut click. The director's real-device listening (item 6) is still needed afterwards.
- **C6: Discovery recipes (fail).** Build two or three recipes from the design §9 table. "Pad + counterpoint" is the closest candidate, because the counter-melody already exists. Each recipe needs:
  - a trigger condition;
  - a musical effect;
  - a world effect;
  - an atlas or unlock record;
  - a seeded test asserting a distinct score difference and an unlock event.

  Then the director reviews them through listening and a playtest.

## Unverified

None of the 8 criteria has the verdict "unverified". These specific points were not checked:

- **No phone measurements anywhere.** All timings, soak figures and build sizes are desktop only. Worst-case audio blocks of 37.6-108.2 ms were seen in offline desktop runs, possibly under contention. They were not checked in real time and should be checked on a phone in Milestone E.
- **C1:** The world was not driven through the real ACTION_INTENT and ACTION_CHOSEN touch flow, and input was idle (no harmonies, responses or cue hits). Realm and scenery divergence beyond 8 phrases was not checked.
- **C3:** Real browser suspend and resume behaviour was not observed. The simulation assumes the context freezes while suspended. The cut at suspend has no fade, and whether it clicks is unknown.
- **C4:** Real accent latency was not measured; the cited figures are constants in the code.
- **C5:** `npm run listen` was not run because it overwrites `out/listen`, and the repo pack is stale. No 30-minute idle render was produced for listening.
- **C7:**
  - `npm run listen` and `npm run build` were not run in the repo, to avoid writing to `out/` and `dist/`.
  - The 4 validator warnings in the slice were not inspected.
  - The dev server could not be reached from separate shell processes, only from the Node process that spawned it.
- **C8:** No playtest scores exist.