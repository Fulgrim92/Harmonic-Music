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

## 2026-12-04 (night) — Milestone A built; listening gate pending

Done autonomously at the director's request ("nightshift mode"). Full details: [review packet](docs/reviews/2026-12-04-mA-music-first.md), [design card](docs/design-cards/mA-music-first.md).

**Done**

- Three original theme families, the theory module, the strict score validator, motif transformations, local director, arranger, four procedural patches with FDN reverb, intent buttons with immediate acknowledgement, audition panel, and render / listen / causality / soak tooling. 43 unit tests.

**Measured** (desktop; see the review packet for the full table)

- Bundle 118,001 bytes raw, 36,415 gzip, 31,441 Brotli.
- Choice causality 24 of 24 paths differ.
- 30-minute soaks with and without input: 0 late, dropped or fallbacks, at most 26 of 32 voices.
- Peaks −3.5 to −5.7 dBFS in the listening pack.
- Composed music versus random baseline: motif recurrence 56–83% vs 0%; strong-beat consonance 88–100% vs 48%.

**Decisions**

- **Score format:** the director works in scale degrees and transforms skeletons before realizing pitches, so motifs can be sequenced, inverted and quoted across keys. The score contract (absolute pitches) stays the boundary every producer must pass, including the future remote composer.
- **Contract v1 additions** (design doc §6, now version 1.2): optional `chords[].beat`, chord `pitches` carry all chord tones, optional diagnostic `meta`. A clarification, not a constraint change.
- **Four patches instead of three:** the bass needed its own patch to anchor harmony, and it is the cheapest of the four. The design doc asks for three excellent ones first; the felt bass is deliberately simple.
- **Intent mapping:**
  - Foundation adds bass-driven harmonic motion (first-inversion passing chords) and raises the bass pattern level.
  - Texture reharmonizes with colour chords and thickens the pad.
  - Ornament applies melodic diminution and adds harp arpeggios.
  - Texture and Ornament together bring in the counter-line, which seeds the later "Pad + counterpoint" discovery.
- **Commitment boundary:** a pending intent commits when the next phrase is planned, which happens at most 200 ms (the scheduling horizon) before the phrase starts. A tap gives an immediate chord-tone note in the intent's own instrument, plus vibration where supported.
- **Restraint:** intent levels decay one step after 8 phrases without input; prominent layers are capped and thinned periodically; connective phrases are sparse.
- **Realms change on their own** after about 10 phrases (at a cadence) or when the player travels. This is open to the director's taste (review packet question 4).
- **Validator rule change:** chord tones of borrowed or pivot chords no longer count against mode coherence; only unexplained chromatic notes do (limit 20%). This came from a real failure in the soak test.
- **Humanization** delays onsets only (0–8 ticks), never anticipates, so notes stay on their written harmony.
- **The motif-recurrence metric** matches the motif's opening intervals within a semitone. An earlier contour-only version scored the random baseline at 67% and was replaced.

**Unverified**

- All listening judgements (the agent cannot hear).
- Phone performance and latency.
- Frame timings.
- Pause/resume in real use.
- The saved Claude Code workflows still have not been run.

**Next**

- Director: listening gate with `npm run listen` (review packet section "For the director").
- Agent, after the gate: rework anything scored 2 or lower, then Milestone B (world) per WORKFLOW.md.

## 2026-12-05 — Orchestra and MIDI (director request)

The director asked for "a proper orchestra with MIDI if needed, or solutions which use the full spectrum of music generation". Interpreted "fidi" as MIDI. Details: [review packet](docs/reviews/2026-12-05-orchestra.md), [design card](docs/design-cards/orchestra.md). Design doc now 1.3 (§7 "Orchestra and MIDI").

**Decisions**

- **Samples stay out of the game.** Design doc §1 forbids them, and bundle size and offline play depend on that rule. Changing it is the director's call, so it was not done unasked. Instead:
  - a synthesized orchestra is the built-in sound;
  - MIDI (file export and live output) is the route to sampled fidelity through the player's own DAW and libraries.
- **One synthesis model for all sustained instruments:** source-filter additive. Separate pianissimo and fortissimo spectra are cross-faded by dynamics, so brass brightens when loud. This was chosen over per-family physical models to keep one optimized inner loop and data-only instrument recipes that an authoring tool or remote composer can propose within bounds.
- **One voice per section note,** with an ensemble chorus on the section bus instead of several detuned voices per note. The cost is about a third.
- **Orchestration is a separate stage after the arranger.** Composition (notes, harmony) and instrumentation stay independent, so intents still change the composition, and the orchestrator adds who plays and how. Palettes are per realm with three tension-driven tiers. Percussion appears only at cadences, development climaxes and transitions (restraint pillar).
- **Score contract additions (v1, optional):** track `articulation` and `dynamics` breakpoints; phrase `ritardando` (0–0.35, final bar) and `space` (hall size); roles `inner` and `perc`; limits raised to 16 tracks and 44 simultaneous notes. Ritardando is compiled by warping ticks, so scheduler and engine stay tempo-agnostic.
- **Event format grew to 7 fields** (articulation), with control events for expression ramps and hall size sharing the same queue.
- **Warm-up in place:** the worklet renders every instrument once on its own engine and resets it. This removed first-appearance stutter (17 over-budget blocks to 0 on desktop). A throwaway warm-up engine was tried first and caused a later garbage-collection spike.
- **MIDI channel mapping:** one channel per instrument; if more than 15 melodic instruments appear, the rarest fold into a relative (for example "ooh" into "aah"). The highest-priority role on a channel owns its CC1/CC11 per phrase.

**Measured** (desktop): 92 tests; causality 24 of 24; 30-minute soak clean with at most 37 of 56 voices; audio block p99 0.19 ms against a 2.67 ms budget, worst 2.53 ms; bundle 164,812 bytes raw.

**Unverified:** all listening, phone CPU, live MIDI into a DAW.

**Next:** director listening (orchestral pack plus the MIDI comparison), then decide on samples. Then Milestone B.

## 2026-12-05 — Composer idioms (director request)

The director asked to "be inspired by the most famous composers and build through reverse engineering their patterns". Details: [review packet](docs/reviews/2026-12-05-composer-idioms.md), [design card](docs/design-cards/composer-idioms.md).

**Decisions**

- **Techniques, not tunes.** Each composer is represented by a documented technique turned into a rule with a test of its defining property. No melodies, hooks or scores are reproduced; this keeps the music original (design doc §6.3) and avoids pastiche of specific works.
- **Eleven idioms in two layers:**
  - Skeleton (harmony or melody, before realization): circle of fifths, liquidation.
  - Plan (counter-voice, voicing, accompaniment or bass, after the arranger and before the orchestrator): tintinnabuli, canon, chorale, suspension, planing, alberti, nocturne, additive, ground.
- **Selection by realm style, intent bias, category exclusivity, at most two per phrase, and recency damping.** The first statement of each theme only takes accompaniment and voicing idioms, so the theme is heard plainly first. Forced idioms (showcase) apply everywhere except the skeleton ones, which stay in development and variation phrases.
- **Canon picks the strictest option.** It tries the octave and the diatonic fifth at a one-bar and a half-bar delay, and keeps the variant needing the fewest strong-beat corrections. A fixed one-bar octave canon needed too many corrections in some phrases (only 4 of 7 entries exact).
- **Chorale reuses the voicing search,** with a penalty for parallel fifths and octaves, bass included.
- **Test-driven fixes:**
  - Suspension hold length was wrong when two suspensions chained.
  - Planing now skips chromatic melody notes.
  - The orchestrator's pizzicato doubling no longer drops low arpeggio notes below range.
  - The validator's arpeggio range now starts at MIDI 40 for nocturne left-hand figures.

