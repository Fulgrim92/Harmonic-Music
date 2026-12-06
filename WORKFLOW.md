# QUALIA — Design and Development Workflow

How the game gets designed, built and signed off. [QUALIA_design.md](QUALIA_design.md) says **what** to build and why; this file says **how** work moves from an idea to an accepted increment. When the two disagree, fix the design doc through change control (section 6) rather than quietly deviating.

## 1. Roles

| Role | Who | Owns |
|---|---|---|
| Director | The human | Taste. Signs every gate that involves listening, looking or playing. Decides scope cuts and open decisions. |
| Agent | Claude Code (main session and subagents) | Design proposals, implementation, automated verification, measurement, honest reporting. |

The agent cannot hear audio or judge beauty or feel. It never marks a listening, visual or playtest gate as passed. It prepares evidence and the director decides.

## 2. Sources of truth

| File | Purpose | Changes when |
|---|---|---|
| `QUALIA_design.md` | Vision, constraints, acceptance tests | Change control only |
| `WORKFLOW.md` | This process | The process proves wrong |
| `DECISIONS.md` | Dated log of engineering and design decisions, measured results, cuts | Every increment |
| `docs/design-cards/` | One card per feature, written before building it | Per feature |
| `docs/reviews/` | Gate packets: what was verified, what the director decided | Per gate |
| `CLAUDE.md` | Standing rules every agent session loads | Rarely |

## 3. The increment loop

Every feature, large or small, goes through the same seven steps. An increment should fit in one working session and leave the build playable.

```text
1 Frame → 2 Design card → 3 Cheapest proof → 4 Build → 5 Verify → 6 Review packet → 7 Gate + log
              ↑                                                                        │
              └────────────────────── rework or cut ───────────────────────────────────┘
```

**1. Frame.** State the increment in one sentence as a player experience ("the player hears a counter-melody before seeing where it comes from"), and name the milestone it serves. If it serves none, it waits.

**2. Design card.** Write `docs/design-cards/<slug>.md` using the template below. For anything with a wide solution space (a new mechanic, a realm, a discovery recipe, a patch family) run the `design-increment` workflow (section 7), which produces three independent proposals, has each one attacked, and merges them into one card. For small work, write the card directly. The card is short on purpose; if it does not fit on one screen the increment is too big.

**3. Cheapest proof.** Before the full build, prove the riskiest assumption in the cheapest medium:

| Risk | Cheapest proof |
|---|---|
| Does the music work? | Symbolic score, rendered offline to a temporary WAV, plus the objective checks |
| Does the mechanic read? | Flat-shaded greybox in the real renderer, real input, no art |
| Does it fit the frame budget? | Isolated shader or draw-call test with timing |
| Does the mapping feel connected? | Audio plus a single visual parameter driven from the committed score |

Music is proven first. A mechanic whose musical result is not worth hearing is cut before any shader is written.

**4. Build.** Implement inside the existing module boundaries. Music and DSP core stay pure and runnable in Node (design doc §1). Keep the build playable at every commit.

**5. Verify.** Run everything automated: unit tests, score validator, long-run planner simulation, offline render checks (peak, clipping, voice counts), bundle and size report, and where a browser is available, a real launch with a screenshot and console check. Anything that could not be run is recorded as **unverified**, never as passed.

