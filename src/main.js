import { createPlanner } from './music/planner.js'
import { createScheduler, scheduleUntil } from './music/scheduler.js'

// Milestone 0 browser shell: capability check, audio boot, score-driven
// WebGPU pulse, frame-time diagnostics. WORKLET_SOURCE is injected by the build.

const SEED = 1
const LOOKAHEAD_SECONDS = 0.2
const TOPUP_MS = 25
const START_DELAY_SECONDS = 0.15
const BATCH_CAP = 256
const ONSET_RING = 128
const FRAME_RING = 240
const LONG_FRAME_MS = 25
const RENDER_SCALE = 0.75
const MAX_DPR = 2
const PAD_VELOCITY_BELOW = 50 // harness chords use velocity 38; they do not pulse the scene

const $ = (id) => document.getElementById(id)
const ui = {
  canvas: $('view'), overlay: $('overlay'), start: $('start'), note: $('note'),
  pause: $('pause'), diagToggle: $('diag-toggle'), panel: $('diag-panel'), diag: $('diag'), copy: $('copy'),
}

const caps = {
  secure: window.isSecureContext,
  webgpu: 'gpu' in navigator,
  worklet: typeof AudioWorkletNode !== 'undefined',
  adapter: null, adapterInfo: '', features: '', maxTex: 0, gpuError: '',
  audioError: '',
}

// Preallocated state touched every frame.
const onsetTime = new Float64Array(ONSET_RING).fill(-1e9)
const onsetWeight = new Float32Array(ONSET_RING)
let onsetHead = 0
const frameMs = new Float32Array(FRAME_RING)
const frameSorted = new Float32Array(FRAME_RING)
let frameHead = 0
let frameFilled = 0
let longFrames = 0
let lastFrameT = 0
const DIAG_INTERVAL_MS = 500 // timer, not rAF, so the panel stays live when frames are throttled

let audio = null
let gpu = null
let audioStats = null

// ---------- WebGPU ----------

const SHADER = /* wgsl */ `
struct U { time: f32, pulse: f32, aspect: f32, pad: f32 }
@group(0) @binding(0) var<uniform> u: U;
struct VO { @builtin(position) pos: vec4f, @location(0) uv: vec2f }

@vertex fn vs(@builtin(vertex_index) i: u32) -> VO {
  var p = array<vec2f, 3>(vec2f(-1.0, -1.0), vec2f(3.0, -1.0), vec2f(-1.0, 3.0));
  var o: VO;
  o.pos = vec4f(p[i], 0.0, 1.0);
  o.uv = p[i] * 0.5 + 0.5;
  return o;
}

@fragment fn fs(v: VO) -> @location(0) vec4f {
  let x = (v.uv.x - 0.5) * u.aspect;
  let y = v.uv.y - 0.42;
  var col = mix(vec3f(0.10, 0.11, 0.21), vec3f(0.012, 0.016, 0.05), clamp(y * 1.7, 0.0, 1.0));
  let glow = exp(-abs(y) * 9.0) * (0.45 + 0.7 * u.pulse);
  col += vec3f(1.0, 0.6, 0.36) * glow * 0.55;
  if (y < 0.0) {
    let ripple = 0.5 + 0.5 * sin(40.0 / (0.08 - y) - u.time * 1.3);
    let ground = vec3f(0.018, 0.022, 0.04) + vec3f(0.05, 0.035, 0.03) * ripple * exp(y * 10.0);
    col = mix(ground, col, exp(y * 7.0));
  }
  let d = length(vec2f(x, y - 0.13));
  col += vec3f(0.85, 0.82, 1.0) * (0.02 / (d * d + 0.002)) * (0.06 + 0.3 * u.pulse);
  col = col / (1.0 + col);
  return vec4f(pow(col, vec3f(1.0 / 2.2)), 1.0);
}
`

