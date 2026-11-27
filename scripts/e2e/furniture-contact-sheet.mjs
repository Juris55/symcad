import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import sharp from 'sharp'
import { outDir } from './lib.mjs'

/**
 * Builds contact sheets from the screenshots the catalogue test took, so a
 * whole room section can be reviewed at a glance. Every tile carries the model
 * id and its part count; a failed model is marked in red.
 */
const dir = join(outDir, 'furniture-every')
const sheetDir = join(dir, 'sheets')
mkdirSync(sheetDir, { recursive: true })
const COLUMNS = 5
const TILE = 300
const TILE_HEIGHT = 150

const reportPath = join(dir, 'report.json')
const report = existsSync(reportPath) ? JSON.parse(readFileSync(reportPath, 'utf8')) : []
const byId = new Map(report.map((entry) => [`${entry.section}--${entry.id}`, entry]))

const files = readdirSync(dir).filter((name) => name.endsWith('.png')).sort()
const groups = new Map()
for (const file of files) {
  const section = file.split('--')[0]
  if (!groups.has(section)) groups.set(section, [])
  groups.get(section).push(file)
}

const escape = (text) => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** A caption strip only, so the screenshot underneath stays visible. */
const label = ({ text, failed = false }) => Buffer.from(
  `<svg width="${TILE}" height="18"><rect width="100%" height="100%" fill="${failed ? '#7f1d1d' : '#111827'}"/>`
  + `<text x="6" y="13" font-family="Segoe UI, sans-serif" font-size="11" fill="${failed ? '#fee2e2' : '#cbd5e1'}">${escape(text)}</text></svg>`,
)

for (const [section, entries] of groups) {
  const rows = Math.ceil(entries.length / COLUMNS)
  const composites = []
  for (let index = 0; index < entries.length; index += 1) {
    const file = entries[index]
    const key = file.replace(/\.png$/, '')
    const entry = byId.get(key)
    const image = await sharp(join(dir, file))
      .resize(TILE, TILE_HEIGHT - 18, { fit: 'contain', background: '#0f172a' })
      .toBuffer()
    const caption = entry ? `${entry.id} · ${entry.parts}p${entry.ok ? '' : ' · FAIL'}` : key
    const tile = await sharp({
      create: { width: TILE, height: TILE_HEIGHT, channels: 3, background: '#0f172a' },
    }).composite([
      { input: image, left: 0, top: 18 },
      { input: label({ text: caption, failed: entry?.ok === false }), left: 0, top: 0 },
    ]).png().toBuffer()
    composites.push({ input: tile, left: (index % COLUMNS) * TILE, top: Math.floor(index / COLUMNS) * TILE_HEIGHT })
  }
  const width = Math.min(COLUMNS, entries.length) * TILE
  const height = rows * TILE_HEIGHT
  const target = join(sheetDir, `${section}.png`)
  await sharp({ create: { width, height, channels: 3, background: '#0f172a' } }).composite(composites).png().toFile(target)
  console.log(section, entries.length, 'models ->', target)
}

// A single index sheet of the first model of every section, for the report.
const first = []
for (const [section, entries] of groups) first.push({ section, file: entries[0] })
if (first.length) {
  const composites = []
  let index = 0
  for (const { section, file } of first) {
    const image = await sharp(join(dir, file)).resize(TILE, TILE_HEIGHT - 18, { fit: 'contain', background: '#0f172a' }).toBuffer()
    const tile = await sharp({ create: { width: TILE, height: TILE_HEIGHT, channels: 3, background: '#0f172a' } })
      .composite([{ input: image, left: 0, top: 18 }, { input: label({ text: section }), left: 0, top: 0 }])
      .png().toBuffer()
    composites.push({ input: tile, left: (index % COLUMNS) * TILE, top: Math.floor(index / COLUMNS) * TILE_HEIGHT })
    index += 1
  }
  await sharp({ create: { width: Math.min(COLUMNS, first.length) * TILE, height: Math.ceil(first.length / COLUMNS) * TILE_HEIGHT, channels: 3, background: '#0f172a' } })
    .composite(composites).png().toFile(join(sheetDir, 'sections.png'))
  writeFileSync(join(sheetDir, 'index.json'), JSON.stringify(first, null, 2))
  console.log('index sheet ->', join(sheetDir, 'sections.png'))
}
