// WebGPU renderer: one render pass, two draws.
//   1. Sky: full-screen triangle; realm colours, score pulse, travelling ground.
//   2. Sprites: instanced quads for the world's beings, melody motes and the
//      conductor; additive glow with a distinct shape per kind.
// The projection matches src/game/world.js project(). Every GPU object is
// created once; per frame only the uniform and instance buffers are written.

import { HORIZON_CLIP_Y } from '../game/world.js'

export const MAX_SPRITES = 128
export const SPRITE_FLOATS = 12

const SKY_WGSL = /* wgsl */ `
struct U { time: f32, pulse: f32, aspect: f32, energy: f32, top: vec4f, glow: vec4f, ground: vec4f }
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
  var col = mix(u.top.rgb * 1.6, u.top.rgb * 0.35, clamp(y * 1.7, 0.0, 1.0));
  let glow = exp(-abs(y) * 9.0) * (0.4 + 0.6 * u.pulse + 0.25 * u.energy);
  col += u.glow.rgb * glow * 0.5;
  // Distant light sources drifting above the horizon.
  let n = sin(x * 23.0 + u.time * 0.05) * sin(y * 31.0) * sin(x * 7.0 - y * 13.0);
  col += u.glow.rgb * smoothstep(0.985, 1.0, n) * 0.6 * clamp(y * 4.0, 0.0, 1.0);
  if (y < 0.0) {
    // Ground lines rushing toward the viewer convey forward travel.
    let depth = 0.08 / (0.08 - y);
    let lines = 0.5 + 0.5 * sin(depth * 40.0 - u.time * 2.2);
    let lanes = exp(-abs(fract(x * depth * 1.4 + 0.5) - 0.5) * 30.0) * 0.35;
    let ground = u.ground.rgb + u.glow.rgb * (0.05 * lines + lanes * 0.12) * exp(y * 6.0);
    col = mix(ground, col, exp(y * 7.0));
  }
  col = col / (1.0 + col);
  return vec4f(pow(col, vec3f(1.0 / 2.2)), 1.0);
}
`

const SPRITE_WGSL = /* wgsl */ `
struct G { aspect: f32, time: f32, horizon: f32, pad: f32 }
@group(0) @binding(0) var<uniform> g: G;
struct VO { @builtin(position) p: vec4f, @location(0) uv: vec2f, @location(1) col: vec4f, @location(2) misc: vec4f }

@vertex fn vs(@builtin(vertex_index) vi: u32, @location(0) pos: vec4f, @location(1) col: vec4f, @location(2) misc: vec4f) -> VO {
  var corners = array<vec2f, 6>(vec2f(-1.0, -1.0), vec2f(1.0, -1.0), vec2f(-1.0, 1.0), vec2f(-1.0, 1.0), vec2f(1.0, -1.0), vec2f(1.0, 1.0));
  let c = corners[vi];
  let persp = 1.0 / (0.9 + 6.0 * pos.z);
  let cx = pos.x * persp * 0.85;
  let cy = g.horizon + (pos.y * 0.75 - 0.05) * persp;
  let s = pos.w * persp * 1.6;
  var o: VO;
  o.p = vec4f(cx + c.x * s / g.aspect, cy + c.y * s, 0.0, 1.0);
  o.uv = c * 1.6;
  o.col = col;
  o.misc = misc;
  return o;
}

@fragment fn fs(v: VO) -> @location(0) vec4f {
  let uv = v.uv;
  let r = length(uv);
  let k = i32(v.misc.x + 0.5);
  let t = g.time;
  var a = 0.0;
  if (k == 0) {
    // Foundation: a dense, heavy orb with a slow breathing ring.
    a = exp(-r * r * 5.0) + 0.55 * exp(-abs(r - 0.75 - 0.08 * sin(t * 2.4)) * 16.0);
  } else if (k == 1) {
    // Texture: a faceted crystal.
    let m = abs(uv.x) * 0.9 + abs(uv.y) * 0.6;
    a = exp(-m * m * 7.0) + 0.6 * exp(-abs(m - 0.62) * 22.0) + 0.3 * exp(-abs(uv.x) * 28.0) * exp(-abs(uv.y) * 1.6);
  } else if (k == 2) {
    // Ornament: a twinkling star.
    let spike = exp(-abs(uv.x * uv.y) * 60.0) * exp(-r * 1.5);
    let diag = exp(-abs(abs(uv.x) - abs(uv.y)) * 25.0) * exp(-r * 3.0);
    a = exp(-r * r * 9.0) + (0.8 + 0.2 * sin(t * 9.0)) * spike + 0.4 * diag;
  } else if (k == 3) {
    // Gate: a turning ring.
    a = exp(-abs(r - 0.8) * 18.0) * (0.75 + 0.25 * sin(atan2(uv.y, uv.x) * 6.0 + t * 2.0)) + 0.12 * exp(-r * r * 2.0);
  } else if (k == 4) {
    // Melody mote.
    a = exp(-r * r * 12.0) + 0.25 * exp(-r * 4.0);
  } else {
    // Conductor.
    a = 1.4 * exp(-r * r * 18.0) + 0.35 * exp(-r * 2.5);
  }
  // Highlight: the being the conductor is reaching for (or a held conductor).
  a += v.misc.y * 0.8 * exp(-abs(r - 1.15 - 0.05 * sin(t * 8.0)) * 14.0);
  a *= smoothstep(1.6, 1.25, r);
  return vec4f(v.col.rgb * a * v.col.a, 0.0);
}
`

