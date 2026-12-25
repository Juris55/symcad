import { app, BrowserWindow, clipboard, dialog, ipcMain, Menu, nativeImage, net, screen, shell } from 'electron'
import { join, dirname, isAbsolute, relative } from 'node:path'
import * as os from 'node:os'
import { spawn } from 'node:child_process'
import { createWriteStream, existsSync, mkdirSync, readFileSync, statSync, unlinkSync, writeFileSync } from 'node:fs'
import { chmod, copyFile, mkdir, readdir, readFile, rename, rm, stat, unlink, writeFile } from 'node:fs/promises'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { logger, setLogLevel } from './utils/logger'
import { getTelemetryEnabled, setTelemetryEnabled, startTelemetry, stopTelemetry, trackTelemetryFeature } from './telemetry'
import { importIconThemePack, scanIconThemes } from './iconThemes'
import { DEFAULT_UPDATE_FEED, type AppFolder, type AutosaveEntry, type LibraryData, type LogLevelName, type SaveAutosaveRequest, type SaveFileRequest, type UpdateCheckResult } from '../shared/ipc'
import { asUpdateChannel, pickUpdateAsset, updateFileName, versionNewer, type UpdateChannel, type UpdateEvent } from '../shared/update'
import { readUpdateFeed } from './updateFeed'
import { loadTutorialModel } from './tutorialModels'
import { detectMainLanguage, isMainLanguage, mainExportFilterName, mainText as mt, type MainLanguage } from './i18n'
import { buildMachineInfo, buildReportText, classifyDeliveryError, classifyDeliveryResponse, reportGroupUrl, reportStamp, safeReportFileName, SUPPORT_WHATSAPP_URL, type MachineInfoInput, type ProblemReportDelivery, type ProblemReportRequest, type ProblemReportResult } from '../shared/problemReport'

let mainWindow: BrowserWindow | null = null
let quitForExistingInstance = false

/**
 * Launch timing, so a slow start on a user's machine can be read from the log
 * instead of guessed at: every step records how many milliseconds have passed
 * since the main process began.
 */
const startupStartedAt = Date.now()
const startupSteps: Array<{ step: string; ms: number }> = []
function startupTrace(step: string): void {
  const ms = Date.now() - startupStartedAt
  startupSteps.push({ step, ms })
  if (step === 'renderer loaded' || step === 'window created') {
    logger.info('Startup timing', { step, ms, steps: startupSteps.map((entry) => `${entry.step}=${entry.ms}ms`).join(' ') })
  }
}
let devToolsEnabled = false
let pendingDocumentPath: string | null = null

app.setAppUserModelId('com.symcad.desktop')

// Tests and portable launches can keep their Chromium profile (settings,
// localStorage and the single-instance lock) away from the installed copy.
if (process.env.SYMCAD_PROFILE_DIR) {
  app.setPath('userData', process.env.SYMCAD_PROFILE_DIR)
}

/**
 * Some Windows profiles deny writes inside %APPDATA%\symcad (EPERM), which used
 * to kill logging, the remembered graphics mode and Chromium's cache. Probe the
 * default folder once and move the profile somewhere writable when it fails.
 */
function ensureWritableUserData(): boolean {
  const probe = (directory: string): boolean => {
    try {
      mkdirSync(directory, { recursive: true })
      const file = join(directory, '.write-probe')
      writeFileSync(file, 'ok', 'utf8')
      unlinkSync(file)
      return true
    } catch {
      return false
    }
  }
  const current = app.getPath('userData')
  if (probe(current)) return true
  // On some Windows setups every profile folder outside the installation is
  // blocked for electron.exe, but the project folder itself is writable, so it
  // is the last resort that keeps settings alive there too.
  const fallbacks = [
    join(app.getPath('appData'), 'SymCad', 'profile'),
    join(app.getPath('temp'), 'SymCad-profile'),
    join(app.getAppPath(), 'data', 'profile'),
    join(process.cwd(), 'data', 'profile'),
  ]
  for (const candidate of fallbacks) {
    if (!probe(candidate)) continue
    app.setPath('userData', candidate)
    console.warn(`SymCad profile moved to ${candidate}: ${current} is not writable`)
    return true
  }
  console.warn('SymCad cannot write settings anywhere; running without persistence')
  return false
}

// Must run before the app is ready, so Chromium picks up the new profile path.
ensureWritableUserData()

// ---------------------------------------------------------------------------
// In-place update helper
//
// Windows cannot replace a running EXE. The updater starts the freshly
// unpacked copy with `--symcad-apply-update`; that copy waits for this process
// to exit, copies itself over the installation folder and (optionally) starts
// the new version. `app.relaunch({ execPath: portableExe })` only ran a
// temporary extraction, which is why the new version disappeared again after
// the next normal start.
// ---------------------------------------------------------------------------
const APPLY_UPDATE_FLAG = '--symcad-apply-update'

interface ApplyUpdateRequest {
  source: string
  target: string
  pid: number
  mode: 'tree' | 'file'
  relaunch: boolean
}

function parseApplyUpdateRequest(argv: string[]): ApplyUpdateRequest | null {
  const at = argv.indexOf(APPLY_UPDATE_FLAG)
  if (at < 0) return null
  const value = (flag: string): string | undefined => {
    const index = argv.indexOf(flag, at)
    return index >= 0 ? argv[index + 1] : undefined
  }
  const source = value('--apply-source')
  const target = value('--apply-target')
  const pid = Number(value('--apply-pid'))
  if (!source || !target || !Number.isFinite(pid) || pid <= 0) return null
  return {
    source,
    target,
    pid,
    mode: value('--apply-mode') === 'file' ? 'file' : 'tree',
    relaunch: value('--apply-relaunch') === '1',
  }
}

const applyUpdateRequest = parseApplyUpdateRequest(process.argv)
const applyUpdateMode = Boolean(applyUpdateRequest)

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

function processAlive(pid: number): boolean {
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    // EPERM still means the process exists (another user owns it).
    return (error as NodeJS.ErrnoException)?.code === 'EPERM'
  }
}

async function copyFileSettled(from: string, to: string): Promise<void> {
  // Electron patches fs so a path that contains `.asar` is treated as an
  // archive. Copying the archive file itself then fails with
  // "not found in .../app.asar"; disabling that layer for the copy makes it a
  // normal file again. Restored immediately afterwards.
  const patched = process as unknown as { noAsar?: boolean }
  const previous = patched.noAsar
  patched.noAsar = true
  try {
    // Windows keeps a handle on the old EXE/asar for a moment after the process
    // exits; retry instead of failing the whole update on one EBUSY.
    let lastError: unknown
    for (let attempt = 0; attempt < 80; attempt += 1) {
      try {
        await copyFile(from, to)
        return
      } catch (error) {
        lastError = error
        const code = (error as NodeJS.ErrnoException)?.code
        if (code !== 'EBUSY' && code !== 'EPERM' && code !== 'EACCES' && code !== 'ENOENT') throw error
        await wait(250)
      }
    }
    throw lastError
  } finally {
    patched.noAsar = previous
  }
}

async function copyTreeSettled(from: string, to: string): Promise<void> {
  await mkdir(to, { recursive: true })
  const entries = await readdir(from, { withFileTypes: true })
  for (const entry of entries) {
    const source = join(from, entry.name)
    const target = join(to, entry.name)
    if (entry.isDirectory()) await copyTreeSettled(source, target)
    else if (entry.isFile()) await copyFileSettled(source, target)
  }
}

async function runApplyUpdate(request: ApplyUpdateRequest): Promise<void> {
  try {
    const deadline = Date.now() + 4 * 60 * 1000
    while (processAlive(request.pid) && Date.now() < deadline) await wait(200)
    if (request.mode === 'file') await copyFileSettled(request.source, request.target)
    else await copyTreeSettled(request.source, request.target)
    logger.info('Update copied in place', { mode: request.mode, target: request.target, relaunch: request.relaunch })
    if (request.relaunch) {
      const exe = request.mode === 'file' ? request.target : join(request.target, 'SymCad.exe')
      const cwd = request.mode === 'file' ? dirname(request.target) : request.target
      if (existsSync(exe)) spawn(exe, [], { detached: true, stdio: 'ignore', cwd }).unref()
    }
  } catch (error) {
    logger.error('Could not apply the downloaded update', error)
  } finally {
    app.exit(0)
  }
}

if (applyUpdateRequest) {
  app.disableHardwareAcceleration()
  // The old copy still holds the normal profile. A separate userData folder
  // keeps Chromium from treating the helper as a second instance of a locked
  // profile and closing it before the files are copied.
  try { app.setPath('userData', join(os.tmpdir(), `symcad-apply-${process.pid}`)) } catch { /* keep the default */ }
  void app.whenReady().then(() => runApplyUpdate(applyUpdateRequest))
}

// One window per profile: a second launch focuses the running copy instead of
// opening another one. When the profile is not writable the lock file cannot be
// created reliably, so there the app always starts (a stale lock used to make it
// quit silently straight after launch).
/** PID of the copy that is really running, or null. */
function liveInstancePid(): number | null {
  try {
    const pid = Number(readFileSync(join(app.getPath('userData'), 'instance.pid'), 'utf8').trim())
    if (!Number.isFinite(pid) || pid <= 0 || pid === process.pid) return null
    process.kill(pid, 0)
    return pid
  } catch {
    return null
  }
}

function rememberInstancePid() {
  try {
    writeFileSync(join(app.getPath('userData'), 'instance.pid'), String(process.pid), 'utf8')
  } catch {
    // Settings may be unreadable here; the app still works for this session.
  }
}

const haveLock = applyUpdateMode ? true : app.requestSingleInstanceLock()
const otherInstance = applyUpdateMode ? null : liveInstancePid()
if (!haveLock) console.warn(`SymCad instance lock not granted (another copy pid: ${otherInstance ?? 'none'})`)

/**
 * SymCad.bat rebuilds out\ whenever the sources changed, but a copy that is
 * already open still runs the bundle it started with. Launching the launcher
 * again then silently focused that old copy, which is why "restart and nothing
 * is new" happened. Compare the bundle timestamp with this run and offer a
 * reload instead of leaving the stale window in front.
 */
const rendererBundle = join(__dirname, '../renderer/index.js')
const startedAt = Date.now()
let updateNoticeShown = false

/**
 * The renderer tells the main process which of the eight interface languages
 * is active, so native dialogs, menu labels and recovery prompts match it.
 * The choice is remembered in the profile for prompts that can appear before
 * the renderer has loaded (splash, freeze, stale-build restart).
 */
let uiLanguage: MainLanguage = 'en'
function languageFile(): string {
  return join(dataFolder(), 'ui-language.json')
}
function loadUiLanguage(): void {
  try {
    const parsed = JSON.parse(readFileSync(languageFile(), 'utf8')) as { language?: unknown }
    if (isMainLanguage(parsed.language)) {
      uiLanguage = parsed.language
      return
    }
  } catch { /* first run or unreadable file */ }
  // Before the renderer has picked a language, follow the OS locale.
  uiLanguage = detectMainLanguage(app.getLocale())
}
function setUiLanguage(language: unknown): void {
  if (!isMainLanguage(language)) return
  const changed = uiLanguage !== language
  uiLanguage = language
  try {
    mkdirSync(dataFolder(), { recursive: true })
    writeFileSync(languageFile(), JSON.stringify({ language }), 'utf8')
  } catch (error) {
    logger.warn('Could not persist the main process interface language', error)
  }
  if (changed) applyApplicationMenu()
}

/** Application menu labels follow the active interface language. */
function applyApplicationMenu(): void {
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: mt(uiLanguage, 'menu.file'), submenu: [
      { role: 'reload', label: mt(uiLanguage, 'menu.reload') },
      { role: 'toggleDevTools', label: mt(uiLanguage, 'menu.toggleDevTools') },
      { type: 'separator' },
      { role: 'quit', label: mt(uiLanguage, 'menu.quit') },
    ] },
    { label: mt(uiLanguage, 'menu.view'), submenu: [
      { role: 'resetZoom', label: mt(uiLanguage, 'menu.resetZoom') },
      { role: 'zoomIn', label: mt(uiLanguage, 'menu.zoomIn') },
      { role: 'zoomOut', label: mt(uiLanguage, 'menu.zoomOut') },
      { type: 'separator' },
      { role: 'togglefullscreen', label: mt(uiLanguage, 'menu.toggleFullscreen') },
    ] },
    { label: mt(uiLanguage, 'menu.help'), submenu: [{
      label: mt(uiLanguage, 'menu.about'),
      click: () => {
        const window = BrowserWindow.getFocusedWindow() ?? mainWindow
        const options = {
          type: 'info' as const,
          title: 'SymCad',
          message: `SymCad ${app.getVersion()}`,
          detail: mt(uiLanguage, 'about.detail'),
        }
        if (window) void dialog.showMessageBox(window, options)
        else void dialog.showMessageBox(options)
      },
    }] },
  ]))
}

function offerRestartForNewBuild(): void {
  // E2E runs rebuild the bundle while the harness keeps the window open; a
  // modal prompt there would block the automation.
  if (process.env.SYMCAD_NO_RESTART_PROMPT === '1') return
  if (updateNoticeShown || !mainWindow) return
  let rebuiltAt = 0
  try { rebuiltAt = statSync(rendererBundle).mtimeMs } catch { return }
  if (rebuiltAt <= startedAt) return
  updateNoticeShown = true
  logger.info('Renderer bundle is newer than this run; offering a restart', { rebuiltAt, startedAt })
  const options = {
    type: 'info' as const,
    title: 'SymCad',
    message: mt(uiLanguage, 'updated.message'),
    detail: mt(uiLanguage, 'updated.detail'),
    buttons: [mt(uiLanguage, 'updated.restart'), mt(uiLanguage, 'updated.later')],
    defaultId: 0,
    cancelId: 1,
  }
  void dialog.showMessageBox(mainWindow, options).then((result) => {
    if (result.response !== 0) return
    app.relaunch()
    app.exit(0)
  }).catch(() => { /* the prompt is optional */ })
}

if (applyUpdateMode) {
  // The helper must not take the single-instance lock or write the PID file:
  // the copy it replaces is still running until the copy loop starts.
} else if (haveLock) {
  app.on('second-instance', () => {
    const window = currentWindow()
    if (window) {
      if (window.isMinimized()) window.restore()
      window.focus()
    }
    offerRestartForNewBuild()
  })
  rememberInstancePid()
} else if (otherInstance) {
  // A real copy is running and has just been focused: stay silent instead of
  // opening a duplicate window.
  quitForExistingInstance = true
  app.quit()
} else {
  // The lock was refused but nothing is running (a stale lock after a crashed
  // or force-closed copy). Starting anyway is what keeps the launcher alive; a
  // refused-but-empty lock used to close the app silently right after launch.
  rememberInstancePid()
}

