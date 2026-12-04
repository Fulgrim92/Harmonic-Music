import { test } from 'node:test'
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { bundle } from '../scripts/lib/bundle.mjs'
import { ROOT } from '../scripts/lib/build-html.mjs'
import { lex, minifyJs, minifyWgsl, minifyCss } from '../scripts/lib/minify.mjs'
import { createDirector, nextCompiled } from '../src/music/director.js'
import { createScheduler, scheduleUntil } from '../src/music/scheduler.js'
import { EVENT_STRIDE } from '../src/shared/ids.js'

const mainSrc = bundle(resolve(ROOT, 'src/main.js'), { root: ROOT })
const workletSrc = bundle(resolve(ROOT, 'src/audio/worklet.js'), { root: ROOT })

// The token stream as strings. Templates marked /* wgsl */ are compared after
// WGSL minification (applyWgsl), everything else must match exactly.
function signature(tokens, applyWgsl) {
  const out = []
  for (const tok of tokens) {
    if (tok.t !== 'tpl') { out.push(tok.v); continue }
    out.push('`')
    tok.parts.forEach((p, k) => {
      out.push(applyWgsl && tok.wgsl ? minifyWgsl(p) : p)
      if (k < tok.exprs.length) out.push('${', ...signature(tok.exprs[k], applyWgsl), '}')
    })
    out.push('`')
  }
  return out
}

test('minification keeps every token of both bundles', () => {
  for (const src of [mainSrc, workletSrc]) {
    const min = minifyJs(src)
    assert.ok(min.length < src.length * 0.8)
    assert.deepEqual(signature(lex(min).tokens, false), signature(lex(src).tokens, true))
    assert.doesNotThrow(() => new Function(min))
  }
})

test('line breaks stay where semicolon insertion depends on them', () => {
  const cases = [
    'function f(){\n  return\n  1\n}\nreturn f()',
    'let a = 1\nlet b = a\n;[1, 2].forEach((x) => { b += x })\nreturn b',
    'let i = 1\nlet j = i\n++i\nreturn [i, j]',
    'const g = (s) => s\nconst t = g\n`x`\nreturn typeof t',
    'let x = 2 // comment\n/* block */ let y = x / 2 / 1\nreturn y + /a\\/b[/]/.source.length',
    'let s = "a // not a comment"\nreturn s + \'/*\' + `${s} // ${1 + 1}`',
    'let a = 1, b = 2\nreturn a - -b + +a',
  ]
  for (const src of cases) {
    const min = minifyJs(src)
    assert.deepEqual(new Function(min)(), new Function(src)(), min)
  }
})

test('WGSL and CSS lose comments and whitespace but keep separated tokens', () => {
  assert.equal(minifyWgsl('\n  // c\n  let a = b - -c;  /* x */\n  fn f(x: f32) -> f32 { return x; }\n'), ' let a=b- -c;fn f(x:f32)->f32{return x;} ')
  assert.equal(minifyCss('/* c */\n.a > .b ,\n.c:hover {\n  color : red;\n  margin: 0 auto;\n}\n'), '.a>.b,.c:hover{color : red;margin: 0 auto}')
})

// Load a worklet bundle with stand-ins for the AudioWorkletGlobalScope.
function loadWorklet(src) {
  let Processor = null
  class AudioWorkletProcessor { constructor() { this.port = { postMessage() {}, onmessage: null } } }
  const scope = { sampleRate: 48000, currentFrame: 0 }
  new Function('AudioWorkletProcessor', 'registerProcessor', 'scope', `with (scope) { ${src} }`)(
    AudioWorkletProcessor, (_name, cls) => { Processor = cls }, scope)
  return { proc: new Processor(), scope }
}

test('the minified worklet renders bit-identical audio', () => {
  const SR = 48000
  const d = createDirector({ seed: 3 })
  const s = createScheduler(() => nextCompiled(d), SR, 0)
  const batch = new Float64Array(512 * EVENT_STRIDE)
  const n = scheduleUntil(s, 6 * SR, batch, 512)
  assert.ok(n > 20)
  const renders = [workletSrc, minifyJs(workletSrc)].map((src) => {
    const { proc, scope } = loadWorklet(src)
    proc.port.onmessage({ data: { type: 'events', events: batch, count: n } })
    const L = new Float32Array(128)
    const R = new Float32Array(128)
    const out = new Float32Array(SR * 4)
    for (let f = 0; f < out.length; f += 128) {
      scope.currentFrame = f
      proc.process([], [[L, R]])
      out.set(L, f)
    }
    return out
  })
  assert.ok(renders[0].some((x) => x !== 0), 'audible')
  assert.deepEqual(renders[1], renders[0])
})
