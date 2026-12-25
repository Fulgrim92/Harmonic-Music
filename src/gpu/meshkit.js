// Mesh building blocks (design card docs/design-cards/luminous-depth.md). Pure
// JS, run once at startup: realm files describe their objects with these.
//
// Vertex: position xyz, stage | normal xyz, glow | pivot xyz, part (12 floats).
//   stage  growth (0..1) at which the vertex unfolds out of its pivot; < 0 = always there
//   glow   emissive amount, read by the realm's material
//   part   free id for the realm's material and movement
// Units are the scenery shape's own units (multiplied by the piece's size); y is
// up from the ground at 0, z points away from the player.

export const MESH_FLOATS = 12
// On the GPU every value is a 16-bit fraction of MESH_RANGE: half the memory
// traffic of floats, in steps of 0.00025 units.
export const MESH_RANGE = 8
export const MESH_BYTES = MESH_FLOATS * 2

export function createMesh() {
  return { v: [], i: [] }
}

// Sets the attributes the next vertices share.
function meshVertex(m, p, n, o) {
  const l = Math.hypot(n[0], n[1], n[2]) || 1
  const q = o.pivot || p
  m.v.push(p[0], p[1], p[2], o.stage === undefined ? -1 : o.stage, n[0] / l, n[1] / l, n[2] / l, o.glow || 0, q[0], q[1], q[2], o.part || 0)
  return m.v.length / MESH_FLOATS - 1
}

const vsub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const vcross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const vnorm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l] }

// A flat-shaded polygon (triangle fan), normal from its winding.
// o: { stage, glow, pivot, part }; glows: optional per-corner glow.
export function addFace(m, pts, o = {}, glows = null) {
  const n = vcross(vsub(pts[1], pts[0]), vsub(pts[2], pts[0]))
  const at = pts.map((p, k) => meshVertex(m, p, n, glows ? { ...o, glow: glows[k] } : o))
  for (let k = 2; k < at.length; k++) m.i.push(at[0], at[k - 1], at[k])
}