async function initGpu() {
  if (!caps.secure) throw new Error('not a secure context (use https or localhost)')
  if (!caps.webgpu) throw new Error('navigator.gpu missing: this browser does not expose WebGPU')
  const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' })
  if (!adapter) throw new Error('requestAdapter() returned null: WebGPU blocked or unsupported on this GPU/driver')
  caps.adapter = true
  const info = adapter.info || {}
  caps.adapterInfo = [info.vendor, info.architecture, info.device, info.description].filter(Boolean).join(' / ') || 'not reported'
  caps.features = ['timestamp-query', 'shader-f16'].filter((f) => adapter.features.has(f)).join(', ') || 'none of interest'
  caps.maxTex = adapter.limits.maxTextureDimension2D
  const device = await adapter.requestDevice()
  device.lost.then((lost) => {
    gpu = null
    showNote(`GPU device lost (${lost.reason || 'unknown'}). Reload the page.`)
  })
  const context = ui.canvas.getContext('webgpu')
  const format = navigator.gpu.getPreferredCanvasFormat()
  context.configure({ device, format, alphaMode: 'opaque' })
  const module = device.createShaderModule({ code: SHADER })
  const pipeline = await device.createRenderPipelineAsync({
    layout: 'auto',
    vertex: { module, entryPoint: 'vs' },
    fragment: { module, entryPoint: 'fs', targets: [{ format }] },
    primitive: { topology: 'triangle-list' },
  })
  const uniforms = new Float32Array(4)
  const uniformBuffer = device.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST })
  const bindGroup = device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uniformBuffer } }] })
  const attachment = { view: null, clearValue: { r: 0, g: 0, b: 0, a: 1 }, loadOp: 'clear', storeOp: 'store' }
  const passDesc = { colorAttachments: [attachment] }
  return { device, context, pipeline, uniforms, uniformBuffer, bindGroup, attachment, passDesc }
}

function resizeCanvas() {
  const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR)
  const w = Math.max(1, Math.round(ui.canvas.clientWidth * dpr * RENDER_SCALE))
  const h = Math.max(1, Math.round(ui.canvas.clientHeight * dpr * RENDER_SCALE))
  if (ui.canvas.width !== w || ui.canvas.height !== h) {
    ui.canvas.width = w
    ui.canvas.height = h
  }
}

// ---------- Audio ----------

async function startAudio() {
  const ctx = new AudioContext({ latencyHint: 'interactive' })
  const url = URL.createObjectURL(new Blob([WORKLET_SOURCE], { type: 'text/javascript' }))
  try {
    await ctx.audioWorklet.addModule(url)
  } finally {
    URL.revokeObjectURL(url)
  }
  const node = new AudioWorkletNode(ctx, 'qualia', { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [2] })
  node.connect(ctx.destination)
  node.port.onmessage = (e) => {
    if (e.data.type === 'stats') audioStats = e.data.stats
  }
  await ctx.resume()
  const sr = ctx.sampleRate
  const sched = createScheduler(createPlanner(SEED), sr, Math.round((ctx.currentTime + START_DELAY_SECONDS) * sr))
  audio = { ctx, node, sched, sr, batch: new Float64Array(BATCH_CAP * 4), paused: false }
  topUp()
  setInterval(topUp, TOPUP_MS)
  setInterval(() => node.port.postMessage({ type: 'stats' }), 1000)
}

// Feeds the audio thread ahead of the clock. Playback timing comes from the
// worklet's sample frames; this timer only keeps the lookahead window full.
function topUp() {
  const a = audio
  if (a === null || a.ctx.state !== 'running') return
  const until = (a.ctx.currentTime + LOOKAHEAD_SECONDS) * a.sr
  let n
  do {
    n = scheduleUntil(a.sched, until, a.batch, BATCH_CAP)
    if (n === 0) break
    const events = a.batch.slice(0, n * 4)
    a.node.port.postMessage({ type: 'events', events, count: n }, [events.buffer])
    for (let i = 0; i < n; i++) {
      const vel = a.batch[i * 4 + 3]
      if (vel < PAD_VELOCITY_BELOW) continue
      onsetTime[onsetHead] = a.batch[i * 4] / a.sr
      onsetWeight[onsetHead] = vel / 127
      onsetHead = (onsetHead + 1) % ONSET_RING
    }
  } while (n === BATCH_CAP)
}

// Brightness from committed onsets, aligned to what is audible now.
function scorePulse() {
  if (audio === null) return 0
  const ctx = audio.ctx
  const heard = ctx.currentTime - (ctx.outputLatency || 0) - (ctx.baseLatency || 0)
  let p = 0
  for (let i = 0; i < ONSET_RING; i++) {
    const dt = heard - onsetTime[i]
    if (dt >= 0 && dt < 2) p += onsetWeight[i] * Math.exp(-dt * 5)
  }
  return p > 1 ? 1 : p
}

// ---------- Frame loop ----------

function frame(t) {
  requestAnimationFrame(frame)
  if (lastFrameT > 0) {
    const dt = t - lastFrameT
    frameMs[frameHead] = dt
    frameHead = (frameHead + 1) % FRAME_RING
    if (frameFilled < FRAME_RING) frameFilled++
    if (dt > LONG_FRAME_MS) longFrames++
  }
  lastFrameT = t
  if (gpu !== null) {
    resizeCanvas()
    const g = gpu
    g.uniforms[0] = t / 1000
    g.uniforms[1] = scorePulse()
    g.uniforms[2] = ui.canvas.width / ui.canvas.height
    g.device.queue.writeBuffer(g.uniformBuffer, 0, g.uniforms)
    g.attachment.view = g.context.getCurrentTexture().createView()
    const enc = g.device.createCommandEncoder()
    const pass = enc.beginRenderPass(g.passDesc)
    pass.setPipeline(g.pipeline)
    pass.setBindGroup(0, g.bindGroup)
    pass.draw(3)
    pass.end()
    g.device.queue.submit([enc.finish()])
  }
}

