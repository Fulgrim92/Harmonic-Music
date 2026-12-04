import { createDirector, createBaselineDirector, nextFrom, setIntent, cancelIntent, requestTravel, INTENTS } from './music/director.js'
import { createScheduler, scheduleUntil, soundingAt } from './music/scheduler.js'
import { FAMILIES, FAMILY_ORDER } from './music/families.js'
import { nearestPcPitch } from './music/theory.js'
import { EVENT_STRIDE, ROLES, PATCHES, ARTICULATIONS } from './shared/ids.js'
import { exportSmf, createLiveMidi, liveMidiEvent } from './music/midi.js'
import { loadSamplePack } from './audio/sample-loader.js'

// Milestone A browser shell: the local director plays continuously; three
// intents commit at the next phrase boundary with an immediate audible
// acknowledgement; an audition panel exposes the music without the scene.
// WORKLET_SOURCE is injected by the build.

const PARAMS = new URLSearchParams(location.search)
const SEED = Number(PARAMS.get('seed')) || 1
const START_FAMILY = FAMILIES[PARAMS.get('family')] ? PARAMS.get('family') : 'lumen'
const BASELINE = PARAMS.get('baseline') === '1'
const ENSEMBLE = PARAMS.get('ensemble') === 'brass' ? 'brass' : 'orchestra'
const LOOKAHEAD_SECONDS = 0.2
const TOPUP_MS = 25
const START_DELAY_SECONDS = 0.15
const BATCH_CAP = 256
const ONSET_RING = 128
const FRAME_RING = 240
const LONG_FRAME_MS = 25
const RENDER_SCALE = 0.75
const MAX_DPR = 2
const UI_INTERVAL_MS = 250
const ROLE_LEAD = ROLES.indexOf('lead')
const ROLE_ACCENT = ROLES.indexOf('accent')
const ROLE_ARP = ROLES.indexOf('arp')
const INTENT_LABEL = { foundation: 'Foundation', texture: 'Texture', ornament: 'Ornament' }
// Immediate acknowledgement per intent: [patch, register target, velocity, seconds].
const ACCENT = { foundation: [PATCHES.indexOf('timpani'), 47, 88, 0.8], texture: [PATCHES.indexOf('harp'), 67, 82, 0.8], ornament: [PATCHES.indexOf('celesta'), 84, 80, 0.6] }
const ART_MARCATO = ARTICULATIONS.indexOf('marcato')
const MAX_KEPT_PLANS = 2000

const $ = (id) => document.getElementById(id)
const ui = {
  canvas: $('view'), overlay: $('overlay'), start: $('start'), note: $('note'),
  pause: $('pause'), auditionToggle: $('audition-toggle'), diagToggle: $('diag-toggle'),
  conductor: $('conductor'), travel: $('travel'), now: $('now'),
  audition: $('audition'), auditionInfo: $('audition-info'), mutes: $('mutes'), families: $('families'),
  midiDownload: $('midi-download'), midiLive: $('midi-live'), midiPort: $('midi-port'), synthOn: $('synth-on'), economy: $('economy'), recorded: $('recorded'), ensemble: $('ensemble'),
  seed: $('seed'), restart: $('restart'), baseline: $('baseline'), hideScene: $('hide-scene'),
  panel: $('diag-panel'), diag: $('diag'), copy: $('copy'),
}
const intentButtons = {}
for (const intent of INTENTS) intentButtons[intent] = $(`intent-${intent}`)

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

let audio = null
let gpu = null
let audioStats = null
let sceneHidden = PARAMS.get('audition') === '1'
let shownPhrase = -1
const sampleStatus = { state: 'idle', loaded: 0, total: 0 }
const accentBatch = new Float64Array(EVENT_STRIDE)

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

