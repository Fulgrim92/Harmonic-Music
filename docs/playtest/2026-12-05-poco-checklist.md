# Poco test session: checklist (about 15 minutes)

What this session settles: the first real phone frame times, and the listening, visual and playtest gates that are still open from flow and the tunnel, mood, conducting play and the conducting lessons. Tick a box or write one word next to it; "felt wrong" with a time is enough for me to find it.

## 0. Setup (2 min)
1. On the PC: `npm run serve`.
2. Phone on USB, then on the PC: `adb reverse tcp:5173 tcp:5173`.
3. Phone in Chrome. Headphones on (the phone speaker hides the low strings and the echo).
4. Do not touch the screen during the bench runs.

## 1. Bench: two runs (2 min, no listening needed)
For each URL: open it, tap **Tap to begin**, put the phone down for 45 s, then tap **Copy report** and paste it into a chat or DECISIONS.md.

- [ ] Run 1 (fully awake and abstract, the heaviest picture): `http://localhost:5173/?bench=1&gfx=2&awake=1&abstract=1&diag=1`
- [ ] Run 2 (the typical mid-game picture): `http://localhost:5173/?bench=1&gfx=2&awake=0.8&abstract=0.6&diag=1`
- [ ] Does the report show GPU ms per pass, or only frame times? (Tells us whether Android Chrome offers GPU timestamps.)

## 2. A fresh play (10 min)
Open `http://localhost:5173/?tutorial=1` (this replays the tutorial and the conducting lessons). Play normally. The table says roughly when each thing should happen; they come with the music, so the times are approximate.

| When | What happens | Listen / look for | Your note |
|---|---|---|---|
| 0–1 min | First-minute tutorial: move, catch melody lights, choose a shape, swell | Lines readable in time? Anything unclear? | |
| ~1–2 min | **Cue lesson:** "A section waits in the glowing corner…"; a corner light grows | Do you find the corner before its light quickens? Do you have time to read the line and get there? | |
| right after a cue | You cue it, or it comes in by itself | Does a **cued** entry sound clearly fuller than one that came in on its own? | |
| ~2–3 min | **Answer lesson:** "The melody pauses for you next…", a halo around your light | Does the quiet bar feel like an **invitation**, or like a hole in the music? Do your flute notes follow your height? | |
| the phrase after | "Listen: the violins answer with your shape." | Do you **recognise your shape** in the violins? Does the echo sit well under the music or clash? | |
| 3–6 min | Catch many lights in a row | At 8 in a row: a flourish (harp, glockenspiel, or strings with a cymbal) and a flash. **Reward or noise?** Pace speeds up with the combo: exciting or stressful? | |
| 3–6 min | Keep succeeding | Does the music **build** (fuller, brighter, toward a triumphant arrival)? The tunnel/kaleidoscope: immersive or dizzying? | |
| 6–8 min | Now miss on purpose for a minute | Does the music turn **darker and sparser**, and does it come back when you play well again? Is the thinning fair or does it feel like punishment? | |
| any time | The gold trail after beating your best streak | Noticeable? Pleasant? | |

## 3. Five quick questions (1 min)
- [ ] Could you reach the corners while still catching melody lights? (yes / sometimes / no)
- [ ] Did anything make you stop playing? What?
- [ ] Hot or janky at any moment? (when?)
- [ ] One thing that felt best.
- [ ] One thing that felt worst.

## Two open design questions (answer whenever)
- Should awakening and collected stars **persist** between sessions?
- Should the start be **more abstract**?

The formal milestone C playtest (rubric 5.3, ideally with someone who has never seen the game) and the listening renders are listed in the [milestone C gate packet](../reviews/2026-12-05-milestone-C-gate.md), under "For the director".

Send me the two reports and your notes; I turn them into fixes and update the review packets. Nothing on this page counts as passed until you have signed it.
