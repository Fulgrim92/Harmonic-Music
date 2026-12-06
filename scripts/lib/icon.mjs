// The app icon, drawn procedurally (no image assets): a point of light with a
// soft halo and one ring, on the game's night blue. Writes PNG bytes.
import { deflateSync } from 'node:zlib'

const CRC = new Uint32Array(256)
for (let n = 0; n < 256; n++) {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  CRC[n] = c >>> 0
}
function crc32(buf) {
  let c = 0xffffffff
  for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}
function chunk(type, data) {
  const out = Buffer.alloc(12 + data.length)
  out.writeUInt32BE(data.length, 0)
  out.write(type, 4, 'ascii')
  data.copy(out, 8)
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length)
  return out
}

export function iconPng(size) {
  const raw = Buffer.alloc(size * (size * 4 + 1))
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0
    for (let x = 0; x < size; x++) {
      const u = ((x + 0.5) / size) * 2 - 1
      const v = ((y + 0.5) / size) * 2 - 1
      const r = Math.sqrt(u * u + v * v)
      const core = Math.exp(-r * r * 60)
      const halo = Math.exp(-r * r * 6) * 0.55
      const ring = Math.exp(-((r - 0.55) ** 2) * 900) * 0.6
      const o = y * (size * 4 + 1) + 1 + x * 4
      raw[o] = Math.min(255, 5 + 255 * (core + halo * 0.62 + ring * 0.85))
      raw[o + 1] = Math.min(255, 6 + 255 * (core + halo * 0.5 + ring * 0.72))
      raw[o + 2] = Math.min(255, 13 + 255 * (core + halo * 0.95 + ring))
      raw[o + 3] = 255
    }
  }
  return encodePng(size, size, raw, true)
}

// PNG bytes from RGBA pixels (8 bits per channel). filtered: rows already carry
// their leading filter byte.
export function encodePng(width, height, rgba, filtered = false) {
  let raw = rgba
  if (!filtered) {
    raw = Buffer.alloc(height * (width * 4 + 1))
    for (let y = 0; y < height; y++) Buffer.from(rgba.buffer, rgba.byteOffset + y * width * 4, width * 4).copy(raw, y * (width * 4 + 1) + 1)
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8
  ihdr[9] = 6
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 6 })), chunk('IEND', Buffer.alloc(0))])
}