// ---------- Audio and music ----------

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
  const director = BASELINE ? createBaselineDirector({ seed: SEED, family: START_FAMILY, ensemble: ENSEMBLE }) : createDirector({ seed: SEED, family: START_FAMILY, ensemble: ENSEMBLE })
  const plans = []
  const source = () => {
    const c = nextFrom(director)
    plans.push(c.plan)
    if (plans.length > MAX_KEPT_PLANS) plans.shift()
    return c
  }
  const sched = createScheduler(source, sr, Math.round((ctx.currentTime + START_DELAY_SECONDS) * sr))
  audio = { ctx, node, sched, director, sr, plans, batch: new Float64Array(BATCH_CAP * EVENT_STRIDE), paused: false, muted: new Uint8Array(ROLES.length), midiOut: null, live: null }
  if (PARAMS.get('quality') === '0') setEconomy(true)
  // Recorded orchestra (VSCO 2 CE pack): plays synthesized until each instrument arrives.
  if (PARAMS.get('samples') === '0') setRecorded(false)
  sampleStatus.state = 'loading'
  loadSamplePack(ctx, node.port, 'samples/', (p) => {
    sampleStatus.loaded = p.loaded
    sampleStatus.total = p.total
  }).then((n) => {
    sampleStatus.state = n > 0 ? 'ready' : 'none'
    sampleStatus.loaded = n
  })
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
    const events = a.batch.slice(0, n * EVENT_STRIDE)
    if (a.midiOut !== null) sendLiveMidi(a, n)
    a.node.port.postMessage({ type: 'events', events, count: n }, [events.buffer])
    for (let i = 0; i < n; i++) {
      const o = i * EVENT_STRIDE
      const role = a.batch[o + 5]
      if (role !== ROLE_LEAD && role !== ROLE_ARP) continue
      pushOnset(a.batch[o] / a.sr, (a.batch[o + 3] / 127) * (role === ROLE_LEAD ? 1 : 0.4))
    }
  } while (n === BATCH_CAP)
}

