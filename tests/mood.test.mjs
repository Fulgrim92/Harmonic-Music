import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createDirector, nextCompiled, setMood } from '../src/music/director.js'
import { MOOD_LADDER, moodEmotion, EMOTIONS } from '../src/music/emotion.js'

// Music proof for the success-driven mood (docs/design-cards/flow-and-tunnel.md).
function run(family, moodAt, count = 24, seed = 4) {
  const d = createDirector({ seed, family, autoTravel: false })
  const out = []
  for (let i = 0; i < count; i++) {
    if (moodAt !== null) setMood(d, moodAt(i))
    out.push(nextCompiled(d))
  }
  return { d, out }
}
const rung = (e) => MOOD_LADDER.indexOf(e)

test('neutral mood leaves the music exactly as it was', () => {
  for (const fam of ['lumen', 'vault']) {
    const a = run(fam, null)
    const b = run(fam, () => 0)
    assert.deepEqual(b.out.map((c) => c.info.emotion), a.out.map((c) => c.info.emotion))
    assert.deepEqual(Array.from(b.out[9].events.subarray(0, b.out[9].eventCount * 8)), Array.from(a.out[9].events.subarray(0, a.out[9].eventCount * 8)))
  }
})

test('the mood moves the emotion one rung per phrase at most', () => {
  for (const m of [-1, -0.3, 0.3, 0.6, 1]) {
    for (const cur of MOOD_LADDER) {
      for (const arc of MOOD_LADDER) {
        const e = moodEmotion(arc, cur, m)
        assert.ok(Math.abs(rung(e) - rung(cur)) <= 1, `${arc} from ${cur} at ${m} -> ${e}`)
      }
    }
  }
  assert.equal(moodEmotion('wonder', 'serene', 0), 'wonder')
})

test('sustained success builds up to triumph through a riser, again and again', () => {
  for (const fam of ['lumen', 'river', 'vault']) {
    const { d, out } = run(fam, () => 1)
    const em = out.map((c) => c.info.emotion)
    const first = em.indexOf('triumph')
    assert.ok(first >= 0 && first <= 6, `${fam}: first triumph at phrase ${first} (${em.join(' ')})`)
    // The build before it climbs and the arrival is prepared (riser) or struck (hit).
    for (let i = 1; i <= first; i++) assert.ok(rung(em[i]) >= rung(em[i - 1]) - 0, `${fam}: build never falls (${em.slice(0, first + 1).join(' ')})`)
    const arrivals = out.filter((c, i) => c.info.emotion === 'triumph' && (i === 0 || em[i - 1] !== 'triumph'))
    assert.ok(arrivals.length >= 3, `${fam}: ${arrivals.length} arrivals in 24 phrases`)
    for (const c of arrivals) assert.equal(c.info.technique, 'hit', `${fam}: arrivals open with a hit`)
    const risers = out.filter((c) => c.info.technique === 'riser').length
    assert.ok(risers >= 2, `${fam}: ${risers} risers`)
    // Faster and more intense on average than a neutral run.
    const neutral = run(fam, null).out
    const avg = (xs) => xs.reduce((s, c) => s + EMOTIONS[c.info.emotion].energy, 0) / xs.length
    assert.ok(avg(out) > avg(neutral) + 0.2, `${fam}: energy ${avg(out).toFixed(2)} vs ${avg(neutral).toFixed(2)}`)
    assert.equal(d.diagnostics.length, 0, JSON.stringify(d.diagnostics.slice(0, 2)))
  }
})

test('repeated failure sinks into melancholy within three phrases and stays there', () => {
  for (const fam of ['lumen', 'vault']) {
    const { d, out } = run(fam, () => -1)
    const em = out.map((c) => c.info.emotion)
    const first = em.indexOf('melancholy')
    assert.ok(first >= 0 && first <= 3, `${fam}: melancholy at ${first} (${em.join(' ')})`)
    for (let i = first; i < em.length; i++) assert.equal(em[i], 'melancholy', `${fam} phrase ${i}`)
    // Melancholy is slower and minor.
    assert.ok(out[em.length - 1].bpm < out[0].bpm || out[0].info.emotion === 'melancholy')
    assert.equal(d.diagnostics.length, 0)
  }
})

test('recovering from failure climbs back step by step', () => {
  const { out } = run('lumen', (i) => (i < 8 ? -1 : 1))
  const em = out.map((c) => c.info.emotion)
  assert.equal(em[7], 'melancholy')
  const top = em.indexOf('triumph', 8)
  assert.ok(top > 8 && top <= 14, em.join(' '))
  for (let i = 9; i <= top; i++) assert.equal(rung(em[i]) - rung(em[i - 1]), 1, em.join(' '))
  // After the arrival, tension holds the build until the next one may come.
  for (let i = top + 1; i < em.length; i++) assert.ok(em[i] === 'tension' || em[i] === 'triumph', em.join(' '))
})
