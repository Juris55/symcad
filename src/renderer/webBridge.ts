/**
 * Browser bridge for the web build.
 *
 * Electron supplies `window.symcad` from the preload script. The browser has no
 * preload, so this module installs a small replacement that uses the browser's
 * own tools: file inputs for opening, downloads for saving, and localStorage
 * for the library and autosave. Desktop-only calls report a safe failure
 * instead of crashing the renderer.
 */
import type { LibraryData, OpenFileResult, SaveFileResult, SymCadBridge, TutorialModelResult } from '../shared/ipc'
import { TRUCK_MODEL_FILES, tutorialModelUrl } from '../shared/ipc'
import { APP_VERSION } from './utils/appVersion'

const LIBRARY_KEY = 'symcad-web-library'
const AUTOSAVE_KEY = 'symcad-web-autosave'
const AUTOSAVE_HISTORY_KEY = 'symcad-web-autosave-history'
const AUTOSAVE_COPY_PREFIX = 'symcad-web-autosave-copy:'
const AUTOSAVE_FILE = /^[A-Za-z0-9._-]+\.symcad$/

const defaultLibrary = (): LibraryData => ({
  version: 1,
  categories: [{ id: 'general', name: 'General' }],
  items: [],
})

function downloadBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = name
  anchor.style.display = 'none'
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** Same name cleanup as the desktop save dialogs: browser downloads cannot
 *  take path separators or reserved Windows characters. */
function safeFileName(suggestedName: string | undefined, fallback: string): string {
  return (suggestedName || fallback).replace(/[\\/:*?"<>|]+/g, '-').trim() || fallback
}

function saveText(contents: string, suggestedName?: string, fallback = 'symcad.txt'): SaveFileResult {
  const name = safeFileName(suggestedName, fallback)
  downloadBlob(new Blob([contents], { type: 'application/octet-stream' }), name)
  return { canceled: false, filePath: name }
}

function fromBase64(data: string): Uint8Array {
  const binary = atob(data)
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index)
  return bytes
}

function toBase64(bytes: Uint8Array): string {
  let binary = ''
  const chunk = 0x8000
  for (let offset = 0; offset < bytes.length; offset += chunk) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunk))
  }
  return btoa(binary)
}

type PickedFile = OpenFileResult & { fileName?: string; dataUrl?: string; dataBase64?: string }

function pickFile(accept: string, as: 'text' | 'dataUrl' | 'base64'): Promise<PickedFile> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = accept
    input.style.display = 'none'
    document.body.appendChild(input)
    let settled = false
    const done = (result: PickedFile) => {
      if (settled) return
      settled = true
      input.remove()
      resolve(result)
    }
    const fail = (error: unknown) => {
      if (settled) return
      settled = true
      input.remove()
      reject(error instanceof Error ? error : new Error(String(error)))
    }
    input.onchange = () => {
      const file = input.files?.[0]
      if (!file) {
        done({ canceled: true })
        return
      }
      if (as === 'text') {
        void file.text()
          .then((contents) => done({ canceled: false, filePath: file.name, contents }))
          .catch(fail)
        return
      }
      const reader = new FileReader()
      reader.onload = () => {
        const value = typeof reader.result === 'string' ? reader.result : ''
        const base = { canceled: false, filePath: file.name, fileName: file.name }
        if (as === 'dataUrl') done({ ...base, dataUrl: value })
        else done({ ...base, dataBase64: value.split(',').pop() ?? '' })
      }
      reader.onerror = () => fail(reader.error ?? new Error('file read failed'))
      reader.readAsDataURL(file)
    }
    input.oncancel = () => done({ canceled: true })
    window.addEventListener('focus', () => {
      window.setTimeout(() => {
        if (!input.files || input.files.length === 0) done({ canceled: true })
      }, 600)
    }, { once: true })
    input.click()
  })
}

async function readCachedModel(url: string): Promise<Uint8Array | null> {
  try {
    if (!('caches' in window)) return null
    const cache = await caches.open('symcad-models')
    const cached = await cache.match(url)
    if (!cached) return null
    const bytes = new Uint8Array(await cached.arrayBuffer())
    return bytes.length ? bytes : null
  } catch {
    // Cache storage can be unavailable in private mode; download instead.
    return null
  }
}

