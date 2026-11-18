#!/usr/bin/env node
/**
 * SymCad.bat calls this before starting the app.
 *
 * The launcher used to build only when `out/` was missing, so editing the
 * sources left the user clicking a stale build: new features "worked while the
 * agent was driving the dev build, but not when I started the program".
 * This compares the newest source timestamp against every build output and
 * rebuilds when something changed.
 */
import { existsSync, readdirSync, statSync } from 'node:fs'
import { join, dirname, resolve } from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { performance } from 'node:perf_hooks'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const outputs = ['out/renderer/index.html', 'out/main/index.js', 'out/preload/index.js']
const sources = ['src', 'index.html', 'electron.vite.config.ts', 'package.json']

const started = performance.now()
const label = (ms) => `${(ms / 1000).toFixed(1)}s`

// Some installers and sandboxes mark electron.exe "Low integrity". Windows then
// denies every write outside the app folder ("you need administrator rights")
// and can even block opening Downloads - with no antivirus involved. Medium is
// the normal level for a program the user starts, so reset it on every launch
// (idempotent and cheap).
try {
  const electronExe = join(root, 'node_modules', 'electron', 'dist', 'electron.exe')
  if (existsSync(electronExe)) {
    spawnSync('icacls.exe', [electronExe, '/setintegritylevel', 'Medium'], { stdio: 'ignore', windowsHide: true })
    spawnSync('icacls.exe', [join(root, 'node_modules', 'electron', 'dist'), '/setintegritylevel', '(OI)(CI)Medium'], { stdio: 'ignore', windowsHide: true })
  }
} catch {
  // A missing icacls or a locked file must not stop the build.
}

function newestMtime(path) {
  const stats = statSync(path)
  if (stats.isDirectory()) {
    let newest = 0
    for (const entry of readdirSync(path, { withFileTypes: true })) {
      newest = Math.max(newest, newestMtime(join(path, entry.name)))
    }
    return newest
  }
  return stats.mtimeMs
}

const missing = outputs.filter((file) => !existsSync(join(root, file)))
if (missing.length) {
  console.log(`SymCad: building (missing ${missing.join(', ')})`)
} else {
  let newestSource = 0
  for (const entry of sources) {
    const path = join(root, entry)
    if (existsSync(path)) newestSource = Math.max(newestSource, newestMtime(path))
  }
  const oldestOutput = Math.min(...outputs.map((file) => statSync(join(root, file)).mtimeMs))
  if (newestSource <= oldestOutput) {
    console.log(`SymCad: build is up to date (checked in ${label(performance.now() - started)})`)
    process.exit(0)
  }
  console.log('SymCad: sources changed since the last build, rebuilding...')
}

// Run electron-vite directly through Node. The old launcher used `npm run
// build`, which spawns a cmd.exe shell on Windows; antivirus products often
// inspect or block that shell. Node + the local script needs no PowerShell and
// no shell, so the build stays out of the script-host path.
const viteBin = join(root, 'node_modules', 'electron-vite', 'bin', 'electron-vite.js')
const build = spawnSync(process.execPath, [viteBin, 'build'], { cwd: root, stdio: 'inherit' })
if (build.error) {
  console.error(`SymCad: could not run electron-vite (${build.error.message})`)
  process.exit(1)
}
if (build.status !== 0) {
  console.error('SymCad: build failed, the previous build (if any) is still in out/.')
  process.exit(build.status ?? 1)
}
console.log(`SymCad: build finished in ${label(performance.now() - started)}`)
