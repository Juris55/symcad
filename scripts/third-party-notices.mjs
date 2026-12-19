/**
 * Builds THIRD_PARTY_NOTICES.txt from the runtime dependency tree.
 *
 * Distributing SymCad requires keeping the copyright/licence notices of every
 * bundled package (all are MIT/ISC/Apache-2.0/BSD). Electron and Chromium ship
 * their own licence files with the runtime; this file covers npm packages.
 *
 *   node scripts/third-party-notices.mjs
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const root = process.cwd()
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
const seen = new Map()

const licenseText = (dir) => {
  if (!existsSync(dir)) return ''
  const file = readdirSync(dir).find((name) => /^(licen[cs]e|copying|copyright)(\.|$)/i.test(name))
  return file ? readFileSync(join(dir, file), 'utf8').trim().slice(0, 12000) : ''
}

const walk = (name) => {
  if (!name || seen.has(name)) return
  const dir = join(root, 'node_modules', name)
  const file = join(dir, 'package.json')
  if (!existsSync(file)) return
  const mod = JSON.parse(readFileSync(file, 'utf8'))
  const license = typeof mod.license === 'string' ? mod.license : (mod.license?.type ?? 'see package')
  seen.set(name, {
    name,
    version: mod.version,
    license,
    author: typeof mod.author === 'string' ? mod.author : mod.author?.name ?? '',
    text: licenseText(dir),
  })
  for (const dep of Object.keys(mod.dependencies ?? {})) walk(dep)
}
for (const name of Object.keys(pkg.dependencies ?? {})) walk(name)

const entries = [...seen.values()].sort((a, b) => a.name.localeCompare(b.name))
const lines = [
  'SymCad - third-party notices',
  '',
  `Generated from package.json on ${new Date().toISOString().slice(0, 10)}.`,
  'SymCad is licensed under the GNU General Public License v3.0. See the LICENSE file.',
  'The packages below are bundled inside the application and remain under their own licences.',
  '',
]
for (const entry of entries) {
  lines.push(`${entry.name}@${entry.version} — ${entry.license}${entry.author ? ` — ${entry.author}` : ''}`)
  if (entry.text) lines.push('', entry.text, '')
  lines.push('')
}
lines.push(
  'Electron, Chromium and their helper libraries are distributed with their own',
  'LICENSE and LICENSES.chromium.html files in the application folder.',
  ''
)
writeFileSync(join(root, 'THIRD_PARTY_NOTICES.txt'), lines.join('\n'))
console.log(`THIRD_PARTY_NOTICES.txt: ${entries.length} packages, ${(Buffer.byteLength(lines.join('\n')) / 1024).toFixed(0)} KB`)