// ---------------------------------------------------------------------------
// Graphics fallback ladder for Windows machines that cannot spawn Chromium's
// GPU (and sometimes renderer) child processes:
//   hardware — normal GPU rendering
//   software — GPU work disabled, SwiftShader for WebGL
//   single   — one process, no GPU, UI without the 3D canvas
// The working mode is remembered in <userData>/gpu-mode.txt.
// ---------------------------------------------------------------------------
type GpuMode = 'hardware' | 'software' | 'single'

function gpuModeFilePath(): string {
  return join(app.getPath('userData'), 'gpu-mode.txt')
}

function legacySafeModeFlagPath(): string {
  return join(app.getPath('userData'), 'safe-mode.flag')
}

function readStoredGpuMode(): GpuMode | undefined {
  try {
    const stored = readFileSync(gpuModeFilePath(), 'utf8').trim()
    if (stored === 'hardware' || stored === 'software' || stored === 'single') return stored
  } catch {
    // No stored mode yet.
  }
  try {
    if (existsSync(legacySafeModeFlagPath())) return 'software'
  } catch {
    // Ignore unreadable user data.
  }
  return undefined
}

function requestedGpuMode(): GpuMode {
  if (process.argv.includes('--hardware')) return 'hardware'
  if (process.argv.includes('--single-process-ui')) return 'single'
  if (process.argv.includes('--safe-mode')) return 'software'
  return readStoredGpuMode() ?? 'hardware'
}

const gpuMode = requestedGpuMode()
const explicitGpuMode = process.argv.some((argument) =>
  argument === '--hardware' || argument === '--safe-mode' || argument === '--single-process-ui')

function persistGpuMode(mode: GpuMode) {
  try {
    mkdirSync(app.getPath('userData'), { recursive: true })
    // Retry: Windows briefly returns EPERM while a previous handle closes.
    for (let attempt = 0; ; attempt += 1) {
      try {
        writeFileSync(gpuModeFilePath(), `${mode}\n`, 'utf8')
        break
      } catch (error) {
        if (attempt >= 4) throw error
        const until = Date.now() + 30 * (attempt + 1)
        while (Date.now() < until) { /* wait for the lock to clear */ }
      }
    }
    if (mode !== 'software') {
      try { unlinkSync(legacySafeModeFlagPath()) } catch { /* nothing to remove */ }
    }
    logger.info('Stored the working graphics mode', { mode })
  } catch (error) {
    logger.warn('Could not store the graphics mode', error)
  }
}

// This app loads only local content. Chromium's sandbox is off because the
// affected machines cannot create sandboxed child processes at all; context
// isolation stays on and the page never gets Node access.
app.commandLine.appendSwitch('no-sandbox')
app.commandLine.appendSwitch('disable-gpu-sandbox')

if (gpuMode === 'software') {
  app.disableHardwareAcceleration()
  app.commandLine.appendSwitch('disable-gpu-compositing')
  app.commandLine.appendSwitch('enable-unsafe-swiftshader')
  app.commandLine.appendSwitch('use-angle', 'swiftshader')
}

if (gpuMode === 'single') {
  // Last resort for machines that cannot create child processes at all.
  app.disableHardwareAcceleration()
  app.commandLine.appendSwitch('no-sandbox')
  app.commandLine.appendSwitch('single-process')
  app.commandLine.appendSwitch('disable-gpu')
  app.commandLine.appendSwitch('disable-gpu-compositing')
}

process.on('uncaughtException', (error) => {
  try { logger.error('Uncaught exception', error) } catch { /* logging is best effort */ }
})
process.on('unhandledRejection', (reason) => {
  try { logger.error('Unhandled rejection', reason) } catch { /* logging is best effort */ }
})
try {
  logger.info('SymCad main process starting', {
    argv: process.argv.slice(1),
    electron: process.versions.electron,
    chrome: process.versions.chrome,
    gpuMode,
  })
} catch {
  // The user data folder may not exist yet on a very first run.
}

/** The generated app icon during development; packaged builds use the exe icon. */
function windowIcon(): string | undefined {
  if (app.isPackaged) return undefined
  const candidate = join(app.getAppPath(), 'build', 'icon.ico')
  return existsSync(candidate) ? candidate : undefined
}