**Measured** (desktop): 105 tests; causality 24 of 24; 30-minute soak clean; planning p99 1.9 ms.

**Unverified:**
- All listening.
- Audio-thread timing during this session (the machine was under other load; see the review packet).

**Left uncommitted on purpose:** the interactive-world files from the rewound turns (`src/game/`, `src/gpu/`, `docs/design-cards/conducting-the-world.md`, and the player-dynamics control in `src/audio/engine.js` and `src/shared/ids.js`).

## 2026-12-05 — Recorded orchestra (VSCO 2 CE) and brass band (director decisions)

The director found the synthesized orchestra "too synthetic", approved recorded samples, chose **VSCO 2 Community Edition** (Versilian Studios, CC0), and asked for a brass band too. Details: [review packet](docs/reviews/2026-12-05-sampled-orchestra.md), [design card](docs/design-cards/sampled-orchestra.md).

**Decisions**

- **Design doc §1 amended (1.4), approved by the director:**
  - samples allowed from VSCO 2 CE only;
  - shipped as a separate pack beside `index.html`;
  - the synthesizer stays as the instant-start, offline and missing-instrument fallback (choir, celesta, pads).
- **Source and build:** the source library (2.3 GB) lives git-ignored in `.samples/`, and the built pack in `dist/samples/` (also git-ignored). `npm run samples` rebuilds it with ffmpeg, which was already installed as a development tool.
- **Pitch from the audio, not only the names.** VSCO file names mix two octave conventions, timpani and piano names carry no pitch, and the glockenspiel names are an octave low (measured). Each take is checked with YIN; undetectable takes follow their folder's majority convention; the piano uses the library's mapping chart.
- **Memory over fidelity at the edges:**
  - two loudness layers for sustains, one for short notes;
  - sustains trimmed to 2.8 s with a baked 150 ms cross-fade loop;
  - storage as 16-bit at 32 kHz.

  This took decoded memory from 299 MB (first build, Float32 at 48 kHz) to 73.5 MB.
- **Soft layer set 6 dB under the loud layer:** VSCO's soft takes are true pianissimo, so with the engine's own dynamics on top, pads and melodies were 10–18 dB too quiet.
- **Recorded-voice balance lives in the engine** (per-instrument gain, brightness, role gain: lead +6 dB, counter +4 dB, pads −3 dB). The orchestrator's velocities stay tuned for the synthesizer, so both modes keep their balance.
- **Brass band as a second ensemble** with per-realm palettes and the same composition:
  - Cornet reuses the trumpet recordings, darkened; flugelhorn reuses the horn recordings (aliases, no extra memory).
  - Euphonium comes from the vibrato tenor trombone, and the basses from the tuba.
  - The cornet range includes the soprano cornet's top (MIDI 86). A lead line that fits no band instrument moves down by whole octaves rather than being split.
- **Brass arpeggios** are short notes on the main pulses only: brass do not play running harp figures.

**Measured** (desktop):
- Pack 11.75 MB download, 73.5 MB decoded.
- Tuning within ±16 cents (timpani +30).
- 125 tests; causality 24 of 24.
- 30-minute soak clean, audio block p99 0.082 ms.
- Browser loads all 19 files and plays the recorded brass band.

**Bug found by starting the server:** the dev server's `/samples/` file-name pattern lost its escape characters when written through the shell, so the server would not start. Fixed.

**Unverified:**
- All listening.
- Phone download, decode time and memory.
- Deployment of the pack (web host or APK).

**Committed along with this:** the small player-dynamics control from the rewound interactive-world turns (`CONTROL_PLAYER` in `src/audio/engine.js` and `src/shared/ids.js`), because it shares the engine file and is covered by the tests. The rest of that work (`src/game/`, `src/gpu/`, `docs/design-cards/conducting-the-world.md`) stays uncommitted.

## 2026-12-05 — Brass band as colour inside the orchestra (director decision)

The director chose "colour in orchestra" for the brass band.

- **Four colours** in `src/music/orchestrator.js`:
  - chorale: a soft band hymn replaces the pad;
  - solo: flugelhorn or cornet takes the melody;
  - low: tuba doubles the bass and a euphonium takes the counter-line;
  - fanfare: band chorale plus cornet pulses.
- **The director chooses them structurally,** with seeded probabilities tilted by realm and intent:
  - fanfare at realm crossings;
  - chorale at reprises and breathing phrases in Vault and Lumen;
  - low brass in tier-2 developments;
  - occasional solos in varied themes.

  Foundation favours low, Texture chorale, Ornament solo.
- **Kept rare:** colours are at least three phrases apart, about one phrase in five overall (measured 35 of 160). Band instruments never appear outside a colour moment.
- **The full brass-band ensemble** (`?ensemble=brass`) stays as a development and audition option only, not a player choice.
- **Measured:** 126 tests; causality 24 of 24; the five-minute journey has six colour moments (solo, solo, fanfare, chorale, low, chorale). Listening is pending.

## 2026-12-05 — Film-music emotion system (director request)

The director asked to "think of movie music to inspire us in a coherent and fluent way to change emotional switches". Details: [review packet](docs/reviews/2026-12-05-film-emotion.md), [design card](docs/design-cards/film-emotion.md).

**Decisions**

- **Emotion is a per-phrase state** (six emotions) drawn from a realm story arc and bent by intents. It is planned one phrase ahead so that build-ups precede arrivals, which a strictly phrase-by-phrase planner could not do.
- **Leitmotif transformation by mode change on the degree-space skeleton:** the same theme becomes minor and slower, or major and broader, with its contour and rhythm intact. This is the cheapest way to get the film technique of a theme that returns "changed by the story".
- **Transitions are explicit techniques** (riser, hit, drop, lift, pedal, amen), and any jump of more than half the energy range must use one. The techniques are general film-scoring practice, not quotations.
- **Restraint, after the first renders were melodramatic** (triumph every six phrases):
  - triumph at least eight phrases apart;
  - a calmer second chapter on later cycles;
  - the mediant lift at most once in six phrases and never on a theme's first statement;
  - hit percussion softened after a +2.4 dBFS pre-limiter peak.
- **Emotions may call for brass colours** (melancholy solo, triumphant low brass), within the three-phrase colour spacing.
- **Test-driven fixes:**
  - brass-band lead doublings now stay inside the lead range (the mystery register shift had pushed them below it, causing three validation fallbacks);
  - a brass solo that does not fit its range moves by an octave instead of silently not applying.

**Measured** (desktop): 136 tests; causality 24 of 24; 30-minute soak clean (peak −1.4 dBFS, 563 distinct 4-chord sequences).

**Unverified:** all listening, in particular whether the switches feel fluent.

## 2026-12-05 — Conducting the world: first playable visuals

The director asked for interaction through game elements instead of buttons, and then how to proceed with visuals. Step 1 of the visual plan is built. Details: [review packet](docs/reviews/2026-12-05-conducting-the-world.md), [design card](docs/design-cards/conducting-the-world.md).

**Decisions**

- **Visual plan, in order:**
  1. playable world interaction (done here);
  2. real places per realm (terrain, vegetation, crystal architecture, fog, lighting);
  3. score-driven visual events (emotion and film techniques);
  4. phone performance and quality tiers, plus a minifier.
