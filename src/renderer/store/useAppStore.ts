import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { SupportedLanguage } from '../i18n/resources'
import { DEFAULT_UPDATE_FEED } from '../../shared/ipc'
import type { UpdateChannel } from '../../shared/update'
import { defaultCustomTheme, type CustomTheme, type Theme } from '../themes/types'
import { makeCustomMaterial, type CustomMaterial } from '../features/materials/customMaterials'

export type IconThemeId = string
export type IconColorMode = 'multicolor' | 'custom'
export type IconLabelMode = 'both' | 'icons' | 'labels'
export type MeasurementUnit = 'mm' | 'cm' | 'm' | 'in'
export type PanelDockSide = 'left' | 'right'
export type DockablePanel = 'tree' | 'properties'
export type UiDensity = 'comfortable' | 'compact'
export type ZoomDirection = 'default' | 'reverse'
export type GraphicsQuality = 'fastest' | 'balanced' | 'quality'
export type LayoutPreset = 'default' | 'compact' | 'aiFocused' | 'inspect'
export type LogLevel = 'error' | 'warn' | 'info' | 'debug'
export type ViewportBackground = 'theme' | 'graphite' | 'slate' | 'light'
export type MouseButtonName = 'left' | 'middle' | 'right'
export type RibbonLabelPosition = 'below' | 'right'
export type ColorVisionMode = 'off' | 'protan' | 'deutan' | 'tritan'
export type SectionAxis = 'x' | 'y' | 'z'
export type NavigationPreset = 'symcad' | 'fusion' | 'solidworks' | 'blender' | 'custom'

export interface SettingsProfile {
  id: string
  name: string
  savedAt: number
  settings: Partial<SettingsFields>
}

/** Settings a profile carries: interface, navigation, sketch-independent preferences. */
export const PROFILE_FIELDS: (keyof SettingsFields)[] = [
  'theme', 'customTheme', 'language', 'uiDensity', 'animations', 'fontScale', 'uiScale', 'layoutPreset',
  'treeVisible', 'propertiesVisible', 'treeWidth', 'propertiesWidth', 'treeDock', 'propertiesDock',
  'treeFloating', 'propertiesFloating', 'treeFloatX', 'treeFloatY', 'propertiesFloatX', 'propertiesFloatY',
  'ribbonVisible', 'statusBarVisible', 'viewCubeVisible',
  'iconsEnabled', 'iconTheme', 'iconColorMode', 'iconColor', 'iconLabelMode', 'iconSize', 'iconOrder',
  'hiddenCommands', 'ribbonLabelPosition', 'ribbonShowLabels',
  'gridVisible', 'axesVisible', 'gizmoVisible', 'groundShadow', 'graphicsQuality', 'antialias',
  'zoomDirection', 'zoomToCursor', 'orbitSensitivity', 'gridSpacing', 'viewportBackground', 'showFps',
  'orbitButton', 'panButton', 'statusShowCoords', 'sectionEnabled', 'sectionOffset', 'sectionAxis',
  'sectionFlip', 'fov', 'colorVision', 'scaleBarVisible', 'angleReadoutVisible', 'navigationPreset',
]

export interface RecentFile {
  path: string
  name: string
  openedAt: number
  pinned?: boolean
}

/** Everything the user can tune. Kept separate from actions so a reset can
 *  restore defaults without replacing the store's functions. */
