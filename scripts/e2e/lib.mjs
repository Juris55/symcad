import { spawn, spawnSync, execFileSync } from 'node:child_process'
import { setTimeout as sleep } from 'node:timers/promises'
import { appendFileSync, mkdirSync, rmSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { connect } from './cdp.mjs'

const here = dirname(fileURLToPath(import.meta.url))
/** Project root, resolved from this file so the script runs from any cwd. */
export const root = join(here, '..', '..')
export const scriptDir = here
const exe = join(root, 'node_modules', 'electron', 'dist', 'electron.exe')
export const outDir = join(root, '.tmp', 'e2e')
mkdirSync(outDir, { recursive: true })
const logFile = join(outDir, 'run.log')

export function log(...parts) {
  const line = `${new Date().toISOString().slice(11, 19)} ${parts.join(' ')}`
  console.log(line)
  try { appendFileSync(logFile, line + '\n') } catch { /* ignore */ }
}

export function ps(args) {
  return execFileSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', join(here, 'windows.ps1'), ...args], { encoding: 'utf8', windowsHide: true })
}

/** Native dialog titles are localized, while test callers use the English key. */
const DIALOG_TITLE_ALIASES = {
  'Save SymCad document': ['Save SymCad document', 'Saglabāt SymCad dokumentu', 'Сохранить документ SymCad', 'SymCad-Dokument speichern', 'Зберегти документ SymCad', 'Išsaugoti „SymCad“ dokumentą', 'Salvesta SymCad dokument', 'SymCad құжатын сақтау'],
  'Open SymCad document': ['Open SymCad document', 'Atvērt SymCad dokumentu', 'Открыть документ SymCad', 'SymCad-Dokument öffnen', 'Відкрити документ SymCad', 'Atidaryti „SymCad“ dokumentą', 'Ava SymCad dokument', 'SymCad құжатын ашу'],
  'Import mesh': ['Import mesh', 'Importēt tīklu', 'Импорт сетки', 'Netz importieren', 'Імпорт сітки', 'Importuoti tinklelį', 'Impordi võrk', 'Торды импорттау'],
  'Reference drawing': ['Reference drawing', 'Uzziņas rasējums', 'Справочный чертёж', 'Referenzzeichnung', 'Довідкове креслення', 'Etaloninis brėžinys', 'Etalonjoonis', 'Анықтамалық сызба'],
  'Export STL': ['Export STL', 'Eksportēt STL', 'Экспорт STL', 'STL exportieren', 'Експорт STL', 'Eksportuoti STL', 'Ekspordi STL', 'STL экспорттау'],
}

function dialogTitlePattern(title) {
  return (DIALOG_TITLE_ALIASES[title] ?? [title]).join('|')
}

function dialogIsOpen(list, title) {
  const aliases = DIALOG_TITLE_ALIASES[title] ?? [title]
  return String(list).split(/\r?\n/).some((line) => line.includes('|#32770|') && aliases.some((alias) => line.includes(alias)))
}

/** True when a native #32770 dialog with one of the localized titles is open. */
export function hasDialog(title) {
  try {
    return dialogIsOpen(ps(['-List']), title)
  } catch {
    return false
  }
}

/** Close a native dialog by its English key, whichever interface language is active. */
export function cancelDialog(title) {
  return ps(['-Title', dialogTitlePattern(title), '-Cancel'])
}

export function fillDialog(title, path, extra = []) {
  const isFolder = Boolean(path) && (() => { try { return statSync(path).isDirectory() } catch { return false } })()
  const save = title === 'Save SymCad document' || isFolder ? ['-Save'] : []
  const saveExtension = title === 'Export STL' ? '.stl' : title === 'G-kods' ? '.nc' : '.symcad'
  // Windows dialog fields need one backslash per separator.
  const dialogPath = path ? path.replace(/[\\/]+/g, '\\') : path
  const result = spawnSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', join(here, 'filedialog.ps1'), '-Title', dialogTitlePattern(title), ...save, ...(save.length && isFolder ? ['-Extension', saveExtension] : []), ...(dialogPath ? ['-Path', dialogPath] : []), ...extra], { encoding: 'utf8', windowsHide: true })
  const out = `${result.stdout ?? ''}${result.stderr ?? ''}`.trim()
  log('dialog>', `status=${result.status}`, out.replace(/\s+/g, ' ').slice(0, 700))
  try { appendFileSync(join(outDir, 'dialogs.log'), `=== ${title} ${path} (status=${result.status})\n${out}\n`) } catch { /* ignore */ }
  return { status: result.status, out }
}

export async function launch(port, tag) {
  // A previous run can still hold the debugging port; attaching would then
  // drive the old renderer (and its old build) instead of this launch.
  killApp(port)
  await sleep(400)
  // A harness that itself runs under Electron-as-Node exports
  // ELECTRON_RUN_AS_NODE; the app binary would then run as Node and die on
  // `electron.app`. Strip it (and the harness marker) for the app process.
  const appEnv = { ...process.env }
  delete appEnv.ELECTRON_RUN_AS_NODE
  delete appEnv.DSH_SHELL
  // Never share the single-instance lock with a copy the user has open: a
  // second launch would only focus that window and no CDP target would appear.
  const profile = join(outDir, `profile-${tag}`)
  mkdirSync(profile, { recursive: true })
  // A profile reused by an earlier run can keep an `instance.pid` whose number
  // has since been reused by another process. The app then believes a copy is
  // already running and focuses it instead of opening a window, so no CDP
  // target appears. The lock is per profile, not per process.
  try { rmSync(join(profile, 'instance.pid'), { force: true }) } catch { /* ignore */ }
  // A previous failed start leaves `single` in gpu-mode.txt. On the next run
  // the app disables the GPU before it has a window and exits (0x80000003), so
  // every reused test profile would fail forever. Start each test from the
  // normal mode and let the app fall back on its own if the GPU is unavailable.
  for (const name of ['gpu-mode.txt', 'safe-mode.flag']) {
    try { rmSync(join(profile, name), { force: true }) } catch { /* ignore */ }
  }
  appEnv.SYMCAD_PROFILE_DIR = profile
  // Never let the "new build available" modal interrupt an automated run.
  appEnv.SYMCAD_NO_RESTART_PROMPT = '1'
  // Autosave/library/screenshots are project data, not profile data; give each
  // test its own folder so a previous run cannot add a second box to the scene.
  const data = join(outDir, `data-${tag}`)
  mkdirSync(data, { recursive: true })
  appEnv.SYMCAD_DATA_DIR = data
  const child = spawn(exe, ['.', '--no-sandbox', `--remote-debugging-port=${port}`], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'], env: appEnv })
  child.stdout.on('data', (chunk) => log(`[${tag}]`, String(chunk).trim().slice(0, 180)))
  child.stderr.on('data', (chunk) => {
    const text = String(chunk).trim()
    if (text) log(`[${tag}!]`, text.slice(0, 220))
  })
  child.on('exit', (code) => log(`[${tag}] process exit`, code))
  const client = await connect(port)
  log(`[${tag}] attached`, client.url)
  return { child, client }
}

export async function waitFor(check, label, timeoutMs = 25000) {
  const deadline = Date.now() + timeoutMs
  let last
  while (Date.now() < deadline) {
    try {
      last = await check()
      if (last) return last
    } catch (error) { last = String(error?.message ?? error) }
    await sleep(250)
  }
  throw new Error(`timeout: ${label} (last=${JSON.stringify(last)})`)
}

export async function waitDialog(titlePart, timeoutMs = 20000) {
  const deadline = Date.now() + timeoutMs
  let last = ''
  while (Date.now() < deadline) {
    try {
      last = ps(['-List'])
      if (dialogIsOpen(last, titlePart)) return true
    } catch (error) { last = String(error?.message ?? error) }
    await sleep(300)
  }
  throw new Error(`dialog "${titlePart}" not found. Windows:\n${last}`)
}

/** Kill only the app instances this test launched (matched by their debug port). */
export function killApp(port) {
  const filter = `Name='electron.exe'`
  const script = `Get-CimInstance Win32_Process -Filter "${filter}" | Where-Object { $_.CommandLine -like '*--remote-debugging-port=${port}*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue; $_.ProcessId }`
  try {
    const killed = execFileSync('powershell', ['-NoProfile', '-Command', script], { encoding: 'utf8', windowsHide: true })
    if (killed.trim()) log(`killed port ${port}:`, killed.trim().replace(/\s+/g, ' '))
  } catch (error) { log('kill failed', String(error?.message ?? error)) }
}

export async function exitChild(child, timeoutMs = 15000) {
  if (child.exitCode !== null) return child.exitCode
  return await Promise.race([
    new Promise((resolve) => child.on('exit', (code) => resolve(code))),
    sleep(timeoutMs).then(() => 'timeout'),
  ])
}
