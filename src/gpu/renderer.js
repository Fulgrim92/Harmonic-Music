// WebGPU renderer (design card docs/design-cards/luminous-depth.md). Per frame:
//   0. Field: the tunnel's flow values, small target (src/gpu/tunnel.js).
//   1. World, linear HDR with depth: the meshes, their mirror images, then sky and
//      ground around the first and over the second (the ground lets the mirror
//      world through where it is wet or polished), the player's stars, light in
//      the air, and the beings on top. The solid things come first so that
//      nothing is shaded where they will cover it; see DEPTH_* below.
//   2. Bloom: half-size steps down and up again (src/gpu/post.js).
//   3. Composite: bloom, tone curve and the score-driven grade, to the canvas.
// The projection matches src/game/world.js project(). Every GPU object is
// created once, size-dependent targets only when the canvas size or the
// antialiasing changes; per frame only buffers are written.

import { HORIZON_CLIP_Y } from '../game/world.js'
import { SCN_FLOATS, SCN_DUST, SCN_FIREFLY } from '../game/scenery.js'
import { bakeNoise, bakeLattice, toHalfArray, NOISE_SIZE, LATTICE_SIZE } from './noisetex.js'
import { SKY_FLOATS } from './common.js'
import { MESH_BYTES, packMeshes } from './meshkit.js'
import { REALM_ART, SKY_WGSL, SKY_EARLY, SKY_LATE, SKY_ALL, meshWgsl } from './scene.js'
import { FIELD_WGSL } from './tunnel.js'
import { AIR_WGSL } from './air.js'
import { SPRITE_WGSL } from './beings.js'
import { BLOOM_LEVELS, POST_FLOATS, BLOOM_DOWN_WGSL, BLOOM_UP_WGSL, COMPOSITE_WGSL } from './post.js'

export const MAX_SPRITES = 192
export const SPRITE_FLOATS = 12
export const MAX_SCENERY = 96
export const MAX_STARS = 48
export const GRADE_FLOATS = 8
const MESH_KINDS = 8

// Layers of the world pass as slices of the depth range (reversed depth: greater
// is nearer): mirror images behind everything, then the sky, the real meshes, the
// beings. Each slice is set with the viewport.
const DEPTH_MIRROR = [0, 0.5]
const DEPTH_SKY = [0.5, 0.5]
const DEPTH_WORLD = [0.5, 1]
const DEPTH_FRONT = [1, 1]

const ADD_BLEND = { color: { srcFactor: 'one', dstFactor: 'one', operation: 'add' }, alpha: { srcFactor: 'one', dstFactor: 'one', operation: 'add' } }
const OVER_BLEND = { color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' }, alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' } }

