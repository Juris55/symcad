import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { FURNITURE_CATALOG, CATALOG_SECTIONS, catalogProject } from '../../src/renderer/features/manufacturing/furnitureCatalog'
import { localizeCatalogName } from '../../src/renderer/features/manufacturing/catalogNames'
import { furnitureIsoSvg } from '../../src/renderer/features/manufacturing/furniturePreview'

/**
 * One contact sheet of the whole catalogue: every one of the 202 models drawn
 * from its own part boxes, so a missing or misplaced pull and a rail that
 * should be milled into a panel are visible at a glance. The file is written
 * for the browser E2E, which screenshots it in slices.
 */
const dir = join(process.cwd(), '.tmp', 'e2e', 'catalog-sheet')
mkdirSync(dir, { recursive: true })

const only = process.env.SYMCAD_MODEL
const cards: string[] = []
if (only) {
  const entry = FURNITURE_CATALOG.find((item) => item.id === only)
  if (!entry) throw new Error(`unknown model ${only}`)
  const project = catalogProject(entry)
  cards.push(`<h2>${entry.id} · ${entry.name}</h2><div class="grid single">`
    + `<figure class="card" data-model="${entry.id}">${furnitureIsoSvg(project, { width: 860, height: 700 })}`
    + `<figcaption>${entry.id}<br>${localizeCatalogName(entry.name, 'lv')}</figcaption></figure></div>`)
}
for (const section of only ? [] : CATALOG_SECTIONS) {
  const entries = FURNITURE_CATALOG.filter((entry) => entry.section === section)
  if (!entries.length) continue
  cards.push(`<h2>${section} · ${entries.length}</h2><div class="grid">`)
  for (const entry of entries) {
    const project = catalogProject(entry)
    const svg = furnitureIsoSvg(project, { width: 260, height: 210 })
    const sliding = project.options.doorStyle === 'sliding' ? ' sliding' : ''
    cards.push(`<figure class="card${sliding}" data-model="${entry.id}">${svg}`
      + `<figcaption>${entry.id}<br>${localizeCatalogName(entry.name, 'lv')}</figcaption></figure>`)
  }
  cards.push('</div>')
}

const html = `<!doctype html><meta charset="utf-8"><title>SymCad catalogue 202</title>
<style>
  body { margin: 0; padding: 16px; background: #0f172a; color: #e2e8f0; font: 12px/1.35 system-ui, sans-serif; }
  h1 { font-size: 18px; margin: 0 0 10px; }
  h2 { font-size: 13px; margin: 18px 0 6px; color: #93c5fd; }
  .grid { display: grid; grid-template-columns: repeat(4, 260px); gap: 8px; }
  .card { margin: 0; background: #1a2536; border: 1px solid #2d3a4f; border-radius: 6px; padding: 4px; }
  .card.sliding { border-color: #f59e0b; }
  .card svg { display: block; width: 260px; height: 210px; background: #121a28; border-radius: 4px; }
  figcaption { font-size: 10.5px; color: #94a3b8; padding-top: 3px; }
  .card.sliding figcaption { color: #fbbf24; }
  .grid.single { grid-template-columns: 880px; }
  .grid.single svg { width: 860px; height: 700px; }
</style>
<h1>SymCad Furniture catalogue · ${FURNITURE_CATALOG.length} models</h1>
${cards.join('\n')}
`
const outName = process.env.SYMCAD_SHEET_OUT || 'index.html'
writeFileSync(join(dir, outName), html)
console.log(`sheet ${FURNITURE_CATALOG.length} models -> ${join(dir, outName)}`)