function splashHtml(): string {
  let logo = ''
  try {
    logo = readFileSync(join(app.getAppPath(), 'assets', 'icons', 'symcad.svg'), 'utf8')
  } catch {
    logo = ''
  }
  const mark = logo.includes('<svg') ? logo : '<div class="wordmark">S</div>'
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    html,body{margin:0;height:100%;background:#0b1117;overflow:hidden;font-family:'Segoe UI',system-ui,sans-serif}
    .card{height:100%;box-sizing:border-box;background:linear-gradient(160deg,#16222b,#0a1117 72%);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:9px;color:#e8eaf0}
    svg{width:104px;height:104px}
    .wordmark{width:104px;height:104px;border-radius:26px;background:#171b21;color:#8de8d1;font-size:52px;display:flex;align-items:center;justify-content:center;font-weight:600}
    .name{font-size:22px;letter-spacing:.04em;font-weight:600;margin-top:4px}
    .tag{font-size:10.5px;color:#8593a1;letter-spacing:.14em;text-transform:uppercase}
    .bar{width:148px;height:3px;border-radius:99px;background:#1d2932;overflow:hidden;margin-top:8px}
    .bar i{display:block;width:42%;height:100%;border-radius:99px;background:linear-gradient(90deg,#8de8d1,#36a98f);animation:slide 1.15s ease-in-out infinite}
    @keyframes slide{0%{transform:translateX(-110%)}100%{transform:translateX(360%)}}
  </style></head><body><div class="card">${mark}<div class="name">SymCad</div><div class="tag">${mt(uiLanguage, 'splash.tag')}</div><div class="bar"><i></i></div></div></body></html>`
}

/**
 * A small branded window shown while the workspace loads. Only used with the
 * hardware path: transparent/always-on-top windows are a known source of
 * Chromium CHECK crashes when GPU compositing is disabled.
 */
function showSplash(): BrowserWindow | null {
  if (gpuMode !== 'hardware') return null
  try {
    const splash = new BrowserWindow({
      width: 420,
      height: 300,
      frame: false,
      resizable: false,
      movable: true,
      skipTaskbar: true,
      alwaysOnTop: true,
      show: false,
      backgroundColor: '#0b1117',
      webPreferences: { sandbox: false },
    })
    void splash.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(splashHtml())}`)
    splash.once('ready-to-show', () => splash.show())
    return splash
  } catch (error) {
    logger.warn('Splash screen could not be shown', error)
    return null
  }
}

/**
 * A long geometry build can block the renderer: a 300-hole plate, a nest of CNC
 * parts or a whole furniture project. Chromium then reports the page as
 * "unresponsive" and Windows paints the window white, which is what "SymCad
 * hung" looks like. SymCad must never show a dead window, so a small panel says
 * that work is running, and if the window stays stuck the user can reload it
 * without losing the design (the autosave already holds it).
 */
const FREEZE_NOTICE_MS = 6000
const FREEZE_PROMPT_MS = 45000
let busyWindow: BrowserWindow | null = null
let frozenSince = 0
let freezePromptOpen = false

function busyHtml(): string {
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    html,body{margin:0;height:100%;background:#0b1117;font-family:'Segoe UI',system-ui,sans-serif;color:#e8eaf0}
    .card{height:100%;box-sizing:border-box;padding:18px;text-align:center;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;background:linear-gradient(160deg,#16222b,#0a1117 72%)}
    .name{font-size:15px;font-weight:600;letter-spacing:.03em}
    .text{font-size:12px;line-height:1.5;color:#9fb0bf;max-width:300px}
    .bar{width:120px;height:3px;border-radius:99px;background:#1d2932;overflow:hidden;margin-top:6px}
    .bar i{display:block;width:42%;height:100%;background:linear-gradient(90deg,#8de8d1,#36a98f);animation:slide 1.15s ease-in-out infinite}
    @keyframes slide{0%{transform:translateX(-110%)}100%{transform:translateX(360%)}}
  </style></head><body><div class="card"><div class="name">${mt(uiLanguage, 'busy.title')}</div><div class="text">${mt(uiLanguage, 'busy.text')}</div><div class="bar"><i></i></div></div></body></html>`
}

function showBusyWindow(): void {
  // Transparent/always-on-top windows are a known Chromium CHECK crash source
  // when GPU compositing is off, so the panel is used only in hardware mode.
  if (gpuMode !== 'hardware' || busyWindow) return
  if (!mainWindow || mainWindow.isDestroyed()) return
  try {
    const panel = new BrowserWindow({
      width: 360,
      height: 190,
      frame: false,
      resizable: false,
      movable: false,
      skipTaskbar: true,
      alwaysOnTop: true,
      show: false,
      parent: mainWindow,
      backgroundColor: '#0b1117',
      webPreferences: { sandbox: false },
    })
    busyWindow = panel
    void panel.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(busyHtml())}`)
    panel.once('ready-to-show', () => panel.show())
    panel.on('closed', () => { if (busyWindow === panel) busyWindow = null })
  } catch (error) {
    logger.warn('The busy panel could not be shown', error)
    busyWindow = null
  }
}

function closeBusyWindow(): void {
  const panel = busyWindow
  busyWindow = null
  if (!panel || panel.isDestroyed()) return
  try { panel.close() } catch { /* the panel is already gone */ }
}

/** After a long freeze, let the user reload the view instead of restarting. */
async function askAfterFreeze(window: BrowserWindow): Promise<void> {
  if (freezePromptOpen || window.isDestroyed()) return
  freezePromptOpen = true
  closeBusyWindow()
  try {
    const answer = await dialog.showMessageBox(window, {
      type: 'warning',
      title: mt(uiLanguage, 'freeze.title'),
      message: mt(uiLanguage, 'freeze.message'),
      detail: mt(uiLanguage, 'freeze.detail'),
      buttons: [mt(uiLanguage, 'freeze.wait'), mt(uiLanguage, 'freeze.reload')],
      defaultId: 0,
      cancelId: 0,
      noLink: true,
    })
    if (answer.response === 1) {
      logger.warn('Reloading the renderer because it stayed unresponsive', {
        frozenMs: frozenSince ? Date.now() - frozenSince : null,
      })
      window.webContents.reload()
    }
  } catch (error) {
    logger.warn('The freeze prompt could not be shown', error)
  } finally {
    freezePromptOpen = false
  }
}

/** Watch one window for a frozen renderer and recover from it. */
function guardAgainstFreezes(window: BrowserWindow): void {
  let noticeTimer: NodeJS.Timeout | null = null
  let promptTimer: NodeJS.Timeout | null = null
  const clearTimers = () => {
    if (noticeTimer) clearTimeout(noticeTimer)
    if (promptTimer) clearTimeout(promptTimer)
    noticeTimer = null
    promptTimer = null
  }
  window.webContents.on('unresponsive', () => {
    frozenSince = Date.now()
    logger.warn('Renderer stopped responding; a long geometry build may be running', {
      noticeAfterMs: FREEZE_NOTICE_MS,
      promptAfterMs: FREEZE_PROMPT_MS,
    })
    clearTimers()
    noticeTimer = setTimeout(showBusyWindow, FREEZE_NOTICE_MS)
    promptTimer = setTimeout(() => { void askAfterFreeze(window) }, FREEZE_PROMPT_MS)
  })
  window.webContents.on('responsive', () => {
    const frozenMs = frozenSince ? Date.now() - frozenSince : 0
    frozenSince = 0
    clearTimers()
    closeBusyWindow()
    logger.info('Renderer responds again', { frozenMs })
  })
  window.on('closed', () => { clearTimers(); closeBusyWindow() })
}

interface WindowState {
  width: number
  height: number
  x?: number
  y?: number
  maximized: boolean
}

function windowStatePath() {
  return join(app.getPath('userData'), 'window-state.json')
}

function loadWindowState(): WindowState {
  try {
    const parsed = JSON.parse(readFileSync(windowStatePath(), 'utf8')) as Partial<WindowState>
    return {
      width: typeof parsed.width === 'number' ? Math.max(1024, parsed.width) : 1480,
      height: typeof parsed.height === 'number' ? Math.max(680, parsed.height) : 920,
      x: typeof parsed.x === 'number' ? parsed.x : undefined,
      y: typeof parsed.y === 'number' ? parsed.y : undefined,
      maximized: Boolean(parsed.maximized),
    }
  } catch {
    return { width: 1480, height: 920, maximized: false }
  }
}

function saveWindowState(window: BrowserWindow) {
  try {
    const bounds = window.getNormalBounds()
    writeFileSync(windowStatePath(), JSON.stringify({
      width: bounds.width,
      height: bounds.height,
      x: bounds.x,
      y: bounds.y,
      maximized: window.isMaximized(),
    } satisfies WindowState), 'utf8')
  } catch (error) {
    logger.warn('Could not save the window state', error)
  }
}

/** Windows passes the associated file as a command-line argument. */
function captureDocumentArgument() {
  const candidate = process.argv.slice(1).find((argument) => argument.toLowerCase().endsWith('.symcad'))
  if (candidate) pendingDocumentPath = candidate
}

function createWindow() {
  logger.info('Creating SymCad window')
  const state = loadWindowState()
  mainWindow = new BrowserWindow({
    width: state.width,
    height: state.height,
    x: state.x,
    y: state.y,
    minWidth: 1024,
    minHeight: 680,
    title: 'SymCad',
    frame: false,
    icon: windowIcon(),
    backgroundColor: '#101216',
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      // A CAD session runs long CSG builds; Chromium otherwise freezes timers
      // and requestAnimationFrame when the window is covered or the desktop is
      // locked, which made a 10-minute hole apply look like a hang.
      backgroundThrottling: false,
    },
  })

  startupTrace('window created')

  if (state.maximized) mainWindow.maximize()

  if (process.env.ELECTRON_RENDERER_URL) {
    void mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL)
  } else {
    void mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
  const splash = showSplash()
  const splashShownAt = Date.now()
  const closeSplash = () => {
    if (!splash || splash.isDestroyed()) return
    // Keep it visible only long enough not to flash, then get out of the way.
    // It used to sit on top for a fixed 1.9 s, which made every cold start feel
    // far slower than the app actually is (the workspace is ready in ~0.8 s).
    const wait = Math.max(0, 260 - (Date.now() - splashShownAt))
    setTimeout(() => { if (!splash.isDestroyed()) splash.close() }, wait)
  }
  // Safety net in case the renderer never reports back.
  if (splash) setTimeout(() => { if (!splash.isDestroyed()) splash.close() }, 8000)
  mainWindow.webContents.once('did-finish-load', () => {
    // The window and renderer loaded: this graphics mode works, remember it.
    closeSplash()
    startupTrace('renderer loaded')
    logger.info('Renderer finished loading', { gpuMode })
    if (explicitGpuMode || readStoredGpuMode() !== gpuMode) persistGpuMode(gpuMode)
  })
  guardAgainstFreezes(mainWindow)
  mainWindow.webContents.on('before-input-event', (_event, input) => {
    if (input.type !== 'keyDown' || !devToolsEnabled) return
    if (input.key === 'F12' || (input.control && input.shift && input.key.toLowerCase() === 'i')) {
      mainWindow?.webContents.toggleDevTools()
    }
  })
  mainWindow.on('close', () => { if (mainWindow) saveWindowState(mainWindow) })
  mainWindow.on('closed', () => { mainWindow = null })
  // A laptop that wakes from sleep should see a new release without waiting for
  // the next interval. Throttled so switching windows does not hammer GitHub.
  mainWindow.on('focus', () => {
    if (applyUpdateMode || !autoUpdateEnabled || updateDownloading) return
    if (Date.now() - autoUpdateLastCheckedAt < AUTO_UPDATE_FOCUS_THROTTLE_MS) return
    void autoUpdatePass()
  })
}

function currentWindow(): BrowserWindow {
  return mainWindow ?? BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0]
}

function dataFolder() {
  // Tests and portable launches can keep autosaves, the library and
  // screenshots beside their own profile instead of mixing them with the
  // user's real project data.
  if (process.env.SYMCAD_DATA_DIR) return process.env.SYMCAD_DATA_DIR
  // Development builds write next to the sources: that folder is always writable
  // even when the Windows profile folders are protected by policy/antivirus.
  return app.isPackaged ? app.getPath('userData') : join(app.getAppPath(), 'data')
}

function libraryFile() {
  return join(dataFolder(), 'library.json')
}

function autosaveFolder() {
  return join(dataFolder(), 'autosave')
}

function autosaveHistoryFolder() {
  return join(autosaveFolder(), 'history')
}

/**
 * Write a theme/settings JSON the user picked. Security software can refuse
 * every write outside the app folder; then the bytes still land in the project
 * data folder and Explorer opens on them, so the choice is never lost.
 */
async function writeFileWithFallback(chosenPath: string, payload: Buffer | string): Promise<{ path: string; fallback?: boolean; reason?: string }> {
  try {
    await writeFile(chosenPath, payload)
    return { path: chosenPath }
  } catch (error) {
    const code = error instanceof Error && 'code' in error ? (error as NodeJS.ErrnoException).code ?? '' : ''
    const reason = error instanceof Error ? `${code} ${error.message}`.trim() : String(error)
    const folder = join(dataFolder(), 'exports')
    const fallback = join(folder, chosenPath.split(/[\\/]/).pop() || `symcad-${Date.now()}.bin`)
    logger.warn('Writing at the chosen path was refused; saving into project data', { chosenPath, reason, fallback })
    await mkdir(folder, { recursive: true })
    try {
      await writeFile(fallback, payload)
    } catch (secondError) {
      logger.error('Even the project data folder refused the write', secondError)
      throw secondError
    }
    shell.showItemInFolder(fallback)
    return { path: fallback, fallback: true, reason }
  }
}

/**
 * The folder the export dialog proposes next time, and the folder the user
 * picked last. Saving exports works like "Save to folder": Windows' save-as
 * dialog refuses a protected folder with its "administrator rights" message
 * long before SymCad can write, so asking for a folder and writing the file
 * ourselves is the only flow that can either succeed or explain honestly.
 */

/** `<name>.stl`, `<name>-2.stl`, ... — never silently overwrite an export. */
function uniqueExportPath(folder: string, name: string): string {
  const dot = name.lastIndexOf('.')
  const base = dot > 0 ? name.slice(0, dot) : name
  const extension = dot > 0 ? name.slice(dot) : ''
  let candidate = join(folder, name)
  let counter = 2
  while (existsSync(candidate)) {
    candidate = join(folder, `${base}-${counter}${extension}`)
    counter += 1
  }
  return candidate
}

/** Open the antivirus UI (or Windows Security) so the user can allow SymCad. */
async function openSecuritySettings(): Promise<void> {
  for (const candidate of [
    'C:\\Program Files\\Avast Software\\Avast\\avastui.exe',
    'C:\\Program Files (x86)\\Avast Software\\Avast\\avastui.exe',
  ]) {
    try {
      if (existsSync(candidate)) {
        const error = await shell.openPath(candidate)
        if (!error) return
      }
    } catch { /* try the next candidate */ }
  }
  try { await shell.openExternal('windowsdefender://') } catch { /* nothing else to open */ }
}

/** The blocked-save explanation, shown once per session with an action button. */
let securityModalShown = false
async function explainBlockedSave(fallback: string, requestedFolder?: string, reason?: string): Promise<void> {
  if (securityModalShown || process.env.SYMCAD_NO_RESTART_PROMPT) return
  securityModalShown = true
  const where = requestedFolder ? mt(uiLanguage, 'blocked.whereFolder', { folder: requestedFolder }) : mt(uiLanguage, 'blocked.where')
  try {
    const answer = await dialog.showMessageBox(currentWindow(), {
      type: 'warning',
      title: mt(uiLanguage, 'blocked.title'),
      message: mt(uiLanguage, 'blocked.message'),
      detail: `${where}${reason ? `\n${mt(uiLanguage, 'blocked.errorCode', { reason })}` : ''}\n\n${mt(uiLanguage, 'blocked.fileHere', { fallback })}\n\n${mt(uiLanguage, 'blocked.openedFolder')}\n\n${mt(uiLanguage, 'blocked.howToAllow')}`,
      buttons: [mt(uiLanguage, 'blocked.openAvast'), mt(uiLanguage, 'blocked.showFile'), mt(uiLanguage, 'blocked.close')],
      defaultId: 0,
      cancelId: 2,
      noLink: true,
    })
    if (answer.response === 0) await openSecuritySettings()
    else if (answer.response === 1) shell.showItemInFolder(fallback)
  } catch { /* the toast still carries the explanation */ }
}

/** Save an export that the chosen folder refused, and show exactly where it is. */
async function saveIntoProjectData(
  name: string,
  payload: Buffer | string,
  extras?: { requestedFolder?: string; reason?: string },
): Promise<{ canceled: false; filePath: string; message: string }> {
  const folder = join(dataFolder(), 'exports')
  const fileName = name.replace(/[\\/:*?"<>|]+/g, '-').trim() || `symcad-${Date.now()}.bin`
  await mkdir(folder, { recursive: true })
  const fallback = uniqueExportPath(folder, fileName)
  await writeFile(fallback, payload)
  shell.showItemInFolder(fallback)
  // Open the folder the user wanted as well: Explorer itself may copy the file
  // there (security software trusts the user's own file manager).
  if (extras?.requestedFolder) void shell.openPath(extras.requestedFolder).catch(() => '')
  logger.info('Export delivered into the project data folder', {
    filePath: fallback,
    requestedFolder: extras?.requestedFolder,
    reason: extras?.reason,
  })
  const where = extras?.requestedFolder ? mt(uiLanguage, 'blocked.toastWhere', { folder: extras.requestedFolder }) : ''
  void explainBlockedSave(fallback, extras?.requestedFolder, extras?.reason)
  return {
    canceled: false,
    filePath: fallback,
    message: mt(uiLanguage, 'blocked.toast', { where, fallback }),
  }
}

/**
 * The folder the user picked last, remembered across sessions and used by every
 * file dialog (export, save, open, import, screenshot). The user asked for all
 * loading/saving to start in Downloads or any folder they choose.
 */
let folderPrefsCache: string | null = null
function folderPrefsPath() {
  return join(dataFolder(), 'folders.json')
}
function rememberedFolder(): string | null {
  if (folderPrefsCache) return folderPrefsCache
  try {
    const parsed = JSON.parse(readFileSync(folderPrefsPath(), 'utf8')) as { folder?: unknown }
    if (typeof parsed.folder === 'string' && existsSync(parsed.folder)) {
      folderPrefsCache = parsed.folder
      return folderPrefsCache
    }
  } catch { /* first run or an unreadable file */ }
  return null
}
function defaultFolder(): string {
  const saved = rememberedFolder()
  if (saved) return saved
  try { return app.getPath('documents') } catch { return app.getPath('temp') }
}
function rememberFolder(folder?: string | null): void {
  if (!folder) return
  try {
    mkdirSync(dataFolder(), { recursive: true })
    writeFileSync(folderPrefsPath(), JSON.stringify({ folder }, null, 2), 'utf8')
  } catch (error) {
    logger.warn('Could not remember the default folder', error)
  }
  folderPrefsCache = folder
}

ipcMain.handle('app:version', () => app.getVersion())

/**
 * Update check without shipping an updater: the feed is either a JSON manifest
 * (`{ "version": "0.14.0", "url": "…", "notes": "…" }`) or `github:owner/repo`,
 * which reads the newest GitHub release. Everything stays offline until the
 * user presses the button. The reading itself (and the fallback to the atom
 * feed, the HTML release page and the last known release) lives in
 * `updateFeed.ts`, so it can be unit-tested without Electron or the network.
 */
/** Where the last successful release is kept, so a blocked check can answer. */
function updateCachePath(): string | null {
  try {
    return join(app.getPath('userData'), 'update-cache.json')
  } catch {
    return null
  }
}

/** True when this copy runs from electron-builder's single-file portable EXE. */
function isPortableBuild(): boolean {
  return Boolean(process.env.PORTABLE_EXECUTABLE_FILE)
}

/**
 * Which Windows asset fits this copy: an installed folder is replaced with the
 * ZIP tree, a portable copy is replaced with the portable EXE.
 */
function windowsAssetPreference(): 'zip' | 'portable' {
  return process.platform === 'win32' && isPortableBuild() ? 'portable' : 'zip'
}

/** Read the feed once and report the file that fits this machine. */
async function checkUpdates(feed: string, channel: UpdateChannel = 'stable'): Promise<UpdateCheckResult> {
  const current = app.getVersion()
  const checkedAt = Date.now()
  if (typeof feed !== 'string' || !feed.trim()) return { ok: false, current, error: 'no-feed', checkedAt }
  try {
    const release = await readUpdateFeed(feed, { cacheFile: updateCachePath(), channel })
    const asset = pickUpdateAsset(release.assets, process.platform, process.arch, windowsAssetPreference())
    return { ok: true, current, checkedAt, ...release, asset }
  } catch (error) {
    const raw = String((error as Error)?.message ?? error)
    return { ok: false, current, checkedAt, error: raw === 'The operation was aborted.' ? 'timeout' : raw.slice(0, 200) }
  }
}

ipcMain.handle('app:check-updates', async (_event, feed: unknown, channel: unknown) =>
  checkUpdates(typeof feed === 'string' ? feed : '', asUpdateChannel(channel)))

// ---------------------------------------------------------------------------
// Automatic updates
//
// The public download repository publishes one GitHub release per version. On
// start (and every 15 minutes, plus when the window regains focus) SymCad reads
// the newest release, picks the file for this machine, downloads it in the
// background and prepares it. A ready update is also applied when the app is
// closed normally, so the next start is the new version even if the user never
// pressed "Restart and install".
//
// Windows cannot overwrite a running EXE. The freshly unpacked copy is started
// with `--symcad-apply-update`; it waits for this process to exit and copies
// itself over the installation folder. That is what makes the update persist.
// ---------------------------------------------------------------------------
let autoUpdateEnabled = true
let autoUpdateFeed = process.env.SYMCAD_UPDATE_FEED?.trim() || DEFAULT_UPDATE_FEED
let autoUpdateChannel: UpdateChannel = 'stable'
let autoUpdateTimer: NodeJS.Timeout | null = null
let autoUpdateLastCheckedAt = 0
let updateState: UpdateEvent | null = null
let updateDownloading = false
let updateChecking = false
let updateApplying = false
/** The downloaded file that is waiting to be applied, independent of UI state. */
let readyUpdate: { version: string; filePath: string; assetName?: string } | null = null
const skippedUpdateVersions = new Set<string>()

/** How often a running copy looks for a new release. */
const AUTO_UPDATE_INTERVAL_MS = 15 * 60 * 1000
/** After sleep or a long task, one focus check is enough; ignore rapid switches. */
const AUTO_UPDATE_FOCUS_THROTTLE_MS = 90 * 1000

function updatesFolder(): string {
  return join(app.getPath('userData'), 'updates')
}

/** Folder where a ZIP release is unpacked before it replaces the install. */
function unpackedFolder(version: string): string {
  return join(updatesFolder(), `unpacked-${version.replace(/[^\w.-]+/g, '-')}`)
}

function runProcess(command: string, args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { windowsHide: true, stdio: 'ignore' })
    child.on('error', reject)
    child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`${command} exited ${code}`))))
  })
}

/** Unpack a ZIP release. Windows 10/11 ships bsdtar; PowerShell is the fallback. */
async function extractZip(zipPath: string, destination: string): Promise<void> {
  await mkdir(destination, { recursive: true })
  const tarExe = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe')
  if (existsSync(tarExe)) {
    await runProcess(tarExe, ['-xf', zipPath, '-C', destination])
    return
  }
  const quote = (value: string) => `'${value.replace(/'/g, "''")}'`
  await runProcess('powershell.exe', [
    '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command',
    `Expand-Archive -LiteralPath ${quote(zipPath)} -DestinationPath ${quote(destination)} -Force`,
  ])
}

/**
 * Unpack a ZIP update once, so closing the app can apply it immediately.
 * Returns the folder that holds the new `SymCad.exe`, or null when the file is
 * not a Windows ZIP.
 *
 * The "ready" event is emitted before unpacking finishes so the progress bar
 * disappears immediately. A click on "Restart and install" during that unpack
 * used to start a second extraction into the same folder and fail; one shared
 * promise makes both callers wait for the same result.
 */
let unpackTask: { version: string; promise: Promise<string | null> } | null = null

async function prepareUpdatePackage(filePath: string, version: string): Promise<string | null> {
  if (process.platform !== 'win32' || !filePath.toLowerCase().endsWith('.zip')) return null
  const destination = unpackedFolder(version)
  if (existsSync(join(destination, 'SymCad.exe'))) return destination
  if (unpackTask?.version === version) return unpackTask.promise
  const promise = (async () => {
    await rm(destination, { recursive: true, force: true })
    await extractZip(filePath, destination)
    if (!existsSync(join(destination, 'SymCad.exe'))) throw new Error('archive-missing-exe')
    return destination
  })()
  unpackTask = { version, promise }
  try {
    return await promise
  } finally {
    if (unpackTask?.promise === promise) unpackTask = null
  }
}

/** Start the downloaded copy as a helper that replaces this installation. */
function spawnApplyHelper(source: string, target: string, mode: 'tree' | 'file', relaunch: boolean): boolean {
  const helperExe = mode === 'tree' ? join(source, 'SymCad.exe') : process.execPath
  if (!existsSync(helperExe)) return false
  try {
    spawn(helperExe, [
      APPLY_UPDATE_FLAG,
      '--apply-source', source,
      '--apply-target', target,
      '--apply-pid', String(process.pid),
      '--apply-mode', mode,
      '--apply-relaunch', relaunch ? '1' : '0',
    ], { detached: true, stdio: 'ignore', env: process.env }).unref()
    return true
  } catch (error) {
    logger.warn('Could not start the update helper', error)
    return false
  }
}

/** A ready update: tell the renderer and unpack it for an instant apply. */
async function markUpdateReady(version: string, filePath: string, assetName?: string): Promise<void> {
  readyUpdate = { version, filePath, assetName }
  emitUpdate({ kind: 'ready', version, filePath, assetName, installsOnExit: true })
  try {
    await prepareUpdatePackage(filePath, version)
  } catch (error) {
    logger.warn('Could not unpack the downloaded update yet', error)
  }
}

function updatePrefsPath(): string {
  return join(dataFolder(), 'update-prefs.json')
}

function readUpdatePrefs(): { autoUpdate?: boolean; skipped?: string[]; feed?: string; channel?: UpdateChannel } {
  try {
    const parsed = JSON.parse(readFileSync(updatePrefsPath(), 'utf8')) as { autoUpdate?: unknown; skipped?: unknown; feed?: unknown; channel?: unknown }
    return {
      autoUpdate: typeof parsed.autoUpdate === 'boolean' ? parsed.autoUpdate : undefined,
      skipped: Array.isArray(parsed.skipped) ? parsed.skipped.filter((value): value is string => typeof value === 'string') : [],
      feed: typeof parsed.feed === 'string' && parsed.feed.trim() ? parsed.feed.trim() : undefined,
      channel: parsed.channel === 'stable' || parsed.channel === 'beta' ? parsed.channel : undefined,
    }
  } catch {
    return {}
  }
}

function writeUpdatePrefs(): void {
  try {
    mkdirSync(dataFolder(), { recursive: true })
    writeFileSync(updatePrefsPath(), JSON.stringify({
      autoUpdate: autoUpdateEnabled,
      skipped: [...skippedUpdateVersions],
      feed: autoUpdateFeed,
      channel: autoUpdateChannel,
    }, null, 2), 'utf8')
  } catch (error) {
    logger.warn('Could not store update preferences', error)
  }
}

function emitUpdate(event: UpdateEvent): void {
  updateState = event
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('update:event', event)
}

/** Download the chosen asset into <userData>/updates, streaming progress. */
async function downloadUpdate(feed = autoUpdateFeed): Promise<{ ok: boolean; error?: string }> {
  if (updateDownloading) return { ok: false, error: 'busy' }
  const result = await checkUpdates(feed, autoUpdateChannel)
  if (!result.ok || !result.latest) return { ok: false, error: result.error ?? 'no-version' }
  const asset = result.asset ?? pickUpdateAsset(result.assets, process.platform, process.arch, windowsAssetPreference())
  if (!asset) {
    emitUpdate({ kind: 'available', version: result.latest, url: result.url, notes: result.notes })
    return { ok: false, error: 'no-asset' }
  }
  const version = result.latest
  const target = join(updatesFolder(), updateFileName(asset))
  if (existsSync(target)) {
    await markUpdateReady(version, target, asset.name)
    return { ok: true }
  }
  updateDownloading = true
  const partial = `${target}.part`
  emitUpdate({ kind: 'downloading', version, received: 0, total: asset.size ?? 0, percent: 0 })
  try {
    await mkdir(dirname(target), { recursive: true })
    const response = await net.fetch(asset.url, { headers: { 'User-Agent': 'SymCad-updater' } })
    if (!response.ok || !response.body) throw new Error(`http-${response.status}`)
    const total = Number(response.headers.get('content-length')) || asset.size || 0
    let received = 0
    let lastPercent = -1
    const source = Readable.fromWeb(response.body as unknown as import('node:stream/web').ReadableStream)
    source.on('data', (chunk: Buffer) => {
      received += chunk.length
      const percent = total ? Math.min(100, Math.round((received / total) * 100)) : 0
      if (percent === lastPercent) return
      lastPercent = percent
      emitUpdate({ kind: 'downloading', version, received, total, percent })
    })
    await pipeline(source, createWriteStream(partial))
    await rename(partial, target)
    await markUpdateReady(version, target, asset.name)
    logger.info('Update downloaded', { version, file: target, bytes: received })
    return { ok: true }
  } catch (error) {
    const reason = String((error as Error)?.message ?? error)
    logger.warn('Update download failed', { version, asset: asset.name, reason })
    emitUpdate({ kind: 'error', version, error: reason.slice(0, 200), url: result.url })
    return { ok: false, error: reason }
  } finally {
    updateDownloading = false
    try { await unlink(partial) } catch { /* the partial file may not exist */ }
  }
}

/**
 * Apply the downloaded update and restart. The replacement itself is done by a
 * helper copy of the new version after this process exits, so the files on disk
 * really change and the next start is the new version.
 */
async function installUpdate(): Promise<{ ok: boolean; error?: string }> {
  if (updateApplying) return { ok: false, error: 'busy' }
  if (!readyUpdate) return { ok: false, error: 'not-ready' }
  const { filePath, version } = readyUpdate
  if (!existsSync(filePath)) return { ok: false, error: 'missing' }
  try {
    const lower = filePath.toLowerCase()
    if (process.platform === 'win32') {
      if (lower.endsWith('.zip')) {
        if (isPortableBuild()) {
          shell.showItemInFolder(filePath)
          return { ok: false, error: 'portable-zip' }
        }
        updateApplying = true
        emitUpdate({ kind: 'applying', version })
        const source = await prepareUpdatePackage(filePath, version)
        if (!source) throw new Error('archive-missing-exe')
        if (!spawnApplyHelper(source, dirname(process.execPath), 'tree', true)) throw new Error('helper-missing')
        setTimeout(() => app.exit(0), 300)
        return { ok: true }
      }
      if (lower.endsWith('.exe')) {
        const portableExe = process.env.PORTABLE_EXECUTABLE_FILE
        if (portableExe) {
          updateApplying = true
          emitUpdate({ kind: 'applying', version })
          if (!spawnApplyHelper(filePath, portableExe, 'file', true)) throw new Error('helper-missing')
          setTimeout(() => app.exit(0), 300)
          return { ok: true }
        }
        // A setup EXE installs itself over the current folder; /S keeps it
        // silent, and NSIS starts the new version when it finishes.
        spawn(filePath, ['/S'], { detached: true, stdio: 'ignore' }).unref()
        setTimeout(() => app.exit(0), 600)
        return { ok: true }
      }
      shell.showItemInFolder(filePath)
      return { ok: false, error: 'unsupported' }
    }
    if (process.platform === 'linux' && lower.endsWith('.appimage')) {
      const runningImage = process.env.APPIMAGE
      if (runningImage) {
        await writeFile(runningImage, await readFile(filePath))
        await chmod(runningImage, 0o755)
        app.relaunch()
        app.exit(0)
        return { ok: true }
      }
      await chmod(filePath, 0o755)
      spawn(filePath, [], { detached: true, stdio: 'ignore', cwd: dirname(filePath) }).unref()
      setTimeout(() => app.exit(0), 600)
      return { ok: true }
    }
    const error = await shell.openPath(filePath)
    return error ? { ok: false, error } : { ok: true }
  } catch (error) {
    updateApplying = false
    return { ok: false, error: String((error as Error)?.message ?? error) }
  }
}

/**
 * Apply a ready update while the app closes normally. No relaunch: the user
 * asked to quit, so the next manual start is simply the new version.
 */
let quitApplyStarted = false
async function applyUpdateOnQuit(): Promise<void> {
  if (quitApplyStarted || applyUpdateMode) return
  if (process.platform !== 'win32') return
  if (!readyUpdate) return
  const { filePath, version } = readyUpdate
  const lower = filePath.toLowerCase()
  if (lower.endsWith('.zip') && !isPortableBuild()) {
    const source = await prepareUpdatePackage(filePath, version).catch(() => null)
    if (source) quitApplyStarted = spawnApplyHelper(source, dirname(process.execPath), 'tree', false)
    return
  }
  const portableExe = process.env.PORTABLE_EXECUTABLE_FILE
  if (lower.endsWith('.exe') && portableExe) {
    quitApplyStarted = spawnApplyHelper(filePath, portableExe, 'file', false)
  }
}

let quitApplyChecked = false
app.on('before-quit', (event) => {
  if (applyUpdateMode || quitApplyChecked) return
  if (!readyUpdate) return
  quitApplyChecked = true
  // Unpacking may take a few seconds the first time. Hold the quit until the
  // helper is started, then exit; the helper waits for this process to end.
  event.preventDefault()
  void applyUpdateOnQuit().finally(() => app.exit(0))
})

let telemetryQuitStarted = false
app.on('before-quit', (event) => {
  if (telemetryQuitStarted) return
  telemetryQuitStarted = true
  event.preventDefault()
  // Give the last anonymous counters a brief chance to leave; never hold up
  // quitting for long on a slow or offline connection.
  void Promise.race([
    stopTelemetry(),
    new Promise<void>((resolve) => setTimeout(resolve, 2500)),
  ]).finally(() => app.quit())
})

/** One background pass: check, then download when the release has a file. */
async function autoUpdatePass(): Promise<void> {
  if (!autoUpdateEnabled || updateDownloading || updateChecking) return
  if (process.env.SYMCAD_NO_UPDATE_CHECK === '1') return
  autoUpdateLastCheckedAt = Date.now()
  updateChecking = true
  // Do not replace a visible "ready" notice with "checking"; the ready update
  // must survive later background checks so quitting can still apply it.
  if (!readyUpdate) emitUpdate({ kind: 'checking' })
  try {
    const result = await checkUpdates(autoUpdateFeed, autoUpdateChannel)
    if (!result.ok || !result.latest) {
      emitUpdate({ kind: 'error', error: result.error ?? 'no-version' })
      return
    }
    if (!versionNewer(result.latest, result.current)) {
      emitUpdate({ kind: 'current', version: result.current })
      return
    }
    // The same version is already downloaded: keep it ready.
    if (readyUpdate && !versionNewer(result.latest, readyUpdate.version) && existsSync(readyUpdate.filePath)) {
      emitUpdate({ kind: 'ready', version: readyUpdate.version, filePath: readyUpdate.filePath, assetName: readyUpdate.assetName, installsOnExit: true })
      return
    }
    if (skippedUpdateVersions.has(result.latest)) {
      emitUpdate({ kind: 'available', version: result.latest, url: result.url, notes: result.notes, asset: result.asset })
      return
    }
    emitUpdate({ kind: 'available', version: result.latest, url: result.url, notes: result.notes, asset: result.asset })
    if (!result.asset || process.env.SYMCAD_NO_UPDATE_DOWNLOAD === '1') return
    // A previous run may already have fetched this version; keep it ready.
    const target = join(updatesFolder(), updateFileName(result.asset))
    if (existsSync(target)) {
      await markUpdateReady(result.latest, target, result.asset.name)
      return
    }
    await downloadUpdate()
  } finally {
    updateChecking = false
  }
}

function startAutoUpdate(): void {
  const prefs = readUpdatePrefs()
  autoUpdateEnabled = prefs.autoUpdate !== false
  autoUpdateFeed = process.env.SYMCAD_UPDATE_FEED?.trim() || prefs.feed?.trim() || DEFAULT_UPDATE_FEED
  autoUpdateChannel = asUpdateChannel(prefs.channel)
  for (const version of prefs.skipped ?? []) skippedUpdateVersions.add(version)
  if (autoUpdateTimer) clearInterval(autoUpdateTimer)
  if (!autoUpdateEnabled) return
  // Check as soon as the workspace appears, then every 15 minutes. The old
  // six-hour interval meant a release could sit unnoticed for a working day.
  setTimeout(() => void autoUpdatePass(), 1500)
  autoUpdateTimer = setInterval(() => void autoUpdatePass(), AUTO_UPDATE_INTERVAL_MS)
}

ipcMain.handle('app:set-auto-update', async (_event, enabled: unknown) => {
  autoUpdateEnabled = Boolean(enabled)
  writeUpdatePrefs()
  if (autoUpdateEnabled) startAutoUpdate()
  else if (autoUpdateTimer) {
    clearInterval(autoUpdateTimer)
    autoUpdateTimer = null
  }
})

ipcMain.handle('app:set-update-feed', async (_event, feed: unknown) => {
  if (typeof feed !== 'string') return false
  // A test or a managed install can pin the feed with an environment variable;
  // the renderer then must not overwrite it with its stored default.
  if (process.env.SYMCAD_UPDATE_FEED?.trim()) return true
  autoUpdateFeed = feed.trim() || DEFAULT_UPDATE_FEED
  writeUpdatePrefs()
  return true
})

ipcMain.handle('app:set-update-channel', async (_event, channel: unknown) => {
  autoUpdateChannel = asUpdateChannel(channel)
  writeUpdatePrefs()
  return true
})

ipcMain.handle('app:update-state', () => updateState)
ipcMain.handle('app:update-download', () => downloadUpdate())
ipcMain.handle('app:update-install', () => installUpdate())
ipcMain.handle('app:update-check-now', async () => {
  await autoUpdatePass()
  return updateState
})
ipcMain.handle('app:update-skip', async (_event, version: unknown) => {
  if (typeof version === 'string' && version.trim()) {
    skippedUpdateVersions.add(version.trim())
    writeUpdatePrefs()
  }
  return true
})

ipcMain.handle('app:open-external', async (_event, url: unknown) => {
  if (typeof url !== 'string' || !/^https?:\/\//i.test(url)) return false
  try {
    await shell.openExternal(url)
    return true
  } catch {
    return false
  }
})

// Headless save used by the save → close → reopen tests. It writes exactly the
// same serialised document as Save, but without a native dialog.
ipcMain.handle('document:write-path', async (_event, filePath: unknown, contents: unknown) => {
  if (typeof filePath !== 'string' || !filePath.toLowerCase().endsWith('.symcad')) {
    return { ok: false, message: mt(uiLanguage, 'document.pathRequired') }
  }
  if (typeof contents !== 'string' || contents.length > 250_000_000) {
    return { ok: false, message: mt(uiLanguage, 'document.invalidContents') }
  }
  try {
    await writeFile(filePath, contents, 'utf8')
    return { ok: true, message: filePath }
  } catch (error) {
    logger.warn('Writing the headless document failed', error)
    return { ok: false, message: mt(uiLanguage, 'save.failedGeneric') }
  }
})

ipcMain.handle('app:get-default-folder', () => defaultFolder())
ipcMain.handle('app:choose-default-folder', async () => {
  const result = await dialog.showOpenDialog(currentWindow(), {
    title: mt(uiLanguage, 'folder.chooseDefaultTitle'),
    defaultPath: defaultFolder(),
    buttonLabel: mt(uiLanguage, 'folder.chooseThis'),
    properties: ['openDirectory', 'createDirectory'],
  })
  if (result.canceled || !result.filePaths[0]) return { canceled: true }
  rememberFolder(result.filePaths[0])
  return { canceled: false, folder: result.filePaths[0] }
})
ipcMain.handle('document:open', async () => {
  const result = await dialog.showOpenDialog(currentWindow(), {
    title: mt(uiLanguage, 'dialog.openDocumentTitle'),
    defaultPath: defaultFolder(),
    properties: ['openFile'],
    filters: [
      { name: mt(uiLanguage, 'filter.symcadProject'), extensions: ['symcad', 'json'] },
      { name: mt(uiLanguage, 'filter.allFiles'), extensions: ['*'] },
    ],
  })
  if (result.canceled || !result.filePaths[0]) return { canceled: true }
  const filePath = result.filePaths[0]
  rememberFolder(dirname(filePath))
  return { canceled: false, filePath, contents: await readFile(filePath, 'utf8') }
})
ipcMain.handle('document:open-path', async (_event, filePath: string) => {
  if (typeof filePath !== 'string' || !filePath.toLowerCase().endsWith('.symcad')) return { canceled: true }
  try {
    const contents = await readFile(filePath, 'utf8')
    rememberFolder(dirname(filePath))
    return { canceled: false, filePath, contents }
  } catch (error) {
    logger.warn('Could not open the requested document', error)
    return { canceled: true }
  }
})
ipcMain.handle('document:take-pending', async () => {
  if (!pendingDocumentPath) return { canceled: true }
  const filePath = pendingDocumentPath
  pendingDocumentPath = null
  try {
    return { canceled: false, filePath, contents: await readFile(filePath, 'utf8') }
  } catch (error) {
    logger.warn('Could not read the associated document', error)
    return { canceled: true }
  }
})
ipcMain.handle('document:save', async (_event, request: SaveFileRequest) => {
  const safeName = (request.suggestedName || 'Untitled.symcad').replace(/[\\/:*?"<>|]+/g, '-').trim() || 'Untitled.symcad'
  const suggested = defaultFolder()
  const bytes = typeof request.contents === 'string' ? Buffer.byteLength(request.contents, 'utf8') : 0
  logger.info('Document save requested', { suggestedName: safeName, bytes, backupCount: request.backupCount ?? 0 })
  const wrote = async (target: string, requestedFolder?: string) => {
    rememberFolder(dirname(target))
    await rotateBackups(target, request.backupCount ?? 0)
    try {
      await writeFile(target, request.contents, 'utf8')
      logger.info('Document saved into the chosen path', { filePath: target, bytes })
      return { canceled: false as const, filePath: target }
    } catch (error) {
      const code = error instanceof Error && 'code' in error ? (error as NodeJS.ErrnoException).code ?? '' : ''
      const reason = error instanceof Error ? `${code} ${error.message}`.trim() : String(error)
      logger.warn('The chosen path refused the project; delivering into project data', { target, reason })
      try {
        const saved = await saveIntoProjectData(safeName, request.contents, { requestedFolder: requestedFolder ?? dirname(target), reason })
        return { canceled: false as const, filePath: saved.filePath, message: saved.message }
      } catch (second) {
        logger.error('Delivering the project into project data failed', second)
        return { canceled: false as const, message: mt(uiLanguage, 'save.failedGeneric') }
      }
    }
  }
  // Standard Save As dialog: lets the user choose any folder (Desktop,
  // Downloads, ...) and the file name in one step. The old folder-only picker
  // could not be used to pick Downloads/Desktop on every Windows setup.
  try {
    const saved = await dialog.showSaveDialog(currentWindow(), {
      title: mt(uiLanguage, 'dialog.saveDocumentTitle'),
      defaultPath: join(suggested, safeName),
      buttonLabel: mt(uiLanguage, 'action.save'),
      filters: [{ name: mt(uiLanguage, 'filter.symcadDocument'), extensions: ['symcad'] }],
      properties: ['createDirectory', 'showOverwriteConfirmation'],
    })
    if (saved.canceled || !saved.filePath) {
      logger.info('Document save canceled', { suggested })
      return { canceled: true }
    }
    const target = saved.filePath.toLowerCase().endsWith('.symcad') ? saved.filePath : `${saved.filePath}.symcad`
    return await wrote(target)
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error)
    logger.warn('Save As dialog failed; falling back to the folder picker', { reason })
  }
  // Fallback: folder picker, then write the project ourselves.
  let picked
  try {
    picked = await dialog.showOpenDialog(currentWindow(), {
      title: mt(uiLanguage, 'dialog.saveDocumentFolderTitle'),
      defaultPath: suggested,
      buttonLabel: mt(uiLanguage, 'action.saveInThisFolder'),
      properties: ['openDirectory', 'createDirectory'],
    })
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error)
    logger.warn('Project folder picker failed; delivering into project data', { reason })
    const saved = await saveIntoProjectData(safeName, request.contents, { reason })
    return { canceled: false, filePath: saved.filePath, message: saved.message }
  }
  if (picked.canceled || !picked.filePaths[0]) {
    logger.info('Document folder picker canceled', { suggested })
    return { canceled: true }
  }
  const folder = picked.filePaths[0]
  rememberFolder(folder)
  return await wrote(join(folder, safeName), folder)
})

/** Keep up to `count` copies of the previous file as `<name>.bak1..bakN`. */
async function rotateBackups(filePath: string, count: number) {
  const limit = Math.max(0, Math.min(20, Math.trunc(count)))
  if (limit === 0) return
  try {
    const previous = await readFile(filePath, 'utf8')
    for (let index = limit - 1; index >= 1; index -= 1) {
      const from = `${filePath}.bak${index}`
      if (!existsSync(from)) continue
      const to = `${filePath}.bak${index + 1}`
      await unlink(to).catch(() => undefined)
      await rename(from, to)
    }
    await writeFile(`${filePath}.bak1`, previous, 'utf8')
  } catch {
    // First save of this file: nothing to back up yet.
  }
}
ipcMain.handle('theme:open', async () => {
  const result = await dialog.showOpenDialog(currentWindow(), {
    title: mt(uiLanguage, 'dialog.importThemeTitle'),
    defaultPath: defaultFolder(),
    properties: ['openFile'],
    filters: [{ name: mt(uiLanguage, 'filter.symcadTheme'), extensions: ['json'] }],
  })
  if (result.canceled || !result.filePaths[0]) return { canceled: true }
  const filePath = result.filePaths[0]
  rememberFolder(dirname(filePath))
  return { canceled: false, filePath, contents: await readFile(filePath, 'utf8') }
})
ipcMain.handle('icons:list-themes', async () => {
  const themeRoots = app.isPackaged
    ? [join(process.resourcesPath, 'icon-themes'), userIconThemeRoot()]
    : [join(__dirname, '../../icon-themes'), join(process.cwd(), 'icon-themes'), userIconThemeRoot()]
  const packs = await Promise.all(themeRoots.map((root) => scanIconThemes(root)))
  return [...new Map(packs.flat().map((theme) => [theme.id, theme])).values()]
})
ipcMain.handle('icons:import-theme', async (_event, requested?: unknown) => {
  let source: string
  if (typeof requested === 'string' && requested.trim()) {
    source = requested.trim()
  } else {
    const picked = await dialog.showOpenDialog(currentWindow(), {
      title: mt(uiLanguage, 'dialog.addIconPackTitle'),
      properties: ['openDirectory'],
      buttonLabel: mt(uiLanguage, 'action.addIconPack'),
    })
    if (picked.canceled || !picked.filePaths[0]) return { canceled: true }
    source = picked.filePaths[0]
  }
  try {
    const pack = await importIconThemePack(source, userIconThemeRoot())
    logger.info('Icon pack imported', { id: pack.id, label: pack.label, icons: pack.assets.length })
    return { canceled: false, theme: { id: pack.id, label: pack.label, icons: pack.icons } }
  } catch (error) {
    const reason = String((error as Error)?.message ?? error)
    logger.warn('Icon pack import failed', { folder: source, reason })
    return { canceled: false, error: reason }
  }
})
ipcMain.handle('icons:open-folder', async () => {
  const folder = userIconThemeRoot()
  try { await mkdir(folder, { recursive: true }) } catch { /* shell.openPath reports it */ }
  const error = await shell.openPath(folder)
  if (error) logger.warn('Opening the icon folder failed', { folder, error })
  return error === ''
})
ipcMain.handle('theme:save', async (_event, request: { contents: string; suggestedName: string }) => {
  const result = await dialog.showSaveDialog(currentWindow(), {
    title: mt(uiLanguage, 'dialog.exportThemeTitle'),
    defaultPath: join(defaultFolder(), request.suggestedName),
    filters: [{ name: mt(uiLanguage, 'filter.symcadTheme'), extensions: ['json'] }],
  })
  if (result.canceled || !result.filePath) return { canceled: true }
  rememberFolder(dirname(result.filePath))
  const saved = await writeFileWithFallback(result.filePath, request.contents)
  return { canceled: false, filePath: saved.path, message: saved.fallback ? mt(uiLanguage, 'theme.writeFallback', { path: saved.path }) : undefined }
})

/** Shortcut details for both installed and development runs. */
function shortcutDetails() {
  if (app.isPackaged) {
    return { target: process.execPath, args: '', cwd: dirname(process.execPath), icon: app.getPath('exe') }
  }
  const project = app.getAppPath()
  const iconPath = join(project, 'build', 'icon.ico')
  const icon = existsSync(iconPath) ? iconPath : undefined
  // During development the shortcut MUST go through a launcher, otherwise it
  // starts the last build and source changes never appear. The project ships
  // `SymCad.bat`; older notes referenced `SymCad.cmd`, so accept either.
  const launcher = [join(project, 'SymCad.cmd'), join(project, 'SymCad.bat')].find((candidate) => existsSync(candidate))
  if (launcher) {
    // Windows shells cannot launch a .cmd directly from every shortcut target,
    // so wrap it in cmd.exe /c. This also keeps the console hidden in the .vbs
    // style launcher used by the installer.
    const shellExe = process.env.ComSpec || join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'cmd.exe')
    return { target: shellExe, args: `/c ""${launcher}""`, cwd: project, icon }
  }
  return { target: process.execPath, args: `"${project}"`, cwd: project, icon }
}

/** Writable folder for user-installed icon packs. */
function userIconThemeRoot(): string {
  return join(app.getPath('userData'), 'icon-themes')
}

function writeShortcut(shortcutPath: string): { success: boolean; message: string } {
  if (process.platform !== 'win32') return { success: false, message: mt(uiLanguage, 'shortcut.windowsOnly') }
  try {
    const details = shortcutDetails()
    const success = shell.writeShortcutLink(shortcutPath, 'create', {
      target: details.target,
      args: details.args,
      // Without a working directory a launcher started from a shortcut cannot
      // find its own files, which made the shortcut open nothing.
      cwd: details.cwd,
      description: mt(uiLanguage, 'shortcut.description'),
      icon: details.icon,
      iconIndex: 0,
    })
    logger.info('Shortcut written', { shortcutPath, success, packaged: app.isPackaged })
    return { success, message: success ? shortcutPath : mt(uiLanguage, 'shortcut.createFailed') }
  } catch (error) {
    logger.error('Shortcut creation failed', error)
    return { success: false, message: mt(uiLanguage, 'shortcut.createFailed') }
  }
}

/**
 * Windows profile folders (Desktop, Start menu) are sometimes protected by
 * policy or antivirus. Try the requested location first, then the always
 * writable project/app data folder, so the button never silently fails.
 */
function createShortcutWithFallback(folder: 'desktop' | 'startmenu'): { success: boolean; message: string } {
  // shell.writeShortcutLink is Windows-only; macOS/Linux launch the app bundle
  // or AppImage directly, so report it instead of throwing.
  if (process.platform !== 'win32') {
    return { success: false, message: mt(uiLanguage, 'shortcut.desktopUnsupported') }
  }
  const candidates: string[] = []
  try {
    if (folder === 'desktop') candidates.push(join(app.getPath('desktop'), 'SymCad.lnk'))
    else candidates.push(join(app.getPath('appData'), 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'SymCad.lnk'))
  } catch (error) {
    logger.warn('Resolving the preferred shortcut folder failed', error)
  }
  try { candidates.push(join(dataFolder(), 'SymCad.lnk')) } catch { /* ignore */ }
  try { candidates.push(join(app.getAppPath(), 'SymCad.lnk')) } catch { /* ignore */ }

  let last: { success: boolean; message: string } = { success: false, message: mt(uiLanguage, 'shortcut.noFolder') }
  for (const candidate of [...new Set(candidates)]) {
    last = writeShortcut(candidate)
    if (last.success) {
      const where = folder === 'desktop' ? mt(uiLanguage, 'shortcut.desktop') : mt(uiLanguage, 'shortcut.startMenu')
      return { success: true, message: `${where}: ${candidate}` }
    }
  }
  return last
}

ipcMain.handle('system:create-shortcut', () => createShortcutWithFallback('desktop'))
ipcMain.handle('system:create-start-menu-shortcut', () => createShortcutWithFallback('startmenu'))
async function writeImageWithFallback(target: string, png: Buffer): Promise<{ path?: string; message?: string }> {
  try {
    await writeFile(target, png)
    return { path: target }
  } catch (error) {
    logger.warn('Saving the image at the chosen path failed', error)
    const folders: string[] = []
    try { folders.push(join(dataFolder(), 'Screenshots')) } catch { /* ignore */ }
    try { folders.push(join(app.getPath('userData'), 'Screenshots')) } catch { /* ignore */ }
    try { folders.push(join(app.getPath('documents'), 'SymCad Screenshots')) } catch { /* ignore */ }
    try { folders.push(app.getPath('pictures')) } catch { /* ignore */ }
    try { folders.push(app.getPath('temp')) } catch { /* ignore */ }
    for (const folder of folders) {
      try {
        await mkdir(folder, { recursive: true })
        const fallback = join(folder, `SymCad-${Date.now()}.png`)
        await writeFile(fallback, png)
        shell.showItemInFolder(fallback)
        return { path: fallback, message: mt(uiLanguage, 'image.writeFallback', { path: fallback }) }
      } catch { /* try the next folder */ }
    }
    logger.warn('Saving the image failed', error)
    return { message: mt(uiLanguage, 'image.saveFailed') }
  }
}

ipcMain.handle('screenshot:save', async (_event, request: { data: string; suggestedName?: string }) => {
  // End-to-end checks must not touch the user's Documents folder or depend on
  // the native save dialog; the export test folder receives the picture.
  const testFolder = process.env.SYMCAD_TEST_EXPORT_DIR
  if (testFolder) {
    const target = uniqueExportPath(testFolder, request.suggestedName || 'SymCad-view.png')
    const saved = await writeImageWithFallback(target, Buffer.from(request.data, 'base64'))
    if (!saved.path) return { canceled: false, message: saved.message }
    logger.info('Screenshot saved into the test folder', { filePath: saved.path })
    return { canceled: false, filePath: saved.path, message: saved.message }
  }
  const result = await dialog.showSaveDialog(currentWindow(), {
    title: mt(uiLanguage, 'dialog.saveViewportShotTitle'),
    defaultPath: join(defaultFolder(), request.suggestedName || 'SymCad-view.png'),
    filters: [{ name: mt(uiLanguage, 'filter.pngImage'), extensions: ['png'] }],
  })
  if (result.canceled || !result.filePath) return { canceled: true }
  rememberFolder(dirname(result.filePath))
  const saved = await writeImageWithFallback(result.filePath, Buffer.from(request.data, 'base64'))
  if (!saved.path) return { canceled: false, message: saved.message }
  logger.info('Screenshot saved', { filePath: saved.path })
  return { canceled: false, filePath: saved.path, message: saved.message }
})
ipcMain.handle('screenshot:window', async () => {
  const win = currentWindow()
  if (!win) return { canceled: true }
  let image
  try {
    image = await win.webContents.capturePage()
  } catch (error) {
    logger.error('Window capture failed', error)
    return { canceled: true }
  }
  let result
  try {
    result = await dialog.showSaveDialog(win, {
      title: mt(uiLanguage, 'dialog.saveWindowShotTitle'),
      defaultPath: join(defaultFolder(), `SymCad-${new Date().toISOString().slice(0, 10)}.png`),
      filters: [{ name: mt(uiLanguage, 'filter.pngImage'), extensions: ['png'] }],
    })
  } catch (error) {
    logger.warn('Screenshot save dialog failed; saving to the app folder instead', error)
    const folder = join(app.getPath('userData'), 'Screenshots')
    try {
      await mkdir(folder, { recursive: true })
      const fallback = join(folder, `SymCad-${Date.now()}.png`)
      await writeFile(fallback, image.toPNG())
      try { clipboard.writeImage(image) } catch { /* ignore */ }
      return { canceled: false, filePath: fallback, message: mt(uiLanguage, 'image.savedInClipboard', { path: fallback }) }
    } catch (fallbackError) {
      logger.warn('Saving the window screenshot into the app folder failed', fallbackError)
      return { canceled: false, message: mt(uiLanguage, 'image.saveFailed') }
    }
  }
  if (result.canceled || !result.filePath) return { canceled: true }
  const saved = await writeImageWithFallback(result.filePath, image.toPNG())
  try { clipboard.writeImage(image) } catch { /* clipboard may be unavailable */ }
  if (!saved.path) return { canceled: false, message: saved.message }
  rememberFolder(dirname(saved.path))
  logger.info('Window screenshot saved', { filePath: saved.path })
  const message = saved.message ?? mt(uiLanguage, 'image.copiedToClipboard')
  return { canceled: false, filePath: saved.path, message }
})
ipcMain.handle('image:open', async () => {
  const result = await dialog.showOpenDialog(currentWindow(), {
    title: mt(uiLanguage, 'dialog.referenceDrawingTitle'),
    defaultPath: defaultFolder(),
    properties: ['openFile'],
    filters: [{ name: mt(uiLanguage, 'filter.images'), extensions: ['png', 'jpg', 'jpeg', 'webp'] }],
  })
  if (result.canceled || !result.filePaths[0]) return { canceled: true }
  const filePath = result.filePaths[0]
  rememberFolder(dirname(filePath))
  const buffer = await readFile(filePath)
  const extension = filePath.split('.').pop()?.toLowerCase()
  const mime = extension === 'png' ? 'image/png' : extension === 'webp' ? 'image/webp' : 'image/jpeg'
  return { canceled: false, filePath, dataUrl: `data:${mime};base64,${buffer.toString('base64')}` }
})
/**
 * "Report a problem": every report is written into its own folder, then the
 * main process delivers it. The destination address lives only here, so the
 * interface (and the renderer bundle) never shows it.
 */
const REPORT_EMAIL = 'support@symcad.id.lv'
/**
 * Built-in delivery goes through the SymCad website's own report endpoint: it
 * is the same mailer the public site uses to reach support@symcad.id.lv, so a
 * report arrives without any relay activation. `SYMCAD_REPORT_ENDPOINT` still
 * points the report at a self-hosted relay (or a test listener) without
 * rebuilding and without exposing the mailbox in the UI.
 */
const REPORT_SITE_ENDPOINT = 'https://symcad.id.lv/api/report'
const REPORT_ENDPOINT = process.env.SYMCAD_REPORT_ENDPOINT?.trim() || REPORT_SITE_ENDPOINT
/**
 * WhatsApp group is the reliable channel: the e-mail relay only delivers after
 * the mailbox owner confirms a one-time activation, which is why reports sent
 * "by e-mail" never arrived. The group can be replaced in Settings.
 */
const REPORT_WHATSAPP = process.env.SYMCAD_SUPPORT_WHATSAPP?.trim() || SUPPORT_WHATSAPP_URL
/**
 * A user-supplied endpoint must be https, or http on loopback for tests and
 * local relays. Anything else falls back to the built-in address, so a typo
 * (or a `file:`/`javascript:` URL) can never redirect the report.
 */
function reportEndpoint(candidate?: string): string {
  const value = candidate?.trim()
  if (!value) return REPORT_ENDPOINT
  try {
    const url = new URL(value)
    if (url.protocol === 'https:') return url.toString()
    if (url.protocol === 'http:' && ['127.0.0.1', 'localhost', '::1'].includes(url.hostname)) return url.toString()
  } catch { /* keep the built-in endpoint */ }
  return REPORT_ENDPOINT
}
/** Fields are truncated so one report always stays small enough to send. */
const REPORT_TEXT_LIMIT = 20_000
const REPORT_ATTACHMENT_TYPES: Record<string, string> = {
  png: 'image/png',
  symcad: 'application/json',
  txt: 'text/plain',
  log: 'text/plain',
}

function reportsRoot(): string {
  return join(dataFolder(), 'problem-reports')
}

function collectMachineInfo(): MachineInfoInput {
  let screenInfo = 'unknown'
  try {
    const display = screen.getPrimaryDisplay()
    screenInfo = `${display.size.width}x${display.size.height} (scale ${display.scaleFactor})`
  } catch { /* headless or not ready */ }
  let gpu = 'unknown'
  try {
    const status = app.getGPUFeatureStatus() as unknown as Record<string, string>
    gpu = Object.entries(status).map(([key, value]) => `${key}=${value}`).join(', ') || 'unknown'
  } catch { /* optional */ }
  return {
    osType: os.type(),
    osRelease: os.release(),
    osVersion: os.version(),
    arch: os.arch(),
    cpus: os.cpus().map((cpu) => cpu.model.trim()),
    totalMemoryMb: Math.round(os.totalmem() / (1024 * 1024)),
    freeMemoryMb: Math.round(os.freemem() / (1024 * 1024)),
    electron: process.versions.electron ?? '',
    chrome: process.versions.chrome ?? '',
    node: process.versions.node ?? '',
    appVersion: app.getVersion(),
    locale: app.getLocale(),
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone ?? 'unknown',
    screen: screenInfo,
    gpu,
    hostname: os.hostname(),
    userData: app.getPath('userData'),
    packaged: app.isPackaged,
  }
}

/**
 * Post a form to `endpoint`. Chromium's network stack is tried first: it
 * trusts the system certificate store and honours the system proxy, so a
 * machine whose filter injects its own CA does not fail on Node's bundle.
 * The body is rebuilt per attempt because FormData is consumed by a send.
 */
async function deliverForm(endpoint: string, build: () => FormData): Promise<{ delivery: ProblemReportDelivery; detail?: string }> {
  const post = async (fetcher: (url: string, init: RequestInit) => Promise<Response>) => {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 20_000)
    try {
      const response = await fetcher(endpoint, {
        method: 'POST',
        body: build(),
        signal: controller.signal,
        headers: { 'User-Agent': 'SymCad-problem-report' },
      })
      // HTTP 200 with success:"false" means "not delivered"; the relay uses it
      // for its activation prompt, so the status code alone proves nothing.
      return classifyDeliveryResponse(response.status, await response.json().catch(() => null))
    } finally {
      clearTimeout(timer)
    }
  }
  try {
    return await post((url, init) => net.fetch(url, init) as unknown as Promise<Response>)
  } catch (first) {
    try {
      return await post((url, init) => fetch(url, init))
    } catch (second) {
      const outcome = classifyDeliveryError(second)
      const earlier = classifyDeliveryError(first).detail
      return { ...outcome, detail: outcome.detail === 'offline' && earlier ? earlier : outcome.detail }
    }
  }
}

/** `true` for the SymCad website's JSON report API (not a form relay). */
function isSiteEndpoint(endpoint: string): boolean {
  try {
    const url = new URL(endpoint)
    const host = url.hostname.toLowerCase()
    // A mirror or a local test server that speaks the same JSON schema is
    // recognized by its path, so the screenshot and attachment path is used.
    return host === 'symcad.id.lv' || host.endsWith('.symcad.id.lv') || url.pathname.replace(/\/+$/, '') === '/api/report'
  } catch {
    return false
  }
}

/**
 * Post a JSON body, preferring Chromium's network stack (system certificate
 * store and proxy), exactly like the form relay path. A busy mailer (HTTP 429)
 * or a temporary server error is retried briefly instead of losing the report.
 */
async function deliverJson(endpoint: string, build: () => Record<string, unknown>): Promise<{ delivery: ProblemReportDelivery; detail?: string }> {
  const post = async (fetcher: (url: string, init: RequestInit) => Promise<Response>) => {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 60_000)
    try {
      const response = await fetcher(endpoint, {
        method: 'POST',
        body: JSON.stringify(build()),
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'User-Agent': 'SymCad-problem-report' },
      })
      const body = await response.json().catch(() => null) as Record<string, unknown> | null
      if (response.status === 429) {
        const wait = Number(body?.retryAfter)
        const retry = Number.isFinite(wait) && wait > 0 ? ` · retry-after-${Math.ceil(wait)}s` : ''
        return { delivery: 'rate' as const, detail: `rate-limited${retry}` }
      }
      if (!response.ok) {
        const reason = typeof body?.error === 'string' ? ` · ${body.error.slice(0, 80)}` : ''
        return { delivery: 'http' as const, detail: `http-${response.status}${reason}` }
      }
      const reference = typeof body?.reference === 'string' ? body.reference : ''
      if (body?.ok === true || reference) return { delivery: 'sent' as const, detail: reference || undefined }
      return { delivery: 'rejected' as const, detail: String(body?.error ?? '').slice(0, 120) || 'api-rejected' }
    } finally {
      clearTimeout(timer)
    }
  }
  const attempt = async (): Promise<{ delivery: ProblemReportDelivery; detail?: string }> => {
    try {
      return await post((url, init) => net.fetch(url, init) as unknown as Promise<Response>)
    } catch (first) {
      try {
        return await post((url, init) => fetch(url, init))
      } catch (second) {
        const outcome = classifyDeliveryError(second)
        const earlier = classifyDeliveryError(first).detail
        return { ...outcome, detail: outcome.detail === 'offline' && earlier ? earlier : outcome.detail }
      }
    }
  }
  let outcome = await attempt()
  for (let retry = 0; retry < 2 && /http-5\d\d/.test(outcome.detail ?? ''); retry += 1) {
    logger.info('Problem report mailer busy; retrying', { endpoint, detail: outcome.detail, retry: retry + 1 })
    await new Promise((resolve) => setTimeout(resolve, retry === 0 ? 2000 : 5000))
    outcome = await attempt()
  }
  return outcome
}

/** Fields the website's report form expects, so the mail reads like the site's own. */
function siteReportFields(description: string, extra: {
  email?: string
  language?: string
  screenshotData?: string
  attachments?: Array<{ name: string; type: string; data: string }>
}): Record<string, unknown> {
  return {
    name: 'SymCad',
    // The site requires an address; without the user's own, our mailbox is used
    // so the message is never refused.
    email: extra.email?.trim() || REPORT_EMAIL,
    // The site stores 12 000 characters; staying just below keeps the tail
    // (machine details and the last failure) from being cut off mid-line.
    description: description.slice(0, 11_500),
    category: 'app',
    os: `${os.type()} ${os.release()}`,
    version: app.getVersion(),
    // The desktop app gets a higher report limit than the public web form;
    // testing a few reports in a row must not end in HTTP 429.
    client: 'symcad-app',
    screenshotData: extra.screenshotData ?? '',
    attachments: extra.attachments ?? [],
    website: '',
    consent: true,
    lang: extra.language || 'lv',
  }
}

/**
 * The website accepts one screenshot and compresses its own uploads to a
 * 1600 px JPEG. Sending the raw window PNG (often several megabytes) made the
 * mailer refuse the whole report, so the same compression is applied here.
 */
async function siteScreenshot(folder: string): Promise<string | undefined> {
  try {
    const png = await readFile(join(folder, 'window.png'))
    const image = nativeImage.createFromBuffer(png)
    if (image.isEmpty()) return undefined
    const size = image.getSize()
    const max = 1600
    const scale = Math.min(1, max / Math.max(size.width, size.height))
    const resized = scale < 1
      ? image.resize({ width: Math.round(size.width * scale), height: Math.round(size.height * scale), quality: 'good' })
      : image
    const jpeg = resized.toJPEG(82)
    // Stay well below the site's 6 MB image limit even after base64 inflates it.
    if (!jpeg.byteLength || jpeg.byteLength > 5_500_000) return undefined
    return `data:image/jpeg;base64,${jpeg.toString('base64')}`
  } catch {
    return undefined
  }
}

/**
 * Read the bundle files as base64 for the website API, which attaches them to
 * the support e-mail. The per-file and total caps keep the request below the
 * server's 48 MB body limit even after base64 adds 33%.
 */
async function siteAttachments(folder: string, files: string[]): Promise<{ attachments: Array<{ name: string; type: string; data: string }>; skipped: string[] }> {
  const attachments: Array<{ name: string; type: string; data: string }> = []
  const skipped: string[] = []
  let total = 0
  for (const file of files) {
    if (file === 'window.png' || file === 'report.txt' || file === 'report.json') continue
    const type = REPORT_ATTACHMENT_TYPES[file.split('.').pop()?.toLowerCase() ?? ''] ?? 'application/octet-stream'
    try {
      const bytes = await readFile(join(folder, file))
      if (bytes.byteLength > 12 * 1024 * 1024) {
        skipped.push(`${file} (${Math.round(bytes.byteLength / 1024 / 1024)} MB, too large)`)
        continue
      }
      total += bytes.byteLength
      if (total > 30 * 1024 * 1024) {
        skipped.push(`${file} (report too large)`)
        continue
      }
      attachments.push({ name: file, type, data: bytes.toString('base64') })
    } catch {
      skipped.push(`${file} (unreadable)`)
    }
  }
  return { attachments, skipped }
}

/** Upload the files that are not already part of the message body. */
async function deliverReport(endpoint: string, subject: string, text: string, folder: string, files: string[], meta: { email?: string; language?: string } = {}): Promise<{ delivery: ProblemReportDelivery; detail?: string }> {
  // The SymCad website takes one screenshot inline plus base64 attachments;
  // its mailer puts both into the support e-mail.
  if (isSiteEndpoint(endpoint)) {
    const screenshotData = files.includes('window.png') ? await siteScreenshot(folder) : undefined
    const { attachments, skipped } = await siteAttachments(folder, files)
    const note = skipped.length ? `\r\n\r\n---\r\nNot attached (kept in the local report folder):\r\n${skipped.join('\r\n')}` : ''
    return deliverJson(endpoint, () => siteReportFields(`${text}${note}`, {
      email: meta.email,
      language: meta.language,
      screenshotData,
      attachments,
    }))
  }
  const blobs: Array<{ name: string; type: string; bytes: Buffer }> = []
  for (const file of files) {
    const type = REPORT_ATTACHMENT_TYPES[file.split('.').pop()?.toLowerCase() ?? '']
    if (!type) continue
    try {
      blobs.push({ name: file, type, bytes: await readFile(join(folder, file)) })
    } catch { /* an optional attachment must not block the report */ }
  }
  return deliverForm(endpoint, () => {
    const form = new FormData()
    form.append('_subject', subject)
    form.append('_captcha', 'false')
    form.append('_template', 'table')
    form.append('message', text)
    for (const blob of blobs) form.append('attachment', new Blob([new Uint8Array(blob.bytes)], { type: blob.type }), blob.name)
    return form
  })
}

interface CollectedReport {
  ok: boolean
  folder?: string
  files?: string[]
  detail?: string
  stamp?: string
  /** Visible report text; also the WhatsApp message body. */
  reportText?: string
}

/**
 * Write the whole report bundle (screenshot, project, machine info, report.txt
 * and report.json) into its own folder. Both channels share it, so a report is
 * never lost even when the chosen channel cannot deliver.
 */
async function collectProblemReport(request: ProblemReportRequest): Promise<CollectedReport> {
  const fields = request?.fields
  if (!fields || typeof fields.happened !== 'string' || !fields.happened.trim()) {
    return { ok: false, detail: 'empty' }
  }
  const trimmed = (value: unknown, limit = REPORT_TEXT_LIMIT) => typeof value === 'string' ? value.slice(0, limit) : ''
  const attachments = {
    screenshots: Boolean(request.attachments?.screenshots),
    lastFailure: Boolean(request.attachments?.lastFailure),
    project: Boolean(request.attachments?.project),
    machine: Boolean(request.attachments?.machine),
  }
  const stamp = reportStamp()
  const folder = join(reportsRoot(), stamp)
  const files: string[] = []
  try {
    await mkdir(folder, { recursive: true })
  } catch (error) {
    logger.error('Problem report folder could not be created', error)
    return { ok: false, detail: 'folder' }
  }
  /** Write one bundle file; a failed optional attachment must not fail the report. */
  const store = async (name: string, data: string | Buffer) => {
    try {
      await writeFile(join(folder, name), data)
      files.push(name)
    } catch (error) {
      logger.warn('Problem report could not store a file', { name, error })
    }
  }

  if (attachments.screenshots) {
    const win = currentWindow()
    if (win) {
      try { await store('window.png', (await win.webContents.capturePage()).toPNG()) }
      catch (error) { logger.warn('Report screenshot failed', error) }
    }
  }
  const lastFailure = attachments.lastFailure ? trimmed(request.lastFailure, 200_000) : ''
  if (lastFailure.trim()) await store('last-failure.txt', lastFailure)
  const projectContents = attachments.project && typeof request.project?.contents === 'string' ? request.project.contents : ''
  const projectName = projectContents.trim()
    ? safeReportFileName(request.project?.name || request.documentName || 'project.symcad')
    : undefined
  if (projectName) await store(projectName, projectContents)

  let machineInfo: MachineInfoInput | undefined
  if (attachments.machine) {
    machineInfo = collectMachineInfo()
    await store('machine-info.txt', buildMachineInfo(machineInfo))
    const logPath = join(app.getPath('userData'), 'symcad-app.log')
    if (existsSync(logPath)) {
      try { await store('symcad-app.log', await readFile(logPath)) }
      catch { /* the log is optional */ }
    }
  }

  const report: ProblemReportRequest = {
    fields: {
      happened: trimmed(fields.happened),
      expected: trimmed(fields.expected),
      steps: trimmed(fields.steps),
      contact: trimmed(fields.contact, 320),
    },
    attachments,
    documentName: request.documentName,
    appVersion: request.appVersion,
    language: request.language,
    endpoint: request.endpoint,
    group: request.group,
  }
  const listed = [...files, 'report.txt', 'report.json']
  const body = buildReportText({ request: report, stamp, files: listed, machineInfo })
  // The e-mail body should carry the failure text itself: the website mailer
  // only takes one screenshot, so an attached last-failure.txt would otherwise
  // never reach support.
  const reportText = lastFailure.trim()
    ? `${body}\r\n\r\n---\r\nLast failure\r\n${lastFailure.trim().slice(0, 12_000)}`
    : body
  await store('report.txt', reportText)
  await store('report.json', JSON.stringify({
    stamp,
    fields: report.fields,
    attachments,
    files: listed,
    project: projectName,
    machineInfo,
    documentName: report.documentName,
    appVersion: report.appVersion,
    language: report.language,
  }, null, 2))
  if (!files.includes('report.txt') || !files.includes('report.json')) return { ok: false, folder, detail: 'write' }
  return { ok: true, folder, files, stamp, reportText }
}

ipcMain.handle('problem:submit', async (_event, request: ProblemReportRequest): Promise<ProblemReportResult> => {
  const collected = await collectProblemReport(request)
  if (!collected.ok) return { ok: false, folder: collected.folder, detail: collected.detail }
  const folder = collected.folder as string
  const files = collected.files ?? []
  const reportText = collected.reportText ?? ''
  logger.info('Problem report collected', { folder, files, sending: request.send !== false })
  if (request.send === false) return { ok: true, folder, files, delivery: 'saved', channel: 'email' }

  // The body already contains the report and machine details, so only the real
  // attachments are uploaded.
  const attachable = files.filter((file) => !['report.txt', 'report.json', 'machine-info.txt'].includes(file))
  const endpoint = reportEndpoint(request.endpoint)
  const outcome = await deliverReport(endpoint, `SymCad problem report ${collected.stamp}`, reportText, folder, attachable, {
    email: request.fields?.contact,
    language: request.language,
  })
  logger[outcome.delivery === 'sent' ? 'info' : 'warn']('Problem report delivery', {
    folder, delivery: outcome.delivery, detail: outcome.detail, host: new URL(endpoint).host,
  })
  return { ok: true, folder, files, delivery: outcome.delivery, detail: outcome.detail, channel: 'email' }
})

/**
 * WhatsApp group channel. The relay needs a one-time activation of the mailbox,
 * which made "send by e-mail" look broken; the group always works. The bundle
 * is written first (attachments stay available), the report text is copied so
 * the user can paste it into the group, and the group is opened in the browser.
 */
ipcMain.handle('problem:whatsapp', async (_event, request: ProblemReportRequest): Promise<ProblemReportResult> => {
  const collected = await collectProblemReport(request)
  if (!collected.ok) return { ok: false, folder: collected.folder, detail: collected.detail }
  const group = reportGroupUrl(request?.group, REPORT_WHATSAPP)
  let copied = false
  try {
    clipboard.writeText(collected.reportText ?? '')
    copied = true
  } catch (error) {
    logger.warn('Problem report text could not be copied', error)
  }
  // Automation must not open a real browser window; the probe sets this.
  let opened = false
  if (process.env.SYMCAD_NO_BROWSER !== '1') {
    try {
      await shell.openExternal(group)
      opened = true
    } catch (error) {
      logger.warn('WhatsApp group could not be opened', error)
    }
  }
  logger.info('Problem report prepared for WhatsApp', {
    folder: collected.folder, host: new URL(group).host, copied, opened,
  })
  return {
    ok: true,
    folder: collected.folder,
    files: collected.files,
    delivery: 'saved',
    channel: 'whatsapp',
    group,
    copied,
    opened,
  }
})

/** Settings → Reports: prove the configured endpoint accepts a message. */
ipcMain.handle('problem:test', async (_event, candidate: unknown) => {
  const endpoint = reportEndpoint(typeof candidate === 'string' ? candidate : '')
  if (isSiteEndpoint(endpoint)) {
    const outcome = await deliverJson(endpoint, () => siteReportFields(
      `SymCad ${app.getVersion()} delivery test at ${new Date().toISOString()}`,
      { email: REPORT_EMAIL, language: app.getLocale() },
    ))
    logger.info('Problem report connection test', { host: new URL(endpoint).host, delivery: outcome.delivery, detail: outcome.detail })
    return outcome
  }
  const outcome = await deliverForm(endpoint, () => {
    const form = new FormData()
    form.append('_subject', 'SymCad connection test')
    form.append('_captcha', 'false')
    form.append('message', `SymCad ${app.getVersion()} delivery test at ${new Date().toISOString()}`)
    return form
  })
  logger.info('Problem report connection test', { host: new URL(endpoint).host, delivery: outcome.delivery, detail: outcome.detail })
  return outcome
})

ipcMain.handle('problem:open-folder', async (_event, folder: unknown) => {
  if (typeof folder !== 'string') return false
  // Only folders inside the report root may be opened; `relative` rejects
  // paths that climb out with `..` or point elsewhere on the disk.
  const inside = relative(reportsRoot(), folder)
  if (!inside || inside.startsWith('..') || isAbsolute(inside)) return false
  const error = await shell.openPath(folder)
  return error === ''
})

ipcMain.handle('file:export', async (_event, request: { data: string; encoding?: 'utf8' | 'base64'; suggestedName?: string; title?: string }) => {
  const safeName = (request.suggestedName || 'symcad-export.txt').replace(/[\\/:*?"<>|]+/g, '-').trim() || 'symcad-export.txt'
  const payload = request.encoding === 'base64' ? Buffer.from(request.data, 'base64') : request.data
  // Automated end-to-end runs cannot answer a native folder picker, so an
  // explicit test directory (never set by the app itself) writes straight there.
  const testFolder = process.env.SYMCAD_TEST_EXPORT_DIR
  if (testFolder) {
    const target = uniqueExportPath(testFolder, safeName)
    await writeFile(target, payload)
    logger.info('Export written into the test folder', { filePath: target })
    return { canceled: false, filePath: target }
  }
  const suggested = defaultFolder()
  const extension = safeName.includes('.') ? safeName.slice(safeName.lastIndexOf('.')) : ''
  const ext = extension.replace('.', '').toLowerCase()
  const filters = ext
    ? [{ name: mainExportFilterName(uiLanguage, ext), extensions: [ext] }, { name: mt(uiLanguage, 'filter.allFiles'), extensions: ['*'] }]
    : undefined
  logger.info('Export requested', { title: request.title, suggestedName: safeName, bytes: payload.length, suggested })
  const writeExport = async (target: string): Promise<{ canceled: false; filePath?: string; message?: string }> => {
    try {
      await writeFile(target, payload)
      logger.info('Export saved into the chosen path', { filePath: target, bytes: payload.length })
      return { canceled: false, filePath: target }
    } catch (error) {
      const code = error instanceof Error && 'code' in error ? (error as NodeJS.ErrnoException).code ?? '' : ''
      const reason = error instanceof Error ? `${code} ${error.message}`.trim() : String(error)
      logger.warn('The chosen path refused the export; delivering into project data', { target, reason })
      try {
        return await saveIntoProjectData(safeName, payload, { requestedFolder: dirname(target), reason })
      } catch (second) {
        logger.error('Delivering the export into project data failed', second)
        return { canceled: false, message: mt(uiLanguage, 'save.failedGeneric') }
      }
    }
  }
  // Standard Save As dialog: the user can pick Downloads, Desktop or any other
  // folder and the file name in one step.
  try {
    const saved = await dialog.showSaveDialog(currentWindow(), {
      title: request.title ? `${request.title} — ${mt(uiLanguage, 'export.saveAs')}` : mt(uiLanguage, 'export.saveAs'),
      defaultPath: join(suggested, safeName),
      buttonLabel: mt(uiLanguage, 'action.save'),
      filters,
      properties: ['createDirectory', 'showOverwriteConfirmation'],
    })
    if (saved.canceled || !saved.filePath) {
      logger.info('Export dialog canceled', { title: request.title, suggested })
      return { canceled: true }
    }
    let target = saved.filePath
    if (extension && !target.toLowerCase().endsWith(extension.toLowerCase())) target = `${target}${extension}`
    rememberFolder(dirname(target))
    return await writeExport(target)
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error)
    logger.warn('Export Save As dialog failed; falling back to the folder picker', { reason })
  }
  // Fallback: folder picker, then write the file ourselves.
  let picked
  try {
    picked = await dialog.showOpenDialog(currentWindow(), {
      title: request.title
        ? mt(uiLanguage, 'export.chooseFolderTitle', { title: request.title })
        : mt(uiLanguage, 'export.chooseFolder'),
      defaultPath: suggested,
      buttonLabel: mt(uiLanguage, 'action.saveInThisFolder'),
      properties: ['openDirectory', 'createDirectory'],
    })
  } catch (error) {
    // A broken shell dialog must not cost the export: deliver it instead.
    const reason = error instanceof Error ? error.message : String(error)
    logger.warn('Export folder picker failed; delivering into project data', { reason })
    return saveIntoProjectData(safeName, payload, { reason })
  }
  if (picked.canceled || !picked.filePaths[0]) {
    logger.info('Export folder picker canceled', { title: request.title, suggested })
    return { canceled: true }
  }
  const folder = picked.filePaths[0]
  rememberFolder(folder)
  logger.info('Export folder chosen', { folder, file: safeName })
  const target = uniqueExportPath(folder, safeName)
  return await writeExport(target)
})
/**
 * Tutorial truck model parts. The STL files are downloadable content: they are
 * not packed into the app, but fetched from the release assets and cached in
 * the user profile. In an unpackaged development run the source folder
 * `content/models/truck` is used so the model works without a release.
 */
ipcMain.handle('models:truck', async (_event, file: unknown) => {
  if (typeof file !== 'string') return { ok: false, error: 'unknown-model' }
  return loadTutorialModel({
    file,
    version: app.getVersion(),
    cacheDir: join(app.getPath('userData'), 'models', 'truck'),
    localDir: app.isPackaged ? undefined : join(app.getAppPath(), 'content', 'models', 'truck'),
    baseUrl: process.env.SYMCAD_MODELS_BASE_URL?.trim() || undefined,
    fetchImpl: (url, init) => net.fetch(url, init) as unknown as Promise<Response>,
  })
})

ipcMain.handle('mesh:open', async () => {
  const result = await dialog.showOpenDialog(currentWindow(), {
    title: mt(uiLanguage, 'dialog.importMeshTitle'),
    defaultPath: defaultFolder(),
    properties: ['openFile'],
    filters: [
      { name: mt(uiLanguage, 'filter.meshModels'), extensions: ['stl', 'obj', 'ply', 'glb', 'gltf', '3mf', 'step', 'stp', 'iges', 'igs'] },
      { name: mt(uiLanguage, 'filter.allFiles'), extensions: ['*'] },
    ],
  })
  if (result.canceled || !result.filePaths[0]) return { canceled: true }
  const filePath = result.filePaths[0]
  rememberFolder(dirname(filePath))
  const fileName = filePath.split(/[\\/]/).pop() ?? 'mesh.stl'
  const buffer = await readFile(filePath)
  return { canceled: false, filePath, fileName, dataBase64: buffer.toString('base64') }
})

ipcMain.handle('library:status', async () => {
  const file = libraryFile()
  for (const candidate of [file, join(app.getPath('userData'), 'library.json')]) {
    try {
      const info = await stat(candidate)
      return { file: candidate, exists: true, size: info.size }
    } catch { /* next */ }
  }
  return { file, exists: false, size: 0 }
})
ipcMain.handle('library:load', async (): Promise<LibraryData> => {
  const candidates = [libraryFile(), join(app.getPath('userData'), 'library.json')]
  for (const candidate of candidates) {
    try {
      const raw = await readFile(candidate, 'utf8')
      const parsed = JSON.parse(raw) as Partial<LibraryData>
      return {
        version: 1,
        categories: Array.isArray(parsed.categories) ? parsed.categories : [],
        items: Array.isArray(parsed.items) ? parsed.items : [],
      }
    } catch { /* try the next location */ }
  }
  return { version: 1, categories: [], items: [] }
})
ipcMain.handle('library:save', async (_event, data: LibraryData) => {
  try {
    const folder = dataFolder()
    await mkdir(folder, { recursive: true })
    await writeFile(libraryFile(), JSON.stringify(data), 'utf8')
    return { success: true }
  } catch (error) {
    logger.error('Saving the part library failed', error)
    return { success: false, message: mt(uiLanguage, 'library.saveFailed') }
  }
})

ipcMain.handle('autosave:save', async (_event, request: SaveAutosaveRequest) => {
  try {
    const folder = autosaveFolder()
    await mkdir(folder, { recursive: true })
    await writeFile(join(folder, 'latest.symcad'), request.contents, 'utf8')
    const limit = Math.max(0, Math.min(50, Math.trunc(request.historyLimit ?? 10)))
    if (limit === 0) return true
    const history = autosaveHistoryFolder()
    await mkdir(history, { recursive: true })
    const stamp = new Date().toISOString().replace(/[:.]/g, '-')
    await writeFile(join(history, `auto-${stamp}.symcad`), request.contents, 'utf8')
    const files = (await readdir(history)).filter((file) => file.endsWith('.symcad')).sort()
    for (const stale of files.slice(0, Math.max(0, files.length - limit))) {
      await unlink(join(history, stale)).catch(() => undefined)
    }
    return true
  } catch (error) {
    logger.error('Autosave failed', error)
    return false
  }
})
ipcMain.handle('autosave:read', async (_event, file?: string) => {
  try {
    let path = join(autosaveFolder(), 'latest.symcad')
    if (typeof file === 'string' && /^[A-Za-z0-9._-]+\.symcad$/.test(file)) path = join(autosaveHistoryFolder(), file)
    const contents = await readFile(path, 'utf8')
    const info = await stat(path).catch(() => undefined)
    return { contents, savedAt: info?.mtimeMs }
  } catch {
    return {}
  }
})
ipcMain.handle('autosave:list', async (): Promise<AutosaveEntry[]> => {
  const folder = autosaveHistoryFolder()
  try {
    const names = (await readdir(folder)).filter((file) => /^auto-.*\.symcad$/.test(file))
    const entries = await Promise.all(names.map(async (file) => {
      const info = await stat(join(folder, file)).catch(() => undefined)
      return { file, savedAt: info?.mtimeMs ?? 0, size: info?.size ?? 0 }
    }))
    return entries.sort((left, right) => right.savedAt - left.savedAt).slice(0, 30)
  } catch {
    return []
  }
})

ipcMain.handle('settings:open-json', async () => {
  const result = await dialog.showOpenDialog(currentWindow(), {
    title: mt(uiLanguage, 'dialog.openJsonTitle'),
    defaultPath: defaultFolder(),
    properties: ['openFile'],
    filters: [{ name: 'JSON', extensions: ['json'] }, { name: mt(uiLanguage, 'filter.allFiles'), extensions: ['*'] }],
  })
  if (result.canceled || !result.filePaths[0]) return { canceled: true }
  const filePath = result.filePaths[0]
  rememberFolder(dirname(filePath))
  return { canceled: false, filePath, contents: await readFile(filePath, 'utf8') }
})
ipcMain.handle('settings:save-json', async (_event, request: { contents: string; suggestedName?: string }) => {
  const result = await dialog.showSaveDialog(currentWindow(), {
    title: mt(uiLanguage, 'dialog.saveJsonTitle'),
    defaultPath: join(defaultFolder(), request.suggestedName || 'symcad-settings.json'),
    filters: [{ name: 'JSON', extensions: ['json'] }],
  })
  if (result.canceled || !result.filePath) return { canceled: true }
  rememberFolder(dirname(result.filePath))
  const saved = await writeFileWithFallback(result.filePath, request.contents)
  return { canceled: false, filePath: saved.path, message: saved.fallback ? mt(uiLanguage, 'theme.writeFallback', { path: saved.path }) : undefined }
})
ipcMain.handle('app:open-folder', async (_event, kind: AppFolder) => {
  // "Documents" means the folder designs are actually saved in (the remembered
  // one, or Documents on a fresh profile), not the system Documents folder that
  // usually holds nothing from SymCad.
  const target = kind === 'documents' ? defaultFolder() : app.getPath('userData')
  try { await mkdir(target, { recursive: true }) } catch { /* shell.openPath reports it */ }
  const error = await shell.openPath(target)
  if (error) logger.warn('Opening the folder failed', { target, error })
  return error === ''
})
ipcMain.handle('app:set-ui-zoom', (_event, factor: number) => {
  const window = currentWindow()
  const safe = Math.min(1.35, Math.max(0.75, Number.isFinite(factor) ? factor : 1))
  window.webContents.setZoomFactor(safe)
})
ipcMain.handle('window:minimize', () => currentWindow().minimize())
ipcMain.handle('window:toggle-maximize', () => {
  const window = currentWindow()
  if (window.isMaximized()) window.unmaximize()
  else window.maximize()
})
ipcMain.handle('window:set-maximized', (_event, maximized: boolean) => {
  const window = currentWindow()
  if (maximized) window.maximize()
  else window.unmaximize()
})
ipcMain.handle('window:close', () => currentWindow().close())
ipcMain.handle('app:quit', () => { app.quit() })
ipcMain.handle('app:set-log-level', (_event, level: LogLevelName) => { setLogLevel(level) })
ipcMain.handle('app:log', (_event, entry: { message?: string; data?: Record<string, unknown> }) => {
  if (!entry || typeof entry.message !== 'string' || !entry.message) return
  logger.info(entry.message.slice(0, 220), entry.data)
})
ipcMain.handle('app:set-devtools', (_event, enabled: boolean) => { devToolsEnabled = Boolean(enabled) })
ipcMain.handle('app:set-language', (_event, language: unknown) => { setUiLanguage(language) })
ipcMain.handle('telemetry:get-enabled', () => getTelemetryEnabled())
ipcMain.handle('telemetry:set-enabled', (_event, enabled: unknown) => { setTelemetryEnabled(Boolean(enabled)) })
ipcMain.on('telemetry:feature', (_event, key: unknown) => { trackTelemetryFeature(key) })

app.whenReady().then(() => {
  if (quitForExistingInstance || applyUpdateMode) return
  startupTrace('app ready')
  logger.info('SymCad application ready', {
    version: app.getVersion(),
    platform: process.platform,
    gpuMode,
  })
  captureDocumentArgument()
  loadUiLanguage()
  // Anonymous usage statistics: counted in the main process and reported to
  // symcad.id.lv; Settings → Privacy can switch them off at any time.
  startTelemetry({ folder: dataFolder(), getLanguage: () => uiLanguage })
  applyApplicationMenu()
  createWindow()
  // Background update check: reads the public download release, downloads the
  // file for this machine and offers a restart. Settings → Updates can turn it
  // off; the manual button keeps working either way.
  startAutoUpdate()
  // A background rebuild (SymCad.bat) can replace out\ while this copy runs.
  // Recording its work here makes the "restart into the new build" talk happen
  // on its own, instead of waiting for a second launch to notice it.
  const rebuildPoll = setInterval(() => offerRestartForNewBuild(), 8000)
  const stopRebuildPoll = () => clearInterval(rebuildPoll)
  mainWindow?.once('closed', stopRebuildPoll)
  app.on('window-all-closed', stopRebuildPoll)
  if (!app.isPackaged) {
    // Older shortcuts pointed straight at electron.exe, which skipped the build
    // and kept launching stale code. Check the actual target and rewrite only a
    // stale link: reading two .lnk files is cheap, rewriting them on every start
    // is what used to block startup for a second.
    try {
      const details = shortcutDetails()
      const shortcuts = [
        join(app.getPath('desktop'), 'SymCad.lnk'),
        join(app.getPath('appData'), 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'SymCad.lnk'),
        join(dataFolder(), 'SymCad.lnk'),
      ]
      for (const target of shortcuts) {
        if (!existsSync(target)) continue
        try {
          const current = shell.readShortcutLink(target)
          if (current.target !== details.target || current.args !== details.args) writeShortcut(target)
        } catch {
          // A link owned by another profile or removed while starting is skipped.
        }
      }
    } catch {
      // Shortcut repair is optional; the app still starts.
    }
  }
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow() })
})