// The world pass's pipelines for one sample count. Waits only for what the
// first picture needs (first: its realm); the other realms' follow in the
// background, one after another, and stay null until then (done: all are there).
// styled: with the looks of the styles (src/gpu/style.js); without, the plain
// style costs nothing extra.
async function createWorldPipelines(device, modules, layouts, format, count, first, styled) {
  const STYLED = { STYLED: styled ? 1 : 0 }
  const depth = (write, compare) => ({ format: 'depth24plus', depthWriteEnabled: write, depthCompare: compare })
  const multisample = { count }
  const make = (module, buffers, blend, depthStencil, constants, layout, shading = undefined) => device.createRenderPipelineAsync({
    layout,
    vertex: { module, entryPoint: 'vs', buffers, constants },
    fragment: { module, entryPoint: 'fs', targets: [blend === null ? { format } : { format, blend }], constants: shading },
    primitive: { topology: 'triangle-list' }, depthStencil, multisample,
  })
  const sprite = (mirror) => make(modules.sprite, [layouts.instance], ADD_BLEND, depth(false, 'greater-equal'), { MIRROR: mirror, ...STYLED }, layouts.spritePipe, STYLED)
  const sky = (worlds) => make(modules.sky, [], OVER_BLEND, depth(false, 'greater-equal'), STYLED, layouts.skyPipe, { WORLDS: worlds, ...STYLED })
  const mesh = (realm, mirror) => make(modules.meshes[realm], [layouts.instance, layouts.mesh], null, depth(true, 'greater'), { MIRROR: mirror, ...STYLED }, layouts.plainPipe, STYLED)
  const none = () => modules.meshes.map(() => null)
  const set = { skies: [null, null, null, null], air: null, sprites: null, spritesMirror: null, meshes: none(), meshesMirror: none(), done: null }
  const skyOf = (worlds) => sky(worlds).then((p) => { set.skies[worlds] = p })
  const realmOf = (realm) => Promise.all([mesh(realm, 0), mesh(realm, 1)]).then(([a, b]) => { set.meshes[realm] = a; set.meshesMirror[realm] = b })
  const group = first < 3 ? SKY_EARLY : SKY_LATE
  await Promise.all([
    skyOf(group), realmOf(first),
    make(modules.air, [layouts.instance], ADD_BLEND, depth(false, 'greater-equal'), {}, layouts.plainPipe).then((p) => { set.air = p }),
    sprite(0).then((p) => { set.sprites = p }), sprite(1).then((p) => { set.spritesMirror = p }),
  ])
  const rest = async () => {
    for (let k = 1; k < modules.meshes.length; k++) await realmOf((first + k) % modules.meshes.length)
    await skyOf(SKY_ALL)
    await skyOf(SKY_EARLY + SKY_LATE - group)
  }
  set.done = rest()
  set.done.catch(() => {}) // reported where it is awaited
  return set
}

// The smallest sky that has every world now in sight, or any that is ready.
function skyFor(set, u) {
  const early = u[16] + u[17] + u[18] + u[20] + u[21] + u[22] > 0.004
  const late = u[44] + u[45] + u[46] + u[47] + u[48] + u[49] + u[50] + u[51] > 0.004
  return set.skies[(early ? SKY_EARLY : 0) + (late ? SKY_LATE : 0)] || set.skies[SKY_ALL] || set.skies[SKY_EARLY] || set.skies[SKY_LATE]
}

