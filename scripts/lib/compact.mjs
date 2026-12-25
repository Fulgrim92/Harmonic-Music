// Dev-only renaming minifier for the build. Node built-ins only.
//
// compactJs(src): parses the token stream of minify.mjs just far enough to know
// every scope, then
//   - gives every declared name a short one. Scopes are resolved exactly, so a
//     name is renamed only where it refers to that declaration; property names,
//     labels, strings and undeclared (global or injected) names never change;
//   - drops braces around single statements, parentheses around single arrow
//     parameters, trailing commas and needless line breaks; joins neighbouring
//     declarations; writes numbers and booleans shortly;
//   - leaves out top-level declarations nothing uses, and writes a top-level
//     number constant's value at its uses where that is not longer;
//   - const becomes let inside functions. The bundle's own top level keeps
//     const, which engines may treat as constants in the closures below.
// compactWgsl(templates): does the same renaming for all /* wgsl */ templates
// together, since shaders are concatenated from several of them.
// Syntax outside the subset src/ uses throws, so the build stops instead of
// guessing.

import { lex, needsSpace, minifyWgsl } from './minify.mjs'

const words = (s) => new Set(s.split(' '))

// ---- short names ----

const FIRST = 'etnaorisclhdumpfgybvkwxjzqTSACEMIPDRLNBOGFHVWUKYXJQZ_$'
const LATER = FIRST + '0123456789'
// Words of either language with up to three letters.
const NO_NAME = words('do if in of as is on fn us new let var for try get set ref bit out mat vec mod not pub use abs all any asm cos cbc dot exp log max min pow sin tan f16 f32 i32 u32 NaN NULL Hash _')

function shortName(n) {
  let s = FIRST[n % FIRST.length]
  n = Math.floor(n / FIRST.length)
  while (n > 0) {
    n--
    s += LATER[n % LATER.length]
    n = Math.floor(n / LATER.length)
  }
  return s
}

const pools = { js: [], wgsl: [] }
function candidate(pool, k) {
  const list = pools[pool]
  for (let n = list.scan || 0; list.length <= k; n++) {
    const s = shortName(n)
    list.scan = n + 1
    if (!NO_NAME.has(s) && (pool === 'js' || !s.includes('$'))) list.push(s)
  }
  return list[k]
}

// entities: { count, scopes: Set of scopes the name must be free in }, each scope
// with a Set `used`. Most frequent first, each gets the first name free everywhere.
function assignNames(entities, pool) {
  entities.sort((a, b) => b.count - a.count)
  for (const e of entities) {
    let k = 0
    for (; ; k++) {
      const s = candidate(pool, k)
      let free = true
      for (const scope of e.scopes) if (scope.used.has(s)) { free = false; break }
      if (free) { e.short = s; break }
    }
    for (const scope of e.scopes) scope.used.add(e.short)
  }
}

// ---- numbers ----

export function shortNumber(v) {
  if (/n$/.test(v)) return v
  const x = Number(v.replace(/_/g, ''))
  const plain = String(x)
  const forms = [v, plain, plain.replace(/^0\./, '.')]
  const m = /^(\d*)(?:\.(\d+))?(?:e([+-]?\d+))?$/.exec(plain)
  if (m) {
    const digits = (m[1] + (m[2] || '')).replace(/^0+/, '')
    const exp = Number(m[3] || 0) - (m[2] || '').length
    const mant = digits.replace(/0+$/, '')
    if (mant) forms.push(`${mant}e${exp + digits.length - mant.length}`)
  }
  let best = v
  for (const f of forms) if (f.length < best.length && Number(f) === x) best = f
  return best
}

// WGSL float literals keep their point or exponent, so they stay floats.
function shortWgslNumber(v) {
  if (!/^(\d+\.\d*|\.\d+)([eE][+-]?\d+)?[fh]?$/.test(v)) return v
  const m = /^(\d*)\.(\d*)([^\d.].*)?$/.exec(v)
  const int = m[1].replace(/^0+/, '')
  const frac = m[2].replace(/0+$/, '')
  if (!int && !frac) return '0.' + (m[3] || '')
  const point = `${int}.${frac}${m[3] || ''}`
  if (m[3] || int) return point
  const digits = frac.replace(/^0+/, '')
  const exp = `${digits}e-${frac.length}`
  return exp.length < point.length ? exp : point
}

