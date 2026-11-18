/**
 * Shrinks the tutorial screenshots that ship inside the app.
 *
 * The manual is 600+ full-HD captures; the reader sees them at ~700 px (and
 * ~1400 px when zoomed), so 1280 px wide with a 256-colour palette keeps the
 * text crisp while cutting the bundle by an order of magnitude.
 *
 *   node scripts/optimize-tutorial-images.mjs
 */
import { readdirSync, statSync, readFileSync, writeFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const dir = join(root, 'assets', 'tutorial')
const MAX_WIDTH = 1100

let before = 0
let after = 0
let changed = 0
for (const file of readdirSync(dir)) {
  if (!file.endsWith('.png')) continue
  const path = join(dir, file)
  const original = readFileSync(path)
  before += original.length
  try {
    const image = sharp(original)
    const meta = await image.metadata()
    let pipeline = image
    if ((meta.width ?? 0) > MAX_WIDTH) pipeline = pipeline.resize({ width: MAX_WIDTH, withoutEnlargement: true })
    const png = await pipeline.png({ compressionLevel: 9, effort: 8, palette: true, quality: 88, colours: 180 }).toBuffer()
    if (png.length < original.length) {
      writeFileSync(path, png)
      after += png.length
      changed += 1
    } else {
      after += original.length
    }
  } catch (error) {
    after += original.length
    console.log('skip', file, String(error).slice(0, 80))
  }
}
console.log(`tutorial images: ${(before / 1048576).toFixed(1)} MB -> ${(after / 1048576).toFixed(1)} MB (${changed} rewritten)`)
console.log('pixel check', statSync(join(dir, 'loc-lv-start.png')).size)