- **Choices are made spatially:** three beings per phrase with fixed heights and shapes, lanes shuffled, audible previews on every bar line.
  - Only deliberate steering counts: input within the last 2.5 s. An idle player chooses nothing.
  - The selection locks 0.5 s before the boundary, ahead of the director's 200 ms commitment.
- **The melody becomes motes** spawned from the sounding phrase's lead line. Harmony is decided 150 ms ahead of the audio clock so it lands on the note.
- **The world simulation is pure and deterministic** (testable in Node with the real director and scheduler). The renderer is one pass, sky plus one instanced draw of at most 128 sprites. A new `soundingInto` gives the frame loop an allocation-free scheduler query.
- **Buttons remain only behind `?buttons=1`**; keyboard shortcuts remain for development.

**Measured:**
- 144 tests.
- Browser: the scene renders, steering selects and commits a choice, no console errors.
- `index.html` 239,299 bytes raw.

**Unverified:**
- Frame timing (the pane was hidden, so drawing was throttled).
- The phone.
- Look and feel (visual and playtest gates).

## 2026-12-05 — Realm places (visual plan step 2)

Details: [review packet](docs/reviews/2026-12-05-realm-places.md), [design card](docs/design-cards/realm-places.md).

**Decisions**

- **Places are drawn procedurally in shaders on instanced quads, with no meshes or textures.**
  - The sky pass draws ridges, mist and the ground plane in the beings' perspective.
  - One scenery draw holds up to 64 quads.
  - This keeps to the no-assets rule and stays small, about 19 KB of source for the renderer.
- **Scenery spawns in the realm that is sounding.** A realm change becomes a journey: the old place passes while the new one approaches. The sky and ground crossfade at 0.35 per second.
- **Growth follows the score.**
  - Forest and Genesis grow as the theme recurs within a realm (`phrasesInFamily / 6`).
  - The Cathedral also grows with Texture choices: pillars, then arches, then tracery and a rose window.
- **Speed is tempo:** 0.07 depth units per second at 80 BPM, scaled by the player's dynamics between 0.85× and 1.15×.
- **Shader rules learned here:**
  - Never rely on `smoothstep` with reversed edges (use `sstep`).
  - Clamp `exp()` arguments that can grow.
  - Add light linearly; only silhouettes use the sky's tone curve.
- **Review aids:** `?grow=0..1` and `?scenery=0`.

**Measured:**
- 154 tests.
- Browser screenshots of all three realms at phone and desktop sizes, no console errors.
- `index.html` 258,554 bytes raw, 101% of the minified budget, without a minifier.

**Unverified:**
- Frame timing (hidden pane; nothing on the phone).
- Realm transitions watched in the browser.
- The visual gate.

## 2026-12-05 — Score-driven visual cues (visual plan step 3)

Details: [review packet](docs/reviews/2026-12-05-score-driven-cues.md), [design card](docs/design-cards/score-driven-cues.md).

**Decisions**

- **Each film technique has one visual gesture:**
  - riser: light builds and the view closes in;
  - hit: a flash on the downbeat;
  - lift: a hue turn;
  - drop: a sudden dim that recovers;
  - pedal: a throb on each beat;
  - amen: golden warmth.

  Emotions set a frame of vignette and dim.
- **Cues are timed by the heard audio time and the phrase position.** There are no timers, so they inherit the director's rarity rules.
- **Colour cues change the realm colours before upload, never the beings.** Flash, vignette and dim come from one grade pass with fixed-function blending (`src + dst × srcAlpha`), so there is no extra render target on the phone. The pass is skipped when it is idle.
- **Readability limits:** flash at most 0.35, dim at least 0.55.
- **Review aid:** `?cue=<technique>`.

**Measured:**
- 162 tests.
- Browser: riser across one phrase in screenshots; recorded hit flash 0.30 at phrase starts, decaying to 0.006 after 2 s; no console errors.
- `index.html` 266,456 bytes raw.

**Unverified:**
- Whether a cue is in step with what is heard.
- Frame timing.
- Lift, drop, pedal and amen in the browser.
- The visual gate.

## 2026-12-05 — Tutorial in the world, effects and a fuller environment

Details: [review packet](docs/reviews/2026-12-05-tutorial-effects-environment.md), [design card](docs/design-cards/tutorial-and-effects.md).

**Decisions**

- **The tutorial is the first minute of play,** with no screens or buttons. One line at a time, and the world rings what the line names. Steps end on the action and give up after a while. It runs once (`localStorage`); `?tutorial=1` and `?tutorial=0` override.
- **First-time captions explain each being's musical effect** after it is chosen, and the first gate. Steps pause while a caption is up, so no line is skipped.
- **Effects are bound to musical moments:** sparks on the chosen downbeat, ripples on the harmony note's own frame, and a trail for gesture.
- **The environment is layered:** air, ground detail, scenery, landmarks, sky features and shafts.
  - **Continuity:** the next realm's landmark rises on the horizon before the journey.
  - **Music:** scenery light breathes with note onsets.
  - **Within budget:** scenery quads at most 96, everything else analytic in the sky shader.
- **Every piece of a scenery row shares one depth,** so the ring stays in drawing order.

**Measured:**
- 169 tests.
- Browser: the tutorial advances on steering; screenshots of all three realms; no console errors.
- `index.html` 283,533 bytes raw.

**Unverified:**
- Frame timing. The sky shader is heavier; the phone measurement is now the priority.
- Effects, foreshadowing and the later tutorial steps watched live.
- The playtest and visual gates.

## 2026-12-05 — Phone performance groundwork: lean sky, graphics levels, minifier

Details: [review packet](docs/reviews/2026-12-05-performance-tiers.md), [design card](docs/design-cards/performance-tiers.md).

**Decisions**

- **Realm and landmark blocks in the sky shader run only while visible** (uniform branches). No visual change.
- **Three graphics levels** (render scale 0.75/0.6/0.5, scenery thinning, sky detail). The game starts high and only ever steps down, one level per 2 s window with more than 20% of frames over 20 ms, waiting 4 s between steps. It never steps up, so it cannot flicker. `?gfx=` pins a level. Graphics level is separate from audio economy (`?quality=0`).
- **Thinning only touches atmosphere** (air, ground detail, fireflies), never beings, motes, the conductor, trees, arches or shards.
- **Own minifier instead of a dependency:** comments and whitespace only, no renaming. It is proven by token-stream equality and bit-identical worklet audio. Renaming is left for later if size ever needs it.

**Measured:**
- 179 tests.
- Minified `index.html` 196,448 bytes (76.7% of 250 KiB); unminified 287,450.
- Browser: all three levels render without errors.

**Unverified:**
- All frame timing (the pane was hidden, rAF throttled).
- The Poco.
- The automatic step-down in a real browser.
- The visual gate for the low level.

## 2026-12-05 — Awakening, stars you make, journey rush

Details: [review packet](docs/reviews/2026-12-05-awakening.md), [design card](docs/design-cards/awakening.md).

**Decisions**

- **Gradual progression is one hidden value, awakening, driven only by musical acts:** phrases, harmonies (capped per phrase, so chasing every light is not faster than playing along), choices and new realms. It never falls in a session. No meters or unlock messages.
- **Mist to Radiant changes only the place:** colour saturation, fog distance, and which sky features show. Beings, motes and the conductor are never muted.
- **Harmony notes become stars:** placed by pitch and launched on the note frame. They are drawn behind the scenery in a separate sprite draw, so trees cover them.
- **Journeys rush into the arrival** from the transition phrase's own position (score time), then settle. Scenery speed is up to 4×.
- **Each session starts in the mist.** Persistence is an open question for the director.

