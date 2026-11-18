/**
 * Installs the packaged Windows build for the current user.
 *
 * Copies `dist/win-unpacked` to %LOCALAPPDATA%\Programs\SymCad, fixes the file
 * integrity level (a low integrity label makes Chromium's sandbox fail, and the
 * window closes before anything is drawn), then writes Desktop and Start-menu
 * shortcuts that carry the SymCad logo.
 *
 *   npm run build:win
 *   npm run install:local
 */
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const source = join(root, 'dist', 'win-unpacked')
const exe = join(source, 'SymCad.exe')

if (process.platform !== 'win32') {
  console.error('This installer is for Windows. On Linux use the AppImage, on macOS the .dmg/.app.')
  process.exit(1)
}
if (!existsSync(exe)) {
  console.error('dist\\win-unpacked\\SymCad.exe is missing. Run "npm run build:win" first.')
  process.exit(1)
}

const localAppData = process.env.LOCALAPPDATA ?? join(homedir(), 'AppData', 'Local')
const target = join(localAppData, 'Programs', 'SymCad')
const targetExe = join(target, 'SymCad.exe')
mkdirSync(target, { recursive: true })

// Close a running copy so the files can be replaced.
try { execFileSync('taskkill', ['/F', '/IM', 'SymCad.exe'], { stdio: 'ignore' }) } catch { /* not running */ }

// robocopy mirrors the build (it also handles the long Electron file list).
try {
  execFileSync('robocopy', [source, target, '/MIR', '/NFL', '/NDL', '/NJH', '/NJS', '/NP'], { stdio: 'ignore' })
} catch (error) {
  // robocopy returns 1..7 for success codes; only >= 8 is a real failure.
  if (Number(error?.status ?? 0) >= 8) throw error
}

// Medium integrity is the normal level for a program the user starts. Without
// it the bundled Chromium sandbox cannot start and SymCad.exe exits at once.
for (const args of [
  [targetExe, '/setintegritylevel', 'Medium'],
  [target, '/setintegritylevel', '(OI)(CI)Medium'],
]) {
  try { execFileSync('icacls', args, { stdio: 'ignore' }) } catch { /* best effort */ }
}

const desktop = join(homedir(), 'Desktop')
const startMenu = join(process.env.APPDATA ?? join(homedir(), 'AppData', 'Roaming'), 'Microsoft', 'Windows', 'Start Menu', 'Programs')
const shortcuts = [
  [join(desktop, 'SymCad.lnk'), 'SymCad CAD workspace'],
  [join(startMenu, 'SymCad.lnk'), 'SymCad CAD workspace'],
  // The clearly named copy keeps working even if a development shortcut later
  // rewrites the plain "SymCad" entry to point at SymCad.bat.
  [join(desktop, 'SymCad (installed).lnk'), 'SymCad CAD workspace (installed build)'],
]
const script = shortcuts.map(([path, description]) => `
  $s = (New-Object -ComObject WScript.Shell).CreateShortcut(${JSON.stringify(path)});
  $s.TargetPath = ${JSON.stringify(targetExe)};
  $s.WorkingDirectory = ${JSON.stringify(target)};
  $s.IconLocation = ${JSON.stringify(`${targetExe},0`)};
  $s.Description = ${JSON.stringify(description)};
  $s.Save()
`).join('\n')
try {
  execFileSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', script], { stdio: 'ignore' })
} catch (error) {
  console.warn('Shortcuts could not be created:', String(error?.message ?? error))
}

// Remove the older shortcut that pointed into the build folder.
try { execFileSync('powershell', ['-NoProfile', '-Command', `Remove-Item -Force ${JSON.stringify(join(desktop, 'SymCad (iepakota).lnk'))} -ErrorAction SilentlyContinue`], { stdio: 'ignore' }) } catch { /* ignore */ }

console.log(`SymCad installed to: ${target}`)
console.log(`Launcher: ${targetExe}`)
console.log('Desktop and Start-menu shortcuts "SymCad" were created (with the logo).')