**6. Review packet.** Write `docs/reviews/<date>-<slug>.md` containing: what changed, how to launch it, measured results, unverified items, and the specific questions the director needs to answer (from the rubrics in section 5). Attach or point to audio previews and screenshots. For anything that changes the sound, run `npm run audio-check` and include its result: it measures the rendered audio against the score (timing, pitch, balance, defects, the kit's tone) and writes spectrogram pictures the agent can inspect. Its result is evidence; it never passes a listening gate.

**7. Gate and log.** The director plays, listens and answers. Outcome is one of **accept**, **rework** (with the reason), or **cut**. The outcome and any measured numbers go into `DECISIONS.md`.

### Design card template

```markdown
# <Feature name>
Milestone: <0/A/B/C/D/E>   Status: proposed | proven | built | accepted | cut

## Player experience
One or two sentences, from the player's seat. No implementation words.

## Musical effect
What changes in the score: which roles, harmony, motif, rhythm, form. At which timescale it commits (beat / bar / phrase / movement).

## World effect
What the player sees, and which score state drives it (design doc §8 mapping table).

## Pillar check
Which pillar it serves; which anti-pillar it risks and how that is avoided.

## Budget
Frame time, draw calls, voices, bundle bytes — estimated now, measured later.

## Proof and test
The cheapest proof (step 3) and the automated test that will keep it working.

## Kill criterion
The observation that would make us cut this.
```

## 4. Milestone track

Milestones come from design doc §13. Each ends in a gate; nothing from the next milestone starts until the gate is accepted or the director explicitly waives it.

| Milestone | Goal | Agent evidence | Director gate |
|---|---|---|---|
| **0 Harness** | Project skeleton that can test and measure itself | Bundler producing one `index.html`, size report, Node test runner, offline WAV renderer, planner soak test — all runnable with one command each | Confirms the commands work on their machine |
| **A Music-first proof** | Three theme families, transport, planner, validator, three good patches, audition screen | Validator tests, 30-minute simulated planner run with diversity stats, peak/clipping report, WAV previews of each family and of three player intents | **Listening gate** (rubric 5.1). Blocks everything visual. |
| **B World** | WebGPU Genesis and Forest, one transition, one-finger control, score-driven cues | Real-browser screenshots, frame-time percentiles on desktop (labelled as desktop), console clean | **Visual gate** (rubric 5.2) |
| **C Playable loop** | Choices, commitment, discoveries, cathedral, persistence, five-minute slice, endless continuation | Choice-causality diff between two paths, save/replay round-trip test, pause/resume test | **Playtest gate** (rubric 5.3), ideally with one person who has not seen the game |
| **D Live composer** (optional) | Provider-neutral adapter with fake provider | Tests for valid, invalid, stale, slow, disconnected responses | Budget approval before any real provider is called |
| **E Mobile** | Minified build, on-device profiling, packaging investigation | Exact byte sizes; on-device numbers only from a real named device | Plays it on the reference phone |

Run the `milestone-gate` workflow (section 7) to produce the evidence table for a gate.

## 5. Review rubrics

Score 1–5 where asked. A 2 or lower on any line means rework.

### 5.1 Listening (screen off)

1. Can you hum the main theme after one listen?
2. Does the harmony sound intentional?
3. Does the piece go somewhere, and come back?
4. Do the instruments sound like instruments, not test tones?
5. Is there contrast between quiet and full passages?
6. Is the mix clear on phone speakers and on headphones?
7. Is it clearly better than the scale-constrained random baseline rendered through the same patches?
8. Triggering each player intent: is the difference audible within one phrase, and still coherent?

### 5.2 Visual

1. Does it read as a place, with foreground, midground and horizon?
2. Is there a coherent palette and light direction?
3. Do the visual changes land on musical events without flashing?
4. Is portrait framing comfortable, with steering that does not cause discomfort?
5. Would a still frame work as a screenshot?

### 5.3 Playtest (five minutes, no instructions)

1. Within 60 seconds, did the player realise their input changes the music?
2. Could they tell the three choices apart before choosing?
3. Did a choice ever feel wrong or punishing?
4. Was there a moment of surprise or delight? When?
5. At the cadence, did they want to continue?
6. Doing nothing: is it still pleasant?
7. Two runs with different choices: do they describe them as different pieces?

## 6. Change control for the design doc

The design doc is a hypothesis. When building shows part of it is wrong, too expensive or contradictory:

1. Write the problem and the proposed amendment in `DECISIONS.md`.
2. Small clarifications and corrections: the agent edits the design doc and notes it in the log.
3. Anything that changes a pillar, a constraint in §1, a milestone exit criterion or an acceptance test needs the director's yes first.
4. Bump the version line at the top of the design doc.

Scope pressure is resolved by cutting in this order: later realms → optional live composer → extra patch families → extra discovery recipes → visual effects. Never cut: musical continuity, choice causality, the three first-slice realms.

## 7. Working with Claude Code

**Session start.** Read `DECISIONS.md` (latest entries) and the current milestone row above; pick the next increment; follow the loop.

**Saved workflows** live in `.claude/workflows/`. They spawn several agents and cost accordingly, so they run only when asked for by name:

| Workflow | Ask for it with | What it does | Agents |
|---|---|---|---|
| `design-increment` | "run the design-increment workflow for *feature*" | Three proposals from different seats (composer, player, engine), each attacked by a critic, merged into one design card | 7 |
| `milestone-gate` | "run the milestone-gate workflow for milestone *X*" | Lists the exit criteria, checks each against the real repo, returns an evidence table with pass / fail / unverified / needs-human | up to 10 |

Both return text; the main session saves the result to `docs/design-cards/` or `docs/reviews/`.

**Session end.** Append to `DECISIONS.md`: what was done, measured numbers, what is unverified, what is next.