async function cacheModel(url: string, bytes: Uint8Array): Promise<void> {
  try {
    if (!('caches' in window)) return
    const cache = await caches.open('symcad-models')
    await cache.put(url, new Response(bytes.slice().buffer, { headers: { 'Content-Type': 'application/octet-stream' } }))
  } catch {
    // The bytes are still usable even when the cache write fails.
  }
}

async function loadTutorialBytes(file: string): Promise<TutorialModelResult> {
  if (!(TRUCK_MODEL_FILES as readonly string[]).includes(file)) return { ok: false, error: 'unknown-model' }
  const url = tutorialModelUrl(file, APP_VERSION)
  const cached = await readCachedModel(url)
  if (cached) return { ok: true, dataBase64: toBase64(cached), source: 'cache' }
  try {
    const response = await fetch(url)
    if (!response.ok) return { ok: false, error: `http-${response.status}` }
    const bytes = new Uint8Array(await response.arrayBuffer())
    if (!bytes.length) return { ok: false, error: 'empty-file' }
    await cacheModel(url, bytes)
    return { ok: true, dataBase64: toBase64(bytes), source: 'download' }
  } catch (error) {
    return { ok: false, error: String((error as Error)?.message ?? error).slice(0, 200) }
  }
}

interface AutosaveHistoryRef {
  file: string
  savedAt: number
}

interface AutosaveRecord {
  /** Contents are stored here only for a latest copy without history. */
  contents?: string
  /** History copy that holds the latest contents. */
  file?: string
  savedAt?: number
}

