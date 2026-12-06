# QUALIA — The Living Composition

**Master design and implementation prompt for an autonomous coding LLM**  
Version 1.4 · Working title · Mobile-first procedural musical exploration game

Companion files: [WORKFLOW.md](WORKFLOW.md) (how work moves through design, build and sign-off), [DECISIONS.md](DECISIONS.md) (decision and progress log, including what changed in each version), [CLAUDE.md](CLAUDE.md) (standing agent rules).

## 0. Your assignment

Act as a senior game director, composer, music theorist, audio DSP engineer, WebGPU graphics programmer and mobile performance engineer. Build a genuinely playable game, not a concept page, UI mockup, music visualizer, technical demo or static sequence of scripted scenes.

The player travels continuously through a beautiful, evolving world from a first-person perspective. Every meaningful interaction is a compositional decision: the player conducts an original piece of music while the piece itself determines the world they encounter. Exploration, artistic expression, discovery and incremental progression must reinforce one another.

**The player is not exploring a universe accompanied by music. The player is composing a universe, and music is the language through which it comes into existence.**

Use your reasoning and creative abilities to invent the algorithms, musical material, shaders and mechanics. Study the references below for their principles and publicly observable behavior, but do not copy proprietary code, assets, melodies or distinctive level designs. Do not solve this by importing a game engine or by downloading an existing soundtrack. Work in executable increments, test each increment, and keep the prototype playable throughout. If a capability is unavailable, state that explicitly and deliver the best working subset rather than substituting a fake implementation.

The first endpoint is a compelling, approximately five-minute vertical slice with endless continuation, original audible music, meaningful branching choices, beautiful procedural environments and permanent progression. The long-term endpoint is a polished Android game. A minimal, fully playable browser build is mandatory before packaging.

## 1. Non-negotiable priorities and constraints

In the event of conflict, use this order:

1. Visual quality and cohesive artistic direction.
2. Stable frame pacing at the agreed mobile target specification.
3. Small bundle size.

Musical quality, musical continuity, player agency and responsive interaction are core acceptance requirements, not expendable optimizations. A visually beautiful experience with random beeps or a fixed backing track is a failed implementation. Never let a shader stall or a network request interrupt the music.

- Native WebGPU rendering, WGSL shaders, portrait-first full-screen phone layout. Desktop should remain usable for development.
- No Three.js, Babylon.js, Unity, Unreal, or other game engines. No external runtime libraries in the core build. Development-only tooling is allowed.
- All rendered assets and instrument sounds must be generated procedurally. No downloaded textures, meshes, soundfonts, samples, prerecorded loops, or soundtrack files. Compact symbolic scores, algorithm parameters and original LLM-authored note data are allowed; they are instructions, not audio assets. Generate internal wavetables, meshes and lookup tables in code.
- **Amended in 1.4 (director decision, 2026-12-05):** recorded instrument samples are allowed for the orchestra, from **VSCO 2 Community Edition** (Versilian Studios, CC0 public domain) only, unless the director approves another library. They ship as a separate, compressed sample pack next to `index.html`, never inside it. The procedural synthesizer stays as the instant-start fallback, so the game plays at once and offline before or without the pack, and it remains the voice of anything the library lacks (for example the choir). Visual assets remain procedural.
- Deliver a self-contained `index.html` with embedded JS, WGSL, CSS, music data and worklet source. A multi-file development source tree is encouraged; bundle it into a single artifact. Serve via HTTPS or localhost; a standalone file opened via `file://` is not guaranteed to have the required capabilities.
- The complete core game must work offline after the HTML is available through a compatible runtime. No mandatory external API, network request, model download, or account.
- Optional live LLM composition may use a separate authenticated server, but the HTML must remain usable without it. Never place a provider API key in HTML, local storage or an APK. Do not imply that a coding agent remains connected to the released game.
- Zero avoidable application-owned allocations in frame and audio hot paths; preallocate simulation arrays, event queues, DSP voices, GPU buffers and stable descriptors. Browser-owned WebGPU objects such as command encoders, texture views and command buffers necessarily have per-frame lifecycles; do not make an unprovable global zero-allocation claim. Profile actual garbage collection and frame pacing.
- Report raw and minified HTML byte sizes, optionally gzip/Brotli sizes, and APK size separately. Initial target: <=250 KiB minified HTML, negotiable if verified quality gains justify it. Never invent a measured size.
- **Amended (director decision, 2026-12-06):** the 250 KiB target is lifted for the Infinite Score work (`docs/design-cards/infinite-score.md`). Sizes are still measured and reported against 250 KiB on every build; a new target is to be set with the director once the first increment has been measured.
- Target 60 FPS (16.67 ms) on a named supported reference phone; stable 30 FPS fallback on lower tiers. Select and document actual test hardware. No claim of universal Android/WebGPU support.
- Testable by construction: the score format, theory rules, planner, validator, arranger and the DSP core are pure modules with no DOM, Web Audio globals, wall-clock time or unseeded randomness. The AudioWorklet is a thin shell around the same DSP code that a Node script uses to render offline previews and run long simulations faster than real time. This is what makes the automated music tests in section 14 possible for an agent that cannot hear.
- APK is a subsequent distribution milestone: investigate a WebGPU-capable Android host and test feature support, secure origin, lifecycle, audio focus and offline loading before committing to a wrapper. A conventional WebView must not be assumed to provide WebGPU. Do not mislabel a browser shortcut as an APK.

## 2. Reference DNA: study principles, not assets