export async function createRenderer(canvas) {
  if (!('gpu' in navigator)) throw new Error('navigator.gpu missing: this browser does not expose WebGPU')
  const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' })
  if (!adapter) throw new Error('requestAdapter() returned null: WebGPU blocked or unsupported on this GPU/driver')
  const info = adapter.info || {}
  const device = await adapter.requestDevice()
  const context = canvas.getContext('webgpu')
  const format = navigator.gpu.getPreferredCanvasFormat()
  context.configure({ device, format, alphaMode: 'opaque' })

  const skyModule = device.createShaderModule({ code: SKY_WGSL })
  const spriteModule = device.createShaderModule({ code: SPRITE_WGSL })
  const [sky, sprites] = await Promise.all([
    device.createRenderPipelineAsync({
      layout: 'auto',
      vertex: { module: skyModule, entryPoint: 'vs' },
      fragment: { module: skyModule, entryPoint: 'fs', targets: [{ format }] },
      primitive: { topology: 'triangle-list' },
    }),
    device.createRenderPipelineAsync({
      layout: 'auto',
      vertex: {
        module: spriteModule,
        entryPoint: 'vs',
        buffers: [{
          arrayStride: SPRITE_FLOATS * 4,
          stepMode: 'instance',
          attributes: [
            { shaderLocation: 0, offset: 0, format: 'float32x4' },
            { shaderLocation: 1, offset: 16, format: 'float32x4' },
            { shaderLocation: 2, offset: 32, format: 'float32x4' },
          ],
        }],
      },
      fragment: {
        module: spriteModule,
        entryPoint: 'fs',
        targets: [{ format, blend: { color: { srcFactor: 'one', dstFactor: 'one', operation: 'add' }, alpha: { srcFactor: 'one', dstFactor: 'one', operation: 'add' } } }],
      },
      primitive: { topology: 'triangle-list' },
    }),
  ])
  const skyUniforms = device.createBuffer({ size: 64, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST })
  const spriteUniforms = device.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST })
  const instances = device.createBuffer({ size: MAX_SPRITES * SPRITE_FLOATS * 4, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST })
  const attachment = { view: null, clearValue: { r: 0, g: 0, b: 0, a: 1 }, loadOp: 'clear', storeOp: 'store' }
  return {
    device, context, sky, sprites, skyUniforms, spriteUniforms, instances,
    skyBind: device.createBindGroup({ layout: sky.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: skyUniforms } }] }),
    spriteBind: device.createBindGroup({ layout: sprites.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: spriteUniforms } }] }),
    attachment, passDesc: { colorAttachments: [attachment] },
    spriteGlobals: new Float32Array([1, 0, HORIZON_CLIP_Y, 0]),
    info: {
      adapter: [info.vendor, info.architecture, info.device, info.description].filter(Boolean).join(' / ') || 'not reported',
      features: ['timestamp-query', 'shader-f16'].filter((f) => adapter.features.has(f)).join(', ') || 'none of interest',
      maxTex: adapter.limits.maxTextureDimension2D,
    },
  }
}

// skyData: Float32Array(16) [time, pulse, aspect, energy, top rgb_, glow rgb_, ground rgb_].
export function drawFrame(r, skyData, instanceData, count, aspect, time) {
  const q = r.device.queue
  q.writeBuffer(r.skyUniforms, 0, skyData)
  r.spriteGlobals[0] = aspect
  r.spriteGlobals[1] = time
  q.writeBuffer(r.spriteUniforms, 0, r.spriteGlobals)
  if (count > 0) q.writeBuffer(r.instances, 0, instanceData, 0, count * SPRITE_FLOATS)
  r.attachment.view = r.context.getCurrentTexture().createView()
  const enc = r.device.createCommandEncoder()
  const pass = enc.beginRenderPass(r.passDesc)
  pass.setPipeline(r.sky)
  pass.setBindGroup(0, r.skyBind)
  pass.draw(3)
  if (count > 0) {
    pass.setPipeline(r.sprites)
    pass.setBindGroup(0, r.spriteBind)
    pass.setVertexBuffer(0, r.instances)
    pass.draw(6, count)
  }
  pass.end()
  q.submit([enc.finish()])
}