export interface SettingsFields {
  // General
  theme: Theme
  customTheme: CustomTheme
  savedThemes: CustomTheme[]
  language: SupportedLanguage
  measurementUnit: MeasurementUnit
  decimals: number
  angleDecimals: number
  reopenLastDesign: boolean
  startMaximized: boolean
  profiles: SettingsProfile[]
  activeProfile: string
  /** User materials kept in the local material library. */
  customMaterials: CustomMaterial[]
  /** Rebindable keyboard shortcuts; empty uses the defaults. */
  keybindings: Record<string, string>
  // Appearance
  uiDensity: UiDensity
  animations: boolean
  fontScale: number
  uiScale: number
  // Layout
  treeVisible: boolean
  propertiesVisible: boolean
  treeWidth: number
  propertiesWidth: number
  treeDock: PanelDockSide
  propertiesDock: PanelDockSide
  treeFloating: boolean
  propertiesFloating: boolean
  treeFloatX: number
  treeFloatY: number
  propertiesFloatX: number
  propertiesFloatY: number
  ribbonVisible: boolean
  statusBarVisible: boolean
  viewCubeVisible: boolean
  layoutPreset: LayoutPreset
  // Icons
  iconsEnabled: boolean
  iconTheme: IconThemeId
  iconColorMode: IconColorMode
  iconColor: string
  iconLabelMode: IconLabelMode
  iconSize: number
  iconOrder: string[]
  hiddenCommands: string[]
  ribbonLabelPosition: RibbonLabelPosition
  ribbonShowLabels: boolean
  // View
  gridVisible: boolean
  axesVisible: boolean
  gizmoVisible: boolean
  groundShadow: boolean
  graphicsQuality: GraphicsQuality
  antialias: boolean
  zoomDirection: ZoomDirection
  zoomToCursor: boolean
  orbitSensitivity: number
  gridSpacing: number
  viewportBackground: ViewportBackground
  showFps: boolean
  orbitButton: MouseButtonName
  panButton: MouseButtonName
  statusShowCoords: boolean
  sectionEnabled: boolean
  sectionOffset: number
  sectionAxis: SectionAxis
  sectionFlip: boolean
  fov: number
  colorVision: ColorVisionMode
  scaleBarVisible: boolean
  angleReadoutVisible: boolean
  navigationPreset: NavigationPreset
  // Geometry
  tolerance: number
  snapEnabled: boolean
  /** Draw construction lines and points in the sketch. */
  constructionVisible: boolean
  // AI
  aiEnabled: boolean
  aiEndpoint: string
  aiApiKey: string
  aiModel: string
  visionEnabled: boolean
  textToCadEnabled: boolean
  aiTemperature: number
  aiMaxTokens: number
  aiTimeoutSeconds: number
  aiImageTimeoutSeconds: number
  aiStream: boolean
  // Patterns (copies including the original)
  patternLinearCount: number
  patternCircularCount: number
  patternMirrorCount: number
  // Files
  autosaveEnabled: boolean
  autosaveMinutes: number
  autosaveHistory: number
  backupEnabled: boolean
  backupCount: number
  confirmOnExit: boolean
  recentFiles: RecentFile[]
  recentLimit: number
  // Advanced
  logLevel: LogLevel
  devTools: boolean
  /** JSON manifest URL or `github:owner/repo` for the update check. */
  updateFeed: string
  /** Check and download new versions in the background. */
  autoUpdate: boolean
  /** Update channel: stable releases or beta (pre)releases. */
  updateChannel: UpdateChannel
  /** Send anonymous usage statistics to symcad.id.lv (Settings → Privacy). */
  telemetryEnabled: boolean
  /** Form/relay URL for problem reports; empty uses the built-in address. */
  reportEndpoint: string
  /** WhatsApp support group link; empty uses the built-in group. */
  supportWhatsapp: string
  /** Export file-name template, e.g. `{part_number}_rev{revision}`. */
  exportNameTemplate: string
}