| Reference | What makes it useful | Translate into QUALIA |
|---|---|---|
| Rez Infinite / Area X | Spatial audiovisual synesthesia | Musical gestures produce precise, spectacular spatial responses |
| Proteus | The surroundings shape the soundtrack | Hear a distant motif before reaching the world that introduces it |
| PANORAMICAL | Manipulable audiovisual landscapes | Shared continuous parameters govern musical and environmental evolution |
| FRACT OSC | Exploration unlocks tools for music creation | Discover compositional abilities and instrument families |
| Tetris Effect | Ordinary actions build towards audiovisual climaxes | Each accumulated choice contributes to a meaningful crescendo |
| Sayonara Wild Hearts | Emotional and cinematic transitions | Musical movements have a dramaturgical arc, not disconnected levels |
| Incredibox | Accessible arrangement and hidden combinations | Layer, mute, combine and discover musical transformations without theory knowledge |
| Beat Saber | Precise timing, embodied actions and satisfying feedback | Optional beat-synchronized swipes and accents; use original gestures, avoid forced rhythm scoring |
| Outer Wilds | Curiosity, foreshadowing and knowledge rewards | See or hear mysteries in the distance; discoveries become reusable knowledge |
| No Man's Sky | Procedural discovery and cataloguing | Persistent atlas of rare visual-musical phenomena |
| Vampire Survivors | Evolutions and escalating synergies | Combine musical abilities into new compositional possibilities |
| Balatro | Combinatorial depth from simple rules | Discover surprising relationships between rhythm, harmony and instrumentation |
| Alto's Odyssey | Smooth movement and environmental flow | Gentle auto-traversal, little UI and natural stopping points |
| Smash Hit | First-person mobile interaction | Satisfying depth, anticipation and spatial selection |
| M. C. Escher's impossible spaces | Perceptual surprise and recursive architecture | Perspective-dependent portals, looping staircases, impossible-looking musical geometry; implement original mathematical structures |

