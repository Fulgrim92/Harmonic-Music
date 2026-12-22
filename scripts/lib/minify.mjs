// Dev-only minifier for the build (design card docs/design-cards/performance-tiers.md).
// Node built-ins only. It removes comments and whitespace; it never renames:
// compact.mjs does, on top of this lexer.
//   JS:   a small lexer (strings, templates with nested ${}, regex literals,
//         comments). Tokens are re-joined with a space only where two tokens
//         would otherwise merge, and a line break is kept wherever automatic
//         semicolon insertion could depend on it.
//   WGSL: template literals preceded by a /* wgsl */ comment have their text
//         parts stripped of comments and needless whitespace.
//   CSS:  comments and whitespace around punctuation.

const WORD = /[A-Za-z0-9_$\\]/
const IDENT_RE = /[A-Za-z_$\\][\w$\\]*/y
const NUMBER_RE = /(?:0[xXbBoO][\da-fA-F_]+n?|(?:\d[\d_]*\.?[\d_]*|\.\d[\d_]*)(?:[eE][+-]?\d+)?n?)/y
const PUNCT = [
  '>>>=', '...', '===', '!==', '**=', '<<=', '>>=', '>>>', '&&=', '||=', '??=',
  '=>', '==', '!=', '<=', '>=', '&&', '||', '??', '?.', '++', '--', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '**', '<<', '>>',
]
const REGEX_AFTER_WORD = new Set(['return', 'typeof', 'instanceof', 'in', 'of', 'new', 'delete', 'void', 'throw', 'case', 'do', 'else', 'yield', 'await'])
// After these tokens a statement cannot end, so a following line break is never
// a semicolon and can go.
const CONTINUES = new Set([
  '{', '(', '[', ',', ';', ':', '?', '=', '=>', '.', '?.', '...',
  '==', '===', '!=', '!==', '<', '>', '<=', '>=', '+', '-', '*', '/', '%', '**', '&', '|', '^', '!', '~', '&&', '||', '??',
  '+=', '-=', '*=', '/=', '%=', '**=', '&=', '|=', '^=', '<<', '>>', '>>>', '<<=', '>>=', '>>>=', '&&=', '||=', '??=',
])
// Before these tokens a line break never ends a statement differently.
const CLOSES = new Set([')', ']', '}', ',', ';', '.', '?.', ':', '?', '=', '=>', '==', '===', '!=', '!==', '&&', '||', '??', '*', '%', '<', '>', '<=', '>=', '|', '&', '^'])

// Tokens: { t: 'word'|'num'|'str'|'tpl'|'re'|'punct', v, nl (line break before) , wgsl }
export function lex(src, start = 0, untilBrace = false) {
  const tokens = []
  let i = start
  let nl = false
  let depth = 0
  let wgslNext = false
  const prevSig = () => tokens[tokens.length - 1]
  while (i < src.length) {
    const c = src[i]
    if (c === '\n') { nl = true; i++; continue }
    if (c === ' ' || c === '\t' || c === '\r' || c === '﻿') { i++; continue }
    if (c === '/' && src[i + 1] === '/') {
      while (i < src.length && src[i] !== '\n') i++
      continue
    }
    if (c === '/' && src[i + 1] === '*') {
      const end = src.indexOf('*/', i + 2)
      if (end < 0) throw new Error('unterminated comment')
      const body = src.slice(i + 2, end)
      if (body.trim() === 'wgsl') wgslNext = true
      if (body.includes('\n')) nl = true
      i = end + 2
      continue
    }
    const push = (tok) => { tok.nl = nl; nl = false; tokens.push(tok) }
    if (c === '"' || c === "'") {
      let j = i + 1
      while (src[j] !== c) {
        if (src[j] === '\\') j++
        if (j >= src.length || src[j] === '\n') throw new Error(`unterminated string at ${i}`)
        j++
      }
      push({ t: 'str', v: src.slice(i, j + 1) })
      i = j + 1
      continue
    }
    if (c === '`') {
      const parts = []
      const exprs = []
      let j = i + 1
      let text = ''
      for (;;) {
        if (j >= src.length) throw new Error(`unterminated template at ${i}`)
        const d = src[j]
        if (d === '\\') { text += src.slice(j, j + 2); j += 2; continue }
        if (d === '`') { j++; break }
        if (d === '$' && src[j + 1] === '{') {
          parts.push(text)
          text = ''
          const inner = lex(src, j + 2, true)
          exprs.push(inner.tokens)
          j = inner.end + 1
          continue
        }
        text += d
        j++
      }
      parts.push(text)
      push({ t: 'tpl', parts, exprs, wgsl: wgslNext })
      wgslNext = false
      i = j
      continue
    }
    if (c === '/') {
      const p = prevSig()
      const regexOk = !p || (p.t === 'punct' && p.v !== ')' && p.v !== ']' && p.v !== '}') || (p.t === 'word' && REGEX_AFTER_WORD.has(p.v))
      if (regexOk) {
        let j = i + 1
        let cls = false
        while (cls || src[j] !== '/') {
          if (j >= src.length || src[j] === '\n') throw new Error(`unterminated regex at ${i}`)
          if (src[j] === '\\') j++
          else if (src[j] === '[') cls = true
          else if (src[j] === ']') cls = false
          j++
        }
        j++
        while (j < src.length && /[a-z]/.test(src[j])) j++
        push({ t: 're', v: src.slice(i, j) })
        i = j
        continue
      }
    }
    NUMBER_RE.lastIndex = i
    let m = /[\d.]/.test(c) && (c !== '.' || /\d/.test(src[i + 1] || '')) ? NUMBER_RE.exec(src) : null
    if (m) { push({ t: 'num', v: m[0] }); i += m[0].length; continue }
    IDENT_RE.lastIndex = i
    m = WORD.test(c) ? IDENT_RE.exec(src) : null
    if (m) { push({ t: 'word', v: m[0] }); i += m[0].length; continue }
    if (untilBrace) {
      if (c === '{') depth++
      if (c === '}') {
        if (depth === 0) return { tokens, end: i }
        depth--
      }
    }
    // a?.5:b is a conditional, not optional chaining.
    const op = PUNCT.find((o) => src.startsWith(o, i) && !(o === '?.' && /\d/.test(src[i + 2] || ''))) || c
    push({ t: 'punct', v: op })
    i += op.length
  }
  if (untilBrace) throw new Error('unterminated ${')
  return { tokens, end: i }
}

