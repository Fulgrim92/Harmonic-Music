import { test } from 'node:test'
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { bundle } from '../scripts/lib/bundle.mjs'
import { ROOT } from '../scripts/lib/build-html.mjs'
import { lex, minifyJs, minifyWgsl, minifyCss } from '../scripts/lib/minify.mjs'
import { compactJs, compactWgsl, shortNumber } from '../scripts/lib/compact.mjs'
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

test('the minified and the renamed worklet render bit-identical audio', () => {
  const SR = 48000
  const d = createDirector({ seed: 3 })
  const s = createScheduler(() => nextCompiled(d), SR, 0)
  const batch = new Float64Array(512 * EVENT_STRIDE)
  const n = scheduleUntil(s, 6 * SR, batch, 512)
  assert.ok(n > 20)
  const renders = [workletSrc, minifyJs(workletSrc), compactJs(workletSrc)].map((src) => {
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
  assert.deepEqual(renders[2], renders[0])
})

// ---- compact.mjs: renaming ----

test('renamed code gives the same results in every tricky place', () => {
  const cases = {
    'property names stay': 'const alpha = { alpha: 1, beta: { alpha: 2 } }; const beta = alpha.beta.alpha; return JSON.stringify([alpha, beta, alpha?.beta?.alpha])',
    shorthand: 'const alpha = 1; let beta = 2; const obj = { alpha, beta, gamma: alpha }; return JSON.stringify(obj)',
    'destructuring with defaults and rest': 'const src = { alpha: 1, gamma: { delta: 4 }, x: 9 }; const { alpha, beta = alpha + 1, gamma: { delta }, ...others } = src; const [one, , three = beta, ...tail] = [1, 2, undefined, 4, 5]; return JSON.stringify([alpha, beta, delta, others, one, three, tail])',
    'destructuring assignment': 'let alpha = 1; let beta = 2; [alpha, beta] = [beta, alpha]; ({ alpha, beta: alpha = 7, gamma: beta } = { alpha: 5, gamma: 8 }); return [alpha, beta]',
    'parameters': 'const f = ({ alpha, beta = alpha }, [gamma] = [3], ...rest) => ({ alpha, beta, gamma, rest }); function g(one, two = one + 1) { return one * two } return JSON.stringify([f({ alpha: 1 }), f({ alpha: 1, beta: 2 }, [4], 5, 6), g(3)])',
    'arrows returning objects or awaiting': 'const mk = (alpha) => ({ alpha }); const h = async (beta) => { await null; return beta }; const k = async beta => beta; return JSON.stringify([mk(1), typeof h(1).then, typeof k(1).then])',
    labels: 'let count = 0; outer: for (let i = 0; i < 3; i++) { for (let j = 0; j < 3; j++) { if (j === 1) continue outer; if (i === 2) break outer; count++ } } return count',
    'a label named like a variable': 'let loop = 0; loop: while (true) { loop++; if (loop > 3) break loop } return loop',
    'conditionals, case and keys with colons': 'const alpha = 1; const beta = 0; const pick = beta ? alpha : beta; switch (pick) { case beta: { const alpha = 5; return [alpha, beta ? { alpha } : { beta }] } case alpha: return 1; default: return 2 }',
    'half a number after a question mark': 'const alpha = 1; return alpha?.5:alpha',
    'nested templates': 'const alpha = 3; const beta = [1, 2]; return `alpha ${alpha} ${beta.map((alpha) => `<${alpha + `${alpha}`}>`).join(`,`)} \\` ${`$`}{x}`',
    'getters, setters, methods and computed keys': 'const key = "zeta"; const o = { value: 1, get twice() { return this.value * 2 }, set twice(value) { this.value = value }, add(value) { return this.value + value }, async later() {}, [key]: 5, get: 1, set: 2, async: 3 }; o.twice = 4; return JSON.stringify([o, o.twice, o.add(1), o.zeta])',
    classes: 'class Base { constructor(size) { this.size = size } static make(size) { return new this(size) } area() { return this.size ** 2 } } class Cube extends Base { area() { const size = super.area(); return size * 6 } get size2() { return this.size } } return [Cube.make(2).area(), new Cube(3).size2]',
    'shadowing and closures': 'const alpha = 1; const fs = []; for (let i = 0; i < 3; i++) { const alpha = i * 10; fs.push(() => alpha + i) } { let alpha = 7; fs.push(() => alpha) } return [alpha, ...fs.map((f) => f())]',
    'a local named like a global that is used elsewhere': 'const f = () => { const Math = { max: () => -1 }; return Math.max(1, 2) }; const g = (Infinity) => Infinity; return [f(), Math.max(1, 2), g(3), Infinity]',
    'names used before their declaration': 'const f = () => later() + value; function later() { return value * 2 } const value = 4; return f()',
    'recursion through a function expression name': 'const fact = function self(n) { return n < 2 ? 1 : n * self(n - 1) }; return fact(5)',
    'catch with and without a name': 'let out = []; try { throw new Error("x") } catch (error) { out.push(error.message) } try { null.x } catch { out.push("y") } finally { out.push("z") } return out',
    'catch pattern': 'try { throw { message: "m", code: 3 } } catch ({ message, code: status }) { return [message, status] }',
    'dangling else': 'const f = (a, b) => { if (a) { if (b) { return 1 } } else { return 2 } return 3 }; const g = (a, b) => { if (a) { for (;;) { if (b) { break } return 4 } } else return 5; return 6 }; return [f(1, 1), f(1, 0), f(0, 1), g(1, 1), g(1, 0), g(0, 0)]',
    'else if and one-statement bodies': 'const f = (x) => { let r = 0; if (x > 2) { r = 1 } else if (x > 1) { r = 2; r++ } else { r = 5 } while (r < 3) { r++ } do { r += 2 } while (r < 9)\nreturn r }; return [f(0), f(1), f(2), f(3)]',
    'a body that is one declaration keeps its block': 'const f = (x) => { if (x) { const y = x } if (x) { function q() {} } for (const y of [1]) { let z = y } return 1 }; return f(1)',
    'statements that start with brackets': 'let a = [3, 4]\nlet b = a\n;[1, 2].forEach((x) => { b = [...b, x] })\n;(() => { b.push(9) })()\nreturn b',
    'line breaks and semicolon insertion': 'let i = 1\nlet j = i\n++i\nconst f = () => {\n  return\n  1\n}\nconst t = (x) => x\nlet s = t\n`y`\nreturn [i, j, f(), s, i - -j, i + +j, 4 / 2 / 1]',
    'numbers next to dots and words': 'const half = 0.50; const big = 1000000; const five = 5; return [half, big, five.toFixed(1), 5.0.toFixed(2), 0.5.toFixed(1), 0x10, 1_000, 1e3, "a" in { a: 1 } ? 1 : 2, 1 in [1, 2], [0.1, 0.25].length, 2 ** 3]',
    'numeric constants at their uses': 'const LIMIT = 12; const NEG = -3; const o = { LIMIT, y: LIMIT }; const f = (LIMIT) => LIMIT; return JSON.stringify([o, LIMIT.toFixed(1), NEG ** 2, 1 - NEG, f(2), LIMIT])',
    'unused declarations go, their effects stay': 'let hits = 0; const hit = () => ++hits; const unused = () => gone(); function gone() { return unused() } const kept = hit(); const list = [hit(), 1]; const dead = { a: [1, -2] }; return hits',
    'regular expressions': 'const word = /[a-z/]+/g; const alpha = "ab/c 12"; return [alpha.match(word), alpha.replace(/\\d/g, (alpha) => `<${alpha}>`), 4 / 2]',
    'for in, for of, loops without a head': 'const o = { a: 1, b: 2 }; const out = []; for (const key in o) out.push(key); for (const [key, value] of Object.entries(o)) { out.push(key, value) } let n = 0; for (;;) { if (n++ > 3) break } for (let i = 0, k = 9; i < k; i++, k--); return [out, n]',
    'typeof an undeclared name': 'return [typeof notDeclaredAnywhere, typeof globalThis]',
    var: 'const f = (x) => { if (x) { var y = x; var z = 1 } return [y, z] }; return [f(2), f(0)]',
    'optional calls and tagged templates': 'const o = { f: (x) => x + 1, tag: (s, ...v) => s.raw.join("|") + v }; const no = null; return [o.f?.(1), no?.f(1), o?.["f"](2), o.tag`a${1}\\n${2}`]',
    'trailing commas and holes': 'const f = (a, b,) => [a, b,]; return JSON.stringify([f(1, 2,), [, 1, , 2, ,], { a: 1, }])',
  }
  for (const [name, body] of Object.entries(cases)) {
    const src = `(() => {\n'use strict';\n${body.replace(/; (?=[^;]*$)/, ';\n')}\n})()`
    const min = compactJs(src)
    const plain = new Function(`return ${src}`)()
    let renamed
    try { renamed = new Function(`return ${min}`)() } catch (e) { assert.fail(`${name}: ${e.message} in ${min}`) }
    assert.deepEqual(renamed, plain, `${name}: ${min}`)
  }
})

test('renaming shortens declared names only', () => {
  const min = compactJs("(() => {\n  const counter = { counter: document.title }\n  send({ type: 'counter', counter, value: BUILD_INFO })\n  function helper(first) { return first + performance.now() }\n  helper(counter)\n})()")
  assert.equal(min, "(()=>{const e={counter:document.title}\nsend({type:'counter',counter:e,value:BUILD_INFO})\nfunction t(e){return e+performance.now()}t(e)})()")
})

test('undeclared names are never taken by a short name', () => {
  // e, t and n are the first short names; here they are globals.
  const min = compactJs('(() => { const alpha = t(e); const beta = (gamma) => gamma + n; return [alpha, beta(alpha)] })()')
  assert.deepEqual(new Function('e', 't', 'n', `return ${min}`)(1, (x) => x * 2, 10), [2, 12])
})

test('syntax outside the supported subset stops the build', () => {
  for (const src of ['eval("x")', 'with (a) {}', 'const f = function () { return arguments }', 'class A { x = 1 }', 'class A { #x() {} }', 'debugger', 'const a = 1 const b = 2', 'import("x")', 'function* g() { yield 1 }']) {
    assert.throws(() => compactJs(`(() => {\n${src}\n})()`), /compactJs|unterminated/, src)
  }
})

test('short number forms keep the value', () => {
  assert.deepEqual(['0.5', '1.0', '1000', '1200', '0.001', '0xff', '1_000_000', '0', '10n', '0.30'].map(shortNumber), ['.5', '1', '1e3', '1200', '.001', '255', '1e6', '0', '10n', '.3'])
  for (const v of ['0.0001234', '1234567890123', '1e21', '1e-7', '4294967296', '0x9015e', '43758.5453', '0.1', '1.5e10']) assert.equal(Number(shortNumber(v)), Number(v))
})

const wgsl = (...texts) => {
  const templates = texts.map((t) => ({ parts: [].concat(t) }))
  compactWgsl(templates)
  return templates.map((t) => t.parts.map((s) => s.trim()))
}

test('WGSL renaming leaves members, attributes, built-ins, overrides and entry points', () => {
  const [[a]] = wgsl(`
    override MIRROR: bool = false;
    struct Out { @builtin(position) pos: vec4f, @location(0) @interpolate(flat) glow: f32 }
    @group(0) @binding(0) var<uniform> glow: Out;
    const SCALE: f32 = 2.0;
    fn shade(pos: vec2f, flat: f32) -> f32 { let length = 1.0; var total = dot(pos, pos) * SCALE * length; for (var i = 0; i < 3; i++) { total += glow.glow; } return total + flat; }
    @vertex fn vs(@builtin(vertex_index) vertex_index: u32) -> Out { var out: Out; out.pos = vec4f(0.50, 0.0, 1.0, 10.25); if (MIRROR) { out.glow = shade(out.pos.xy, f32(vertex_index)); } return out; }`)
  assert.match(a, /^override MIRROR:bool=false;struct \w\{@builtin\(position\)pos:vec4f,@location\(0\)@interpolate\(flat\)glow:f32\}@group\(0\)@binding\(0\)var<uniform>\w:\w;const \w:f32=2\.;fn \w\(\w:vec2f,\w:f32\)->f32\{let length=1\.;/)
  assert.match(a, /\w\+=\w\.glow;/)
  assert.match(a, /@vertex fn vs\(@builtin\(vertex_index\)\w:u32\)->\w\{var \w:\w;\w\.pos=vec4f\(\.5,0\.,1\.,10\.25\);if\(MIRROR\)\{\w\.glow=\w\(\w\.pos\.xy,f32\(\w\)\);\}return \w;\}$/)
  assert.doesNotMatch(a, /SCALE|shade|total|\bout\b|\bflat:/)
})

test('WGSL names agree across templates, and names built by ${} stay', () => {
  const [[common], [realm], main] = wgsl(
    'fn helper(value: f32) -> f32 { return value; }',
    'fn gen_move(part: f32) -> f32 { return helper(part); } fn gen_sky(part: f32) -> f32 { return part; }',
    ['fn go(step: f32) -> f32 { let value = ', '_move(step); return helper(value) + step(0.5, 1.0) + ', '; }'])
  const name = /fn (\w+)/.exec(common)[1]
  assert.notEqual(name, 'helper')
  assert.ok(realm.includes(`return ${name}(`) && main[1].includes(`return ${name}(`))
  assert.match(realm, /fn gen_move\(/)
  assert.doesNotMatch(realm, /gen_sky/)
  assert.match(main[1], /^_move\(step\)/, 'a local that hides a built-in is left alone')
  assert.match(main[1], /step\(\.5,1\.\)/)
})

test('a number that a ${} begins keeps its value', () => {
  const tpl = { parts: ['fn f() -> f32 { return 0.50 * ', '.0 / ', '.250 + 1.0; }'] }
  compactWgsl([tpl])
  const [a, b, c] = tpl.parts
  assert.match(`${a}8${b}32${c}`, /\.5\*\s?8\.0*\/\s?32\.250?\+1\./)
  // In the real bundle no digit may follow a ${} directly: it would multiply the number by ten.
  const main = compactJs(bundle(resolve(ROOT, 'src/main.js'), { root: ROOT }))
  assert.ok(!/`[^`]*\$\{\w+\}0\.[;,)\s]/.test(main))
})

test('every shader template in the bundle is marked for the minifier', () => {
  const visit = (tokens) => {
    for (const tok of tokens) {
      if (tok.t !== 'tpl') continue
      if (/\bfn \w+\(|@(vertex|fragment|group)/.test(tok.parts.join(''))) assert.ok(tok.wgsl, tok.parts[0].slice(0, 60))
      tok.exprs.forEach(visit)
    }
  }
  visit(lex(mainSrc).tokens)
})

test('the renamed score code composes the same music', () => {
  const exported = (entry, names) => bundle(resolve(ROOT, entry), { root: ROOT }).replace(/\}\)\(\);\s*$/, `return { ${names} }\n})()`)
  const src = exported('src/music/scheduler.js', 'createScheduler, scheduleUntil')
  const dir = exported('src/music/director.js', 'createDirector, nextCompiled')
  const play = (pack) => {
    const { createScheduler: cs, scheduleUntil: su } = new Function(`return ${pack(src)}`)()
    const { createDirector: cd, nextCompiled: nc } = new Function(`return ${pack(dir)}`)()
    const d = cd({ seed: 5 })
    const s = cs(() => nc(d), 48000, 0)
    const out = new Float64Array(8192 * EVENT_STRIDE)
    const n = su(s, 60 * 48000, out, 8192)
    return [n, ...out.subarray(0, n * EVENT_STRIDE)]
  }
  const plain = play((x) => x)
  assert.ok(plain[0] > 200)
  assert.deepEqual(play(compactJs), plain)
})

test('the renamed bundles parse, keep their strings and shrink', () => {
  const strings = (tokens, out = new Set()) => {
    for (const t of tokens) if (t.t === 'str') out.add(t.v); else if (t.t === 'tpl') t.exprs.forEach((e) => strings(e, out))
    return out
  }
  for (const src of [mainSrc, workletSrc]) {
    const min = compactJs(src)
    assert.ok(min.length < minifyJs(src).length * 0.8)
    assert.doesNotThrow(() => new Function(min))
    const before = strings(lex(src).tokens)
    for (const s of strings(lex(min).tokens)) assert.ok(before.has(s))
  }
})