function percentile(sorted, n, q) {
  return sorted[Math.min(n - 1, Math.floor(q * n))]
}

function renderDiag() {
  if (ui.panel.classList.contains('hidden')) return
  const missing = []
  if (!caps.secure) missing.push('secure context')
  if (!caps.adapter) missing.push('WebGPU')
  if (!caps.worklet) missing.push('AudioWorklet')
  const lines = []
  lines.push(missing.length ? `DEVICE CHECK: FAIL (missing ${missing.join(', ')})` : 'DEVICE CHECK: OK (WebGPU + AudioWorklet available)')
  lines.push(`secure context  ${caps.secure ? 'yes' : 'no'}`)
  lines.push(`WebGPU          ${caps.adapter ? 'yes' : 'no'}${caps.gpuError ? ' — ' + caps.gpuError : ''}`)
  if (caps.adapter) {
    lines.push(`  adapter       ${caps.adapterInfo}`)
    lines.push(`  features      ${caps.features}`)
    lines.push(`  maxTexture2D  ${caps.maxTex}`)
  }
  lines.push(`AudioWorklet    ${caps.worklet ? 'yes' : 'no'}${caps.audioError ? ' — ' + caps.audioError : ''}`)
  if (audio !== null) {
    const c = audio.ctx
    lines.push(`  state ${c.state}, ${c.sampleRate} Hz, base ${(1000 * (c.baseLatency || 0)).toFixed(1)} ms, output ${c.outputLatency === undefined ? 'n/a' : (1000 * c.outputLatency).toFixed(1) + ' ms'}`)
    lines.push(`  phrases ${audio.sched.phrasesStarted}`)
    if (audioStats !== null) {
      const s = audioStats
      lines.push(`  voices max ${s.maxActive}, stolen ${s.stolen}, late ${s.late}, dropped ${s.dropped}, pending max ${s.maxPending}, non-finite ${s.nonFinite}`)
    }
  }
  const n = frameFilled
  if (n > 10) {
    frameSorted.set(frameMs)
    const view = frameSorted.subarray(0, n)
    view.sort()
    lines.push(`frame ms        p50 ${percentile(view, n, 0.5).toFixed(1)}  p95 ${percentile(view, n, 0.95).toFixed(1)}  p99 ${percentile(view, n, 0.99).toFixed(1)}  (last ${n})`)
    lines.push(`long frames     ${longFrames} over ${LONG_FRAME_MS} ms since load`)
  }
  lines.push(`display         dpr ${window.devicePixelRatio}, css ${innerWidth}x${innerHeight}, render ${ui.canvas.width}x${ui.canvas.height} (scale ${RENDER_SCALE})`)
  lines.push(`browser         ${navigator.userAgent}`)
  ui.diag.textContent = lines.join('\n')
}

function showNote(text) {
  ui.overlay.classList.remove('gone')
  ui.start.hidden = true
  ui.note.textContent = text
}

// ---------- Boot ----------

ui.start.addEventListener('click', async () => {
  ui.start.disabled = true
  try {
    await startAudio()
    ui.overlay.classList.add('gone')
    ui.pause.hidden = false
  } catch (err) {
    caps.audioError = String(err && err.message ? err.message : err)
    showNote(`Audio could not start: ${caps.audioError}`)
  }
})

ui.pause.addEventListener('click', async () => {
  if (audio === null) return
  audio.paused = !audio.paused
  if (audio.paused) await audio.ctx.suspend()
  else await audio.ctx.resume()
  ui.pause.textContent = audio.paused ? 'Resume' : 'Pause'
})

document.addEventListener('visibilitychange', () => {
  if (audio === null || audio.paused) return
  if (document.hidden) audio.ctx.suspend()
  else audio.ctx.resume()
})

ui.diagToggle.addEventListener('click', () => {
  ui.panel.classList.toggle('hidden')
  renderDiag()
})

ui.copy.addEventListener('click', () => {
  if (navigator.clipboard) navigator.clipboard.writeText(ui.diag.textContent).catch(() => {})
})

initGpu()
  .then((g) => {
    gpu = g
  })
  .catch((err) => {
    caps.gpuError = String(err && err.message ? err.message : err)
  })
  .finally(() => {
    renderDiag()
    setInterval(renderDiag, DIAG_INTERVAL_MS)
    requestAnimationFrame(frame)
  })