**Measured:**
- 188 tests.
- Pacing with a perfect scripted player: Dawn 37 s, Bloom 100 s, Radiant 186 s.
- Minified build 202,768 bytes (79.2%).
- Browser: Mist, Bloom and Radiant with rush render without errors.

**Unverified:**
- Stars seen live.
- The rush in a real transition.
- Frame time.
- The visual and playtest gates.

## 2026-12-05 — Synesthesia: the world dissolves into the colours of the harmony

Details: [review packet](docs/reviews/2026-12-05-synesthesia.md), [design card](docs/design-cards/synesthesia.md).

**Decisions**

- **Colour is harmony:** pitch class goes to hue around the circle of fifths, and the three colours of the field are the sounding chord's tones at the heard tick. Key changes and drones are therefore visible.
- **Abstraction is the end of the awakening, not a mode:** the session starts as a muted place and dissolves into pure colour as the player makes music (0.15 to 1). `?abstract=` pins it.
- **The field is distinct colour zones plus marbled contour lines, mirrored around the path.** Plain blends of chord colours turned grey-brown and were rejected.
- **Beings, motes and the conductor never change colour or shape;** only the place dissolves.

**Measured:**
- 193 tests.
- Minified build 205,814 bytes (80.4%).
- Browser: abstraction 0.6 and 1 render without errors; the palette follows chord changes.

**Unverified:**
- Frame time (the field adds about 5 noise lookups per sky pixel).
- The visual and playtest gates.

## 2026-12-05 — Lean colour: the abstract picture at a phone's price

Details: [review packet](docs/reviews/2026-12-05-lean-colour.md), [design card](docs/design-cards/lean-colour.md). Director: "Integriere all" (six techniques from shipped mobile games).

**Decisions**

- **Replace, don't layer:** both pictures are paid for only during the hand-over (abstraction 0.85–0.97). Above that only the colour field and a plain gradient are drawn.
- **The colour field is split:** the smooth flow values are rendered at low resolution from baked noise, and the sharp contour lines are made per screen pixel. The ground's reflection reuses the same values.
- **Readability by brightness:** the field is 40% darker in the lanes on the ground and, after the director's "do both", in a soft window around the vanishing point where the beings first appear. This is a visual change, pending the director's eye.
- **Measure per feature:** `?off=` switches and a `?bench=1` table with GPU timestamps where available. Budgets in ms are targets until the Poco fills them in.
- **Resolution recovers:** a six-rung ladder that drops resolution before detail and steps back up with a doubling back-off. This supersedes "never steps up" from the performance-tiers card.

**Measured:**
- 202 tests.
- Minified build 216,615 bytes (84.6%).
- Desktop GPU (AMD RDNA 2): field pass under 0.1 ms; main pass 0.75 ms at abstraction 0.6 and 0.45 ms at 1.
- Browser: three realms and the low rung render without errors.

**Unverified:**
- Everything on the Poco, including whether Android Chrome offers GPU timestamps.
- The visual gate: sharpness of the low-res field, the hand-over, the lane darkening.

## 2026-12-05 — Flow and the kaleidoscope tunnel

Details: [review packet](docs/reviews/2026-12-05-flow-and-tunnel.md), [design card](docs/design-cards/flow-and-tunnel.md).

**Decisions**

- **Rhythm-game grammar, QUALIA's look:** approach rings, accuracy, combo, ribbons (sliders), cursor trail, kiai. No numbers, grades or text, and no borrowed visuals.
- **Deliberate musical influence:** the side you meet a note from picks the voice (above bright, below warm); how centred you are sets the touch (marcato and louder, or legato and softer); the combo adds voices (4, 8). Every voice is a chord tone of the heard chord.
- **Combo sets the pace:** the journey runs up to 60% faster and eases back over about 2 s after a miss. Pace is visual travel only; tempo and the score are untouched, and the transport remains the only clock.
- **Rate of success sets the emotion:** the composer's emotion moves one rung per phrase along melancholy, mystery, serene, wonder, tension, triumph. Success builds through risers into triumph (every 4 phrases at best while flowing); failure sinks into melancholy. Neutral mood leaves the music bit-identical. An idle listener is not failing.
- **Feedback on three timescales:** note, streak and rate, each heard and seen.
- **The background is a space you are inside:** a six-sided kaleidoscope tunnel with a mesh of light, converging where the beings come from, leaning with your steering.

**Measured:**
- 214 tests, including a music proof that mood +1 builds to triumph through risers and mood −1 sinks to melancholy within 3 phrases.
- Minified build 222,924 bytes (87.1%).
- Browser: the tunnel renders in two realms without errors.

**Unverified:**
- The listening gate: is the build earned, are the above and below voices distinct?
- The playtest: reachability of centred catches, comfort with the pace.
- Live dragging in the browser.
- Poco frame time.

## 2026-12-05 — Conducting play: a challenge that fits you, cues, call and response, and the pull to keep playing

Details: [review packet](docs/reviews/2026-12-05-conducting-play.md), [design card](docs/design-cards/conducting-play.md).

**Decisions**

- **Adaptive density** follows the mood once per phrase: more and wider melody lights, then a second stream (counter-melody or arpeggios), for a flowing player; only the strong notes for a struggling one. It is never shown as difficulty.
- **Cues use a new player-owned presence control** in the DSP core (`CONTROL_PRESENCE`), separate from the score's expression. One section waits per phrase; a missed cue means a soft self-entry on bar 3, so the music never waits and never goes empty.
- **Call and response** takes the phrase's last full bar at most every third phrase, only while the player is playing, and never depends on skill. The violins echo the answer over the next phrase.
- **Engagement through mastery, anticipation and surprise:** near misses, milestone flourishes chosen by the seeded PRNG, and a session-best chime with a golden trail. No timers, penalties, streak loss outside play, or come-back pressure.
- **Section corners stay out of reach of the beings,** so a cue never makes a choice by accident.

**Measured:**
- 221 tests, including the offline presence render and the minified worklet still bit-identical.
- Minified build 233,887 bytes (91.4%).
- Browser: live drag, the waiting section and a self-entry seen, no errors.

**Unverified:**
- Listening (cue fullness, the response as an answer, the echo, the flourishes).
- Playtest (reachability, discoverability: the tutorial does not teach cues or responses yet).
- Poco frame time.


## 2026-12-05 — Conducting lessons: teaching the cue and the answer in the world

Details: [review packet](docs/reviews/2026-12-05-conducting-lessons.md), [design card](docs/design-cards/conducting-lessons.md).

**Decisions**

- **Taught at the music's moment, not as tutorial steps:** a waiting section and a quiet bar come when the score decides, so each lesson is one line the first time its moment comes, after the first-minute tutorial.
- **The lesson line wins** over captions and feedback lines, because the offline timing run showed the cue line otherwise arrived after bar 2.
- **Restraint:** the cue is asked at most 3 times, the answer at most 2, then never again.
- **Own `localStorage` key** (`qualia.conductingTaught`), so players who finished the old tutorial still learn both once.

**Measured:**
- 225 tests; lines arrive 3.1 to 3.4 s ahead of their moment offline.
- Minified build 236,380 bytes (92.3%).
- Browser (desktop): the lesson sequence for an absent player, no errors.

**Unverified:** the playtest (readable and actionable in time on a phone); the rung section light on screen; Poco frame time.

