// Bundles src/ into one self-contained dist/index.html and reports exact sizes.
import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { ROOT, buildHtml, sizeReport } from './lib/build-html.mjs'

const BUDGET_BYTES = 250 * 1024

const html = buildHtml()
const out = resolve(ROOT, 'dist/index.html')
mkdirSync(resolve(ROOT, 'dist'), { recursive: true })
writeFileSync(out, html)

const s = sizeReport(html)
const kib = (n) => (n / 1024).toFixed(2) + ' KiB'
console.log(`dist/index.html`)
console.log(`  raw       ${s.rawBytes} bytes (${kib(s.rawBytes)})`)
console.log(`  minified  not measured (no minifier yet)`)
console.log(`  gzip -9   ${s.gzipBytes} bytes (${kib(s.gzipBytes)})`)
console.log(`  brotli 11 ${s.brotliBytes} bytes (${kib(s.brotliBytes)})`)
console.log(`  budget    ${kib(BUDGET_BYTES)} minified; raw is ${((s.rawBytes / BUDGET_BYTES) * 100).toFixed(1)}% of it`)
