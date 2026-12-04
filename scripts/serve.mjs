// Development server on localhost. Rebuilds on every page request so edits in
// src/ show up on reload. Localhost counts as a secure context, which WebGPU and
// AudioWorklet require. For the phone, see "Testing on the phone" in README.md.
import { createServer } from 'node:http'
import { buildHtml } from './lib/build-html.mjs'

const PORT = Number(process.env.PORT) || 5173
const HOST = process.env.HOST || '127.0.0.1'

createServer((req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname
  if (path !== '/' && path !== '/index.html') {
    res.writeHead(404).end()
    return
  }
  try {
    const html = buildHtml()
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' })
    res.end(html)
  } catch (err) {
    res.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' })
    res.end(`Build failed:\n\n${err.stack || err}`)
    console.error(err)
  }
}).listen(PORT, HOST, () => {
  console.log(`QUALIA dev server: http://localhost:${PORT}/`)
})