export interface AppState extends SettingsFields {
  set: <K extends keyof SettingsFields>(key: K, value: SettingsFields[K]) => void
  setTheme: (theme: Theme) => void
  setCustomTheme: (theme: CustomTheme) => void
  saveCustomTheme: () => void
  applySavedTheme: (index: number) => void
  deleteSavedTheme: (index: number) => void
  setLanguage: (language: SupportedLanguage) => void
  setMeasurementUnit: (unit: MeasurementUnit) => void
  setPanelWidth: (panel: DockablePanel, width: number) => void
  setPanelDock: (panel: DockablePanel, side: PanelDockSide) => void
  togglePanelFloating: (panel: DockablePanel) => void
  setPanelFloatPosition: (panel: DockablePanel, x: number, y: number) => void
  setIconsEnabled: (enabled: boolean) => void
  setIconTheme: (theme: IconThemeId) => void
  setIconColorMode: (mode: IconColorMode) => void
  setIconColor: (color: string) => void
  setIconLabelMode: (mode: IconLabelMode) => void
  setIconOrder: (order: string[]) => void
  toggleHiddenCommand: (name: string) => void
  resetIconOrder: () => void
  addRecentFile: (file: { path: string; name: string }) => void
  toggleRecentPin: (path: string) => void
  removeRecentFile: (path: string) => void
  clearRecentFiles: () => void
  applyLayoutPreset: (preset: LayoutPreset) => void
  resetLayout: () => void
  restoreDefaults: () => void
  saveProfile: (name: string) => void
  applyProfile: (id: string) => void
  deleteProfile: (id: string) => void
  importProfile: (profile: { name: string; settings: Partial<SettingsFields> }) => string
  applyNavigationPreset: (preset: NavigationPreset) => void
  addCustomMaterial: (input: Partial<CustomMaterial> & { name: string }) => CustomMaterial
  deleteCustomMaterial: (id: string) => void
  importCustomMaterials: (materials: CustomMaterial[]) => number
  setKeybinding: (action: string, combo: string) => void
  resetKeybindings: () => void
  toggleGrid: () => void
  toggleAxes: () => void
  toggleTree: () => void
  toggleProperties: () => void
  toggleRibbon: () => void
  toggleStatusBar: () => void
}

export const defaultLayout = {
  treeWidth: 232,
  propertiesWidth: 254,
  treeDock: 'left' as PanelDockSide,
  propertiesDock: 'right' as PanelDockSide,
  treeFloating: false,
  propertiesFloating: false,
  treeFloatX: 72,
  treeFloatY: 72,
  propertiesFloatX: 420,
  propertiesFloatY: 72,
  treeVisible: true,
  propertiesVisible: true,
}

const SUPPORTED_LANGUAGES: SupportedLanguage[] = ['lv', 'ru', 'en', 'de', 'uk', 'lt', 'et', 'kk']

/** First run follows the OS language when SymCad ships it. */
function detectLanguage(): SupportedLanguage {
  if (typeof navigator === 'undefined') return 'en'
  const code = navigator.language.split('-')[0] as SupportedLanguage
  return SUPPORTED_LANGUAGES.includes(code) ? code : 'en'
}

export const defaultSettings: SettingsFields = {
  theme: 'dark',
  customTheme: defaultCustomTheme,
  savedThemes: [],
  language: detectLanguage(),
  measurementUnit: 'mm',
  decimals: 2,
  angleDecimals: 1,
  reopenLastDesign: true,
  startMaximized: false,
  profiles: [],
  activeProfile: '',
  customMaterials: [],
  keybindings: {},
  uiDensity: 'comfortable',
  animations: true,
  fontScale: 1,
  uiScale: 1,
  ...defaultLayout,
  ribbonVisible: true,
  statusBarVisible: true,
  viewCubeVisible: true,
  layoutPreset: 'default',
  iconsEnabled: true,
  iconTheme: 'symcad',
  iconColorMode: 'multicolor',
  iconColor: '#388ed6',
  iconLabelMode: 'both',
  iconSize: 17,
  iconOrder: [],
  hiddenCommands: [],
  ribbonLabelPosition: 'below',
  ribbonShowLabels: true,
  gridVisible: true,
  axesVisible: true,
  gizmoVisible: true,
  groundShadow: true,
  graphicsQuality: 'balanced',
  antialias: true,
  zoomDirection: 'default',
  zoomToCursor: false,
  orbitSensitivity: 1,
  gridSpacing: 10,
  viewportBackground: 'theme',
  showFps: false,
  orbitButton: 'left',
  panButton: 'right',
  statusShowCoords: true,
  sectionEnabled: false,
  sectionOffset: 20,
  sectionAxis: 'y',
  sectionFlip: false,
  fov: 38,
  colorVision: 'off',
  scaleBarVisible: false,
  angleReadoutVisible: false,
  navigationPreset: 'symcad',
  tolerance: 0.01,
  snapEnabled: true,
  constructionVisible: true,
  aiEnabled: true,
  aiEndpoint: '',
  aiApiKey: '',
  aiModel: 'gpt-4o-mini',
  visionEnabled: true,
  textToCadEnabled: true,
  aiTemperature: 0.2,
  aiMaxTokens: 17000,
  aiTimeoutSeconds: 350,
  aiImageTimeoutSeconds: 200,
  aiStream: true,
  patternLinearCount: 4,
  patternCircularCount: 8,
  patternMirrorCount: 2,
  autosaveEnabled: true,
  autosaveMinutes: 5,
  autosaveHistory: 10,
  backupEnabled: true,
  backupCount: 5,
  confirmOnExit: true,
  recentFiles: [],
  recentLimit: 8,
  logLevel: 'info',
  devTools: false,
  updateFeed: DEFAULT_UPDATE_FEED,
  updateChannel: 'stable',
  autoUpdate: true,
  telemetryEnabled: true,
  reportEndpoint: '',
  supportWhatsapp: '',
  exportNameTemplate: '{design}',
}