## 2026-12-05 — Milestone C gate check and the Poco checklist

Details: [gate packet](docs/reviews/2026-12-05-milestone-C-gate.md), [Poco checklist](docs/playtest/2026-12-05-poco-checklist.md).

**Gate result (desktop evidence only):** milestone C is **not ready to pass**. Of 8 criteria, 0 pass, 3 fail, 5 need the director.
- **Fail C2:** no persistent unlocks and no save, reload and replay round-trip.
- **Fail C3:** no pause/resume test committed. A scratch simulation was clean, but suspend has no gain fade.
- **Fail C6:** no discovery recipes (design §9) exist.
- **Need the director:** C1 causality, C4 commitment, C5 idle and continuation, C7 cathedral and the five-minute slice, C8 playtest. All their objective checks passed (225 tests, causality 24/24, 30-min soaks clean, slice 0 invalid scores).

**Decision:** README status now says milestone C is under review (it still said A).

**Unverified:** everything that needs ears, eyes or a phone. The listening renders the gate made sit in the session scratchpad and may be cleared; `npm run listen` regenerates the official pack.

## 2026-12-05 — Safe pause and resume (gate C3)

Details: [review packet](docs/reviews/2026-12-05-pause-resume.md).

- **Decision:** pausing fades the output over 50 ms (10 ms time constant) through a main-thread gain stage, then suspends; resuming fades back in. A request sequence number stops rapid toggles from racing. The DSP core is unchanged.
- **Measured:** 227 tests, including the new pause/resume test (sample-identical after 60 s and 5 s pauses with intent bursts; no late or dropped events); desktop browser toggling consistent, no errors; 237,075 bytes (92.6%).
- **Unverified:** clicks by ear on the phone and desktop; app switching and calls on the Poco.

## 2026-12-05 — Discovery recipes, the atlas and a saved journey (gates C2 and C6)

Details: [review packet](docs/reviews/2026-12-05-discovery-recipes.md), [design card](docs/design-cards/discovery-recipes.md).

**Decisions**

- **Three recipes from design §9, made of the player's own acts:** Counterpoint (crystal + star → canon; a woven braid), Mirror (an answer while the star sounds → inversion; mirrored lights and echo), Opening (low orb + held swell into a reprise → suspensions; the tunnel opens for one bar).
- **Always works, discovered once:** the combination is never random. The first time is named and saved to a versioned atlas; the pause screen shows names and clues.
- **Reuse:** discovered recipes join the composer's repertoire in development phrases, from a separate seeded stream, so an empty atlas changes nothing.
- **Restraint:** one per phrase, never in transitions or connectives, the same recipe at most once in 3 phrases (measured: it had been 36% of phrases for an alternating player).
- **Save and replay:** the director logs every planning input per phrase; a saved journey replays to identical events. The last journey is kept in `localStorage`; no replay or export UI yet.

**Measured:**
- 240 tests; 3,600 phrases unchanged against the previous director when no recipe fires.
- Replay identical over three 70-phrase journeys.
- Desktop browser: a live discovery, atlas saved, pause atlas shown, no errors.
- 246,315 bytes (96.2%).

**Unverified:** listening (canon, mirror, suspensions), visuals (braid, opening), the playtest (are clues enough), Poco.

## 2026-12-05 — Gliding play (first pass)

Details: [design card](docs/design-cards/gliding-play.md).

**Decisions**

- **Director's request:** the pressing did not fit the gliding, and the flow was monotonous and hectic. The answer adapts principles from rhythm, on-rails music and gliding games.
- **Melody as one path to ride:** a soft magnet, and generous capture that grows with flow.
- **Legato harmony:** a string and choir voice tied note to note replaces the plucks.
- **Phrase role sets what is asked:** connective and transition phrases have no path, contrast only its first half, and nothing within 1.5 bars of a choice.
- **The whole orchestra is drawn from the score:** bass rings, a chord sky and arpeggio drops.
- **Calmer feedback:** approach rings, near misses, sparks and the braid were removed; the pace boost is at most 25% (was 60%).

**Measured:**
- 240 tests pass.
- Desktop browser smoke check: plays, path beads visible, no console errors.
- 251,138 bytes minified with the menu below (98.1% of budget).

**Unverified / pending:** music-proof tests for the path follower and the performance sprites; tuning of sizes and placement; listening, visual and playtest gates (director).

## 2026-12-05 — Main menu and phone delivery

**Director:** "id like to test on the phone … a apk i can pull from git updates from … a main menu too for the play/update buttons". The hosting option chosen was "Public game site".

**Decisions**

- **Main menu:** title, Play, Check for updates, Replay tutorial, and the build label. The build injects `BUILD_INFO` (commit and date) and writes `dist/version.json`. Update compares the two and reloads with `?v=<commit>` to get past caches.
- **Public site repo:** `Fulgrim92/qualia-play`. `gh-pages` holds the page, `version.json`, the manifest (linked only in the published copy; the build stays one self-contained file), procedural icons and the sample pack; `main` holds the Android wrapper. The source stays private.
- **Publishing:** `npm run deploy` (`scripts/deploy.mjs`) publishes. CI in this repo runs it on every push to main (`.github/workflows/publish.yml`), using a write deploy key in secret `SITE_DEPLOY_KEY`. The sample pack is uploaded only from the director's machine; CI keeps it.
- **Android:** a Trusted Web Activity (androidbrowserhelper `LauncherActivity`) opens the site in Chrome's engine, for WebGPU and AudioWorklet support; it runs portrait and immersive.
  - It is built and signed in the public repo by its `apk` workflow and attached to the `android` release.
  - The signing key is in git-ignored `.keys/`; its password is a repo secret, never committed.
  - The game updates from the site, so the APK only needs reinstalling when the wrapper changes.
- **Not done:** Digital Asset Links. Without `https://fulgrim92.github.io/.well-known/assetlinks.json` (a second public repo, `Fulgrim92.github.io`), the app shows Chrome's URL bar. Fallback: Chrome's "Add to Home screen".

**Measured:** CI publish green; the site is live and serves the sample pack (desktop browser: menu, "Up to date", 16 samples 200, no new console errors); APK workflow green after two fixes (the setup-android step dropped, versionCode parsed), `qualia.apk` 456,169 bytes on the `android` release.

- **Digital Asset Links (director: "Yes, create it"):** the public repo `Fulgrim92/Fulgrim92.github.io` serves `/.well-known/assetlinks.json`, which ties package `io.github.fulgrim92.qualia` to the signing certificate's SHA-256, plus a redirect from the root to the game.
  - Measured: served with 200 and `application/json`; Google's statements API lists it; the released APK's certificate has the same SHA-256.
  - If the signing key ever changes, this file must change too.

**Unverified:** the APK on the Poco (install, WebGPU, audio, and that full-screen verification succeeds so no URL bar shows).

## 2026-12-06 — The Infinite Score (design proposal, nothing built)

Details: [design card](docs/design-cards/infinite-score.md).

**Director:** "more play elements based on the references which fit the infinite theme … more variety in the music itself to be switched up based on the play elements. This can include all genres of music … a fitting experience visually."

**Proposed (not decided):**
- **Style as three cards over the same score:** Pulse (rhythm and feel), Band (timbre), Colour (harmony dialect). Genres are named combinations; other combinations are fusions. The lead's degree sequence never changes.
- **Play elements:** gates that swap one card per turn, leaning (how you played decides what the gates offer), sway, sweep, stillness, a layer-removing being, bloom, echoes.
- **Journey:** an endless spiral of turns, each ending in a bloom, a rest (save point) and gates.
- **Visuals:** Pulse sets motion, Band sets material, Colour sets palette and architecture; gates as windows, sky rings, the dive, a constellation atlas.

