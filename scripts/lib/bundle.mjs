// Minimal dev-only bundler for the restricted module style used in src/:
//   import { a, b } from './x.js'      (relative, named, no aliases)
//   export const / let / function / class / async function
// Modules are concatenated in dependency order into one shared scope, so every
// top-level name must be unique across the bundle; collisions fail the build.
// If src/ outgrows these rules, switch to a real dev-only bundler (see
// docs/design-cards/m0-harness.md, kill criterion).

import { readFileSync } from 'node:fs'
import { dirname, resolve, relative } from 'node:path'

const IMPORT_RE = /^import\s*\{([^}]*)\}\s*from\s*['"]([^'"]+)['"];?[ \t]*$/gm
const ANY_IMPORT_RE = /^\s*import\b/m
const UNSUPPORTED_EXPORT_RE = /^\s*export\s+(default\b|\{|\*)/m
const DECL_RE = /^(?:export\s+)?(?:async\s+)?(?:const|let|var|function\*?|class)\s+([A-Za-z_$][\w$]*)/gm

export function bundle(entry, { root = process.cwd() } = {}) {
  const order = []
  const seen = new Set()
  const visiting = new Set()

  function visit(file) {
    if (seen.has(file)) return
    if (visiting.has(file)) throw new Error(`Import cycle through ${relative(root, file)}`)
    visiting.add(file)
    const src = readFileSync(file, 'utf8')
    const deps = []
    for (const m of src.matchAll(IMPORT_RE)) {
      if (/\bas\b/.test(m[1])) throw new Error(`${relative(root, file)}: aliased imports are not supported`)
      if (!m[2].startsWith('.')) throw new Error(`${relative(root, file)}: only relative imports are allowed (${m[2]})`)
      deps.push(resolve(dirname(file), m[2]))
    }
    let body = src.replace(IMPORT_RE, '')
    if (ANY_IMPORT_RE.test(body)) throw new Error(`${relative(root, file)}: unsupported import form`)
    if (UNSUPPORTED_EXPORT_RE.test(body)) throw new Error(`${relative(root, file)}: only "export <declaration>" is supported`)
    body = body.replace(/^export\s+/gm, '')
    for (const dep of deps) visit(dep)
    visiting.delete(file)
    seen.add(file)
    order.push({ file, body })
  }

  visit(resolve(entry))

  const owners = new Map()
  for (const { file, body } of order) {
    for (const m of body.matchAll(DECL_RE)) {
      const prev = owners.get(m[1])
      if (prev && prev !== file) {
        throw new Error(`Top-level name "${m[1]}" declared in both ${relative(root, prev)} and ${relative(root, file)}`)
      }
      owners.set(m[1], file)
    }
  }

  const parts = order.map(({ file, body }) => `// ${relative(root, file).replace(/\\/g, '/')}\n${body.trim()}\n`)
  return `(() => {\n'use strict';\n${parts.join('\n')}})();\n`
}