function readAutosaveRecord(): AutosaveRecord {
  try {
    const raw = localStorage.getItem(AUTOSAVE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as Partial<AutosaveRecord>
    const savedAt = typeof parsed.savedAt === 'number' ? parsed.savedAt : undefined
    if (typeof parsed.contents === 'string') return { contents: parsed.contents, savedAt }
    if (typeof parsed.file === 'string' && AUTOSAVE_FILE.test(parsed.file)) return { file: parsed.file, savedAt }
    return {}
  } catch {
    return {}
  }
}

/** The history index holds only file names and times; contents live in copy keys. */
function readAutosaveHistory(): AutosaveHistoryRef[] {
  try {
    const raw = localStorage.getItem(AUTOSAVE_HISTORY_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return []
    return parsed.filter((entry): entry is AutosaveHistoryRef => {
      if (!entry || typeof entry !== 'object') return false
      const value = entry as Partial<AutosaveHistoryRef>
      return typeof value.file === 'string' && AUTOSAVE_FILE.test(value.file) && typeof value.savedAt === 'number'
    })
  } catch {
    return []
  }
}

function readAutosaveCopy(file: string): string | null {
  try {
    return localStorage.getItem(AUTOSAVE_COPY_PREFIX + file)
  } catch {
    return null
  }
}

function removeAutosaveCopy(file: string): void {
  try {
    localStorage.removeItem(AUTOSAVE_COPY_PREFIX + file)
  } catch { /* ignore */ }
}

function clearAutosaveHistory(): void {
  for (const entry of readAutosaveHistory()) removeAutosaveCopy(entry.file)
  try {
    localStorage.removeItem(AUTOSAVE_HISTORY_KEY)
  } catch { /* ignore */ }
}

function writeAutosaveCopy(file: string, contents: string): boolean {
  try {
    localStorage.setItem(AUTOSAVE_COPY_PREFIX + file, contents)
    return true
  } catch {
    return false
  }
}

function readAutosave(file?: string): { contents?: string; savedAt?: number } {
  if (typeof file === 'string' && AUTOSAVE_FILE.test(file)) {
    const contents = readAutosaveCopy(file)
    if (contents === null) return {}
    const ref = readAutosaveHistory().find((entry) => entry.file === file)
    return { contents, savedAt: ref?.savedAt }
  }
  const record = readAutosaveRecord()
  if (typeof record.file === 'string') {
    const contents = readAutosaveCopy(record.file)
    return contents === null ? {} : { contents, savedAt: record.savedAt }
  }
  return typeof record.contents === 'string' ? { contents: record.contents, savedAt: record.savedAt } : {}
}

/**
 * Store the latest autosave and up to historyLimit history copies. Each copy
 * is stored once; the latest key and the history index hold only references
 * with timestamps. When localStorage is full, the oldest copies are deleted so
 * that the new copy is still kept.
 */
function writeAutosave(contents: string, historyLimit: number | undefined): boolean {
  const now = Date.now()
  const limit = Math.max(0, Math.min(50, Math.trunc(historyLimit ?? 10)))
  try {
    if (limit === 0) {
      const history = readAutosaveHistory()
      while (true) {
        try {
          localStorage.setItem(AUTOSAVE_KEY, JSON.stringify({ contents, savedAt: now }))
          break
        } catch {
          const oldest = history.pop()
          if (!oldest) return false
          removeAutosaveCopy(oldest.file)
          try { localStorage.setItem(AUTOSAVE_HISTORY_KEY, JSON.stringify(history)) } catch { /* ignore */ }
        }
      }
      return true
    }

    const stamp = new Date(now).toISOString().replace(/[:.]/g, '-')
    const file = `auto-${stamp}.symcad`
    const history = readAutosaveHistory().filter((entry) => entry.file !== file)
    while (!writeAutosaveCopy(file, contents)) {
      const oldest = history.pop()
      if (!oldest) {
        // No room for a history copy: keep the newest document as the only autosave.
        clearAutosaveHistory()
        localStorage.setItem(AUTOSAVE_KEY, JSON.stringify({ contents, savedAt: now }))
        return true
      }
      removeAutosaveCopy(oldest.file)
    }
    const kept = [{ file, savedAt: now }, ...history].slice(0, limit)
    for (const stale of history) {
      if (!kept.some((entry) => entry.file === stale.file)) removeAutosaveCopy(stale.file)
    }
    while (true) {
      try {
        localStorage.setItem(AUTOSAVE_KEY, JSON.stringify({ file, savedAt: now }))
        localStorage.setItem(AUTOSAVE_HISTORY_KEY, JSON.stringify(kept))
        return true
      } catch {
        if (kept.length <= 1) {
          // Keep the newest document even when the history index has no room.
          removeAutosaveCopy(file)
          clearAutosaveHistory()
          localStorage.setItem(AUTOSAVE_KEY, JSON.stringify({ contents, savedAt: now }))
          return true
        }
        const dropped = kept.pop()
        if (dropped) removeAutosaveCopy(dropped.file)
      }
    }
  } catch {
    return false
  }
}

const unsupported = 'Šī darbība nav pieejama pārlūka versijā'

const implementation: Partial<SymCadBridge> = {
  isWeb: true,
  getAppVersion: async () => APP_VERSION,
  checkForUpdates: async () => ({ ok: false, current: APP_VERSION, error: 'browser' }),
  setAutoUpdate: async () => undefined,
  setUpdateFeed: async () => false,
  setUpdateChannel: async () => false,
  getUpdateState: async () => null,
  onUpdateEvent: () => () => undefined,
  downloadUpdate: async () => ({ ok: false, error: unsupported }),
  installUpdate: async () => ({ ok: false, error: unsupported }),
  checkUpdateNow: async () => null,
  skipUpdate: async () => false,
  openExternalUrl: async (url: string) => {
    if (!/^https?:\/\//i.test(url)) return false
    window.open(url, '_blank', 'noopener,noreferrer')
    return true
  },
  writeDocumentPath: async () => ({ ok: false, message: unsupported }),
  openDocument: async () => pickFile('.symcad,.json,application/json', 'text'),
  openDocumentPath: async () => ({ canceled: true }),
  takePendingDocument: async () => ({ canceled: true }),
  saveDocument: async (request) => saveText(request.contents, request.suggestedName ?? 'Untitled.symcad'),
  openJson: async () => pickFile('.json,application/json', 'text'),
  saveJson: async (request) => saveText(request.contents, request.suggestedName, 'symcad-settings.json'),
  openTheme: async () => pickFile('.json,application/json', 'text'),
  saveTheme: async (request) => saveText(request.contents, request.suggestedName, 'symcad-theme.json'),
  listIconThemes: async () => [],
  importIconTheme: async () => ({ canceled: true, error: 'browser-unsupported' }),
  openIconThemeFolder: async () => false,
  createDesktopShortcut: async () => ({ success: false, message: unsupported }),
  createStartMenuShortcut: async () => ({ success: false, message: unsupported }),
  submitProblemReport: async () => ({ ok: false, detail: unsupported, delivery: 'offline' }),
  submitProblemReportToWhatsApp: async () => ({ ok: false, detail: unsupported, delivery: 'offline' }),
  openProblemReportFolder: async () => false,
  testProblemReport: async () => ({ delivery: 'offline', detail: unsupported }),
  saveScreenshot: async (request) => {
    const name = safeFileName(request.suggestedName, 'symcad-screenshot.png')
    downloadBlob(new Blob([fromBase64(request.data)], { type: 'image/png' }), name)
    return { canceled: false, filePath: name }
  },
  captureWindowShot: async () => ({ canceled: true }),
  openImage: async () => pickFile('image/*', 'dataUrl'),
  // STEP/IGES share this picker with the mesh formats (see desktop mesh:open).
  openMeshFile: async () => pickFile('.stl,.obj,.3mf,.ply,.glb,.gltf,.step,.stp,.iges,.igs', 'base64'),
  loadTutorialModel: async (file: string) => loadTutorialBytes(file),
  loadLibrary: async () => {
    try {
      const raw = localStorage.getItem(LIBRARY_KEY)
      if (!raw) return defaultLibrary()
      const parsed = JSON.parse(raw) as Partial<LibraryData>
      if (!Array.isArray(parsed.categories) || !Array.isArray(parsed.items)) return defaultLibrary()
      return { version: 1, categories: parsed.categories, items: parsed.items }
    } catch {
      return defaultLibrary()
    }
  },
  saveLibrary: async (data) => {
    try {
      const text = JSON.stringify(data)
      localStorage.setItem(LIBRARY_KEY, text)
      return { success: true, message: `localStorage (${text.length} bytes)` }
    } catch (error) {
      return { success: false, message: String((error as Error)?.message ?? error) }
    }
  },
  libraryStatus: async () => {
    const raw = localStorage.getItem(LIBRARY_KEY) ?? ''
    return { file: 'browser localStorage', exists: Boolean(raw), size: raw.length }
  },
  exportFile: async (request) => {
    if (request.encoding === 'base64') {
      const name = safeFileName(request.suggestedName, 'symcad-export.txt')
      downloadBlob(new Blob([fromBase64(request.data)], { type: 'application/octet-stream' }), name)
      return { canceled: false, filePath: name }
    }
    return saveText(request.data, request.suggestedName, 'symcad-export.txt')
  },
  saveAutosave: async (request) => writeAutosave(request.contents, request.historyLimit),
  readAutosave: async (file?: string) => readAutosave(file),
  listAutosaves: async () => readAutosaveHistory()
    .map((entry) => ({ ...entry, contents: readAutosaveCopy(entry.file) }))
    .filter((entry): entry is AutosaveHistoryRef & { contents: string } => entry.contents !== null)
    .sort((left, right) => right.savedAt - left.savedAt)
    .slice(0, 30)
    .map((entry) => ({
      file: entry.file,
      savedAt: entry.savedAt,
      size: new TextEncoder().encode(entry.contents).length,
    })),
  openAppFolder: async () => false,
  setUiZoom: async () => undefined,
  minimizeWindow: async () => undefined,
  toggleMaximizeWindow: async () => undefined,
  setWindowMaximized: async () => undefined,
  closeWindow: async () => window.close(),
  quitApp: async () => window.close(),
  setLogLevel: async () => undefined,
  setDevTools: async () => undefined,
  setLanguage: async () => undefined,
  telemetryFeature: () => undefined,
  getTelemetryEnabled: async () => false,
  setTelemetryEnabled: async () => undefined,
  log: async (message, data) => {
    if (data) console.debug(`[SymCad] ${message}`, data)
    else console.debug(`[SymCad] ${message}`)
  },
  getDefaultFolder: async () => '',
  chooseDefaultFolder: async () => ({ canceled: true }),
}

/** Install the browser bridge when the Electron preload did not provide one. */
export function installWebBridge(): void {
  if (typeof window === 'undefined' || window.symcad) return
  const fallback = async () => undefined
  const bridge = new Proxy(implementation as SymCadBridge, {
    get(target, property) {
      if (typeof property === 'symbol') return undefined
      if (property in target) return (target as unknown as Record<string, unknown>)[property]
      return fallback
    },
  })
  window.symcad = bridge
}