function pushOnset(time, weight) {
  onsetTime[onsetHead] = time
  onsetWeight[onsetHead] = weight
  onsetHead = (onsetHead + 1) % ONSET_RING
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

// Immediate, harmonically safe acknowledgement of a tap: a chord tone on the
// next eighth note (or right away if that is too far), in the intent's voice.
function playAccent(intent) {
  const a = audio
  if (a === null || a.ctx.state !== 'running') return
  const now = a.ctx.currentTime * a.sr
  const snd = soundingAt(a.sched, now)
  if (snd === null || !snd.chord) return
  const [patch, target, vel, seconds] = ACCENT[intent]
  const eighth = 240
  let start = snd.start + Math.ceil(snd.tick / eighth) * eighth * snd.fpt
  if (start - now > 0.15 * a.sr || start < now) start = now + 0.03 * a.sr
  const pitch = nearestPcPitch(target, snd.chord.pcs)
  accentBatch[0] = start
  accentBatch[1] = seconds * a.sr
  accentBatch[2] = pitch
  accentBatch[3] = vel
  accentBatch[4] = patch
  accentBatch[5] = ROLE_ACCENT
  accentBatch[6] = ART_MARCATO
  a.node.port.postMessage({ type: 'events', events: accentBatch, count: 1 })
  pushOnset(start / a.sr, 0.8)
  if (navigator.vibrate) navigator.vibrate(12)
}

function onIntent(intent) {
  if (audio === null || audio.director.baseline) return
  const d = audio.director
  if (d.pending === intent) cancelIntent(d)
  else {
    setIntent(d, intent)
    playAccent(intent)
  }
  renderConductor()
}

function onTravel() {
  if (audio === null || audio.director.baseline) return
  if (requestTravel(audio.director)) playAccent('ornament')
  renderConductor()
}

// ---------- MIDI ----------

// Sends the batch just scheduled to the live MIDI port, timestamped against the
// audio clock so the external instrument plays in time with the score.
function sendLiveMidi(a, n) {
  const ts = a.ctx.getOutputTimestamp ? a.ctx.getOutputTimestamp() : null
  const ctxTime = ts && ts.contextTime ? ts.contextTime : a.ctx.currentTime
  const perfTime = ts && ts.performanceTime ? ts.performanceTime : performance.now()
  const frameToMs = (frame) => perfTime + (frame / a.sr - ctxTime) * 1000
  const out = a.midiOut
  for (let i = 0; i < n; i++) liveMidiEvent(a.live, a.batch, i * EVENT_STRIDE, a.sr, frameToMs, (bytes, t) => out.send(bytes, t))
}

async function enableLiveMidi() {
  if (audio === null) return
  if (!navigator.requestMIDIAccess) {
    ui.midiLive.textContent = 'Web MIDI unavailable'
    return
  }
  try {
    const access = await navigator.requestMIDIAccess()
    const outputs = [...access.outputs.values()]
    if (!outputs.length) {
      ui.midiLive.textContent = 'No MIDI outputs found'
      return
    }
    ui.midiPort.innerHTML = ''
    for (const o of outputs) {
      const opt = document.createElement('option')
      opt.value = o.id
      opt.textContent = o.name
      ui.midiPort.appendChild(opt)
    }
    ui.midiPort.hidden = false
    const pick = () => {
      if (audio.midiOut) for (let ch = 0; ch < 16; ch++) audio.midiOut.send([0xb0 | ch, 123, 0]) // all notes off
      audio.midiOut = access.outputs.get(ui.midiPort.value) || outputs[0]
      audio.live = createLiveMidi()
      ui.midiLive.textContent = 'MIDI out: on'
    }
    ui.midiPort.onchange = pick
    pick()
  } catch (err) {
    ui.midiLive.textContent = `MIDI blocked: ${err && err.message ? err.message : err}`
  }
}

function downloadMidi() {
  if (audio === null || audio.plans.length === 0) return
  const bytes = exportSmf(audio.plans, { title: `QUALIA seed ${SEED}` })
  const url = URL.createObjectURL(new Blob([bytes], { type: 'audio/midi' }))
  const a = document.createElement('a')
  a.href = url
  a.download = `qualia-seed${SEED}-${audio.plans.length}phrases.mid`
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}

function setEconomy(on) {
  if (audio === null) return
  audio.node.port.postMessage({ type: 'quality', quality: on ? 0 : 1 })
  ui.economy.checked = on
}

function setRecorded(on) {
  if (audio === null) return
  audio.node.port.postMessage({ type: 'samples-enabled', on })
  ui.recorded.checked = on
}

function setBuiltInSynth(on) {
  if (audio === null) return
  for (let r = 0; r < ROLES.length; r++) audio.node.port.postMessage({ type: 'mute', role: r, muted: !on || !!audio.muted[r] })
}

// ---------- UI ----------

function renderConductor() {
  const d = audio && audio.director
  for (const intent of INTENTS) {
    const b = intentButtons[intent]
    const level = d && d.levels ? d.levels[intent] : 0
    b.classList.toggle('pending', !!d && d.pending === intent)
    b.dataset.level = String(level)
    b.textContent = `${INTENT_LABEL[intent]}${level ? ' ' + '•'.repeat(level) : ''}`
  }
  ui.travel.classList.toggle('pending', !!d && !!d.travelTarget)
}

function updateNowPlaying() {
  if (audio === null) return
  const now = audio.ctx.currentTime * audio.sr - (audio.ctx.outputLatency || 0) * audio.sr
  const snd = soundingAt(audio.sched, now)
  if (snd === null) return
  const info = snd.phrase.info
  if (info.index !== shownPhrase) {
    shownPhrase = info.index
    const fam = FAMILIES[info.family]
    const slotName = { Aq: 'theme', Aa: 'answer', B: 'contrast', R: 'reprise', C: 'breath', Dev: 'development', T: 'crossing', baseline: 'random baseline' }[info.slot.replace('~', '')] || info.slot
    ui.now.textContent = `${fam.name} · ${slotName}${info.slot.endsWith('~') ? ' (varied)' : ''}`
    renderConductor()
    if (!ui.audition.classList.contains('hidden')) renderAudition(snd)
  }
}

function renderAudition(snd) {
  if (audio === null) {
    ui.auditionInfo.textContent = 'Tap to begin, then use the controls below.'
    return
  }
  const d = audio.director
  const s = snd || soundingAt(audio.sched, audio.ctx.currentTime * audio.sr)
  const lines = []
  if (s) {
    const i = s.phrase.info
    const p = s.phrase.plan
    const fam = FAMILIES[i.family]
    lines.push(`phrase ${i.index}  bar ${p.startBar}  ${fam.name} (${fam.realm})  ${p.bpm} BPM  ${p.mode}`)
    lines.push(`slot ${i.slot}  role ${p.formRole}  intent ${i.intent || '-'}`)
    lines.push(`transforms ${i.transforms.join(', ') || '-'}`)
    lines.push(`chords ${i.chords.join('  ')}`)
    if (i.arrangement) lines.push(`arrangement bass ${i.arrangement.bass} pad ${i.arrangement.pad} arp ${i.arrangement.arp} counter ${i.arrangement.counter}`)
    lines.push(`tension ${p.tension.join(' ')}`)
  }
  if (!d.baseline) {
    lines.push(`pending ${d.pending || '-'}  travel ${d.travelTarget || '-'}  levels F${d.levels.foundation} T${d.levels.texture} O${d.levels.ornament}`)
    lines.push(`validation fallbacks ${d.diagnostics.length}`)
  } else lines.push('BASELINE: scale-constrained random notes and chords, same instruments')
  lines.push(`seed ${SEED}  ensemble ${ENSEMBLE === 'brass' ? 'brass band' : 'orchestra'}`)
  ui.auditionInfo.textContent = lines.join('\n')
}

function buildAuditionControls() {
  for (const [r, role] of ROLES.entries()) {
    const b = document.createElement('button')
    b.type = 'button'
    b.textContent = role
    b.addEventListener('click', () => {
      if (audio === null) return
      audio.muted[r] = audio.muted[r] ? 0 : 1
      audio.node.port.postMessage({ type: 'mute', role: r, muted: !!audio.muted[r] || !ui.synthOn.checked })
      b.classList.toggle('off', !!audio.muted[r])
    })
    ui.mutes.appendChild(b)
  }
  for (const id of FAMILY_ORDER) {
    const b = document.createElement('button')
    b.type = 'button'
    b.textContent = `→ ${FAMILIES[id].name}`
    b.addEventListener('click', () => {
      if (audio !== null && !audio.director.baseline && requestTravel(audio.director, id)) renderConductor()
    })
    ui.families.appendChild(b)
  }
  ui.midiDownload.addEventListener('click', downloadMidi)
  ui.midiLive.addEventListener('click', enableLiveMidi)
  ui.synthOn.addEventListener('change', () => setBuiltInSynth(ui.synthOn.checked))
  ui.economy.addEventListener('change', () => setEconomy(ui.economy.checked))
  ui.recorded.addEventListener('change', () => setRecorded(ui.recorded.checked))
  ui.seed.value = String(SEED)
  ui.baseline.checked = BASELINE
  ui.ensemble.value = ENSEMBLE
  ui.hideScene.checked = sceneHidden
  ui.restart.addEventListener('click', () => {
    const q = new URLSearchParams()
    q.set('seed', String(Number(ui.seed.value) || 1))
    q.set('family', START_FAMILY)
    if (ui.baseline.checked) q.set('baseline', '1')
    if (ui.ensemble.value === 'brass') q.set('ensemble', 'brass')
    q.set('audition', '1')
    location.search = q.toString()
  })
  ui.hideScene.addEventListener('change', () => {
    sceneHidden = ui.hideScene.checked
    ui.canvas.style.visibility = sceneHidden ? 'hidden' : 'visible'
  })
  ui.canvas.style.visibility = sceneHidden ? 'hidden' : 'visible'
  if (PARAMS.get('audition') === '1') ui.audition.classList.remove('hidden')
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
  if (gpu !== null && !sceneHidden) {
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
  lines.push(`orchestra       ${sampleStatus.state === 'ready' ? `recorded (VSCO 2 CE, ${sampleStatus.loaded} instruments)` : sampleStatus.state === 'loading' ? `loading recordings ${sampleStatus.loaded}/${sampleStatus.total || '?'}` : sampleStatus.state === 'none' ? 'synthesized (no sample pack found)' : 'synthesized'}`)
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
    ui.conductor.classList.remove('hidden')
    renderConductor()
  } catch (err) {
    caps.audioError = String(err && err.message ? err.message : err)
    showNote(`Audio could not start: ${caps.audioError}`)
  }
})