const clampWidth = (panel: DockablePanel, width: number) =>
  panel === 'tree' ? Math.min(420, Math.max(180, width)) : Math.min(460, Math.max(190, width))

const clampScale = (scale: number) => Math.min(1.35, Math.max(0.75, Math.round(scale * 100) / 100))

const NAVIGATION_PRESETS: Record<Exclude<NavigationPreset, 'custom'>, { orbitButton: MouseButtonName; panButton: MouseButtonName }> = {
  symcad: { orbitButton: 'left', panButton: 'right' },
  fusion: { orbitButton: 'right', panButton: 'middle' },
  solidworks: { orbitButton: 'middle', panButton: 'right' },
  blender: { orbitButton: 'middle', panButton: 'left' },
}

export function profileSettingsOf(state: SettingsFields): Partial<SettingsFields> {
  const picked: Record<string, unknown> = {}
  for (const field of PROFILE_FIELDS) picked[field] = state[field]
  return picked as Partial<SettingsFields>
}

export const useAppStore = create<AppState>()(persist((set, get) => ({
  ...defaultSettings,

  set: (key, value) => {
    if (key === 'uiScale' && typeof value === 'number') {
      set({ uiScale: clampScale(value) })
      return
    }
    set({ [key]: value } as Partial<SettingsFields>)
  },
  setTheme: (theme) => set({ theme }),
  setCustomTheme: (customTheme) => set({ customTheme }),
  saveCustomTheme: () => set((state) => {
    const name = state.customTheme.name.trim() || 'SymCad theme'
    const theme: CustomTheme = { name, colors: { ...state.customTheme.colors } }
    const existing = state.savedThemes.findIndex((item) => item.name === name)
    const savedThemes = existing >= 0
      ? state.savedThemes.map((item, index) => (index === existing ? theme : item))
      : [...state.savedThemes, theme].slice(-12)
    return { savedThemes, theme: 'custom' as Theme }
  }),
  applySavedTheme: (index) => set((state) => {
    const saved = state.savedThemes[index]
    if (!saved) return {}
    return { customTheme: { name: saved.name, colors: { ...saved.colors } }, theme: 'custom' as Theme }
  }),
  deleteSavedTheme: (index) => set((state) => ({ savedThemes: state.savedThemes.filter((_, position) => position !== index) })),
  setLanguage: (language) => set({ language }),
  setMeasurementUnit: (measurementUnit) => set({ measurementUnit }),
  setPanelWidth: (panel, width) => set(panel === 'tree' ? { treeWidth: clampWidth('tree', width) } : { propertiesWidth: clampWidth('properties', width) }),
  setPanelDock: (panel, side) => set((state) => {
    const currentSide = panel === 'tree' ? state.treeDock : state.propertiesDock
    if (panel === 'tree') {
      return state.propertiesDock === side
        ? { treeDock: side, propertiesDock: currentSide }
        : { treeDock: side }
    }
    return state.treeDock === side
      ? { propertiesDock: side, treeDock: currentSide }
      : { propertiesDock: side }
  }),
  togglePanelFloating: (panel) => set((state) => (panel === 'tree'
    ? { treeFloating: !state.treeFloating }
    : { propertiesFloating: !state.propertiesFloating })),
  setPanelFloatPosition: (panel, x, y) => set(panel === 'tree'
    ? { treeFloatX: Math.max(0, Math.round(x)), treeFloatY: Math.max(0, Math.round(y)) }
    : { propertiesFloatX: Math.max(0, Math.round(x)), propertiesFloatY: Math.max(0, Math.round(y)) }),
  setIconsEnabled: (iconsEnabled) => set({ iconsEnabled }),
  setIconTheme: (iconTheme) => set({ iconTheme }),
  setIconColorMode: (iconColorMode) => set({ iconColorMode }),
  setIconColor: (iconColor) => set({ iconColor }),
  setIconLabelMode: (iconLabelMode) => set({ iconLabelMode }),
  setIconOrder: (iconOrder) => set({ iconOrder }),
  toggleHiddenCommand: (name) => set((state) => ({
    hiddenCommands: state.hiddenCommands.includes(name)
      ? state.hiddenCommands.filter((entry) => entry !== name)
      : [...state.hiddenCommands, name],
  })),
  resetIconOrder: () => set({ iconOrder: [], hiddenCommands: [] }),

  addRecentFile: (file) => set((state) => {
    const existing = state.recentFiles.find((entry) => entry.path === file.path)
    return {
      recentFiles: [
        { path: file.path, name: file.name, openedAt: Date.now(), ...(existing?.pinned ? { pinned: true } : {}) },
        ...state.recentFiles.filter((entry) => entry.path !== file.path),
      ].slice(0, Math.max(1, state.recentLimit)),
    }
  }),
  toggleRecentPin: (path) => set((state) => ({
    recentFiles: state.recentFiles.map((entry) => entry.path === path ? { ...entry, pinned: !entry.pinned } : entry),
  })),
  removeRecentFile: (path) => set((state) => ({ recentFiles: state.recentFiles.filter((entry) => entry.path !== path) })),
  clearRecentFiles: () => set({ recentFiles: [] }),

  applyLayoutPreset: (preset) => set(() => {
    if (preset === 'compact') {
      return {
        layoutPreset: preset, treeVisible: false, propertiesVisible: false, treeWidth: 190, propertiesWidth: 210,
        treeFloating: false, propertiesFloating: false,
        gridVisible: true, axesVisible: false, iconLabelMode: 'icons' as IconLabelMode, uiDensity: 'compact' as UiDensity,
      }
    }
    if (preset === 'aiFocused') {
      return {
        layoutPreset: preset, treeVisible: true, propertiesVisible: true, treeWidth: 232, propertiesWidth: 320,
        treeFloating: false, propertiesFloating: false,
        aiEnabled: true, propertiesDock: 'right' as PanelDockSide, treeDock: 'left' as PanelDockSide,
        iconLabelMode: 'both' as IconLabelMode, uiDensity: 'comfortable' as UiDensity,
      }
    }
    if (preset === 'inspect') {
      return {
        layoutPreset: preset, treeVisible: true, propertiesVisible: true, treeWidth: 250, propertiesWidth: 300,
        treeFloating: false, propertiesFloating: false,
        gridVisible: false, axesVisible: true, gizmoVisible: true, uiDensity: 'compact' as UiDensity,
      }
    }
    return {
      layoutPreset: 'default' as LayoutPreset, ...defaultLayout, gridVisible: true, axesVisible: true,
      treeFloating: false, propertiesFloating: false,
      iconLabelMode: 'both' as IconLabelMode, uiDensity: 'comfortable' as UiDensity,
    }
  }),
  resetLayout: () => set({
    ...defaultLayout,
    layoutPreset: 'default',
    ribbonVisible: true,
    statusBarVisible: true,
    viewCubeVisible: true,
    gridVisible: true,
    axesVisible: true,
    gizmoVisible: true,
  }),
  restoreDefaults: () => {
    // Privacy consent is kept when other settings go back to defaults.
    const { profiles, customMaterials, keybindings, telemetryEnabled } = get()
    set({ ...defaultSettings, profiles, activeProfile: '', customMaterials, keybindings, telemetryEnabled })
  },
  saveProfile: (name) => {
    const trimmed = name.trim().slice(0, 60)
    if (!trimmed) return
    const state = get()
    const profile: SettingsProfile = {
      id: `profile-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      name: trimmed,
      savedAt: Date.now(),
      settings: profileSettingsOf(state),
    }
    const existing = state.profiles.findIndex((entry) => entry.name === trimmed)
    const profiles = existing >= 0
      ? state.profiles.map((entry, index) => (index === existing ? { ...profile, id: entry.id } : entry))
      : [...state.profiles, profile]
    set({ profiles, activeProfile: trimmed })
  },
  applyProfile: (id) => {
    const profile = get().profiles.find((entry) => entry.id === id || entry.name === id)
    if (!profile) return
    const safe: Partial<SettingsFields> = {}
    for (const field of PROFILE_FIELDS) {
      if (field in profile.settings) (safe as Record<string, unknown>)[field] = profile.settings[field]
    }
    set({ ...safe, activeProfile: profile.name })
  },
  deleteProfile: (id) => set((state) => {
    const target = state.profiles.find((entry) => entry.id === id)
    return {
      profiles: state.profiles.filter((entry) => entry.id !== id),
      activeProfile: target && target.name === state.activeProfile ? '' : state.activeProfile,
    }
  }),
  importProfile: (input) => {
    const state = get()
    let name = (input.name || 'Imported profile').trim().slice(0, 60) || 'Imported profile'
    const taken = new Set(state.profiles.map((entry) => entry.name))
    let suffix = 2
    const base = name
    while (taken.has(name)) { name = `${base} ${suffix}`; suffix += 1 }
    const safe: Partial<SettingsFields> = {}
    if (input.settings && typeof input.settings === 'object') {
      for (const field of PROFILE_FIELDS) {
        if (field in input.settings) (safe as Record<string, unknown>)[field] = input.settings[field]
      }
    }
    const profile: SettingsProfile = {
      id: `profile-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      name,
      savedAt: Date.now(),
      settings: safe,
    }
    set({ profiles: [...state.profiles, profile] })
    return name
  },
  applyNavigationPreset: (preset) => {
    if (preset === 'custom') { set({ navigationPreset: preset }); return }
    set({ navigationPreset: preset, ...NAVIGATION_PRESETS[preset] })
  },
  addCustomMaterial: (input) => {
    const material = makeCustomMaterial(input)
    set((state) => {
      const existing = state.customMaterials.findIndex((entry) => entry.name === material.name)
      const customMaterials = existing >= 0
        ? state.customMaterials.map((entry, index) => (index === existing ? { ...material, id: entry.id } : entry))
        : [...state.customMaterials, material].slice(-64)
      return { customMaterials }
    })
    return material
  },
  deleteCustomMaterial: (id) => set((state) => ({ customMaterials: state.customMaterials.filter((entry) => entry.id !== id) })),
  importCustomMaterials: (materials) => {
    let count = 0
    set((state) => {
      const next = [...state.customMaterials]
      for (const material of materials) {
        const existing = next.findIndex((entry) => entry.name === material.name)
        if (existing >= 0) next[existing] = { ...material, id: next[existing].id }
        else next.push(material)
        count += 1
      }
      return { customMaterials: next.slice(-64) }
    })
    return count
  },
  setKeybinding: (action, combo) => set((state) => ({ keybindings: { ...state.keybindings, [action]: combo } })),
  resetKeybindings: () => set({ keybindings: {} }),

  toggleGrid: () => set((state) => ({ gridVisible: !state.gridVisible })),
  toggleAxes: () => set((state) => ({ axesVisible: !state.axesVisible })),
  toggleTree: () => set((state) => ({ treeVisible: !state.treeVisible })),
  toggleProperties: () => set((state) => ({ propertiesVisible: !state.propertiesVisible })),
  toggleRibbon: () => set((state) => ({ ribbonVisible: !state.ribbonVisible })),
  toggleStatusBar: () => set((state) => ({ statusBarVisible: !state.statusBarVisible })),
}), { name: 'symcad-settings' }))
