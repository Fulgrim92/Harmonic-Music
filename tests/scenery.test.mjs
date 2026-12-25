import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createScenery, updateScenery, writeScenery, SCN_FLOATS, SCN_TREE, SCN_ARCH, SCN_SHARD, SCN_DUST, SCN_FILAMENT, SCN_TUFT, SCN_FIREFLY, CLEAR_X, REALMS } from '../src/game/scenery.js'

const SR = 48000
const FRAME = SR / 60

// Plays a list of phrases ({ realm, family, intent, seconds, bpm }) through the scenery.
function run(phrases, { seed = 1, dynamics = 0.5, onFrame } = {}) {
  const s = createScenery({ seed, sampleRate: SR })
  let frame = 0
  let index = 0
  for (const p of phrases) {
    const info = { index: index++, realm: p.realm, family: p.family || p.realm, intent: p.intent || null }
    const end = frame + p.seconds * SR
    for (; frame < end; frame += FRAME) {
      updateScenery(s, frame, info, p.bpm || 80, dynamics)
      if (onFrame) onFrame(s, info)
    }
  }
  return s
}

function instances(s, thin = 0) {
  const out = new Float32Array(96 * SCN_FLOATS)
  const n = writeScenery(s, out, 96, thin)
  const list = []
  for (let i = 0; i < n; i++) {
    const o = i * SCN_FLOATS
    list.push({ x: out[o], y: out[o + 1], d: out[o + 2], size: out[o + 3], kind: out[o + 6], growth: out[o + 7], alpha: out[o + 9], raw: out.subarray(o, o + SCN_FLOATS) })
  }
  return list
}

const forest = (n, seconds = 8, extra = {}) => Array.from({ length: n }, () => ({ realm: 'forest', family: 'river', seconds, ...extra }))

test('the view is filled from the first frame', () => {
  for (const realm of REALMS) {
    const list = instances(run([{ realm, seconds: 0.02 }]))
    assert.ok(list.length >= 6, `${realm}: ${list.length}`)
  }
})

test('scenery is deterministic for a seed and differs between seeds', () => {
  const a = instances(run(forest(3))).map((e) => [...e.raw])
  const b = instances(run(forest(3))).map((e) => [...e.raw])
  const c = instances(run(forest(3), { seed: 2 })).map((e) => [...e.raw])
  assert.deepEqual(a, b)
  assert.notDeepEqual(a, c)
})

test('travel speed follows the tempo', () => {
  const slow = run([{ realm: 'forest', seconds: 10, bpm: 60 }]).travel
  const fast = run([{ realm: 'forest', seconds: 10, bpm: 120 }]).travel
  assert.ok(Math.abs(fast / slow - 2) < 0.05, `${slow} vs ${fast}`)
})

test('scenery approaches the player and is written far to near', () => {
  const s = run(forest(1, 3))
  const before = instances(s)
  for (let i = 1; i < before.length; i++) assert.ok(before[i].d <= before[i - 1].d + 0.05, 'far to near')
  const far = before[0]
  updateScenery(s, s.lastFrame + SR, { index: 0, realm: 'forest', family: 'river' }, 80, 0.5)
  const after = instances(s)
  const same = after.find((e) => e.x === far.x && e.y === far.y)
  assert.ok(same && same.d < far.d, 'the same piece is nearer a second later')
})

test('after a realm change, new scenery belongs to the new realm while the old passes by', () => {
  let mixedSeen = false
  const s = run([...forest(2), { realm: 'cathedral', family: 'vault', seconds: 40 }], {
    onFrame: (sc, info) => {
      if (info.realm !== 'cathedral') return
      const list = instances(sc)
      const trees = list.filter((e) => e.kind === SCN_TREE)
      const arches = list.filter((e) => e.kind === SCN_ARCH)
      if (trees.length && arches.length) {
        mixedSeen = true
        // During the journey, the cathedral is further away than the forest.
        assert.ok(Math.max(...arches.map((e) => e.d)) > Math.max(...trees.map((e) => e.d)))
      }
    },
  })
  assert.ok(mixedSeen, 'both realms visible during the transition')
  const end = instances(s)
  assert.equal(end.filter((e) => e.kind === SCN_TREE).length, 0, 'the forest has passed')
  assert.ok(end.some((e) => e.kind === SCN_ARCH))
  assert.ok(s.weights[2] > 0.99)
})

test('the forest grows as the motif recurs', () => {
  const young = instances(run(forest(1, 30))).filter((e) => e.kind === SCN_TREE)
  const grown = instances(run(forest(8, 30))).filter((e) => e.kind === SCN_TREE)
  const avg = (l, f) => l.reduce((a, e) => a + f(e), 0) / l.length
  assert.ok(grown.length > young.length, `${young.length} -> ${grown.length} trees`)
  assert.ok(avg(grown, (e) => e.size) > avg(young, (e) => e.size) * 1.2)
  assert.ok(avg(grown, (e) => e.growth) > 0.8)
})

