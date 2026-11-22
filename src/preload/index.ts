import { contextBridge, ipcRenderer } from 'electron'
import type { SymCadBridge } from '../shared/ipc'
import type { UpdateEvent } from '../shared/update'

const bridge: SymCadBridge = {
  getAppVersion: () => ipcRenderer.invoke('app:version'),
  checkForUpdates: (feed) => ipcRenderer.invoke('app:check-updates', feed),
  setAutoUpdate: (enabled) => ipcRenderer.invoke('app:set-auto-update', enabled),
  setUpdateFeed: (feed) => ipcRenderer.invoke('app:set-update-feed', feed),
  getUpdateState: () => ipcRenderer.invoke('app:update-state'),
  onUpdateEvent: (callback) => {
    const listener = (_event: unknown, payload: UpdateEvent) => callback(payload)
    ipcRenderer.on('update:event', listener)
    return () => ipcRenderer.removeListener('update:event', listener)
  },
  downloadUpdate: () => ipcRenderer.invoke('app:update-download'),
  installUpdate: () => ipcRenderer.invoke('app:update-install'),
  checkUpdateNow: () => ipcRenderer.invoke('app:update-check-now'),
  skipUpdate: (version) => ipcRenderer.invoke('app:update-skip', version),
  openExternalUrl: (url) => ipcRenderer.invoke('app:open-external', url),
  writeDocumentPath: (filePath, contents) => ipcRenderer.invoke('document:write-path', filePath, contents),
  openDocument: () => ipcRenderer.invoke('document:open'),
  openDocumentPath: (filePath) => ipcRenderer.invoke('document:open-path', filePath),
  takePendingDocument: () => ipcRenderer.invoke('document:take-pending'),
  saveDocument: (request) => ipcRenderer.invoke('document:save', request),
  openJson: () => ipcRenderer.invoke('settings:open-json'),
  saveJson: (request) => ipcRenderer.invoke('settings:save-json', request),
  openTheme: () => ipcRenderer.invoke('theme:open'),
  saveTheme: (request) => ipcRenderer.invoke('theme:save', request),
  listIconThemes: () => ipcRenderer.invoke('icons:list-themes'),
  importIconTheme: (sourceDir) => ipcRenderer.invoke('icons:import-theme', sourceDir),
  openIconThemeFolder: () => ipcRenderer.invoke('icons:open-folder'),
  createDesktopShortcut: () => ipcRenderer.invoke('system:create-shortcut'),
  createStartMenuShortcut: () => ipcRenderer.invoke('system:create-start-menu-shortcut'),
  submitProblemReport: (request) => ipcRenderer.invoke('problem:submit', request),
  submitProblemReportToWhatsApp: (request) => ipcRenderer.invoke('problem:whatsapp', request),
  openProblemReportFolder: (folder) => ipcRenderer.invoke('problem:open-folder', folder),
  testProblemReport: (endpoint) => ipcRenderer.invoke('problem:test', endpoint),
  saveScreenshot: (request) => ipcRenderer.invoke('screenshot:save', request),
  captureWindowShot: () => ipcRenderer.invoke('screenshot:window'),
  openImage: () => ipcRenderer.invoke('image:open'),
  openMeshFile: () => ipcRenderer.invoke('mesh:open'),
  loadLibrary: () => ipcRenderer.invoke('library:load'),
  saveLibrary: (data) => ipcRenderer.invoke('library:save', data),
  libraryStatus: () => ipcRenderer.invoke('library:status'),
  exportFile: (request) => ipcRenderer.invoke('file:export', request),
  saveAutosave: (request) => ipcRenderer.invoke('autosave:save', request),
  readAutosave: (file) => ipcRenderer.invoke('autosave:read', file),
  listAutosaves: () => ipcRenderer.invoke('autosave:list'),
  openAppFolder: (kind) => ipcRenderer.invoke('app:open-folder', kind),
  setUiZoom: (factor) => ipcRenderer.invoke('app:set-ui-zoom', factor),
  minimizeWindow: () => ipcRenderer.invoke('window:minimize'),
  toggleMaximizeWindow: () => ipcRenderer.invoke('window:toggle-maximize'),
  setWindowMaximized: (maximized) => ipcRenderer.invoke('window:set-maximized', maximized),
  closeWindow: () => ipcRenderer.invoke('window:close'),
  quitApp: () => ipcRenderer.invoke('app:quit'),
  setLogLevel: (level) => ipcRenderer.invoke('app:set-log-level', level),
  setDevTools: (enabled) => ipcRenderer.invoke('app:set-devtools', enabled),
  log: (message, data) => ipcRenderer.invoke('app:log', { message, data }),
  getDefaultFolder: () => ipcRenderer.invoke('app:get-default-folder'),
  chooseDefaultFolder: () => ipcRenderer.invoke('app:choose-default-folder'),
}

contextBridge.exposeInMainWorld('symcad', bridge)