// realm: the one the first picture shows (index into REALM_ART).
export async function createRenderer(canvas, realm = 0) {
  if (!('gpu' in navigator)) throw new Error('navigator.gpu missing: this browser does not expose WebGPU')
  const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' })
  if (!adapter) throw new Error('requestAdapter() returned null: WebGPU blocked or unsupported on this GPU/driver')
  const info = adapter.info || {}
  // GPU timestamps, where offered, let ?bench=1 measure each pass's GPU time. The
  // packed float format halves the world target's bandwidth on phones that have it.
  const wanted = ['timestamp-query', 'rg11b10ufloat-renderable'].filter((f) => adapter.features.has(f))
  const canTime = wanted.includes('timestamp-query')
  const device = await adapter.requestDevice({ requiredFeatures: wanted })
  const context = canvas.getContext('webgpu')
  const format = navigator.gpu.getPreferredCanvasFormat()
  context.configure({ device, format, alphaMode: 'opaque' })
  const hdr = wanted.includes('rg11b10ufloat-renderable') ? 'rg11b10ufloat' : 'rgba16float'

  const shader = (code) => device.createShaderModule({ code })
  const modules = { sky: shader(SKY_WGSL), air: shader(AIR_WGSL), sprite: shader(SPRITE_WGSL), meshes: REALM_ART.map((a) => shader(meshWgsl(a))) }
  const VF = GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT
  const plainBgl = device.createBindGroupLayout({ entries: [{ binding: 0, visibility: VF, buffer: {} }] })
  const skyBgl = device.createBindGroupLayout({ entries: [{ binding: 0, visibility: VF, buffer: {} }, { binding: 1, visibility: GPUShaderStage.FRAGMENT, texture: {} }, { binding: 2, visibility: GPUShaderStage.FRAGMENT, sampler: {} }, { binding: 3, visibility: GPUShaderStage.FRAGMENT, texture: {} }, { binding: 4, visibility: GPUShaderStage.FRAGMENT, sampler: {} }] })
  const pipeLayout = (l) => device.createPipelineLayout({ bindGroupLayouts: [l] })
  const vec4s = (first, n) => Array.from({ length: n }, (_, k) => ({ shaderLocation: first + k, offset: k * 16, format: 'float32x4' }))
  const layouts = {
    plainPipe: pipeLayout(plainBgl), spritePipe: pipeLayout(plainBgl), skyPipe: pipeLayout(skyBgl),
    instance: { arrayStride: SCN_FLOATS * 4, stepMode: 'instance', attributes: vec4s(0, 3) },
    mesh: { arrayStride: MESH_BYTES, stepMode: 'vertex', attributes: [0, 1, 2].map((k) => ({ shaderLocation: 3 + k, offset: k * 8, format: 'snorm16x4' })) },
  }
  const post = (code, target, constants = {}, blend = undefined) => {
    const module = shader(code)
    return device.createRenderPipelineAsync({
      layout: 'auto', vertex: { module, entryPoint: 'vs' },
      fragment: { module, entryPoint: 'fs', targets: [{ format: target, blend }], constants },
      primitive: { topology: 'triangle-list' },
    })
  }
  const [set4, field, bloomFirst, bloomDown, bloomUp, composite] = await Promise.all([
    createWorldPipelines(device, modules, layouts, hdr, 4, realm, false),
    post(FIELD_WGSL, 'rg16float'),
    post(BLOOM_DOWN_WGSL, hdr, { FIRST: 1 }),
    post(BLOOM_DOWN_WGSL, hdr, { FIRST: 0 }),
    post(BLOOM_UP_WGSL, hdr, {}, ADD_BLEND),
    post(COMPOSITE_WGSL, format),
  ])

  // Meshes: built once, all in one buffer. meshOf[realm][kind] = [first mesh, variants].
  const built = []
  const meshOf = REALM_ART.map(() => Array.from({ length: MESH_KINDS }, () => null))
  REALM_ART.forEach((art, k) => {
    for (const spec of art.meshes) {
      meshOf[k][spec.kind] = [built.length, spec.variants]
      for (let v = 0; v < spec.variants; v++) built.push({ realm: k, mesh: spec.build(v) })
    }
  })
  const packed = packMeshes(built.map((b) => b.mesh))
  const bufferOf = (data, usage) => {
    const b = device.createBuffer({ size: data.byteLength, usage: usage | GPUBufferUsage.COPY_DST })
    device.queue.writeBuffer(b, 0, data)
    return b
  }
  const meshVertices = bufferOf(packed.vertices, GPUBufferUsage.VERTEX)
  const meshIndices = bufferOf(packed.indices, GPUBufferUsage.INDEX)

  // Baked noise, computed once (r16float: filterable, precise enough for the contour lines).
  const noiseTex = device.createTexture({ size: [NOISE_SIZE, NOISE_SIZE], format: 'r16float', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST })
  device.queue.writeTexture({ texture: noiseTex }, toHalfArray(bakeNoise(1)), { bytesPerRow: NOISE_SIZE * 2 }, [NOISE_SIZE, NOISE_SIZE])
  const latticeTex = device.createTexture({ size: [LATTICE_SIZE, LATTICE_SIZE], format: 'rgba8unorm', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST })
  // Seed 48 keeps Genesis' hills low in front of the sun.
  device.queue.writeTexture({ texture: latticeTex }, bakeLattice(48), { bytesPerRow: LATTICE_SIZE * 4 }, [LATTICE_SIZE, LATTICE_SIZE])
  const repeatSamp = device.createSampler({ magFilter: 'linear', minFilter: 'linear', addressModeU: 'repeat', addressModeV: 'repeat' })
  const clampSamp = device.createSampler({ magFilter: 'linear', minFilter: 'linear' })
  const uniform = (floats) => device.createBuffer({ size: floats * 4, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST })
  const vertex = (floats) => device.createBuffer({ size: floats * 4, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST })
  const skyUniforms = uniform(SKY_FLOATS)
  const spriteUniforms = uniform(8)
  const clear = { r: 0, g: 0, b: 0, a: 1 }
  const colour = (loadOp = 'clear') => ({ view: null, clearValue: clear, loadOp, storeOp: 'store' })

  let timing = null
  if (canTime) {
    // Timestamps 0, 1: field pass; 2, 3: from the world pass to the end of the composite.
    const querySet = device.createQuerySet({ type: 'timestamp', count: 4 })
    timing = {
      enabled: false, pending: false, seq: 0, fieldMs: 0, mainMs: 0, fieldRan: false, querySet,
      resolve: device.createBuffer({ size: 32, usage: GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC }),
      read: device.createBuffer({ size: 32, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST }),
      fieldWrites: { querySet, beginningOfPassWriteIndex: 0, endOfPassWriteIndex: 1 },
      worldWrites: { querySet, beginningOfPassWriteIndex: 2 },
      lastWrites: { querySet, endOfPassWriteIndex: 3 },
    }
  }
  const passPair = (att, writes, depthStencilAttachment) => {
    const plain = { colorAttachments: [att], depthStencilAttachment }
    return { att, plain, timed: timing !== null ? { ...plain, timestampWrites: timing[writes] } : plain }
  }
  const depthAtt = { view: null, depthClearValue: 0, depthLoadOp: 'clear', depthStoreOp: 'discard' }
  const r = {
    device, context, hdr, timing, info: null,
    sets: { 1: null, 4: set4 }, styledSets: { 1: null, 4: null }, samples: 4, mirror: true,
    field, bloomFirst, bloomDown, bloomUp, composite,
    skyUniforms, spriteUniforms, postUniforms: uniform(POST_FLOATS), postData: new Float32Array(POST_FLOATS),
    skyBgl, clampSamp, repeatSamp, lattice: latticeTex.createView(),
    instances: vertex(MAX_SPRITES * SPRITE_FLOATS), starInstances: vertex(MAX_STARS * SPRITE_FLOATS), sceneryInstances: vertex(MAX_SCENERY * SCN_FLOATS),
    spriteGlobals: new Float32Array([1, 0, HORIZON_CLIP_Y, 0, 0, 0, 0, 0]), // the last four: what light is made of (lamps, lines)
    // Scenery sorted by mesh for drawing: per-mesh counts and first instances.
    meshOf, meshRealm: built.map((b) => b.realm), ranges: packed.ranges, meshVertices, meshIndices,
    batchCount: new Uint16Array(built.length + 1), batchFirst: new Uint16Array(built.length + 1), batchAt: new Uint16Array(built.length + 1),
    sorted: new Float32Array(MAX_SCENERY * SCN_FLOATS),
    plainBind: device.createBindGroup({ layout: plainBgl, entries: [{ binding: 0, resource: { buffer: skyUniforms } }] }),
    spriteBind: device.createBindGroup({ layout: plainBgl, entries: [{ binding: 0, resource: { buffer: spriteUniforms } }] }),
    fieldBind: device.createBindGroup({ layout: field.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: skyUniforms } }, { binding: 1, resource: noiseTex.createView() }, { binding: 2, resource: repeatSamp }] }),
    fieldPass: passPair(colour(), 'fieldWrites'), worldPass: passPair(colour(), 'worldWrites', depthAtt), lastPass: passPair(colour(), 'lastWrites'), depthAtt,
    width: 0, height: 0, targetSamples: 0, targets: [],
    skyBind: null, compositeBind: null, downPasses: [], downBinds: [], upPasses: [], upBinds: [],
  }
  // The low rungs draw without antialiasing; their pipelines compile in the
  // background, then those with the looks of the styles, which no journey starts
  // with. A styled set is used only when it has every realm.
  const make = (count, styled) => createWorldPipelines(device, modules, layouts, hdr, count, realm, styled)
  const later = async () => {
    r.sets[1] = await make(1, false)
    await Promise.all([set4.done, r.sets[1].done])
    for (const count of [1, 4]) {
      const set = await make(count, true)
      await set.done
      r.styledSets[count] = set
    }
  }
  later().catch((e) => console.error('pipelines', e))
  r.info = {
    adapter: [info.vendor, info.architecture, info.device, info.description].filter(Boolean).join(' / ') || 'not reported',
    features: ['timestamp-query', 'shader-f16', 'rg11b10ufloat-renderable'].filter((f) => adapter.features.has(f)).join(', ') || 'none of interest',
    maxTex: adapter.limits.maxTextureDimension2D,
  }
  return r
}