function tokenText(tok) {
  if (tok.t !== 'tpl') return tok.v
  let s = '`'
  for (let k = 0; k < tok.parts.length; k++) {
    s += tok.wgsl ? minifyWgsl(tok.parts[k]) : tok.parts[k]
    if (k < tok.exprs.length) s += '${' + joinTokens(tok.exprs[k]) + '}'
  }
  return s + '`'
}

export function needsSpace(a, b) {
  const x = a[a.length - 1]
  const y = b[0]
  if (WORD.test(x) && WORD.test(y)) return true
  if ((x === '+' || x === '-') && y === x) return true
  if (x === '/' && (y === '/' || y === '*')) return true
  if (/\d$/.test(a) && y === '.') return true
  return false
}

export function joinTokens(tokens) {
  let out = ''
  for (let k = 0; k < tokens.length; k++) {
    const tok = tokens[k]
    const text = tokenText(tok)
    if (k > 0) {
      const prev = tokens[k - 1]
      const keepBreak = tok.nl && !(prev.t === 'punct' && CONTINUES.has(prev.v)) && !(tok.t === 'punct' && CLOSES.has(tok.v))
      if (keepBreak) out += '\n'
      else if (needsSpace(out, text)) out += ' '
    }
    out += text
  }
  return out
}

export function minifyJs(src) {
  return joinTokens(lex(src).tokens)
}

// WGSL text: no strings, so comments and whitespace go; a space stays only
// between two word characters or two operator characters (so a - -b keeps it).
const WGSL_WORD = /[A-Za-z0-9_.@]/
const WGSL_OP = /[-+*/%<>=!&|^~]/
export function minifyWgsl(text) {
  const noComments = text.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/\/\/[^\n]*/g, ' ')
  const lead = /^\s/.test(noComments)
  const trail = /\s$/.test(noComments)
  let s = noComments.trim().replace(/\s+/g, ' ')
  s = s.replace(/ /g, (sp, at) => {
    const a = s[at - 1]
    const b = s[at + 1]
    return (WGSL_WORD.test(a) && WGSL_WORD.test(b)) || (WGSL_OP.test(a) && WGSL_OP.test(b)) ? ' ' : ''
  })
  // Keep one space at an edge next to ${...}, the interpolation may be a word.
  return (lead && s ? ' ' : '') + s + (trail && s ? ' ' : '')
}

export function minifyCss(css) {
  return css
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\s+/g, ' ')
    .replace(/\s*([{};,>])\s*/g, '$1')
    .replace(/;}/g, '}')
    .trim()
}