**Open, the director's:** the 250 KiB target (cannot hold this design), synthesis-only instruments outside the orchestra or a second CC0 library, wave-1 scope, and where this sits among the milestones.

## 2026-12-06 — Pulse cards and the drum kit (Infinite Score, increment 1)

Details: [review packet](docs/reviews/2026-12-06-pulse.md), [design card](docs/design-cards/pulse.md).

**Director:** "Yes" to raising the 250 KiB target and starting with Pulses and the drum kit, music only. Design doc §1 carries the amendment; no new figure is set yet.

**Decisions**

- **A pulse is applied after planning:** bass style, a swing time warp on all pitched notes, and a drum part. Melody pitches, harmony and form never change.
- **Five pulses:** straight (bit-identical to before), drift, swing, four on the floor, half-time. Drums rest in connective and transition phrases and in drops.
- **The journey is the same under every pulse:** the director advances its random stream as the straight phrase would and realizes the pulse's phrase from a copy.
- **Kit:** five synthesised patches from existing synthesis kinds; no engine code change, no samples.
- **Validator:** track limit 16 → 22.
- **Defaults taken where the director has not decided:** synthesis only outside the orchestra; wave 1 as proposed in the parent design.

**Measured (desktop):** 257 tests; every pulse validates in every family; the melody is identical across pulses; offline peak −6.0 to −4.0 dBFS, at most 21 voices; 256,599 bytes minified (100.2% of the former target).