// Size-dependent targets: only when the canvas or the sample count changes.
function resizeTargets(r, w, h, samples) {
  const d = r.device
  for (const t of r.targets) t.destroy()
  r.targets.length = 0
  const target = (size, format, sampleCount = 1, sampled = true) => {
    const t = d.createTexture({ size, format, sampleCount, usage: GPUTextureUsage.RENDER_ATTACHMENT | (sampled ? GPUTextureUsage.TEXTURE_BINDING : 0) })
    r.targets.push(t)
    return t.createView()
  }
  const bind = (pipe, entries) => d.createBindGroup({ layout: pipe.getBindGroupLayout(0), entries: entries.map((resource, binding) => ({ binding, resource })) })
  const world = target([w, h], r.hdr)
  if (samples > 1) {
    r.worldPass.att.view = target([w, h], r.hdr, samples, false)
    r.worldPass.att.resolveTarget = world
    r.worldPass.att.storeOp = 'discard'
  } else {
    r.worldPass.att.view = world
    r.worldPass.att.resolveTarget = undefined
    r.worldPass.att.storeOp = 'store'
  }
  r.depthAtt.view = target([w, h], 'depth24plus', samples, false)
  const fieldView = target([Math.max(8, Math.ceil(w / 4)), Math.max(8, Math.ceil(h * 0.34))], 'rg16float')
  r.fieldPass.att.view = fieldView
  r.skyBind = d.createBindGroup({ layout: r.skyBgl, entries: [{ binding: 0, resource: { buffer: r.skyUniforms } }, { binding: 1, resource: fieldView }, { binding: 2, resource: r.clampSamp }, { binding: 3, resource: r.lattice }, { binding: 4, resource: r.repeatSamp }] })
  const steps = []
  for (let k = 0; k < BLOOM_LEVELS; k++) steps.push(target([Math.max(1, w >> (k + 1)), Math.max(1, h >> (k + 1))], r.hdr))
  r.downPasses = steps.map((view) => ({ colorAttachments: [{ view, loadOp: 'clear', storeOp: 'store' }] }))
  r.downBinds = steps.map((_, k) => bind(k === 0 ? r.bloomFirst : r.bloomDown, [k === 0 ? world : steps[k - 1], r.clampSamp]))
  r.upPasses = steps.slice(0, -1).map((view) => ({ colorAttachments: [{ view, loadOp: 'load', storeOp: 'store' }] }))
  r.upBinds = steps.slice(1).map((view) => bind(r.bloomUp, [view, r.clampSamp]))
  r.compositeBind = bind(r.composite, [{ buffer: r.postUniforms }, world, steps[0], r.clampSamp])
  r.width = w
  r.height = h
  r.targetSamples = samples
}

