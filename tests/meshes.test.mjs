import test from 'node:test'
import assert from 'node:assert/strict'
import { MESH_FLOATS, MESH_RANGE, packMeshes } from '../src/gpu/meshkit.js'
import { REALM_ART } from '../src/gpu/scene.js'

const TRI_BUDGET = 1500 // per mesh: design card luminous-depth.md

test('every realm mesh is sound: finite, unit normals, valid indices, inside the budget', () => {
  for (const art of REALM_ART) {
    for (const spec of art.meshes) {
      for (let v = 0; v < spec.variants; v++) {
        const m = spec.build(v)
        const name = `${art.prefix} kind ${spec.kind} variant ${v}`
        const n = m.v.length / MESH_FLOATS
        assert.ok(Number.isInteger(n) && n > 0, `${name}: whole vertices`)
        assert.ok(m.v.every(Number.isFinite), `${name}: finite`)
        assert.ok(m.i.length % 3 === 0 && m.i.length / 3 <= TRI_BUDGET, `${name}: ${m.i.length / 3} triangles`)
        assert.ok(m.i.every((i) => i >= 0 && i < n), `${name}: indices in range`)
        for (let k = 0; k < n; k++) {
          const o = k * MESH_FLOATS
          assert.ok(Math.abs(Math.hypot(m.v[o + 4], m.v[o + 5], m.v[o + 6]) - 1) < 1e-3, `${name}: unit normal at ${k}`)
          assert.ok(m.v[o + 3] <= 0.7 + 1e-9, `${name}: fully grown at growth 1`)
        }
      }
    }
  }
})

test('mesh building is deterministic and packing keeps every range', () => {
  const build = () => packMeshes(REALM_ART.flatMap((a) => a.meshes.flatMap((s) => Array.from({ length: s.variants }, (_, v) => s.build(v)))))
  const a = build()
  assert.deepEqual(a, build())
  let first = 0
  for (const r of a.ranges) { assert.equal(r.first, first); first += r.count }
  assert.ok(a.indices.length - first < 2, 'at most one padding index')
})

test('the 16-bit copy keeps every vertex value and index', () => {
  const meshes = REALM_ART.flatMap((a) => a.meshes.flatMap((s) => Array.from({ length: s.variants }, (_, v) => s.build(v))))
  const p = packMeshes(meshes)
  meshes.forEach((m, k) => {
    const from = p.ranges[k].base * MESH_FLOATS
    m.v.forEach((x, i) => assert.ok(Math.abs((p.vertices[from + i] / 32767) * MESH_RANGE - x) < 1.3e-4, `mesh ${k} value ${i}: ${x}`))
    assert.deepEqual([...p.indices.subarray(p.ranges[k].first, p.ranges[k].first + m.i.length)], m.i)
  })
})
