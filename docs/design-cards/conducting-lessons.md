# Conducting lessons: teaching the cue and the answer in the world
Milestone: C (director: "Yes, extend it", on extending the tutorial to teach cueing a section and answering in the quiet bar)   Status: built; playtest gate pending. Review: [2026-12-05-conducting-lessons.md](../reviews/2026-12-05-conducting-lessons.md)

## Player experience
The first-minute tutorial ([tutorial-and-effects.md](tutorial-and-effects.md)) teaches moving, catching, choosing and swelling. Cues and responses come later and at the music's moments, not the player's, so they cannot be steps in that line. Instead they are taught **the first time each one happens**, as one short line at that moment, with the world ringing what the line talks about.

| Lesson | Starts when | Line | What rings | Then |
|---|---|---|---|---|
| Cue | A section starts waiting in its corner | "A section waits in the glowing corner. Be there as its light quickens, and it comes in." | The waiting section's light grows and brightens | Cued: "It came in on your cue." (taught). It came in by itself: "It came in on its own. Next time, meet it as its light quickens." (try again at the next waiting section; after 3 tries it stops asking) |
| Answer | One bar before the quiet bar | "The melody pauses for you next. Move up and down: you play." | Your light | You played 3 or more notes: "Listen: the violins answer with your shape." (taught). Fewer: the lesson waits for the next quiet bar; after 2 tries it stops asking |

- **Never before the basics:** lessons start only after the first-minute tutorial has finished.
- **The music will not wait:** a lesson starts on its musical moment, when the score plans the waiting section (about one bar before the first cue bar) or one bar before the quiet bar. Its line wins over a being or gate caption and over a feedback line; a caption still shows afterwards if its time is not up. (First built behind captions and feedback; the offline run showed the cue line then arrived after bar 2, so it was changed before review.)
- **One at a time:** a lesson that is running keeps its line until it resolves. The answer lesson may cut short a feedback line, never a running cue lesson.
- **Returning players** who finished the old tutorial still get the two lessons once: they have their own `localStorage` key, `qualia.conductingTaught`. `?tutorial=1` forces them too; `?tutorial=0` skips them.
- **Never blocking:** the music never waits for a lesson; a missed one simply comes again with the music.

## Musical effect
None. The lessons read the world's committed cue and response state; they never steer the music.

## Pillar check
- **Fluid, not buttons:** no screens, no prompts to tap; one line, then doing it.
- **Restraint:** at most two lessons, each repeated only a few times, then silence forever.
- **The score is the source:** a lesson appears because the score has a waiting section or a quiet bar, never the other way round.

## Budget
Scalars in the tutorial state; the lines are constant strings. No allocation per frame. One extra multiply on the section sprite's size and glow when it is rung.

## Proof and test
`tests/tutorial.test.mjs`:
- An inactive tutorial with lessons on shows the cue line more than 2 s before bar 2 while a section waits, rings the section, and marks the cue taught when the player sits at the corner over the cue bars.
- An absent player gets the "on its own" line; after three tries the lesson stops asking.
- A player who moves through the quiet bar gets the answer line more than 2 s before it and the echo line after, and the answer is taught; a still player is asked again, at most twice.
- Lessons never start before the first-minute tutorial finishes.
- With lessons off, nothing new is ever shown (the old tests still pass).

Browser: `?tutorial=1` and a fresh `localStorage` show the lines in the hint slot without console errors.

## Kill criterion
If the lines arrive too late to act on (the cue is gone by the time the line has faded in), show the cue line one phrase early, from the moment the score plans the waiting section, before cutting the lesson.
