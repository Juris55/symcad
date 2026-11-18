/**
 * SymCad icon generator — writes build/icon.ico plus PNG exports without any
 * image dependency. The drawing mirrors `assets/icons/symcad.svg`: a dark
 * rounded tile with a teal wireframe isometric cube.
 *
 *   node scripts/generate-icons.mjs
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { deflateSync } from 'node:zlib'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const ICO_SIZES = [16, 24, 32, 48, 64, 128, 256]
const PNG_EXPORTS = [16, 32, 48, 64, 128, 256, 512, 1024]

// --- tiny PNG encoder ------------------------------------------------------

const crcTable = (() => {
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n += 1) {
    let c = n
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    table[n] = c >>> 0
  }
  return table
})()

function crc32(buffer) {
  let crc = 0xffffffff
  for (const byte of buffer) crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

function chunk(type, data) {
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length, 0)
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body), 0)
  return Buffer.concat([length, body, crc])
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8
  ihdr[9] = 6
  const stride = width * 4
  const raw = Buffer.alloc((stride + 1) * height)
  for (let y = 0; y < height; y += 1) {
    raw[y * (stride + 1)] = 0
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride)
  }
  return Buffer.concat([
    signature,
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

// --- geometry --------------------------------------------------------------

const clamp01 = (value) => Math.min(1, Math.max(0, value))
const hex = (value) => [
  parseInt(value.slice(1, 3), 16),
  parseInt(value.slice(3, 5), 16),
  parseInt(value.slice(5, 7), 16),
]
const mix = (a, b, t) => a + (b - a) * t
const mixColor = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]

function roundedRectCoverage(x, y, size) {
  const inset = size * (4 / 128)
  const half = size / 2 - inset
  const radius = size * (27 / 128) - inset
  const qx = Math.abs(x - size / 2) - (half - radius)
  const qy = Math.abs(y - size / 2) - (half - radius)
  const outside = Math.hypot(Math.max(qx, 0), Math.max(qy, 0))
  return outside + Math.min(Math.max(qx, qy), 0) - radius <= 0
}

function distanceToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax
  const dy = by - ay
  const lengthSquared = dx * dx + dy * dy
  const t = lengthSquared === 0 ? 0 : clamp01(((px - ax) * dx + (py - ay) * dy) / lengthSquared)
  return Math.hypot(px - (ax + dx * t), py - (ay + dy * t))
}

// The same edge network as assets/icons/symcad.svg, in 128-unit space.
const CUBE_EDGES = [
  [27, 40, 51, 26], [51, 26, 51, 55], [51, 55, 27, 69], [27, 69, 27, 40],
  [51, 26, 78, 41], [78, 41, 78, 70], [78, 70, 51, 55],
  [78, 41, 101, 54], [101, 54, 101, 83], [101, 83, 78, 70],
  [27, 69, 27, 96], [27, 96, 51, 110], [51, 110, 51, 83], [51, 83, 27, 69],
  [51, 83, 78, 70], [78, 70, 78, 99], [78, 99, 51, 110],
  [78, 70, 101, 83], [101, 83, 78, 99],
]

/** Sample one size at 4x4 (2x2 above 128 px) supersampling. */
function renderIcon(size) {
  const supersample = size >= 256 ? 2 : 4
  const out = Buffer.alloc(size * size * 4)
  const scale = size / 128
  const edges = CUBE_EDGES.map(([ax, ay, bx, by]) => [ax * scale, ay * scale, bx * scale, by * scale])
  const halfWidth = Math.max(0.45, (7 * scale) / 2)
  const tile = hex('#171B21')
  const tealTop = hex('#8DE8D1')
  const tealBottom = hex('#36A98F')
  const glow = hex('#2FA98E')

  for (let py = 0; py < size; py += 1) {
    for (let px = 0; px < size; px += 1) {
      const index = (py * size + px) * 4
      let alphaSum = 0
      let redSum = 0
      let greenSum = 0
      let blueSum = 0

      for (let sy = 0; sy < supersample; sy += 1) {
        for (let sx = 0; sx < supersample; sx += 1) {
          const x = px + (sx + 0.5) / supersample
          const y = py + (sy + 0.5) / supersample
          let alpha = 0
          let red = 0
          let green = 0
          let blue = 0

          if (roundedRectCoverage(x, y, size)) {
            const glowDistance = Math.hypot(x - size * 0.55, y - size * 0.28) / (size * 0.75)
            const glowAmount = Math.pow(clamp01(1 - glowDistance), 2) * 0.22
            const base = mixColor(tile, glow, glowAmount)
            alpha = 1
            red = base[0]
            green = base[1]
            blue = base[2]

            let nearest = Infinity
            for (const [ax, ay, bx, by] of edges) {
              nearest = Math.min(nearest, distanceToSegment(x, y, ax, ay, bx, by))
            }
            if (nearest <= halfWidth) {
              const t = clamp01((y - 26 * scale) / (84 * scale))
              const stroke = mixColor(tealTop, tealBottom, t)
              red = stroke[0]
              green = stroke[1]
              blue = stroke[2]
            }
          }

          alphaSum += alpha
          redSum += red
          greenSum += green
          blueSum += blue
        }
      }

      const samples = supersample * supersample
      const alpha = alphaSum / samples
      out[index] = alpha === 0 ? 0 : Math.round(redSum / samples / alpha)
      out[index + 1] = alpha === 0 ? 0 : Math.round(greenSum / samples / alpha)
      out[index + 2] = alpha === 0 ? 0 : Math.round(blueSum / samples / alpha)
      out[index + 3] = Math.round(alpha * 255)
    }
  }
  return out
}

// --- ICO container ---------------------------------------------------------

function buildIco(images) {
  const header = Buffer.alloc(6)
  header.writeUInt16LE(0, 0)
  header.writeUInt16LE(1, 2)
  header.writeUInt16LE(images.length, 4)
  const entries = []
  let offset = 6 + images.length * 16
  for (const image of images) {
    const entry = Buffer.alloc(16)
    entry[0] = image.size >= 256 ? 0 : image.size
    entry[1] = image.size >= 256 ? 0 : image.size
    entry.writeUInt16LE(1, 4)
    entry.writeUInt16LE(32, 6)
    entry.writeUInt32LE(image.png.length, 8)
    entry.writeUInt32LE(offset, 12)
    entries.push(entry)
    offset += image.png.length
  }
  return Buffer.concat([header, ...entries, ...images.map((image) => image.png)])
}

// --- write -----------------------------------------------------------------

mkdirSync(join(root, 'build'), { recursive: true })
mkdirSync(join(root, 'assets', 'icons'), { recursive: true })

const icoImages = ICO_SIZES.map((size) => ({ size, png: encodePng(size, size, renderIcon(size)) }))
writeFileSync(join(root, 'build', 'icon.ico'), buildIco(icoImages))

for (const size of PNG_EXPORTS) {
  writeFileSync(join(root, 'assets', 'icons', `symcad-${size}.png`), encodePng(size, size, renderIcon(size)))
}
writeFileSync(join(root, 'build', 'icon.png'), encodePng(1024, 1024, renderIcon(1024)))

console.log(`SymCad icons written: build/icon.ico (${ICO_SIZES.join(', ')}), build/icon.png, assets/icons/symcad-*.png`)