for (const intent of INTENTS) intentButtons[intent].addEventListener('click', () => onIntent(intent))
ui.travel.addEventListener('click', onTravel)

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

document.addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLInputElement) return
  if (e.key === '1') onIntent('foundation')
  else if (e.key === '2') onIntent('texture')
  else if (e.key === '3') onIntent('ornament')
  else if (e.key === 't') onTravel()
  else if (e.key === ' ') ui.pause.click()
})

ui.diagToggle.addEventListener('click', () => {
  ui.panel.classList.toggle('hidden')
  renderDiag()
})

ui.auditionToggle.addEventListener('click', () => {
  ui.audition.classList.toggle('hidden')
  renderAudition(null)
})

ui.copy.addEventListener('click', () => {
  if (navigator.clipboard) navigator.clipboard.writeText(ui.diag.textContent).catch(() => {})
})

buildAuditionControls()
renderAudition(null)
if (PARAMS.get('diag') !== '1') ui.panel.classList.add('hidden')

setInterval(() => {
  updateNowPlaying()
  if (!ui.audition.classList.contains('hidden') && audio !== null) renderAudition(null)
}, UI_INTERVAL_MS)

initGpu()
  .then((g) => {
    gpu = g
  })
  .catch((err) => {
    caps.gpuError = String(err && err.message ? err.message : err)
    ui.panel.classList.remove('hidden')
  })
  .finally(() => {
    renderDiag()
    setInterval(renderDiag, 500)
    requestAnimationFrame(frame)
  })