// A smooth tube along a polyline. radii: one per point. closed: ends join.
// glows: optional glow per point. o.pivot defaults to the path's first point
// when the tube has a stage, so it grows out of its root.
export function addTube(m, path, radii, sides, o = {}, { closed = false, glows = null } = {}) {
  const n = path.length
  const opt = { ...o }
  if (opt.stage >= 0 && !opt.pivot) opt.pivot = path[0]
  const first = m.v.length / MESH_FLOATS
  let side = null
  for (let k = 0; k < n; k++) {
    const a = path[closed ? (k + n - 1) % n : Math.max(0, k - 1)]
    const b = path[closed ? (k + 1) % n : Math.min(n - 1, k + 1)]
    const t = vnorm(vsub(b, a))
    // Carry the frame along the path so the tube does not twist.
    let u = side === null ? vcross(t, Math.abs(t[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]) : vsub(side, t.map((c) => c * (side[0] * t[0] + side[1] * t[1] + side[2] * t[2])))
    u = vnorm(u)
    side = u
    const w = vcross(t, u)
    if (glows) opt.glow = glows[k]
    for (let s = 0; s < sides; s++) {
      const c = Math.cos((s / sides) * 2 * Math.PI)
      const d = Math.sin((s / sides) * 2 * Math.PI)
      const nn = [u[0] * c + w[0] * d, u[1] * c + w[1] * d, u[2] * c + w[2] * d]
      meshVertex(m, [path[k][0] + nn[0] * radii[k], path[k][1] + nn[1] * radii[k], path[k][2] + nn[2] * radii[k]], nn, opt)
    }
  }
  const rings = closed ? n : n - 1
  for (let k = 0; k < rings; k++) {
    for (let s = 0; s < sides; s++) {
      const a = first + k * sides + s
      const b = first + k * sides + (s + 1) % sides
      const c = first + ((k + 1) % n) * sides + s
      const d = first + ((k + 1) % n) * sides + (s + 1) % sides
      m.i.push(a, b, c, b, d, c)
    }
  }
}

// A faceted crystal: prism from base (radius r0) to shoulder (radius r1 at
// height hs), then a point at height h. dir leans the axis. pointed bottom if r0 = 0.
export function addCrystal(m, base, h, hs, r0, r1, sides, lean = [0, 0], o = {}, tipGlow = 1, baseGlow = 0.1) {
  const at = (r, y, s) => {
    const a = ((s + 0.5) / sides) * 2 * Math.PI
    return [base[0] + lean[0] * y + r * Math.cos(a), base[1] + y, base[2] + lean[1] * y + r * Math.sin(a)]
  }
  const tip = [base[0] + lean[0] * h, base[1] + h, base[2] + lean[1] * h]
  const mid = baseGlow + (tipGlow - baseGlow) * (hs / h)
  for (let s = 0; s < sides; s++) {
    if (r0 > 0) addFace(m, [at(r0, 0, s), at(r1, hs, s), at(r1, hs, s + 1), at(r0, 0, s + 1)], o, [baseGlow, mid, mid, baseGlow])
    else addFace(m, [base, at(r1, hs, s), at(r1, hs, s + 1)], o, [baseGlow, mid, mid])
    addFace(m, [at(r1, hs, s), tip, at(r1, hs, s + 1)], o, [mid, tipGlow, mid])
  }
}

// A box: c its centre, h its half extents.
export function addBox(m, c, h, o = {}) {
  const at = (x, y, z) => [c[0] + x * h[0], c[1] + y * h[1], c[2] + z * h[2]]
  for (const s of [-1, 1]) {
    addFace(m, [at(s, -1, -s), at(s, 1, -s), at(s, 1, s), at(s, -1, s)], o)
    addFace(m, [at(-s, s, -1), at(-s, s, 1), at(s, s, 1), at(s, s, -1)], o)
    addFace(m, [at(-s, -1, s), at(s, -1, s), at(s, 1, s), at(-s, 1, s)], o)
  }
}

// A low-poly ellipsoid; bump(dir) scales the radius (rocks, buds, canopies).
export function addBlob(m, c, r, rows, cols, o = {}, bump = null) {
  const first = m.v.length / MESH_FLOATS
  for (let j = 0; j <= rows; j++) {
    for (let k = 0; k < cols; k++) {
      const a = (j / rows) * Math.PI
      const b = (k / cols) * 2 * Math.PI
      const d = [Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b)]
      const s = bump ? bump(d) : 1
      meshVertex(m, [c[0] + d[0] * r[0] * s, c[1] + d[1] * r[1] * s, c[2] + d[2] * r[2] * s], [d[0] / r[0], d[1] / r[1], d[2] / r[2]], o.stage >= 0 && !o.pivot ? { ...o, pivot: c } : o)
    }
  }
  for (let j = 0; j < rows; j++) {
    for (let k = 0; k < cols; k++) {
      const a = first + j * cols + k
      const b = first + j * cols + (k + 1) % cols
      m.i.push(a, a + cols, b, b, a + cols, b + cols)
    }
  }
}

// Joins meshes into one vertex and one index array, with each mesh's range.
// Indices count from the mesh's own first vertex (base).
export function packMeshes(meshes) {
  let nv = 0
  let ni = 0
  for (const m of meshes) { nv += m.v.length; ni += m.i.length }
  const vertices = new Int16Array(nv)
  const indices = new Uint16Array(ni + (ni % 2)) // whole 4-byte words, as the upload wants them
  const ranges = []
  let v = 0
  let i = 0
  for (const m of meshes) {
    for (let k = 0; k < m.v.length; k++) vertices[v + k] = Math.round((m.v[k] / MESH_RANGE) * 32767)
    indices.set(m.i, i)
    ranges.push({ first: i, count: m.i.length, base: v / MESH_FLOATS })
    v += m.v.length
    i += m.i.length
  }
  return { vertices, indices, ranges }
}