/**
 * A crashed renderer used to leave an empty window on screen with nothing in
 * the log but an error line, which is what "the program opens but nothing works"
 * looked like. Reload once or twice, so a transient Chromium crash recovers by
 * itself instead of forcing the user to close and start the app again.
 */
let rendererRestarts = 0
app.on('render-process-gone', (_event, _contents, details) => {
  logger.error('Renderer process exited', details)
  if (quitForExistingInstance || !mainWindow || mainWindow.isDestroyed()) return
  if (rendererRestarts >= 2) {
    logger.error('Renderer kept crashing; giving up on automatic reload')
    return
  }
  rendererRestarts += 1
  startupTrace(`renderer restart ${rendererRestarts}`)
  setTimeout(() => {
    if (!mainWindow || mainWindow.isDestroyed()) return
    logger.warn('Reloading the renderer after a crash', { attempt: rendererRestarts })
    mainWindow.webContents.reload()
  }, 400)
})
app.on('child-process-gone', (_event, details) => {
  if (applyUpdateMode) return
  logger.error('Child process exited', details)
  if (details.type !== 'GPU') return
  // Escalate the next start: hardware → software → single process.
  if (gpuMode === 'hardware') persistGpuMode('software')
  else if (gpuMode === 'software') persistGpuMode('single')
  logger.warn('GPU process failed; the next start will use a safer graphics mode', { gpuMode })
})
app.on('window-all-closed', () => { logger.info('All windows closed'); if (!applyUpdateMode && process.platform !== 'darwin') app.quit() })