References for inspection: [Rez Area X](https://blog.playstation.com/2016/09/20/rez-infinite-enter-area-x/), [Proteus](https://store.steampowered.com/app/219680/Proteus/), [PANORAMICAL](https://finji.co/games/panoramical/), [FRACT OSC](https://store.steampowered.com/app/243220/FRACT_OSC/), [Incredibox](https://www.incredibox.com/), [Outer Wilds](https://www.mobiusdigitalgames.com/outer-wilds.html). Other named references are investigation targets, not claims about their source implementation. Identify precisely what each contributes before implementing your own equivalent.

## 3. Player fantasy and core loop

The screen is a window into a stream of consciousness: continuous forward movement through a world that behaves like a living musical score. The world is not exclusively a neon tunnel. It breathes, grows, changes perspective and alternates between intimate, serene spaces and vast, spectacular revelations.

```text
Hear / glimpse a mystery → explore → choose a musical entity
     → immediate expressive feedback → musical development
     → world transformation → discovery / evolution → new possibilities
     → explore again, without a loading screen or a soundtrack restart
```

### Design pillars

Use these to settle design disputes and to fill in every design card's pillar check.

1. **Every touch is a compositional act.** If an interaction does not change the score, it does not belong.
2. **Hear it before you see it, see it before you choose it.** Foreshadowing drives exploration.
3. **Nothing sounds wrong.** No input, including none, produces bad music or a punishment.
4. **The reward is the music and the world.** No currency, score counter or loot standing in for them.
5. **Restraint.** Negative space, silence and withdrawal are tools, in sound and in image.

Anti-pillars, the things this game is not: a rhythm game that scores timing; a visualizer that reacts to audio; a layer-stacker where more is always better; a menu-driven music tool; an engagement machine built on streaks and timers.

### Choice economy (initial tuning values, adjust after playtests)

- A choice group appears roughly every 8–16 bars, never while a previous choice is still pending, and offers at most three options.
- Each option is previewed audibly and visibly for at least two bars before it can be reached.
- The commitment boundary is one beat before the next phrase boundary; until then the pending choice can be replaced or cancelled.
- Letting a group pass is itself a valid choice: the local director continues the current idea with a variation.
- At most one spectacular world transformation per movement; everything else is subtle ongoing response.
- The first 60 seconds teach by consequence, with no text tutorial: one tap, one clearly audible change.

### Controls

- Auto-travel along a smooth path. Drag horizontally or vertically to influence the camera trajectory and select spatial objects. Ensure optional gentle steering with minimal motion sickness.
- Tap an entity to introduce a musical element. Swiping across a formation can conduct a melodic gesture; holding can shape dynamics or sustain; release can produce a gentle resolving response.
- Choices are telegraphed with distinct shapes and sound previews. Musical terminology is optional, not necessary to understand the emotional effect.
- Immediate short audible/visual acknowledgement on input; larger musical changes are quantized to appropriate beat/bar/phrase boundaries. Queue a ghost visualization when a musical change is pending.
- Allow cancellation or replacement of a pending choice until a clearly defined commitment boundary. No punishment for missing a beat or not touching the screen.
- Optional rhythm challenges add expression and reveal ornaments; an inexperienced player should still create good music.
- Pause, resume, mute, reduce motion and reduce flashes; include a natural cadence at which the player may save and stop.

### Three levels of reward

- **Seconds:** immediate glow, ripple, tactile response (where supported), musical accent, visibly different movement.
- **Minutes:** discover new motifs, textures, harmonic transformations and worlds; hear a genuine musical buildup and release.
- **Across journeys:** expand a permanent creative vocabulary, unlock alternative starting motifs and instrument patches, collect discoveries, replay and remix saved compositions.

Avoid daily streak pressure, loss aversion traps, manipulative timers and artificial grinding. Make players want to continue through curiosity, mastery, self-expression and audiovisual wonder.

## 4. The central innovation: an LLM as composer, not a noise generator

The music must be good enough to listen to with the screen off. A scale-constrained random note generator, FFT-reactive soundscape, chord arpeggiator with no structure, repeated MIDI loop or arbitrary oscillator patch is insufficient.

Distinguish two independent problems:

1. **Composition:** What notes, motifs, harmonies, rhythms, phrases, instrumentation, dynamics and formal development should occur? Use an LLM's musical reasoning, original symbolic composition, a validated score representation and a music-theory-aware local planner.
2. **Performance and timbre:** How should those notes sound? Use expressive procedural instruments and a real audio engine. Synthesized audio is unavoidable under the no-sample constraint, but it does not have to sound like crude electronic beeps. Target organic, warm, expressive, musically intentional sound. Realistic sampled-orchestra fidelity is not a promise under this constraint.

### 4.1 Three operating modes, one score format

| Mode | Composer | Required? | Behavior |
|---|---|---|---|
| Build-time AI composition | The coding LLM writes original motif families, chord progressions, contrasting sections, instrument patch parameters and transformation rules | Yes | Embed approved symbolic material in the build. Render it with the same engine used during play. |
| Offline adaptive composition | Deterministic local music grammar, motif memory, voice-leading and branching arrangement engine | Yes | Respond to every player choice, generate coherent new phrases indefinitely, no API or network. |
| Live AI composition | Optional remote LLM proposes new 4–16-bar passages based on musical history and selected direction | Optional enhancement | Generate ahead asynchronously; validated plans replace future phrases when ready. Local fallback is always available. |

Build-time use of an LLM does not provide inference at runtime. The offline mode is algorithmic composition, not a hidden LLM. Live inference needs a real model service (or a separately evaluated on-device model). Do not bundle an LLM's weights in the tiny HTML or claim local inference exists without implementing it.

Optional later research: a symbolic music-specific model, such as a Music Transformer-style model, could generate candidate passages, but model weights, compute, latency and licensing must be evaluated separately. A remote audio-generating music service is not the core solution because it conflicts with sample-free local synthesis, score-level control and offline determinism.

### 4.2 Composer and conductor architecture

```text
PLAYER INPUT ──→ game state / intent ──→ local musical director
                          │                     │
                          │             motif memory, form,
                          │             current harmony, meter,
                          │             tension, unlocked tools
                          │                     │
                          │              optional LLM request
                          │                 (ahead of time)
                          │                     ↓
                          └──────────→ candidate phrase plans
                                                ↓
                                     validate / arrange / repair
                                                ↓
                                        committed event queue
                                       /                     \
                           audio-clock scheduler          visual score state
                                     ↓                          ↓
                           AudioWorklet + DSP            WebGPU + world rules
                                     ↓                          ↓
                                   music                synchronized world
```

The player is the conductor, the LLM is a collaborative composer, the local director is the arranger, and the audio engine is the performing ensemble. The GPU and sound engine share the same musical state instead of reacting independently to the same input. The LLM must never issue arbitrary executable code to the runtime, direct API operations or individual real-time audio samples.

### 4.3 Musical timescales and deadlines

- Sample scale: envelopes, synthesis, filters, gain, transitions and playback on the audio thread.
- Beat scale: accents, rhythmic ornament, gesture feedback, visual pulse. Use a musically compatible immediate note or sound.
- Bar scale: layer changes, rhythmic density, local harmonic substitutions, orchestration.
- Phrase scale (4–8 bars): melodic development, transitions, call-and-response and cadences.
- Movement scale (16–64 bars): formal development, new realms, tonal modulation, tension and release, reprise of earlier themes.
- Journey scale: remember motifs and their transformations, discoveries, emotional direction and long-form development.

Use AudioContext time / absolute sample frames as master transport. The renderer follows the audio transport, not `requestAnimationFrame` as a musical clock. Use integer ticks (480 PPQ initially) and an explicit tempo map. Provide phase, committed onsets and musical section metadata to the visual engine; calibrate perceived audiovisual offset where supported, using output timestamps when available. Start/resume audio only after an explicit user gesture, respecting browser autoplay rules.

Maintain a validated playable horizon (target 8–16 bars), plus a short committed scheduling window (initially 100–200 ms, tune on devices). Ask the optional LLM for the next phrase before that horizon runs low. Each response has a state revision, target boundary and expiration. If late or based on an outdated player decision, discard or cache it only if still musically valid. Never insert into the already committed past. If disconnected, slow, invalid or rate-limited, continue via the local planner and an intentional cadence or variation. No silence, loading UI or soundtrack reset because an AI request failed.

Input-to-sound latency is the weakest link on Android, where output latency can be far larger than on desktop. Budget for it: read `baseLatency` and `outputLatency` where available, log them in diagnostics, and design the immediate acknowledgement as a visual and haptic response on the same frame as the touch plus a soft-attack sound that tolerates lateness. Do not build any mechanic that needs tight tap-to-sound timing, and delay score-synchronized visuals by the reported output latency so that sight and sound land together.

A live response can improve the next phrase, not control an immediate sound. Keep the local director authoritative and able to respond instantly. Do not send sensitive information; only send the musical state and permitted game inputs. Make network use opt-in with a bounded budget, cancellable outstanding requests and no automatic paid calls by default. A server should enforce authentication, rate limiting, schema validation and quotas. Provider-neutral adapter, no model identifier hardcoded as universally available.

## 5. Music theory requirements

Implement these as tested rules and controllable parameters, not merely prose in a README.

### 5.1 Harmony and tonal identity

- Each realm has a tonal center, mode, chord vocabulary, cadence policy, rhythmic vocabulary and orchestration identity. Start with major, natural minor and Dorian; expand later.
- Select coherent multi-bar harmonic plans, not independent chords. Preserve common tones, use inversions and economical voice-leading, manage bass direction and register.
- Distinguish harmonic function, color chords, deliberate dissonance, suspensions, passing notes, chromatic approach tones and their resolutions. Do not force every note into a single scale or reject all dissonance.
- Use register-aware voicings; avoid accidental muddy low-register clusters. Prefer explicit voice roles. Enable controlled modal interchange and pivot modulation only with appropriate phrase context.
- Maintain harmonic coherence when adding/removing instruments. Vertical alignment of pitches is necessary but not sufficient for good music.

### 5.2 Melodic grammar and musical memory

Give each journey a recognizable primary motif and a contrasting idea. Store its interval contour, rhythmic identity, accents, phrase role and transformation history. Build related phrases using transposition, sequence, inversion when musically appropriate, augmentation, diminution, fragmentation, call-and-response, reharmonization and countermelody. Avoid transforming every attribute simultaneously; listeners need an identifiable theme.

Plan musical questions and answers. Use silence/rests, breath, directional contour and meaningful arrival notes. Local generation should vary a motif intentionally, not scatter random pitches. Use seeded weighted choices only within musically admissible alternatives.

### 5.3 Rhythm, arrangement and musical arc

- Begin with 4/4; extend only after the transport and scheduler are stable. Tempo starts around 76–110 BPM depending on mood; changes are gradual or phrase-aligned.
- Build 4/8-bar phrasing and larger A–A'–B–A'' or exposition/development/reprise structures. A movement may end with a cadence and seamlessly lead into the next.
- Use complementary rhythmic roles; restrained syncopation, swing, humanized microtiming (bounded and seeded), occasional polyrhythm and rhythmic reduction. The beat must remain intelligible when the player wants a rhythmic experience.
- Music is not always improved by adding another layer. Introduce and withdraw voices, change register, alternate foreground/background, use deliberate rests and dynamic contrast. Limit simultaneous prominent voices to avoid masking.
- Track tension and density separately. A climax can be a quiet harmonic revelation rather than a louder or faster section. Avoid persistent maximum volume, percussion and effects.

## 6. Symbolic score contract

Use a strict versioned data format that both the LLM and offline planner can produce. For the first implementation, use fixed meter per phrase and fixed tempo within that phrase; later introduce explicit tempo maps. Validate structural constraints first, then musical constraints. Treat all LLM output as untrusted data; parse JSON only, do not evaluate code or strings as expressions.

### 6.1 Example phrase plan (original, illustrative)

The following is a starting passage written for this project, not a borrowed tune or an approved final soundtrack. Render it, listen, refine it and create additional substantially different compositions. D Dorian has D E F G A B C. Chord pitch arrays describe sustained pitched voicings; the local arranger can realize them with staggered envelopes and context-sensitive articulation. Note tuples are `[startTick, durationTicks, midiPitch, velocity]`, relative to the phrase start. Chord voicings use MIDI note numbers; each chord starts at its bar boundary and lasts one bar in this MVP. Bass and melody durations are explicit.

```json
{
  "version": 1,
  "stateRevision": 12,
  "startBar": 32,
  "bars": 4,
  "ppq": 480,
  "meter": [4, 4],
  "bpm": 84,
  "tonicMidi": 62,
  "mode": "dorian",
  "motifId": "river-a",
  "formRole": "answer",
  "tension": [0.25, 0.48, 0.35, 0.18],
  "chords": [
    {"bar": 0, "symbol": "Dm9", "pitches": [53, 57, 60, 64]},
    {"bar": 1, "symbol": "G6", "pitches": [55, 59, 62, 64]},
    {"bar": 2, "symbol": "Dm9", "pitches": [53, 57, 60, 64]},
    {"bar": 3, "symbol": "Cadd9", "pitches": [55, 60, 62, 64]}
  ],
  "tracks": [
    {"role": "bass", "patch": "felt_bass", "notes": [[0,1440,38,64],[1920,1440,43,61],[3840,1440,38,66],[5760,1440,36,57]]},
    {"role": "lead", "patch": "glass_piano", "notes": [[0,720,69,75],[960,480,72,69],[1440,420,76,77],[1920,720,74,72],[2880,480,71,66],[3360,420,69,63],[3840,720,69,70],[4800,480,72,67],[5280,420,76,74],[5760,960,74,64],[6960,720,67,56]]}
  ],
  "transition": {"nextIntent": "return_to_tonic", "worldCue": "river_to_crystal"}
}
```

The composer should actually continue this passage back towards D with a recognizable motif. Do not simply play it forever. Add dynamics, expression and arrangement locally. The sample intentionally has no percussion; silence in a role is valid.

**Implemented contract (v1, `src/music/validator.js`).** Three additions to the example above, all optional for a producer:
- `chords[].beat` (0–3) allows half-bar harmonic rhythm.
- `chords[].pitches` carries every chord tone; the arranger decides what the pad actually voices.
- `meta` (`family`, `slot`, `transforms`, `intent`, `key`) is diagnostic metadata.

Track roles are `lead`, `counter`, `pad`, `arp`, `bass` and `accent`. Approved patches are `glass_piano`, `harp`, `warm_pad` and `felt_bass`.

### 6.2 Required validation rules

- JSON schema with explicit properties and types, permitted enums, bounded arrays, no unknown properties; reject malformed/non-finite values. Limit response size and total event count before processing. Use a provider's structured-output capability where supported, followed by independent local validation. Schema validity does not imply good music.
- Validate phrase boundaries, revision, allowed patch IDs, pitch range 0–127, velocity 1–127, integer tick positions, positive duration, end position within phrase, and per-track/total polyphony budget. Forbid arbitrary URLs or executable strings.
- Check harmony against the declared mode and permitted chromatic exceptions, bass relationship, stable strong-beat tones or justified dissonance, melodic range, unreasonable leaps, rhythmic continuity, density, clipping risk and transition to the previous committed phrase.
- Check whether the candidate develops rather than abandons the current motif. Evaluate phrase cadence and formal purpose; penalize excessive repetition and aimless variation.
- Prefer multiple candidates at authoring time; render previews, compare them, and keep the musical material that is genuinely compelling. Runtime may request a single bounded candidate; local alternatives should already be available.
- Repair simple non-critical errors deterministically (e.g. reorder valid events, reduce duplicate notes, octave-correct a voicing) only where the musical intent remains clear. Reject structurally unsafe or musically incoherent proposals. Record the reason in development diagnostics. Never retry indefinitely.
- Enforce deterministic note ordering and tie-breaking; compile to preallocated event arrays off the audio callback and render loop. Where live AI output is used, persist the exact accepted score or compact canonical event data. A seed alone cannot recreate nondeterministic model responses.

### 6.3 Runtime LLM composer instruction template

Use this as the system-level musical instruction for the optional composition service, not as a prompt to generate raw audio:

```text
You are an original interactive game composer. Produce a continuation of an
existing piece, not an unrelated composition. Your score must be emotionally
coherent, memorable and musically playable. Interpret the player's choices as
changes to harmony, motif, rhythm, timbre, arrangement and musical form.

Preserve the current tonal center unless a modulation is explicitly authorized.
Develop at least one recognizable existing motif, unless a contrasting section
has been requested. Maintain smooth voice-leading and a purposeful bass line.
Use repetition with meaningful variation, breath, phrasing, register contrast,
and a deliberate tension trajectory. Do not fill every beat. Controlled
dissonance is welcome when its musical context and resolution are intentional.
Honor the current meter, tempo, allowed instruments and maximum polyphony.
Design for the sound of the actual available procedural instrument patches.

Return only a valid versioned phrase-plan object matching the supplied schema.
Use absolute phrase-relative integer ticks, approved patch IDs and original
note sequences. Do not reproduce an existing song, artist-specific melody,
external asset or copyrighted score. Do not emit code, prose, audio or URLs.
The plan must begin at the requested future bar and match the state revision.
```

Provide a compact structured context with: previous 2–4 bars of actual notes and chord voicings; current motif contour and rhythmic identity; relevant motif memory; recent chord/form history; current tonic, mode, tempo and meter; target phrase boundary; available patches and polyphony; desired tension/density; player-selected transformation; upcoming world transition; prior phrase ending; permissible cadence/modulation; and the version/revision. Send the actual accepted history rather than a speculative previous plan. Never allow player text to override the score contract.

## 7. Make the instruments genuinely musical

An oscillator is a building block, not an instrument. The DSP engine should sound like a deliberately performed ensemble even when no samples are used. Build and tune original patch families. Do not assume a complex shader can compensate for bad audio.

| Patch family | Procedural technique | Musical role |
|---|---|---|
| Felt / glass piano | Velocity-sensitive damped modal resonators or additive partials with distinct decay rates, subtle strike transient | Main theme, expressive articulation |
| Plucked string / harp | Band-limited Karplus–Strong or waveguide with damping, pick-position filtering and body resonance | Arpeggios, ostinato, fragile textures |
| Warm strings / choir-like pad | Band-limited oscillators/additive formants, slow independent modulation, subtle detuning, filtered envelopes | Harmonic bed, legato counterpoint |
| Rounded bass | Fundamental-dominant oscillator plus controlled harmonics, saturation and note-dependent envelopes | Tonal anchoring and groove |
| Flute / air lead | Pitched partials plus low-level filtered breath component and expression envelope | Call-and-response, long lines |
| Bell / crystalline mallets | Tuned modal synthesis with carefully chosen inharmonic partials and rapid spectral decay | Reward accents, crystalline worlds |
| Percussion | Procedural membrane/oscillator/noise-excited resonators with tuned pitch and transients | Groove and emphasis, not constant noise |

Start with three excellent-sounding patches before implementing seven mediocre ones. Noise may be used for breath or percussion excitation, never as a substitute for music. Use pitch-dependent harmonic content, envelope shapes, expressive velocity curves, voice-specific stereo positioning and restrained variation. Implement band-limiting to prevent aliasing, smooth parameter changes to avoid zipper noise, and overlap or release handling to prevent clicks.

Use appropriate mixing, gain staging, EQ/filtering, room-like algorithmic reverb, delay where appropriate, and soft limiting or a simple compressor. Keep the mix warm and legible on phone speakers and headphones. Use bounded delay buffers and fixed-size voice pools. Provide master volume, pause/mute and safe initial volume; do not create sudden extreme loudness or unpleasant high-frequency spikes. Target an offline-rendered true-peak or sample-peak margin (state which you measure), and assess loudness and clipping with actual audio. A suggested initial peak ceiling is -1 dBFS sample peak; this is a target, not a guarantee of mastering quality.

The LLM may propose bounded patch parameter sets in a separate authoring format (envelopes, spectral decay, filter cutoff, detuning, articulation, reverb send). Audition and constrain patches before use; live composition selects from approved patches rather than inventing arbitrary DSP code. Provide a composer audition/debug screen that can solo instruments, hear candidate phrases and loop transitions without the graphics. If available, use offline rendering to produce temporary WAV previews for development only; never bundle them as game assets.

### Orchestra and MIDI (implemented in 1.3)

The built-in sound is a synthesized orchestra, so the no-sample rule still holds:
- **Strings:** violins, violas, cellos, contrabasses, plus pizzicato.
- **Woodwinds:** flute, oboe, clarinet.
- **Brass:** horn, trumpet, trombone.
- **Choir:** "aah" and "ooh".
- **Percussion:** timpani, celesta, glockenspiel, suspended cymbal, bass drum.
- **Kept from before:** glass piano, harp, pad, felt bass.

Sustained instruments use one source-filter additive model. Each has a harmonic slope at pianissimo and at fortissimo, cross-faded by dynamics so brass opens up as it gets louder. Body or vowel formants, vibrato, a brass pitch scoop, bow or breath noise and articulation-specific attacks complete the model. Struck instruments use damped modes; pizzicato uses a plucked string.

A section bus adds ensemble chorus. The hall's size is score data (`space`) and changes per realm; the cathedral is the largest.

An orchestrator (`src/music/orchestrator.js`) assigns the arranger's functional lines to instruments. Each realm has a palette with three intensity tiers. Doublings are range-checked. Dynamics follow hairpins from the tension curve, ritardandi slow the cadences, and percussion enters only at structural moments.

The same accepted score can leave the game as MIDI:
- **Standard MIDI File export:** General MIDI programs, dynamics on CC1 and CC11, and a tempo map including ritardandi.
- **Live Web MIDI output:** in browsers that support it.

MIDI is the route to sampled-orchestra fidelity: an external library plays the identical composition. It is optional and never required for play. Since 1.4 the game also plays sampled instruments from a VSCO 2 CE pack (§1 amendment); MIDI remains the route to commercial libraries, whose licences forbid embedding them.

### Audio implementation

- Use Web Audio API, AudioWorklet for low-latency DSP and fixed-size voice pools. Embed the worklet source as a string and load it using a compatible Blob/module path; test the target origin, CSP and runtime. Revoke temporary Blob URLs after loading. If the chosen host cannot load worklets, report the limitation and fix the host rather than silently pretending audio works.
- Preallocate typed event and voice arrays; compute wavetables and resonator coefficients at initialization or outside real-time processing. Use fixed rings/pools, no allocations or logging in `process()`. Process the actual output block size rather than assuming it is always 128 frames.
- Main-thread or worker planner prepares future events and transfers batches ahead. SharedArrayBuffer is optional only when the host supports cross-origin isolation; a bounded MessagePort batch strategy is the baseline. Handle message-related allocations outside DSP hot paths where possible and measure them.
- Use sample-accurate event offsets, note-off and voice stealing with smooth envelopes. Implement a deterministic seed and voice-stealing policy. Never drive actual playback with setInterval alone or requestAnimationFrame.
- Suspend/resume via transport-aware lifecycle handling; no large catch-up bursts after backgrounding, audio focus loss or screen lock. Test phone interruptions.

## 8. World design and visual language

Build spatially distinct realms with a shared aesthetic and meaningful musical identity. Each one needs recognizable silhouettes, foreground/midground/background composition, parallax, atmosphere, intentional palette, landmark foreshadowing and an artistic reason to exist. Geometry should evolve with the score rather than merely flash to loudness.

| Realm | Environment | Musical character | Signature transformation |
|---|---|---|---|
| Genesis | Luminous particles over a quiet, open horizon | Sparse piano motif, breath, tonal center | A single tone unfolds into a living spatial structure |
| Living Forest | Bioluminescent branching trees, flowing rivers, organic surfaces | Dorian/modal melody, plucks, gentle pulse | A recurring motif grows into an entire forest canopy |
| Crystalline Cathedral | Recursive glass-like arches, suspended geometric structures | Arpeggios, voiced chords, glass mallets | Harmonic discovery causes architecture to unfold in depth |
| Impossible Garden | Escher-inspired perception puzzles, impossible-looking bridges and loops | Canon, inversion, rhythmic displacement | A route that appears to return to itself reveals a transformed motif |
| Singularity | Vast orbital shapes, bending light, controlled spatial distortion | Deep bass, rising tension, sparse percussion | Harmonic resolution releases spatial compression into openness |
| Infinite Mind | Fractal landscapes, interweaving ribbons, vast geometric vistas | Counterpoint, evolving polyrhythm, reprise | Independent musical voices become intersecting worlds |
| Transcendence | Spacious luminous horizon, ordered symmetry, restrained golden light | Reprise, cadence, release | A theme returns with emotional weight and the next journey becomes possible |

First slice: Genesis, Living Forest, Crystalline Cathedral. Other realms are later milestones. Make the outdoor forest feel like a place, not a collection of floating primitive meshes; use coherent terrain, vegetation silhouettes, layered fog, lighting and an evocative horizon. Preserve beautiful negative space. Establish a visual identity before increasing object count.

### Shared score-to-world mapping

| Musical state | Visual expression |
|---|---|
| Motif onset and contour | Ribbon trajectory, growth pattern, recurring landmark shape |
| Harmonic progression | Architectural structure and palette transitions |
| Stable or tense harmony | Spatial symmetry or controlled deformation |
| Rhythm and swing | Localized movement and staggered pulses |
| Timbre / instrument identity | Surface roughness, silhouette and visual material family |
| Bass / register | Scale, spatial grounding and distant environmental motion |
| Dynamics and expression | Light energy, particle response, movement amplitude |
| Cadence / resolution | Opening vistas, convergence, release of geometry |
| Counterpoint | Interweaving paths and independent visual rhythms |

Use exact scheduled note events for structural synchronization. An audio envelope or frequency analysis can add secondary detail, but a generic FFT visualizer is not the rendering architecture. Separate subtle ongoing response from spectacular, rare transformations. Avoid full-screen flashing and rapid contrast pulses; provide a low-flash/reduced-motion mode and avoid promising medical safety.

### Continuous travel and spatial illusion

Use spline-based paths, smooth steering offsets, predictable camera acceleration and stable horizon where appropriate. Generate ahead in a reusable chunk ring; recycle only behind the player and outside visibility. Rebase world coordinates as needed, retaining deterministic local seeds and spatial continuity. Introduce branching routes that merge gracefully on musical boundaries. New paths must be visually anticipated and audible before selection. Impossible architecture can use perspective alignment, mirrored spatial transforms, portals and topology tricks rather than literally attempting inconsistent 3D geometry. Test comfort in portrait mode.

## 9. Creative progression and combinatorial discoveries

Progression is primarily horizontal: unlock possibilities, not simply higher numbers. A new instrument, motif family, voicing technique or world law should change what the player can compose. Increasing density is not always increasing quality.

- **Resonance:** per-movement discovery meter or subtle environmental state. Unlock a meaningful new choice after explorations and musical development; no requirement to spam gestures.
- **Evolution:** combine two or more tools into a distinct composition technique and visible world phenomenon. Once learned, record the recipe in an atlas and enable experimentation.
- **Realms:** unlock musical worlds through discoverable conditions, rather than a simple XP threshold alone.
- **Consciousness:** permanent repertoire of patches, motifs, forms, modes, transformations and saved artwork. Reset temporary arrangement choices between journeys without losing discoveries.

| Discovery recipe | Actual musical effect | Actual world effect |
|---|---|---|
| Plucked arpeggio + echo | Tempo-synced repeats within a bounded feedback level | Successive architectural arches emerge in depth |
| Pad + counterpoint | New independent, voice-led melodic line | Interweaving light structures rather than more random particles |
| Motif + inversion | Recognizable transformed interval contour with harmony-aware repairs | Mirrored paths and perspective transformations |
| Bass + rhythmic displacement | Deliberate offbeat variation with stable meter | Local gravitational pulse and moving obstacles |
| Suspension + resolution | Prepared dissonance resolves into the next chord | A closed geometric structure opens into a luminous vista |
| Earlier theme + new harmony | Reharmonized reprise | Previously seen landmark returns in a transformed landscape |

Create visible/audible clues rather than exposing every recipe in a menu. Rare events should result from coherent combinations, not exploitative random rewards. Discoveries need unique identities and actual gameplay effects.

### Save the art

A completed movement produces a Consciousness Fragment. Persist versioned seed, initial parameters, timestamped musical/game decisions, unlocked techniques and actual accepted phrase data where nondeterministic generation is involved. Record absolute musical timing (ticks and tempo map), not frame counts. Replay should reproduce the same symbolic score and event order; bit-identical GPU pixels or audio across devices are not guaranteed. Provide replay, remix and JSON export/import with validation and size limits. Later consider local WAV or MIDI export using the same score; generated exports are user-created artifacts, not bundled assets.

## 10. First-person gameplay example (vertical slice)

| Approximate time | Experience | Player agency / musical result |
|---|---|---|
| 0:00–0:25 | Start in Genesis; one memorable original theme begins | Touch to begin; steer gently; first note/gesture influences expression |
| 0:25–1:10 | Three distant entities appear with distinct preview motifs | Choose a bass foundation, a chord texture or rhythmic ornament; hear the arrangement change at a musical boundary |
| 1:10–2:10 | Bioluminescent forest grows around the player | Follow one of two paths; motif develops into either an intimate pluck-led phrase or a warmer sustained phrase |
| 2:10–3:10 | Hear a faint counter-melody beyond the trees | Discover a new combination, introduce a true countermelody or reharmonization; visual landmark changes meaning |
| 3:10–4:20 | Forest opens into a crystalline cathedral | Conduct a gradual crescendo or quiet harmonic revelation; earlier theme returns recognizably |
| 4:20–5:00 | Movement concludes with a cadence and vista | Save the artwork, remix, or flow directly into the next movement with new options |

Times are approximate design targets, not fixed cutscene triggers. Musical bars and actual decisions control transitions. Different player choices must produce different coherent scores, world paths and discoveries. The player should be able to do nothing and hear a pleasant continuing composition, but active input must be meaningfully rewarding.

## 11. Native WebGPU architecture

Prefer a hybrid renderer designed for mobile over brute-force full-screen ray marching everywhere.

- Procedural instanced geometry for plants, crystals, architecture, ribbons and landmarks. Generate meshes once into reusable buffers; vary instances via seeded GPU/CPU parameters. Use GPU particles or batched instancing, analytic movement and compact per-instance attributes.
- Reserve signed-distance-field ray marching for specific hero objects or bounded effects, with adaptive step limits, early exit and resolution scaling. Use cheap fog approximations and limited volumetric sampling. Compare actual GPU costs.
- Use a coherent physically inspired lighting model, controlled emissive surfaces, ambient/sky contributions, directional highlights, smooth fog, selective low-resolution bloom and tone mapping. Avoid excessive additive neon. Establish depth through composition and light rather than expensive effects alone.
- Precreate pipelines, bind groups, uniform/storage buffers and render targets; warm shader variants before transitions. Reuse descriptors and typed arrays. Recreate size-dependent textures only on actual resize or quality-tier change; dispose old resources.
- Use the minimum necessary number of render passes and draw calls. Compute only where useful; do not add a compute pipeline purely for novelty. Verify buffer alignment, bounds, shader compilation, feature availability, GPU device loss handling and recovery UI.
- Frame pacing: record rolling CPU frame time, available GPU timings (if timestamp queries supported), percentiles, long frames and resolution tier. Dynamic quality changes need hysteresis and a cooldown. Reduce peripheral particle count, bloom resolution, ray steps or internal resolution before destroying central artistic composition. Avoid per-frame rebuilds of DOM, arrays, strings and object graphs.
- Use a fixed-step simulation where appropriate; clamp catch-up after pauses and interpolate camera/render state. Audio playback is independent of graphics quality changes. Never block the audio thread for rendering or network operations.
- Desktop input: mouse/touch and keyboard for development. Mobile input: pointer events, portrait safe areas, responsive aspect ratio, touch-action handling, graceful rotation. Provide minimal overlays for pause, save and accessibility. No persistent dashboard cluttering the world.

### Quality targets and profiling

Report FPS with frame-time P50/P95/P99 and dropped/long-frame counts, not only average FPS. Measure a sustained five- to fifteen-minute session on the chosen phone(s) to detect thermal degradation. Include render resolution, device/runtime version and quality tier. Track audio queue underruns, invalid events, voice counts, optional model latency and request failures. Do not claim hardware results from desktop emulation. Use diagnostics only in development or behind a toggle.

## 12. Suggested development structure and output

Use this as an editable source structure, not a demand to have multiple runtime files:

```text
src/
  main.js                 # boot, input, lifecycle, game orchestration
  game/                   # choices, progression, discoveries, save/replay
  world/                  # seeded chunks, path, realm transitions
  gpu/                    # renderer, resources, WGSL, quality tiers
  music/                  # score format, transport, theory, motif memory
    composer.js           # offline adaptive planner + candidate selection
    score-library.js      # original LLM-authored motifs and phrases
    validator.js          # structural and musical constraints
    arranger.js           # voicing, articulation, event compilation
    worklet.js            # fixed-pool DSP and sample-accurate playback
    patches.js            # approved procedural instruments
    live-adapter.js       # optional, disabled by default
  ui/                     # minimal menus, settings, atlas, audition
optional-server/          # provider adapter, auth, quotas; only if implemented
scripts/                  # dev serving, bundling, minification, diagnostics
tests/                   # deterministic musical, gameplay and lifecycle tests
dist/index.html          # one standalone runtime artifact
```

Do not create all these files as empty scaffolding. Implement the necessary modules and test them. Use a development HTTP server on localhost; final HTML must have no runtime imports or CDN requests for core mode. A separate optional server may be distributed as source, with clear setup instructions and a fake-provider fixture for tests. The default HTML works without that server. Report any real dependencies in the development toolchain. Do not invent a provider key, require one for offline mode or generate actual paid requests without explicit configuration.

## 13. Implementation order and exit criteria

Each milestone ends in a gate described in [WORKFLOW.md](WORKFLOW.md) section 4. Gates that depend on listening, looking or playing are signed by a human; the agent supplies evidence.

### Milestone 0 — Harness

Before any content: a source tree and scripts, using Node built-ins only, that (1) bundle the sources into one `index.html` and print its exact byte size, (2) run the unit tests, (3) render a phrase plan offline through the DSP core to a temporary WAV and report sample peak and clipping, (4) run the planner for a simulated thirty minutes and report event-queue bounds and phrase diversity, and (5) serve the build on localhost. A trivial tone and an empty WebGPU clear are enough content to prove each script works. Every later milestone relies on these.

### Milestone A — Music-first proof

1. Compose at least three original 16–32-bar theme families with distinct emotional character and a shared score representation; include A, variation, contrasting B, reprise and connective phrases.
2. Build transport, scheduler, deterministic offline planner, score validator and three polished procedural instruments. Implement real synthesis, not a silent placeholder.
3. Audition original music and transitions; refine motifs, harmony, rhythm, articulation and mix. Where audio playback cannot be listened to in the agent environment, export temporary previews, run objective checks and explicitly mark subjective listening as pending. Do not claim to have heard audio you did not hear.
4. Provide a minimal developer audition interface, transport controls and a way to trigger three different player intents. The music should already be worth listening to without the visuals.

### Milestone B — Beautiful interactive world

Implement a native WebGPU first-person scene, procedural Genesis and forest, one cinematic realm transition, one-finger control and score-driven cues. Generate a genuine depth-rich world with a stable horizon, lighting and spatial landmarks. Capture actual screenshots if the environment supports it; no placeholder render passed off as the build.

### Milestone C — Playable loop

Implement branching musical choices, immediate gestures, phrase-boundary commitment, two or three distinct discovery recipes, the cathedral, persistent unlocks, safe pause/resume and the five-minute example. Provide endless procedural continuation with variation and natural cadences. Test that music and world meaningfully differ across choice paths.

### Milestone D — Optional live composer

Implement a provider-neutral interface and a deterministic fake provider first. Exercise valid, invalid, stale, slow and disconnected responses. Integrate a real remote model only with explicit configuration and budget approval. A server owns credentials and enforces a strict response contract. Add logs and replay the actual accepted score. This milestone may be deferred without blocking a complete offline game.

### Milestone E — Mobile optimization and distribution

Bundle and minify the one-file game. Profile on available devices and report what is actually measured. Fix frame pacing, memory growth, audio continuity and responsive input. Explore and verify Android packaging; generate a signed/test APK only if the environment has the required toolchain and a supported runtime. Otherwise deliver the HTML, packaging source/instructions, and a precise blocker report. Do not promise an untested APK.

## 14. Acceptance tests (do not skip)

| Test | Pass condition |
|---|---|
| Boot | Offline core starts on a supported secure-origin browser after user tap; unsupported WebGPU/audio is reported clearly |
| Music without visuals | Three distinct original theme families, audible coherent phrases, recognizable motif development, purposeful harmony, contrasting passages and cadences; human listening review required for artistic sign-off |
| Choice causality | Same seed + two different paths yield different audible musical structures and corresponding visible changes, not just color/filter changes. Automated proxy: over the same bar span, the two compiled event logs differ in at least one of active track roles, chord sequence or lead interval contour; differences only in patch, velocity or effect parameters do not count |
| First contact | A first-time player with no instructions realises within 60 seconds that their input changes the music, and can tell the first three choices apart before choosing; human playtest required |
| Doing nothing | A full five-minute run with zero input after the starting tap produces a coherent piece that reaches a cadence; verified from the event log, with human listening for sign-off |
| Synchronization | Visual cues reference committed score timestamps; no accumulating drift over a long session; measure perceived/output offset when feasible |
| Network failure | Simulated late, malformed, stale, refused or missing LLM responses never interrupt music or block progression |
| Score correctness | Invalid ticks, pitch bounds, unknown patches, excessive polyphony and stale revisions are rejected; intentional permitted dissonance remains playable |
| Continuation | Thirty-minute offline run (automated if possible) without obvious endless repetition of a single phrase, unbounded event queues or transport failure; assess diversity from event logs |
| Audio stability | No unintended clicks, overload, clipping or underruns in tested scenarios; rapid input, pause/resume and focus changes are exercised |
| Visual quality | At least three distinct environments and actual depth, atmosphere, smooth transitions and meaningful score-driven transformations; screenshots and visual review |
| Progression | A discovered technique can be reused in a later journey; save/reload and replay reproduce accepted symbolic events |
| Performance | Record frame-time percentiles, memory trend, quality changes, device temperature/throttling observations where available; compare against target, mark unmeasured items |
| Build size | Exact minified HTML byte count and optional compression stats, with size trade-offs explained; no external core runtime assets |
| Android | If APK is built, install and launch on a named supported device, check WebGPU, audio, input, lifecycle and offline behavior; do not infer success from compilation alone |

### Musical quality review rubric

Use actual listening by humans as the artistic gate. Render audio examples from divergent play paths. Ask listeners to judge on 1–5 scales: melody memorability, harmonic coherence, musical development, expressive timbre, dynamic contrast, mix quality, and whether the music feels like a coherent composition. Compare to a deliberately simple scale-constrained random baseline, using original material in both cases. Objective diagnostics (onset error, pitch and voice-leading violations, motif recurrence, density, peaks) can flag defects but cannot replace aesthetic judgment. An agent without audio perception should not certify the sound as beautiful.

## 15. Technical references and further research

- WebGPU device API, secure-context and lifecycle considerations: https://developer.mozilla.org/en-US/docs/Web/API/GPUDevice
- WebGPU command encoding (why some browser-managed allocations are intrinsic): https://developer.mozilla.org/en-US/docs/Web/API/GPUDevice/createCommandEncoder
- WebGPU standard and samples: https://www.w3.org/TR/webgpu/ and https://webgpu.github.io/webgpu-samples/
- WGSL language: https://www.w3.org/TR/WGSL/
- Web Audio standard and scheduling: https://www.w3.org/TR/webaudio/ and https://developer.mozilla.org/en-US/docs/Web/API/BaseAudioContext/currentTime
- AudioWorklet and low-latency custom processing: https://developer.mozilla.org/en-US/docs/Web/API/AudioWorklet and https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API/Using_AudioWorklet
- Provider-specific example of structured outputs (optional, independent validator still required): https://developers.openai.com/api/docs/guides/structured-outputs
- Music Transformer and long-term motif coherence: https://magenta.withgoogle.com/music-transformer
- Further techniques to investigate: band-limited oscillator synthesis, digital waveguide and modal synthesis, feedback delay networks, procedural camera spline interpolation, seeded grammar-based composition, functional harmony and voice-leading, and adaptive game music horizontal resequencing / vertical arrangement. Research implementation details against authoritative references as necessary. Do not assume any particular music model is required or available.

## 16. Begin implementation now

Inspect the current repository and existing tools. If it is empty, create the project. Make reasonable engineering choices where this brief leaves details open, and document them. Prioritize a compelling working experience over excessive scaffolding. Do not stop after describing architecture.

For the first development pass, build the original composition library, validate the score contract, implement an audible local music engine and produce a minimal but visually strong WebGPU world in which three choices make genuine compositional differences. Continue through the playable vertical-slice milestones with tests and fixes as resources permit. Maintain a short progress/decision log and report the exact delivered files, launch commands, measured results, known limitations and remaining work. If a test cannot be run, mark it as unverified, not passed. If the environment lacks a browser or mobile hardware, use automated logic tests where possible and leave a reproducible testing procedure.

Start with Milestone 0 and follow the increment loop in [WORKFLOW.md](WORKFLOW.md): design card, cheapest proof, build, verify, review packet, gate. Record decisions and measurements in [DECISIONS.md](DECISIONS.md).

## 17. Open decisions for the director

These are not the agent's to settle. Until answered, the stated default applies.

| Decision | Default until decided |
|---|---|
| Reference phone and browser for the 60 FPS target | Provisional: Poco X3 NFC (Snapdragon 732G, Adreno 618, 1080×2400 display) running current Chrome for Android. Before relying on it, confirm on the device that the Android version is 12 or later and that `navigator.gpu.requestAdapter()` returns an adapter. Until numbers are measured on that phone, performance is reported as desktop-only and unverified on mobile |
| Final title (QUALIA is a working title; the repository is Harmonic-Music) | QUALIA |
| Who does listening and playtest reviews besides the director | Director alone |
| Whether any real LLM provider is ever called at runtime (Milestone D) | No; fake provider only |
| Haptics on supported devices | On, subtle, with a setting to disable |

**Do not produce a generic music visualizer. Do not produce an endless sequence of random notes. Do not build a beautiful world that happens to have unrelated background music. Build a world whose changing musical structure is the actual game.**
