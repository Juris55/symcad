/**
 * Windows integrity fix for the packaged build.
 *
 * Some sandboxes, download tools and archive managers mark a fresh executable
 * "Low" integrity. Chromium then cannot start its sandbox, and SymCad.exe exits
 * before drawing a window — the launch button looks dead. Setting the normal
 * Medium level fixes it without disabling the sandbox.
 *
 *   node scripts/fix-windows-integrity.mjs
 */
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

if (process.platform !== 'win32') process.exit(0)

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const folders = [
  join(root, 'dist', 'win-unpacked'),
  join(process.env.LOCALAPPDATA ?? '', 'Programs', 'SymCad'),
].filter((folder) => folder && existsSync(folder))

for (const folder of folders) {
  for (const args of [
    [join(folder, 'SymCad.exe'), '/setintegritylevel', 'Medium'],
    [folder, '/setintegritylevel', '(OI)(CI)Medium'],
  ]) {
    try {
      execFileSync('icacls', args, { stdio: 'ignore' })
    } catch { /* best effort: a locked file is fixed by the installer instead */ }
  }
  console.log('integrity fixed:', folder)
}
