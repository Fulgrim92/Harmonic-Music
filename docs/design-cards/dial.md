# The dial: turning the phone
Milestone: Infinite Score (director, 2026-12-22: "can we add some elements in which we assess the rotation of the phone")   Status: built; listening, visual and playtest gates pending, and never run on a phone.

## Player experience
Now and then a dial opens in the middle of the picture. A bright light on it stays where up is, like the bubble of a level. Golden marks light up one side, then the other, then home: turn the phone so the light meets each mark on the beat, and a chord rings out, fuller the closer you were. In between, leaning the phone looks around a little and tips the band between its low and its high instruments.

## Musical effect
| Act | Answer | When |
|---|---|---|
| Mark met within 14, 9 or 5 degrees | A rolled chord of 2, 3 or 4 tones of the sounding harmony, higher with each mark; the last adds one, and an octave when perfect | On the bar line |
| Mark missed | Nothing | |
| Leaning left | Arpeggio, counter-melody and high voices step back, so the bass leads | At once |
| Leaning right | The bass steps back | At once |

- Each mark also fills the ring of the turn a little.
- A dial needs a phrase without shapes, light, gates, sweep or answer bar, so nothing competes. About one a minute; if two pass untouched, about a third as often.
- Marks lie 13 to 30 degrees from level, so the screen does not flip in ordinary use.
- Live playing, like the sweep: not saved with a piece.

## Reading the rotation
From where "up" is on the screen (deviceorientation, no compass), so upright, reclined and lying in the hand all work. Lying flat, turning means tilting a side down. Five degrees around level do nothing.

## Access
Only where a sensor answers; without one the game is as before. Nothing is ever lost by not turning. The pause screen has a switch, "Tilt on / off". Some browsers ask for permission at Play.

## Review aids
`?dial=1`: a dial in every phrase with room. `?tilt=1`: the A and D keys turn the phone. `?tilt=0`: off.

## Budget
At most 31 more sprites while a dial is open (cap 192). No shader changes.

## Kill criterion
If turning and watching the picture at once is uncomfortable, the dial goes and only the leaning stays.
