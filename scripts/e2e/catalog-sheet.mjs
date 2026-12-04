import { build } from 'esbuild'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

/**
 * Bundles the catalogue contact-sheet generator with the renderer's own drawing
 * code, then runs it. The sheet is a single HTML page of all 202 models.
 */
const out = join(process.cwd(), '.tmp', 'e2e')
mkdirSync(out, { recursive: true })
await build({
  entryPoints: ['scripts/e2e/catalog-sheet-entry.ts'],
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node20',
  outfile: join(out, 'catalog-sheet-entry.mjs'),
  logLevel: 'error',
})
await import(`file:///${join(out, 'catalog-sheet-entry.mjs').replace(/\\/g, '/')}`)