test('texture choices unfold the cathedral', () => {
  const plain = run(Array.from({ length: 3 }, () => ({ realm: 'cathedral', family: 'vault', seconds: 6 })))
  const rich = run(Array.from({ length: 3 }, () => ({ realm: 'cathedral', family: 'vault', seconds: 6, intent: 'texture' })))
  assert.ok(rich.growthNow > plain.growthNow + 0.3)
})

test('the play lanes stay clear except for the nave arches and dust', () => {
  for (const realm of REALMS) {
    const s = run(Array.from({ length: 8 }, () => ({ realm, seconds: 8 })))
    for (const e of instances(s)) {
      if (e.kind === SCN_ARCH) assert.equal(e.x, 0)
      else if (e.kind === SCN_TREE || e.kind === SCN_SHARD || e.kind === SCN_FILAMENT || e.kind === SCN_TUFT || e.kind === SCN_FIREFLY) assert.ok(Math.abs(e.x) >= CLEAR_X, `${realm} kind ${e.kind} at ${e.x}`)
      else assert.equal(e.kind, SCN_DUST)
    }
  }
})

test('instances are finite, bounded and faded at both ends', () => {
  const s = run([...forest(3), { realm: 'genesis', seconds: 20 }, { realm: 'cathedral', seconds: 20 }])
  const list = instances(s)
  assert.ok(list.length <= 96)
  for (const e of list) {
    for (const v of e.raw) assert.ok(Number.isFinite(v))
    assert.ok(e.alpha > 0 && e.alpha <= 1)
    assert.ok(e.d > -0.1 && e.d < 1.8)
  }
})

test('the first phrase heard sets the place at once, even after idling', () => {
  const s = createScenery({ seed: 1, sampleRate: SR })
  for (let f = 0; f < 5 * SR; f += FRAME) updateScenery(s, f, null, 80, 0.5)
  assert.ok(instances(s).some((e) => e.kind === SCN_DUST))
  updateScenery(s, 5 * SR, { index: 0, realm: 'forest', family: 'river' }, 80, 0.5)
  const list = instances(s)
  assert.ok(list.filter((e) => e.kind === SCN_TREE).length >= 6)
  assert.ok(list.every((e) => e.raw[10] === 1), 'nothing left from Genesis')
  assert.ok(Math.min(...list.map((e) => e.d)) < 0.3, 'trees close by, not only at the horizon')
})

test('every realm has air, ground detail close by, and the forest has fireflies', () => {
  for (const realm of REALMS) {
    const list = instances(run(Array.from({ length: 4 }, () => ({ realm, seconds: 8 }))))
    assert.ok(list.some((e) => e.kind === SCN_DUST), `${realm} air`)
    assert.ok(list.some((e) => e.kind === SCN_TUFT && e.d < 0.5), `${realm} ground detail near`)
    assert.ok(list.length < 96, `${realm} stays under the cap: ${list.length}`)
  }
  const forest = instances(run(Array.from({ length: 8 }, () => ({ realm: 'forest', seconds: 8 }))))
  assert.ok(forest.some((e) => e.kind === SCN_FIREFLY))
})

test('lower quality levels thin only air, ground detail and fireflies', () => {
  const s = run(forest(4))
  const count = (list, k) => list.filter((x) => x.kind === k).length
  const [full, mid, low] = [0, 1, 2].map((thin) => instances(s, thin))
  for (const k of [SCN_TREE, SCN_FILAMENT]) {
    assert.equal(count(mid, k), count(full, k))
    assert.equal(count(low, k), count(full, k))
  }
  assert.ok(count(full, SCN_DUST) > 0 && count(mid, SCN_DUST) < count(full, SCN_DUST))
  assert.equal(count(mid, SCN_TUFT), count(full, SCN_TUFT))
  assert.ok(count(low, SCN_TUFT) < count(full, SCN_TUFT))
  assert.ok(low.length < mid.length && mid.length < full.length)
  // The same pieces are dropped every frame: thinning is stable, never flickering.
  assert.deepEqual(instances(s, 2).map((x) => x.x), low.map((x) => x.x))
})

test('before play the view shows the world the journey will begin in', () => {
  for (let r = 0; r < REALMS.length; r++) {
    const s = createScenery({ seed: 1, sampleRate: SR })
    s.start = r
    for (let f = 0; f < SR; f += FRAME) updateScenery(s, f, null, 80, 0.5)
    const list = instances(s)
    assert.ok(list.length >= 6 && list.every((e) => e.raw[10] === r), REALMS[r])
  }
})