// The mesh a scenery piece uses, or the last batch (light in the air).
function meshIndexOf(r, data, o) {
  const kind = data[o + 6]
  if (kind === SCN_DUST || kind === SCN_FIREFLY) return r.ranges.length
  const m = r.meshOf[data[o + 10]][kind]
  return m === null ? r.ranges.length : m[0] + Math.min(m[1] - 1, Math.floor(data[o + 8] * m[1]))
}

// Groups the pieces by mesh, near to far within each, into r.sorted.
function sortScenery(r, data, count) {
  const n = r.ranges.length + 1
  r.batchCount.fill(0)
  for (let j = 0; j < count; j++) r.batchCount[meshIndexOf(r, data, j * SCN_FLOATS)]++
  let at = 0
  for (let b = 0; b < n; b++) { r.batchFirst[b] = r.batchAt[b] = at; at += r.batchCount[b] }
  for (let j = count - 1; j >= 0; j--) {
    const o = j * SCN_FLOATS
    const p = r.batchAt[meshIndexOf(r, data, o)]++ * SCN_FLOATS
    for (let k = 0; k < SCN_FLOATS; k++) r.sorted[p + k] = data[o + k]
  }
}

function setDepthSlice(r, pass, slice) {
  pass.setViewport(0, 0, r.width, r.height, slice[0], slice[1])
}

