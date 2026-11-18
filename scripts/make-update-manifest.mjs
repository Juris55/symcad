/**
 * Writes the update manifest the app reads under Settings → Updates.
 *
 *   node scripts/make-update-manifest.mjs \
 *     --url https://example.com/downloads/SymCad-0.14.0-setup-x64.exe \
 *     --notes "New hole tools, faster booleans" \
 *     [--version 0.14.0] [--out dist/latest.json]
 *
 * The version defaults to package.json. Upload the JSON next to the installers
 * (any static host) and paste its URL into Settings → Updates, or use a GitHub
 * release feed with `github:owner/repo` instead.
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const args = process.argv.slice(2)
const option = (name, fallback = '') => {
  const index = args.indexOf(`--${name}`)
  return index >= 0 && args[index + 1] ? args[index + 1] : fallback
}

const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
const version = (option('version', pkg.version) || '').replace(/^v/i, '')
const url = option('url', process.env.SYMCAD_UPDATE_URL ?? '')
let notes = option('notes', process.env.SYMCAD_UPDATE_NOTES ?? '')
const notesFile = option('notes-file', '')
if (!notes && notesFile) notes = readFileSync(resolve(notesFile), 'utf8').trim()
const out = resolve(option('out', join(root, 'dist', 'latest.json')))

if (!/^\d+\.\d+\.\d+/.test(version)) {
  console.error('Version must look like 0.14.0.')
  process.exit(1)
}
if (!/^https?:\/\//i.test(url)) {
  console.error('Pass --url https://… pointing at the installer/download page.')
  process.exit(1)
}

const manifest = { version, url, notes: notes.slice(0, 8000), publishedAt: new Date().toISOString() }
mkdirSync(dirname(out), { recursive: true })
writeFileSync(out, `${JSON.stringify(manifest, null, 2)}\n`)
console.log(`Update manifest for ${version} written to ${out}`)
console.log('Upload it and paste its URL into Settings → Updates (or use github:owner/repo).')