// ---- JavaScript ----

const KEYWORDS = words('break case catch class const continue debugger default delete do else export extends finally for function if import in instanceof new return super switch this throw try typeof var void while with yield let static enum await null true false')
const PREFIX_WORDS = words('typeof void delete await new')
const PREFIX_OPS = words('+ - ~ ! ++ --')
const INFIX = words('= += -= *= /= %= **= <<= >>= >>>= &= |= ^= &&= ||= ??= + - * / % ** & | ^ << >> >>> && || ?? == != === !== < > <= >= instanceof in')
const LOOSE = words('eval with arguments')

function parse(tokens) {
  const root = { parent: null, fn: true, binds: new Map(), used: new Set() }
  const scopes = [root]
  const refs = []
  const wgsl = []
  let T = tokens
  let p = 0
  let match = matchBrackets(tokens)
  let scope = root

  function matchBrackets(list) {
    const map = new Map()
    const open = []
    list.forEach((t, i) => {
      if (t.t !== 'punct') return
      if (t.v === '(' || t.v === '[' || t.v === '{') open.push(i)
      else if (t.v === ')' || t.v === ']' || t.v === '}') map.set(open.pop(), i)
    })
    return map
  }
  function fail(what) {
    throw new Error(`compactJs: ${what} near "${T.slice(Math.max(0, p - 8), p + 4).map((t) => t.v || '`').join(' ')}"`)
  }
  // Is the token at p + k this punctuation or keyword?
  const at = (v, k = 0) => {
    const t = T[p + k]
    return t !== undefined && t.v === v && (t.t === 'punct' || t.t === 'word')
  }
  const isWord = (k = 0) => T[p + k] !== undefined && T[p + k].t === 'word'
  const expect = (v) => { if (!at(v)) fail(`expected ${v}`); return T[p++] }
  const eat = (v) => (at(v) ? T[p++] : null)
  // A comma may go when the list ends right after it.
  function comma(close) {
    const t = expect(',')
    if (at(close)) t.drop = true
  }

  function inScope(fn, run) {
    const outer = scope
    scope = { parent: outer, fn, binds: new Map(), used: new Set() }
    scopes.push(scope)
    const r = run()
    scope = outer
    return r
  }
  function declare(tok, kind) {
    if (KEYWORDS.has(tok.v) || LOOSE.has(tok.v)) fail(`cannot declare ${tok.v}`)
    let s = scope
    if (kind === 'var') while (!s.fn) s = s.parent
    if (!s.binds.has(tok.v)) s.binds.set(tok.v, { name: tok.v, count: 0, scopes: new Set() })
    refs.push({ tok, scope })
  }
  function refer(tok) {
    if (LOOSE.has(tok.v)) fail(`${tok.v} is not supported`)
    refs.push({ tok, scope })
  }

  // -- statements. Each returns { ends: needs a separator after it, openIf: ends in
  //    an if without else, decl: const, let or var, arrow: declares one arrow
  //    function, named: a declaration or label, which keeps the braces around it } --

  // Marks what goes between statements: a comma, a line break or nothing.
  function join(list) {
    let prev = null
    for (const s of list) {
      if (prev !== null) {
        if (s.decl && s.decl === prev.decl) T[s.start].out = ','
        else if (prev.ends) T[s.start].sep = true
      }
      prev = s
    }
  }
  function statementList(close) {
    const list = []
    const main = scope === mainScope && T === tokens
    while (p < T.length && !(close && at(close)) && !(close === '}' && (at('case') || at('default')))) {
      if (at(';')) { T[p++].drop = true; continue }
      const start = p
      const firstRef = refs.length
      const s = { ...statement(), start }
      if (main) Object.assign(s, { end: p, refs: [firstRef, refs.length] })
      list.push(s)
    }
    if (main) mainList = list // joined once the unused declarations are gone
    else join(list)
    return list.length ? list[list.length - 1] : null
  }
  function endStatement() {
    if (at(';')) { T[p++].drop = true; return }
    if (p >= T.length || at('}') || T[p].nl) return
    fail('expected the end of a statement')
  }
  function block() {
    expect('{')
    inScope(false, () => statementList('}'))
    expect('}')
    return { ends: false }
  }
  // The body of if, else and loops: loses its braces around one plain statement.
  function body(elseFollows) {
    if (eat(';')) return { ends: false }
    if (!at('{')) return statement()
    const open = T[p++]
    const list = []
    inScope(false, () => {
      while (!at('}')) {
        if (at(';')) { T[p++].drop = true; continue }
        const start = p
        list.push({ ...statement(), start })
      }
      join(list)
    })
    const last = list[list.length - 1]
    const close = expect('}')
    const elseNext = elseFollows && at('else')
    if (list.length === 1 && !last.decl && !last.named && !(elseNext && last.openIf)) {
      open.drop = close.drop = true
      return last
    }
    return { ends: false }
  }
  function declaration(noIn) {
    const word = T[p++]
    const kind = word.v
    let several = false
    if (kind === 'const' && scope !== root && scope !== mainScope) word.out = 'let'
    for (;;) {
      pattern(kind)
      arrowInit = false
      if (eat('=')) { arrowInit = (isWord() && at('=>', 1)) || (at('(') && isArrow(p)); assign(noIn) }
      if (!eat(',')) break
      several = true
    }
    arrowInit = arrowInit && !several
    return word.out || kind
  }
  // The scope of the one function that wraps a bundle: its const stays const.
  let mainScope = null
  let arrowInit = false // did the last declaration hold one arrow function?
  let mainList = []

  function statement() {
    const t = T[p]
    if (t.t === 'word' && !(isWord(0) && at(':', 1))) {
      switch (t.v) {
        case 'const': case 'let': case 'var': {
          const decl = declaration(false)
          const arrow = arrowInit
          endStatement()
          return { ends: true, decl, arrow }
        }
        case 'function': return functionDeclaration()
        case 'async':
          if (at('function', 1) && !T[p + 1].nl) { p++; return functionDeclaration() }
          break
        case 'class': p++; declare(T[p++]); classBody(); return { ends: false, named: true }
        case 'if': {
          p++
          expect('('); expression(); expect(')')
          const yes = body(true)
          if (!at('else')) return { ends: yes.ends, openIf: true }
          if (yes.ends) T[p].sep = true
          p++
          const no = body(false)
          return { ends: no.ends, openIf: no.openIf }
        }
        case 'for': return inScope(false, () => {
          p++
          if (at('await')) fail('for await is not supported')
          expect('(')
          if (at('const') || at('let') || at('var')) declaration(true)
          else if (!at(';')) expression(true)
          if (at('of') || at('in')) { p++; expression() } else {
            expect(';')
            if (!at(';')) expression()
            expect(';')
            if (!at(')')) expression()
          }
          expect(')')
          const b = body(false)
          return { ends: b.ends, openIf: b.openIf }
        })
        case 'while': {
          p++
          expect('('); expression(); expect(')')
          const b = body(false)
          return { ends: b.ends, openIf: b.openIf }
        }
        case 'do': {
          p++
          const b = body(false)
          if (b.ends) T[p].sep = true
          expect('while'); expect('('); expression(); expect(')')
          if (at(';')) T[p++].drop = true
          return { ends: true }
        }
        case 'return': case 'throw':
          p++
          if (p < T.length && !T[p].nl && !at(';') && !at('}')) expression()
          else if (t.v === 'throw') fail('throw without a value')
          endStatement()
          return { ends: true }
        case 'break': case 'continue':
          p++
          if (isWord() && !T[p].nl) p++ // a label, never renamed
          endStatement()
          return { ends: true }
        case 'try':
          p++
          block()
          if (eat('catch')) inScope(false, () => {
            if (eat('(')) { pattern('let'); expect(')') }
            expect('{')
            statementList('}')
            expect('}')
          })
          if (eat('finally')) block()
          return { ends: false }
        case 'switch':
          p++
          expect('('); expression(); expect(')'); expect('{')
          inScope(false, () => {
            while (!at('}')) {
              if (eat('case')) expression()
              else expect('default')
              expect(':')
              const last = statementList('}')
              if (last !== null && last.ends && !at('}')) T[p].sep = true
            }
          })
          expect('}')
          return { ends: false }
        case 'import': case 'export': case 'debugger': case 'with':
          fail(`${t.v} is not supported`)
      }
    }
    if (at('{')) return block()
    if (isWord() && at(':', 1) && !KEYWORDS.has(t.v)) {
      p += 2
      const s = statement()
      return { ends: s.ends, openIf: s.openIf, named: true }
    }
    expression()
    endStatement()
    return { ends: true }
  }

  // -- functions, classes, patterns --

  function functionDeclaration() {
    expect('function')
    eat('*')
    declare(T[p++])
    functionRest()
    return { ends: false, named: true }
  }
  function params() {
    expect('(')
    while (!at(')')) {
      if (eat('...')) pattern('let')
      else { pattern('let'); if (eat('=')) assign() }
      if (!at(')')) comma(')')
    }
    expect(')')
  }
  function functionBody() {
    expect('{')
    statementList('}')
    expect('}')
  }
  function functionRest(selfName = null) {
    inScope(true, () => {
      if (selfName !== null) declare(selfName)
      params()
      functionBody()
    })
  }
  function arrow() {
    inScope(true, () => {
      if (mainScope === null && scope.parent === root && p === 1 && T === tokens) mainScope = scope
      if (at('(')) {
        const open = p
        const close = match.get(p)
        params()
        const one = close === open + 2 || (close === open + 3 && T[open + 2].drop)
        if (one && T[open + 1].t === 'word') T[open].drop = T[close].drop = true
      } else pattern('let')
      expect('=>')
      if (at('{')) functionBody()
      else assign()
    })
  }
  function classBody() {
    if (eat('extends')) operand()
    expect('{')
    while (!at('}')) {
      if (at(';')) { T[p++].drop = true; continue }
      if (at('static') && !at('(', 1)) p++
      if (at('{') || !method()) fail('only methods are supported in classes')
    }
    expect('}')
  }
  // [get|set|async|*] key (params) { body }. Otherwise leaves p after the key.
  function method() {
    if ((at('get') || at('set') || at('async')) && !['(', ',', ':', '}', '='].some((v) => at(v, 1))) p++
    eat('*')
    propertyKey()
    if (!at('(')) return false
    functionRest()
    return true
  }
  function propertyKey() {
    if (eat('[')) { assign(); expect(']'); return null }
    const t = T[p++]
    if (t === undefined || t.t === 'punct' || t.t === 'tpl' || t.t === 're') fail('expected a property name')
    return t
  }
  function pattern(kind) {
    if (eat('[')) {
      while (!at(']')) {
        if (eat(',')) continue
        if (eat('...')) pattern(kind)
        else { pattern(kind); if (eat('=')) assign() }
        if (!at(']')) comma(']')
      }
      expect(']')
    } else if (eat('{')) {
      while (!at('}')) {
        if (eat('...')) pattern(kind)
        else {
          const key = propertyKey()
          if (eat(':')) pattern(kind)
          else {
            if (key === null || key.t !== 'word') fail('expected a name')
            key.shorthand = true
            declare(key, kind)
          }
          if (eat('=')) assign()
        }
        if (!at('}')) comma('}')
      }
      expect('}')
    } else {
      if (!isWord()) fail('expected a name')
      declare(T[p++], kind)
    }
  }

  // -- expressions. Precedence does not matter here, only where things end. --

  function expression(noIn = false) {
    assign(noIn)
    while (eat(',')) assign(noIn)
  }
  function assign(noIn = false) {
    // Only the bare form, a pause that passes nothing on.
    if (at('yield')) {
      p++
      if (T[p] !== undefined && !T[p].nl && ![';', ')', '}'].some((v) => at(v))) fail('yield with a value is not supported')
      return
    }
    for (;;) {
      if (at('async') && T[p + 1] !== undefined && !T[p + 1].nl && !at('function', 1)
        && ((isWord(1) && at('=>', 2)) || (at('(', 1) && isArrow(p + 1)))) { p++; arrow(); return }
      if ((isWord() && at('=>', 1)) || (at('(') && isArrow(p))) { arrow(); return }
      operand()
      const t = T[p]
      if (t === undefined) return
      if (at('?')) {
        p++
        assign()
        expect(':')
        assign(noIn)
        return
      }
      if ((t.t !== 'punct' && t.t !== 'word') || !INFIX.has(t.v) || (noIn && t.v === 'in')) return
      p++
    }
  }
  function isArrow(open) {
    const next = T[match.get(open) + 1]
    return next !== undefined && next.t === 'punct' && next.v === '=>'
  }
  function operand() {
    while (T[p] !== undefined && ((T[p].t === 'word' && PREFIX_WORDS.has(T[p].v)) || (T[p].t === 'punct' && PREFIX_OPS.has(T[p].v)))) {
      if (at('new') && at('.', 1)) fail('new.target is not supported')
      p++
    }
    primary()
    for (;;) {
      if (at('.') || at('?.')) {
        p++
        if (at('(') || at('[')) continue
        if (!isWord()) fail('expected a property name')
        p++
      } else if (at('(')) {
        p++
        while (!at(')')) {
          eat('...')
          assign()
          if (!at(')')) comma(')')
        }
        p++
      } else if (at('[')) {
        p++
        expression()
        expect(']')
      } else if (T[p] !== undefined && T[p].t === 'tpl') template(T[p++])
      else break
    }
    if ((at('++') || at('--')) && !T[p].nl) p++
  }
  function template(tok) {
    if (tok.wgsl) wgsl.push(tok)
    const saved = [T, p, match]
    for (const list of tok.exprs) {
      T = list
      p = 0
      match = matchBrackets(list)
      expression()
      if (p !== T.length) fail('unexpected token in ${}')
    }
    ;[T, p, match] = saved
  }
  function primary() {
    const t = T[p]
    if (t === undefined) fail('unexpected end')
    if (t.t === 'num') { t.out = shortNumber(t.v); p++; return }
    if (t.t === 'str' || t.t === 're') { p++; return }
    if (t.t === 'tpl') { p++; template(t); return }
    if (t.t === 'punct') {
      if (eat('(')) { expression(); expect(')') } else if (eat('[')) {
        while (!at(']')) {
          if (eat(',')) continue
          eat('...')
          assign()
          if (!at(']')) comma(']')
        }
        p++
      } else if (at('{')) object()
      else fail('unexpected token')
      return
    }
    switch (t.v) {
      case 'async':
        if (!at('function', 1)) break
        p++ // falls through
      case 'function': {
        p++
        eat('*')
        functionRest(isWord() ? T[p++] : null)
        return
      }
      case 'class':
        p++
        inScope(false, () => {
          if (isWord() && !at('extends')) declare(T[p++])
          classBody()
        })
        return
      case 'true': t.out = '!0'; p++; return
      case 'false': t.out = '!1'; p++; return
      case 'this': case 'null': case 'super': p++; return
    }
    if (KEYWORDS.has(t.v)) fail(`unexpected ${t.v}`)
    refer(t)
    p++
  }
  function object() {
    expect('{')
    while (!at('}')) {
      if (eat('...')) assign()
      else {
        const start = p
        if (!method()) {
          const key = T[p - 1]
          if (eat(':')) assign()
          else {
            if (p !== start + 1 || key.t !== 'word') fail('expected a property')
            key.shorthand = true
            refer(key)
            if (eat('=')) assign() // default in a destructuring assignment
          }
        }
      }
      if (!at('}')) comma('}')
    }
    expect('}')
  }

  // One name = value, or a function: { name, from, to } of the value, else null.
  function simpleDeclaration(s) {
    const t = tokens[s.start]
    if (t.v === 'function' || t.v === 'async') {
      let k = s.start + 1
      while (tokens[k].v === 'function' || tokens[k].v === '*') k++
      return { name: tokens[k].v, fn: true }
    }
    if (!s.decl || s.decl === 'var' || tokens[s.start + 1].t !== 'word' || tokens[s.start + 2].v !== '=') return null
    let from = s.start + 3
    if (s.arrow) return { name: tokens[s.start + 1].v, fn: true }
    let to = s.end
    while (tokens[to - 1].drop && tokens[to - 1].v === ';') to--
    return { name: tokens[s.start + 1].v, from, to }
  }
  // Leaves out top-level functions and plain data that nothing kept refers to.
  function dropUnused() {
    const unused = new Map()
    for (const s of mainList) {
      const d = simpleDeclaration(s)
      // Data without calls, member access or templates has no effects.
      if (d !== null && (d.fn || tokens.slice(d.from, d.to).every((t) => (t.t === 'punct' ? /^[[\]{},:-]$/.test(t.v) : t.t !== 'tpl' && !PREFIX_WORDS.has(t.v))))) unused.set(d.name, s)
    }
    const queue = mainList.filter((s) => ![...unused.values()].includes(s))
    while (queue.length) {
      const s = queue.pop()
      for (let k = s.refs[0]; k < s.refs[1]; k++) {
        const hit = unused.get(refs[k].tok.v)
        if (hit) { unused.delete(refs[k].tok.v); queue.push(hit) }
      }
    }
    const gone = new Set(unused.values())
    for (const s of gone) for (let k = s.start; k < s.end; k++) drop(tokens[k])
    mainList = mainList.filter((s) => !gone.has(s))
  }
  function drop(tok) {
    tok.drop = true
    tok.sep = false
    if (tok.t === 'tpl') for (const list of tok.exprs) list.forEach(drop)
  }
  // Top-level const NAME = number: name -> its text, where that costs no more than
  // a two-letter name. Their declarations go.
  function numberConstants() {
    const uses = new Map()
    for (const r of refs) if (!r.tok.drop) uses.set(r.tok.v, (uses.get(r.tok.v) || 0) + 1)
    const found = new Map()
    const kept = []
    for (const s of mainList) {
      const d = s.decl === 'const' ? simpleDeclaration(s) : null
      if (d !== null && !d.fn && d.to === d.from + 1 && tokens[d.from].t === 'num') {
        const text = shortNumber(tokens[d.from].v)
        const n = uses.get(d.name) - 1
        if (text.length * n <= 2 * n + 4 + text.length) {
          found.set(d.name, text)
          for (let k = s.start; k < s.end; k++) tokens[k].drop = true
          continue
        }
      }
      kept.push(s)
    }
    mainList = kept
    return found
  }

  statementList(null)
  if (p !== T.length) fail('unexpected token')

  dropUnused()
  const values = numberConstants()
  join(mainList)

  // Resolve every name to its declaration, now that all of them are known.
  const free = new Set()
  for (const r of refs) {
    if (r.tok.drop) continue
    let s = r.scope
    while (s !== null && !s.binds.has(r.tok.v)) s = s.parent
    if (s === null) {
      free.add(r.tok.v)
      for (let q = r.scope; q !== null; q = q.parent) q.used.add(r.tok.v)
      continue
    }
    const b = s.binds.get(r.tok.v)
    if (s === mainScope && values.has(r.tok.v)) { r.tok.value = values.get(r.tok.v); continue }
    r.tok.bind = b
    b.count++
    for (let q = r.scope; ; q = q.parent) {
      b.scopes.add(q)
      if (q === s) break
    }
  }
  return { bindings: scopes.flatMap((s) => [...s.binds.values()]).filter((b) => b.count > 0), free, wgsl }
}

function emit(tokens) {
  let out = ''
  let prev = null
  let prevText = ''
  let sep = false
  for (const tok of tokens) {
    if (tok.drop) {
      // A statement's separator moves on to its first token that stays.
      if (tok.sep) sep = true
      continue
    }
    let text = tok.out || tok.v
    if (tok.value !== undefined) text = tok.shorthand ? `${tok.v}:${tok.value}` : tok.value
    else if (tok.bind) {
      text = tok.bind.short
      if (tok.shorthand && text !== tok.v) text = `${tok.v}:${text}`
    } else if (tok.t === 'tpl') {
      text = '`' + tok.parts.map((s, k) => s + (k < tok.exprs.length ? '${' + emit(tok.exprs[k]) + '}' : '')).join('') + '`'
    }
    // A line break ends a statement, unless the next could be read as its continuation.
    if (tok.sep || sep) out += /^[([`+\-*/.,]/.test(text) ? ';' : '\n'
    else if (prev !== null) {
      if ((prev.t === 'num' || prev.value !== undefined) && text[0] === '.') { if (/^\d+$/.test(prevText)) out += ' ' } else if (needsSpace(prevText, text)) out += ' '
    }
    out += text
    prev = tok
    prevText = text
    sep = false
  }
  return out
}

export function compactJs(src) {
  const { tokens } = lex(src)
  const { bindings, wgsl } = parse(tokens)
  assignNames(bindings, 'js')
  compactWgsl(wgsl)
  return emit(tokens)
}

// ---- WGSL ----

const HOLE = '\u0001' // stands for a ${...} in shader text
const WGSL_TOKEN = /\u0001|[A-Za-z_]\w*|0[xX][\da-fA-F]+[iu]?|(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?[fhiu]?|->|\S/g

// Never renamed, whatever src/ declares under these names.
const WGSL_BUILTINS = words('abs acos acosh all any arrayLength asin asinh atan atan2 atanh bitcast ceil clamp cos cosh countLeadingZeros countOneBits countTrailingZeros cross degrees determinant distance dot dpdx dpdxCoarse dpdxFine dpdy dpdyCoarse dpdyFine exp exp2 extractBits faceForward firstLeadingBit firstTrailingBit floor fma fract frexp fwidth fwidthCoarse fwidthFine insertBits inverseSqrt ldexp length log log2 max min mix modf normalize pow quantizeToF16 radians reflect refract reverseBits round saturate select sign sin sinh smoothstep sqrt step tan tanh transpose trunc array bool f16 f32 i32 u32 sampler texture_2d vec2 vec3 vec4 vec2f vec3f vec4f vec2i vec3i vec4i vec2u vec3u vec4u mat2x2 mat3x3 mat4x4 mat2x2f mat3x3f mat4x4f')
function wgslTokens(text) {
  const out = []
  let last = 0
  for (const m of text.matchAll(WGSL_TOKEN)) {
    out.push({ v: m[0], space: text.slice(last, m.index), word: /^[A-Za-z_]/.test(m[0]) })
    last = m.index + m[0].length
  }
  out.push({ v: '', space: text.slice(last), word: false })
  return out
}

// Renames in place: each template is { parts } with the text around its ${...}.
export function compactWgsl(templates) {
  const shaders = templates.map((t) => wgslTokens(t.parts
    .map((s) => s.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/\/\/[^\n]*/g, ' ')).join(HOLE)))
  const root = { used: new Set(), locals: new Map() }
  const chunks = []
  const globals = new Map() // name -> entity
  const keep = new Set()
  const built = [] // [text before, text after] a name glued to a ${...}
  const called = new Set() // names followed by (

  for (const T of shaders) {
    let depth = 0
    let chunk = root
    let struct = false
    let structAt = -1
    const at = (k) => (T[k] ? T[k].v : '')
    const skipAngle = (k) => {
      while (at(k) !== '>') T[k++].fixed = true
      return k
    }
    for (let k = 0; k < T.length; k++) {
      const t = T[k]
      if (t.v === HOLE) {
        const before = T[k - 1] && T[k - 1].word && t.space === '' ? T[k - 1] : null
        const after = T[k + 1] && T[k + 1].word && T[k + 1].space === '' ? T[k + 1] : null
        if (before) before.fixed = true
        if (after) after.fixed = true
        if (before || after) built.push([before ? before.v : '', after ? after.v : ''])
        continue
      }
      if (t.v === '@') {
        T[k + 1].fixed = true
        if (at(k + 2) === '(') for (let j = k + 3; at(j) !== ')'; j++) T[j].fixed = true
      }
      if (t.v === '.' && T[k + 1].word) T[k + 1].fixed = true
      if (t.v === '{' || t.v === '(' || t.v === '[') depth++
      if (t.v === '}' || t.v === ')' || t.v === ']') {
        depth--
        if (depth === 0 && t.v === '}') { chunk = root; struct = false }
      }
      if (!t.word || t.fixed) continue
      const local = chunk !== root
      if (t.v === 'fn' || t.v === 'struct' || t.v === 'alias') {
        if (depth !== 0) throw new Error(`compactWgsl: ${t.v} inside a block`)
        T[k + 1].decl = true
        if (at(k + 1) !== HOLE) globals.set(at(k + 1), null)
        if (t.v === 'fn') { chunk = { used: new Set(), locals: new Map() }; chunks.push(chunk) }
        if (t.v === 'struct') { struct = true; structAt = depth + 1 }
        t.fixed = true
        continue
      }
      if (t.v === 'var' || t.v === 'let' || t.v === 'const' || t.v === 'override') {
        t.fixed = true
        let j = k + 1
        if (at(j) === '<') j = skipAngle(j) + 1
        T[j].decl = true
        if (t.v === 'override') keep.add(at(j)) // set by name from JavaScript
        if (local) chunk.locals.set(at(j), null)
        else globals.set(at(j), null)
        continue
      }
      if (at(k + 1) === ':' && !t.decl) {
        if (struct && depth === structAt) { t.fixed = true; continue } // member
        if (local && depth === 1) { chunk.locals.set(t.v, null); t.decl = true } // parameter
      }
      if (at(k + 1) === '(' && !t.decl) called.add(t.v)
      t.chunk = chunk
    }
    if (depth !== 0) throw new Error('compactWgsl: unbalanced brackets')
  }

  // Entry points are named by the pipeline; names glued to ${...} at run time.
  keep.add('vs').add('fs')
  const mayRename = (name, isGlobal) => !keep.has(name) && !WGSL_BUILTINS.has(name)
    && !built.some(([a, b]) => name.length > a.length + b.length && name.startsWith(a) && name.endsWith(b))
    // A local that is also called shares its name with some function.
    && (isGlobal || !called.has(name))
  const entities = []
  const entity = (table, name, isGlobal) => {
    let e = table.get(name)
    if (e === null) {
      e = { name, count: 0, scopes: new Set(), fixed: !mayRename(name, isGlobal) }
      table.set(name, e)
      if (!e.fixed) entities.push(e)
    }
    return e
  }
  for (const T of shaders) {
    for (const t of T) {
      if (!t.word || t.fixed) continue
      // A name declared at module scope anywhere is one name everywhere.
      const e = globals.has(t.v) ? entity(globals, t.v, true)
        : t.chunk.locals.has(t.v) ? entity(t.chunk.locals, t.v, false) : null
      if (e === null || e.fixed) { t.chunk.used.add(t.v); root.used.add(t.v); continue }
      t.entity = e
      e.count++
      e.scopes.add(t.chunk)
      if (globals.has(t.v)) e.scopes.add(root)
    }
  }
  assignNames(entities, 'wgsl')

  templates.forEach((tpl, n) => {
    // Digits right after a ${...} finish the number it writes (${8}.0): they are no number of their own.
    const glued = (k) => k > 0 && shaders[n][k].space === '' && shaders[n][k - 1].v === HOLE
    const text = shaders[n].map((t, k) => t.space + (t.entity ? t.entity.short : /^[\d.]/.test(t.v) && t.v !== '.' && !glued(k) ? shortWgslNumber(t.v) : t.v)).join('')
    tpl.parts = text.split(HOLE).map(minifyWgsl)
  })
}
