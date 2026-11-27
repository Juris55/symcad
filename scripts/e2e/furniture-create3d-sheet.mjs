import { mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import sharp from 'sharp'
import { outDir } from './lib.mjs'

/**
 * Contact sheet of the main-viewport screenshots from the "Create furniture 3D"
 * test, cropped to the viewport area so the whole piece can be judged.
 */
const dir = join(outDir, 'furniture-create3d')
const sheetDir = join(dir, 'sheets')
mkdirSync(sheetDir, { recursive: true })
const files = readdirSync(dir).filter((name) => name.endsWith('.png')).sort()
const COLUMNS = 4
const TILE = 420
const TILE_HEIGHT = 230
const CROP = { left: 280, top: 200, width: 1030, height: 560 }

const label = ({ text, failed = false }) => Buffer.from(
  `<svg width="${TILE}" height="18"><rect width="100%" height="100%" fill="${failed ? '#7f1d1d' : '#111827'}"/>`
  + `<text x="6" y="13" font-family="Segoe UI, sans-serif" font-size="11" fill="#cbd5e1">${text.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</text></svg>`,
)

const composites = []
for (let index = 0; index < files.length; index += 1) {
  const file = files[index]
  const image = await sharp(join(dir, file))
    .extract({ left: CROP.left, top: CROP.top, width: CROP.width, height: CROP.height })
    .resize(TILE, TILE_HEIGHT - 18, { fit: 'contain', background: '#0f172a' })
    .toBuffer()
  const tile = await sharp({ create: { width: TILE, height: TILE_HEIGHT, channels: 3, background: '#0f172a' } })
    .composite([{ input: image, left: 0, top: 18 }, { input: label({ text: file.replace('.png', '') }), left: 0, top: 0 }])
    .png().toBuffer()
  composites.push({ input: tile, left: (index % COLUMNS) * TILE, top: Math.floor(index / COLUMNS) * TILE_HEIGHT })
}
await sharp({
  create: { width: Math.min(COLUMNS, files.length) * TILE, height: Math.ceil(files.length / COLUMNS) * TILE_HEIGHT, channels: 3, background: '#0f172a' },
}).composite(composites).png().toFile(join(sheetDir, 'create3d.png'))
writeFileSync(join(sheetDir, 'index.json'), JSON.stringify(files, null, 2))
console.log('sheet ->', join(sheetDir, 'create3d.png'), files.length, 'shots')