**Unverified:** listening (each feel, the kit's quality, tempo for four on the floor); the Poco.

## 2026-12-06 — The audio check: measuring what the agent cannot hear

Details: [review packet, update section](docs/reviews/2026-12-06-pulse.md).

**Director:** asked how the agent could validate audio; "Ok" to building measurement checks and spectrograms.

**Decisions**

- **`npm run audio-check`** (development tooling, Node built-ins only): renders with the game's own engine, then measures the audio against the score. Drum hits present and on time; swing ratio; melody pitch; balance per role; clipping, clicks, DC, dropouts; the kit's tone against typical ranges. Writes `out/audio-check/report.md` with spectrogram pictures the agent reads.
- **Status words:** FAIL = the audio contradicts the score or is defective; WARN = outside a typical range, someone should listen.
- **It is evidence only.** WORKFLOW.md step 6 now asks for it on anything that changes the sound; listening gates stay the director's.
- **Not built:** a local listening model (for genre and timbre similarity). Worth adding when Bands and Colours arrive.

**Found and fixed by its first run:** the kick had no pitch fall and lasted 0.08 s (now 147 → 51 Hz, 0.13 s); swing drums were 21 dB under the music (now 14.9); the four-on-the-floor bass was 10 dB quieter than the straight bass (now level with it).

**Measured (desktop):** 261 tests; audio check 83 pass, 0 warn, 0 fail on Lumen with the recorded orchestra; 256,764 bytes minified.

**Unverified:** everything by ear, as before; the Poco.

## 2026-12-15 — Bands and Colours (Infinite Score, increment 2)

Details: [review packet](docs/reviews/2026-12-15-bands-and-colours.md), [design card](docs/design-cards/bands-and-colours.md).

**Director:** "continue". Increment 1's listening gate is still open; this increment was built on it without a verdict.

**Decisions**

- **Band** replaces the orchestrator for a phrase: combo or machine, seven synthesised instruments, no engine change. **Colour** (in code: dialect) respells chords before voicing, only where no melody note loses its chord and added tones are in the key.
- The plain game (straight, orchestra, romantic) stays bit-identical; form and melody are the same under all 45 styles.
- Validator: dynamics breakpoints 32 → 64 (the machine's pad dips on every kick).
- The audio check gained the five named styles, a bass-against-melody rule and a phone-speaker rule.

**Measured (desktop):** 281 tests; audio check 140 pass, 0 warn, 0 fail; 265,500 bytes minified (259.28 KiB).

**Unverified:** all listening; the Poco. Known: the ii-V split fires in 2% of phrases, and Modal is mild on themes that already use ninths.

## 2026-12-15 — Gates and turns (Infinite Score, increment 3)

Details: [review packet](docs/reviews/2026-12-15-gates.md), [design card](docs/design-cards/gates.md).

**Director:** "Yes, start the gates".

**Decisions**

- A turn ends in the existing connective phrase, which becomes a full rest with a fork of two, later three gates. Each gate swaps one card; passing between changes nothing and leaves the journey bit-identical.
- Offers: the least heard cards first, from a seeded stream, until leaning exists.
- Gates are heard before they are reached: two bars of their card from their side. Engine: notes can carry a seat; a seated note is attenuated evenly instead of played softer, because instruments react very differently to soft playing.
- **Deviation from the parent design:** a Pulse's tempo feel glides over up to three phrases (at most 4% each; more phrases when moving between extremes) instead of ramping inside the transition bar, which would pull the bar grid that cues and previews use.
- Validator: track limit 22 → 23 for the band handing over.
- Review aids: `?fork=1`, `?fork=3`.

**Measured (desktop):** 291 tests; audio check on Lumen 156 pass, 0 warn, 0 fail; 277,761 bytes minified (271.25 KiB).

**Unverified:** listening, readability of the signs, play feel, the Poco. **Open:** the audio check's melody pitch reading is unreliable with the recorded orchestra in River and Vault (there before this increment).

## 2026-12-15 — Sway, Sweep, Stillness, the dim being (Infinite Score, increment 4)

Details: [review packet](docs/reviews/2026-12-15-sway-sweep-stillness.md), [design card](docs/design-cards/sway-sweep-stillness.md).

**Director:** "Yes, start them".

**Decisions**

- Sway counts any steady weaving between 0.4 and 2.6 beats per turn; the music supplies the timing. Only in pulses with a beat.
- A sweep's height is pitch and its order is the player's, so the run is shaped, not just triggered.
- Stillness needs steering first and ends by itself after four bars, so listening is never punished. Waiting at a section or moving onto a being is not stillness.
- The dim being takes the layer built up most for four phrases, and comes only when there is one.
- The three gestures are live playing (not saved); the dim being is part of the journey.
- Engine: presence 0 means silence.

**Measured (desktop):** 300 tests; audio check on Lumen 196 pass, 0 warn, 0 fail; 292,826 bytes minified (285.96 KiB).

**Unverified:** listening, play feel, the Poco.

## 2026-12-22 — The turn: choices that count, a peak you set off

Details: [review packet](docs/reviews/2026-12-22-the-turn.md), [design card](docs/design-cards/the-turn.md).

**Director:** "Build both together".

**Decisions**

- Room for four layers, two of a kind. A fifth takes the place of the oldest; nothing decays within a turn; the rest clears them.
- Shapes come every second phrase, and only those that would add something.
- The reprise and triumph are kept for the peak (except a theme's first statement). The player sets it off by steering into the light of a full ring; otherwise a gentle one comes by itself.
- Nothing drains the ring, it has no number and it is not saved.
- Running figures (Alberti, nocturne, additive) belong to the second Ornament; before, they often hid what a pick had changed.
- A director option, off by default, so older journeys replay exactly. No shader changes, to stay clear of the visual overhaul.
- Review aids: `?peak=1`, `?turn=0`.

**Measured (desktop):** 312 tests; 99% of scripted picks change what is played; every turn peaks before its rest; audio check on Lumen 219 pass, 2 warn, 0 fail; 302,977 bytes minified (295.88 KiB).

**Unverified:** listening, play feel, the look, the Poco.

## 2026-12-22 — The Sound Smith: strikes and gathers

Details: [review packet](docs/reviews/2026-12-22-sound-smith.md), [design card](docs/design-cards/sound-smith.md).

**Director:** "See if we can use the sound tool I have been building for you in the other project (equilibrium eternal) and use this for the style".

**Decisions**

- The tool's synthesis, recipes and rules are rewritten in JavaScript and run in the game; the tool itself (Python, tied to the other game's data) is not a dependency.
- Its recordings are not used: §1 allows VSCO 2 CE only, and the Sonniss licence forbids passing sounds on loose. Using finished mixes would need the director's approval.
- One pair of sounds per band (light, wood, electricity): a strike on arrivals and new style cards, a gather before arrivals and new realms. They are score events on the chord's root.
- Rendered at startup and played by the existing sampler; no engine change. Validator track limit 23 → 25.

**Measured (desktop):** 320 tests; audio check on Lumen 196 pass, 0 warn, 0 fail; every other note identical over 2,160 phrases; 305,025 bytes minified (297.88 KiB).

**Found, not fixed:** the timpani often plays another chord tone than the root it is meant to (`rootAt` in `src/music/orchestrator.js` reads sorted pitches). Fixing it changes the plain game's sound.

**Unverified:** listening, the Poco. **Next:** the director's ear; then perhaps the drum kit.

## 2026-12-22 — Luminous depth: the visual overhaul

Details: [review packet](docs/reviews/2026-12-22-luminous-depth.md), [design card](docs/design-cards/luminous-depth.md).

**Director:** "improve visual style by moving also to three.js if needed".

**Decisions**

- **No three.js.** What was missing was depth, HDR light and bloom, which the own renderer now has. three.js would add about 840 KiB to a 286 KiB game, and the shaders would still have to be written. Design doc §1 is unchanged.
- Scenery is real geometry built in code; reflections are a second, mirrored draw; bodies stay visible in the tunnel, edged in the chord's colours.
- One file per realm (`src/gpu/realm-*.js`): sky, ground, landmark, meshes, material. `LOOKS` moved to `src/game/looks.js` and is read as linear light.
- Quality rungs gained a sample count: 4x antialiasing on the two high rungs only.

**Measured (desktop, software GPU):** 302 tests; no shader errors; 325,587 bytes minified (317.96 KiB).

**Unverified:** the look, motion and comfort (director); frame time and the packed HDR format on the Poco.

**Second pass (director: "improve further and also the style"):** gentler chord colours, silk instead of contour loops in the tunnel, an awake start menu, looks for the turn's light, ring and peak. Details in the same review packet.

## 2026-12-22 — Blooms, gates that answer, pieces to keep

Details: [review packet](docs/reviews/2026-12-22-the-turn.md) (second pass), [design card](docs/design-cards/blooms.md).

**Director:** "improve further and also teh style".

**Decisions**

- Ideas 3 to 5 of the gameplay proposal are built, on the same branch as the turn. The style half is PR 2's second pass, merged here with PR 1, so there is one build to judge.
- A bloom needs two kinds doubled, which fills the band: specialise and get something new, or spread and get the full band.
- One gate per fork answers the player's layers; the others stay the least heard.
- A piece is a journey plus a phrase range, so it replays from the seed instead of storing sound.
- The light and the shapes alternate; before, a full ring ended all building.

**Measured (desktop):** 343 tests; audio check on Lumen 218 pass, 3 warn, 0 fail; 361 KB minified.

**Unverified:** listening, play feel, the look, the Poco. **Open:** the size budget (250 KiB) is exceeded by 41%.

## 2026-12-22 — The dial: turning the phone

Details: [review packet](docs/reviews/2026-12-22-the-turn.md) (third pass), [design card](docs/design-cards/dial.md).

**Director:** "can we add some elements in which we assess the rotation of the phone".

**Decisions**

- Rotation is judged at bar lines (the dial) and felt all the time (leaning tips the balance and the view). It is always extra: no sensor, no switch or no wish to turn costs nothing.
- Measured from where "up" is, not from the compass or the raw angles, so it works however the phone is held.
- Marks stay within 30 degrees, below the point where screens usually flip.
- The dial never shares a phrase with shapes, the light, gates or a sweep.

**Measured (desktop):** 350 tests; audio check on Lumen 227 pass, 3 warn, 0 fail; 368,311 bytes minified.

**Unverified:** everything on a real phone; listening, comfort, the look.

## 2026-12-22 — The first two minutes, without words

Details: [review packet](docs/reviews/2026-12-22-first-two-minutes.md), [design card](docs/design-cards/first-two-minutes.md).

**Director:** "Do all", to a list with "a clear first two minutes: teach the ring, the peak and the dial through play, without text".

**Decisions**

- A guide of light shows the gesture instead of a line of text. This returns to design doc §3, "no text tutorial".
- One thing at a time: sections, answers, sweeps, breakdowns, the dim being and the travel ring wait until the first rest.
- The ring's pace in the first turn follows the phrases, so a beginner reaches the light. The music and the director's rules are unchanged; journeys replay as before.
- The dial stays extra: without a sensor it never comes and nothing waits.
- The lesson "reach higher to swell" is dropped; reaching for the sun does it.

**Measured (desktop):** 354 tests; a copying beginner sets off the peak at about 1:44; 374 KB minified.

**Unverified:** whether people understand it; the look; the Poco.

## 2026-12-22 — The timpani: on the root, and in tune

Details: [review packet](docs/reviews/2026-12-22-timpani.md).

**Director:** yes to fixing "the timpani often don't play the root note of the chord".

**Decisions**

- The root comes from the chord symbol, never from a plan's sorted pitches. The chord timeline now carries it (`root`).
- A roll follows a chord change under it instead of holding its first note.
- The recorded drums were also mistuned by 40 to 85 cents in the range used. Corrected when the pack loads, not in the pack: the source recordings are only on the director's machine, and the published files stay valid.

**Measured (desktop):** 352 tests; audio check on Lumen 239 pass, 3 warn, 0 fail; recorded timpani within 5 cents; all other notes identical over 2,160 phrases; 368,677 bytes minified.

**Found, not fixed:** gates leak their bass and colour chord from the wrong root in the same way (`leakBeat`, `src/music/gates.js`).

**Unverified:** listening; cue and preview notes in a browser (taps were checked).

## 2026-12-22 — Phone speed

Details: [review packet](docs/reviews/2026-12-22-phone-speed.md), [design card](docs/design-cards/phone-speed.md).

**Director:** "Do all in swarm mode and as many threads as you need" (item 1, phone speed).

**Decisions**

- 60 pictures a second on 120 Hz screens: half the work and heat, so the picture can stay sharper. `?fps=max` undoes it.
- Solid things are drawn first, the sky last, kept apart by slices of the depth range.
- Long loading work runs in slices instead of a worker, which the one-file build would need a second script for.
- The quality ladder jumps by measured cost, remembers its rung per device and has a new lowest rung.
- The build shortens local names. Property names stay, because saved data and messages use them.

**Measured (desktop):** 372 tests; 277,228 bytes minified (270.73 KiB), 8% over 250 KiB.

**Unverified:** every phone speed; whether 60 feels as good as 120. **Fixed:** the bench could not be started on a phone.

## 2026-12-22 — Phone speed, second pass

Details: [review packet](docs/reviews/2026-12-22-phone-speed.md) (second pass).

**Director:** sent the bench table from the phone.

**Decisions**

- Four-sample antialiasing only on the very top rung; edge smoothing in the composite everywhere else. It cost about 10 of 25 to 29 ms.
- Shader noise reads a baked table. The shapes of hills, clouds and stars change once; they were already different from GPU to GPU.
- Reflections stay: on the phone they cost almost nothing.

**Measured (phone, before this pass):** 24.7 to 28.8 ms GPU per picture with everything on, 16.0 without four samples.

**Unverified:** the phone after this pass.

## 2026-12-22 — A collection to finish, a piece to send

Details: [design card](docs/design-cards/collection-and-sharing.md), [review packet](docs/reviews/2026-12-22-collection-and-sharing.md).

**Director:** "Do all", to the list that held "a collection of the nine secret peaks that shows which ones you still have to find, and a way to share a piece you made".

**Decisions**

- No server: a link carries the seed and the choices behind the `#`; the friend's game composes the same notes. A fingerprint tells when a later version composes differently.
- An audio file is rendered on the phone by the worklet's own source in a Worker, so the engine is not bundled twice.
- Twelve pieces as before, but the newest piece of each found peak never makes room.
- The player's mood is recorded in hundredths, one byte in a link. Pieces kept before replay and share exactly.
- Listening never adds to the discoveries; it could before, from a piece's own phrases.

**Measured (desktop):** 368 tests; causality OK; a ten-phrase piece is a link of 75 characters on localhost; its 110 s audio file takes 5 s (synthesized) and 1.8 MB; 389,629 bytes minified (380.50 KiB), 21 KB more than before.

**Unverified:** everything on a real phone (share sheet, file speed and memory, the recorded instruments in the file); listening; the look. **Open:** the size budget (250 KiB) is exceeded by 52%.

**Merged with the timpani, the first two minutes and phone speed** (director: "Merge"): 399 tests; 299,547 bytes minified (292.53 KiB), 17% over 250 KiB.

## 2026-12-25 — Fault: the published build drew its scenery ten times too large

**Found** while comparing screenshots of the readable and the minified build. The minifier shortened the `.0` in `${8}.0` to `0.`, so the shader read 80 instead of 8. Mesh sizes, normals and pivots were ten times too large, and the smooth noise of the sky read the wrong cells. Live since the phone speed change of 2026-12-22 (407b58c). Reviews since then compared readable builds, so they did not show it.

**Fixed:** digits right after a `${...}` stay as they are. A test covers the case and the real bundle.

**Measured (desktop, software GPU):** three scenes, minified and readable build: now identical pixel for pixel.

**Open:** phone speed figures taken from a published build after that change were measured with the wrong scenery.

## 2026-12-25 — Seven worlds

Details: [design card](docs/design-cards/seven-worlds.md), [review packet](docs/reviews/2026-12-25-seven-worlds.md).

**Director:** "Try to improve everything based on the initial design vision".

**Decisions**

- The largest gap to the design document was that four of its seven realms did not exist and the journey had no destination. Both are built.
- Old pieces and links keep their three worlds and every note; the game itself asks the director for seven (`worlds`, flag 32 in a link).
- Reached worlds are lights on the start screen. Unreached ones are shown without a name.
- Only the first world's shaders are waited for at the start.
- Contains the minifier fix described above (PR 9): without it the new scenery was ten times too large in the built page.

**Measured (desktop):** 408 tests; causality OK; a 20-minute soak through all seven worlds without late or dropped notes; 334,234 bytes minified (326.40 KiB), 31% over 250 KiB. Audio check: Knot and Abyss 0 fail, Weave and Home 1 fail each, explained in the review.

**Unverified:** listening, look and motion in the running game, every phone speed.

## 2026-12-25 — Six discovery recipes

Details: [design card](docs/design-cards/six-recipes.md), [review packet](docs/reviews/2026-12-25-six-recipes.md).

**Director:** "Try to improve everything based on the initial design vision". Design doc §9 lists six recipes; three existed.

**Decisions**

- Echoes, Undertow and Return join Counterpoint, Mirror and Opening. All six come from acts the player already has.
- A journey keeps the rules it was composed by, so older pieces and links replay the same notes. Later changes to the composer can use the same field.
- When acts complete two recipes, the undiscovered one goes first, then they take turns.

**Measured (desktop):** 409 tests; 60 of 60 old journeys replay identically; audio check 239 pass, 3 warn, 0 fail; 305,480 bytes minified (298.32 KiB), 19% over 250 KiB.

**Unverified:** listening; the look on a phone; the earlier landmark rising in a running game.

## 2026-12-25 — Leaning, echoes and the gates' root

Details: [design card](docs/design-cards/leaning.md), [review packet](docs/reviews/2026-12-25-leaning.md).

**Director:** "Try to improve everything based on the initial design vision". This part is increment 6 of the Infinite Score.

**Decisions**

- One gate follows how you played, one is its neighbour in a named style, one is a surprise. Movement counts fully, the layers you built half.
- Riding the path is most of the game, so the other three manners weigh more; otherwise everybody would lean to calm.
- An echo is the composer's own melody, cut to the half bars that were ridden, so a saved piece needs one number per phrase.
- Gates leak the chord from its real root (reported with the timpani on 2026-12-22).

**Measured (desktop):** see the packet; journeys and links from before replay note for note.

**Unverified:** listening; whether real players fall into the four manners; the Poco. **Open:** the size budget (250 KiB) stays exceeded; this adds about 5 KiB.

## 2026-12-25 — Every style has its own look (Infinite Score, increment 5)

Details: [review packet](docs/reviews/2026-12-25-style-look.md), [design card](docs/design-cards/style-look.md).

**Director:** "Try to improve everything based on the initial design vision".

**Decisions**

- Pulse owns motion, Band owns what light is made of, Colour owns the grade; a look is a few numbers per style, so all 45 follow from 11 cards.
- A gate's window is the real scene: each pixel picks the look of the circle it lies in. The same circle grows to spread the new style.
- The sky rings are computed in the sky shader at the same cost for one or twelve, not drawn as sprites.
- The plain style uses shaders built without any of this, so it costs nothing extra. The other styles cost more.
- The gate's sign moved from its middle to its frame, to keep the window clear.

**Measured (desktop, software GPU):** 409 tests; plain style pixel-identical in three scenes; House about 11 to 18% more per picture; minified 307810 bytes (300.60 KiB) .

**Unverified:** the look, comfort, the Poco.

## 2026-12-25 — One build of the day's work

Seven worlds, six recipes, gates that follow, the looks of the styles and the minifier fix, merged (PRs 9 to 13).

**Decided while merging**

- A link's flags all stay: 16 for the rules, 32 for the worlds, 64 for ridden paths.
- The styles' shaders compile after the plain ones and are used only when every world has them, so no scenery goes missing when a style changes.

**Measured (desktop):** 438 tests; causality OK; 20-minute soak OK; 36 old journeys and links replay note for note; every recipe fits every world; audio check Lumen 237 pass, 5 warn, 0 fail, Weave 233, 8, 1 (the same drum measurement as before the merge); 353,400 bytes minified (345.12 KiB), 38% over 250 KiB.

**Unverified:** listening; look and motion in the running game; the phone, above all how long it prepares four times as many shaders in the background.