function drawMeshes(r, pass, pipes) {
  pass.setBindGroup(0, r.plainBind)
  pass.setVertexBuffer(0, r.sceneryInstances)
  pass.setVertexBuffer(1, r.meshVertices)
  pass.setIndexBuffer(r.meshIndices, 'uint16')
  let realm = -1
  for (let m = 0; m < r.ranges.length; m++) {
    if (r.batchCount[m] === 0 || pipes[r.meshRealm[m]] === null) continue
    if (r.meshRealm[m] !== realm) { realm = r.meshRealm[m]; pass.setPipeline(pipes[realm]) }
    pass.drawIndexed(r.ranges[m].count, r.batchCount[m], r.ranges[m].first, r.ranges[m].base, r.batchFirst[m])
  }
}

function drawSprites(r, pass, pipe, buffer, count) {
  if (count === 0) return
  pass.setPipeline(pipe)
  pass.setBindGroup(0, r.spriteBind)
  pass.setVertexBuffer(0, buffer)
  pass.draw(6, count)
}

function fullScreen(enc, desc, pipe, bind) {
  const p = enc.beginRenderPass(desc)
  p.setPipeline(pipe)
  p.setBindGroup(0, bind)
  p.draw(3)
  p.end()
}

// skyData: Float32Array(SKY_FLOATS), the U struct in src/gpu/common.js.
// starData/starCount: the player's stars (sprite layout), drawn behind the meshes.
// style: the style view (src/game/styleview.js), or null for the plain look.
// gradeData: Float32Array(8) [aspect, flash, vignette, dim, flash rgb_], or null for none.
export function drawFrame(r, skyData, sceneryData, sceneryCount, instanceData, count, aspect, time, gradeData, starData = null, starCount = 0, style = null) {
  const q = r.device.queue
  const canvas = r.context.canvas
  const samples = r.sets[r.samples] !== null ? r.samples : 4
  if (canvas.width !== r.width || canvas.height !== r.height || samples !== r.targetSamples) resizeTargets(r, canvas.width, canvas.height, samples)
  const set = style !== null && !style.plain && r.styledSets[samples] !== null ? r.styledSets[samples] : r.sets[samples]
  q.writeBuffer(r.skyUniforms, 0, skyData)
  const pd = r.postData
  if (gradeData !== null) pd.set(gradeData)
  else { pd.fill(0); pd[3] = 1 }
  pd[0] = aspect
  pd[7] = time
  pd[8] = 0.55 // bloom
  pd[9] = 1 // exposure
  pd[10] = 0.012 // grain
  pd[11] = samples === 1 ? 1 : 0 // edge smoothing in place of antialiasing
  q.writeBuffer(r.postUniforms, 0, pd)
  if (sceneryCount > 0) {
    sortScenery(r, sceneryData, sceneryCount)
    q.writeBuffer(r.sceneryInstances, 0, r.sorted, 0, sceneryCount * SCN_FLOATS)
  } else r.batchCount.fill(0)
  r.spriteGlobals[0] = aspect
  r.spriteGlobals[1] = time
  r.spriteGlobals[3] = skyData[27]
  r.spriteGlobals[4] = style !== null ? style.lamps : 0
  r.spriteGlobals[5] = style !== null ? style.lines : 0
  q.writeBuffer(r.spriteUniforms, 0, r.spriteGlobals)
  if (count > 0) q.writeBuffer(r.instances, 0, instanceData, 0, count * SPRITE_FLOATS)
  if (starCount > 0) q.writeBuffer(r.starInstances, 0, starData, 0, starCount * SPRITE_FLOATS)
  const enc = r.device.createCommandEncoder()
  const tm = r.timing !== null && r.timing.enabled && !r.timing.pending ? r.timing : null
  const which = tm !== null ? 'timed' : 'plain'
  // Field pass, unless the field is invisible (abstraction 0) or switched off.
  const abstract = skyData[31]
  const off = skyData[26]
  const fieldOn = abstract > 0.01 && (off & 1) === 0
  if (fieldOn) fullScreen(enc, r.fieldPass[which], r.field, r.fieldBind)
  if (tm !== null) tm.fieldRan = fieldOn

  const pass = enc.beginRenderPass(r.worldPass[which])
  setDepthSlice(r, pass, DEPTH_WORLD)
  if (sceneryCount > 0) drawMeshes(r, pass, set.meshes)
  // The mirror world, only where the ground can show it.
  const mirrored = r.mirror && skyData[23] > 0.5 && abstract < 0.97 && (off & 2) === 0
  if (mirrored && sceneryCount > 0) {
    setDepthSlice(r, pass, DEPTH_MIRROR)
    drawMeshes(r, pass, set.meshesMirror)
  }
  setDepthSlice(r, pass, DEPTH_SKY)
  if (mirrored) drawSprites(r, pass, set.spritesMirror, r.instances, count)
  pass.setPipeline(skyFor(set, skyData))
  pass.setBindGroup(0, r.skyBind)
  pass.draw(3)
  drawSprites(r, pass, set.sprites, r.starInstances, starCount)
  const air = r.ranges.length
  if (sceneryCount > 0 && r.batchCount[air] > 0) {
    setDepthSlice(r, pass, DEPTH_WORLD)
    pass.setPipeline(set.air)
    pass.setBindGroup(0, r.plainBind)
    pass.setVertexBuffer(0, r.sceneryInstances)
    pass.draw(6, r.batchCount[air], 0, r.batchFirst[air])
  }
  setDepthSlice(r, pass, DEPTH_FRONT)
  drawSprites(r, pass, set.sprites, r.instances, count)
  pass.end()

  for (let k = 0; k < BLOOM_LEVELS; k++) fullScreen(enc, r.downPasses[k], k === 0 ? r.bloomFirst : r.bloomDown, r.downBinds[k])
  for (let k = BLOOM_LEVELS - 2; k >= 0; k--) fullScreen(enc, r.upPasses[k], r.bloomUp, r.upBinds[k])
  r.lastPass.att.view = r.context.getCurrentTexture().createView()
  fullScreen(enc, r.lastPass[which], r.composite, r.compositeBind)
  if (tm !== null) {
    enc.resolveQuerySet(tm.querySet, 0, 4, tm.resolve, 0)
    enc.copyBufferToBuffer(tm.resolve, 0, tm.read, 0, 32)
  }
  q.submit([enc.finish()])
  if (tm !== null) readTiming(tm)
}

// Reads the last frame's timestamps back (bench only: this allocates a promise).
function readTiming(tm) {
  tm.pending = true
  const ran = tm.fieldRan
  tm.read.mapAsync(GPUMapMode.READ).then(() => {
    const ts = new BigInt64Array(tm.read.getMappedRange())
    tm.fieldMs = ran ? Number(ts[1] - ts[0]) / 1e6 : 0
    tm.mainMs = Number(ts[3] - ts[2]) / 1e6
    tm.read.unmap()
    tm.seq++
    tm.pending = false
  }).catch(() => { tm.pending = false })
}
