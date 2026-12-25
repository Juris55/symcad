import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { updateErrorText } from '../../i18n/updateErrors'
import {
  Activity, Cpu, Eye, FolderOpen, Gauge, Grid2X2, History, Languages, Monitor, MousePointer2, Palette,
  PanelLeftClose, Rocket, Ruler, Search, Settings2, Sparkles, SquareStack, Trash2, X, Download,
  RotateCcw, ChevronRight, ListChecks, Bug, Copy, Check, MessageCircle, UserRound, ShieldCheck, HandHeart,
} from 'lucide-react'
import type { CustomTheme, Theme } from '../../themes/types'
import { parseCustomTheme } from '../../themes/types'
import { testAiConnection } from '../../features/ai/aiClient'
import {
  profileSettingsOf, useAppStore, type ColorVisionMode, type GraphicsQuality, type LayoutPreset, type LogLevel,
  type MeasurementUnit, type MouseButtonName, type NavigationPreset, type PanelDockSide,
  type RibbonLabelPosition, type SectionAxis, type UiDensity, type ViewportBackground, type ZoomDirection,
} from '../../store/useAppStore'
import type { SupportedLanguage } from '../../i18n/resources'
import type { AutosaveEntry } from '../../../shared/ipc'
import { DEFAULT_UPDATE_FEED, type UpdateCheckResult } from '../../../shared/ipc'
import { RELEASE_PAGE_NOTES_FALLBACK, versionNewer, type UpdateChannel } from '../../../shared/update'
import { LANGUAGES } from '../../i18n/languages'
import { reportGroupUrl, SUPPORT_WHATSAPP_URL } from '../../../shared/problemReport'
import { mergedResources } from '../../i18n'
import { applyLanguagePack, exportLanguagePack } from '../../i18n/packs'
import { translationCoverage } from '../../i18n/aliases'
import { customMaterialsToJson, parseCustomMaterialsJson } from '../../features/materials/customMaterials'
import { formatExportName, type DocumentMetadata } from '../../features/export/documentMeta'
import { parseSymCadDocument } from '../../features/geometry/model'
import { usePartStore } from '../../features/geometry/partStore'
import { isWebBuild } from '../../utils/platform'
import IconSettings from './IconSettings'
import SelfTestPanel from './SelfTestPanel'
import {
  ActionButton, ColorField, NumberField, Segmented, Select, SettingsCard, SettingsRow, Slider, Switch, TextField,
} from './controls'

export type SettingsSection = 'general' | 'appearance' | 'layout' | 'icons' | 'view' | 'geometry' | 'ai' | 'files' | 'integration' | 'reports' | 'privacy' | 'donate' | 'advanced' | 'tests' | 'updates'

const SECTIONS: { id: SettingsSection; labelKey: string; icon: typeof Settings2 }[] = [
  { id: 'general', labelKey: 'ui.nav_general', icon: Settings2 },
  { id: 'appearance', labelKey: 'ui.nav_appearance', icon: Palette },
  { id: 'layout', labelKey: 'ui.nav_layout', icon: PanelLeftClose },
  { id: 'icons', labelKey: 'ui.nav_icons', icon: SquareStack },
  { id: 'view', labelKey: 'ui.nav_view', icon: Eye },
  { id: 'geometry', labelKey: 'ui.nav_geometry', icon: Ruler },
  { id: 'ai', labelKey: 'ui.nav_ai', icon: Sparkles },
  { id: 'files', labelKey: 'ui.nav_files', icon: FolderOpen },
  { id: 'integration', labelKey: 'ui.nav_integration', icon: Monitor },
  { id: 'reports', labelKey: 'ui.nav_reports', icon: Bug },
  { id: 'privacy', labelKey: 'ui.nav_privacy', icon: ShieldCheck },
  { id: 'donate', labelKey: 'ui.nav_donate', icon: HandHeart },
  { id: 'updates', labelKey: 'ui.nav_updates', icon: Download },
  { id: 'advanced', labelKey: 'ui.nav_advanced', icon: Gauge },
  { id: 'tests', labelKey: 'ui.nav_tests', icon: ListChecks },
]

/** Shared with the command palette so both list the same sections. */
export const SETTINGS_SECTIONS = SECTIONS

const themeColorKeys: (keyof CustomTheme['colors'])[] = [
  'appBg', 'panelBg', 'panelRaised', 'panelHover', 'border',
  'text', 'textMuted', 'accent', 'viewportBg', 'viewportGrid',
]

const colorLabels: Record<keyof CustomTheme['colors'], string> = {
  appBg: 'app.appBackground', panelBg: 'app.panelBackground', panelRaised: 'app.raisedSurface',
  panelHover: 'app.panelHoverColor', border: 'app.borderColor', text: 'app.textColor',
  textMuted: 'app.mutedTextColor', accent: 'app.accentColor', viewportBg: 'app.viewportBackground',
  viewportGrid: 'app.gridColor',
}

/** Extra words the settings search should match, beyond the section title. */
const sectionKeywords: Record<SettingsSection, string> = {  general: 'language units decimals startup workspace theme locale profiles profile',
  appearance: 'theme colours colors font text density animation scale ui',
  layout: 'panels ribbon statusbar docking presets width viewcube',
  icons: 'icons pack colour color size order command ribbon',
  view: 'grid axes gizmo viewcube shadow quality antialias background fps mouse navigation zoom orbit fov perspective color vision scale bar angles section preset',
  geometry: 'tolerance precision snap geometry units',
  ai: 'ai endpoint key model vision text cad skills assistant',
  files: 'autosave backup recovery history recent files folder',
  integration: 'shortcut start menu association windows launcher desktop',
  reports: 'report problem bug email send endpoint relay attachment log upload',
  privacy: 'privacy anonymous usage statistics telemetry analytics data share opt out',
  donate: 'donate donation support paypal revolut ziedot atbalsts atbalstit support developer',
  updates: 'update upgrade version newer download release github json feed check',
  advanced: 'logs devtools reset engine version diagnostics',
  tests: 'run tests selftest check verify all functions settings operation errors',
}

const formatStamp = (value: number | undefined) => (value ? new Date(value).toLocaleString() : '—')

interface LayoutPayload {
  format: 'symcad-layout'
  version: 1
  layout: {
    treeVisible: boolean
    propertiesVisible: boolean
    treeWidth: number
    propertiesWidth: number
    treeDock: PanelDockSide
    propertiesDock: PanelDockSide
    ribbonVisible: boolean
    statusBarVisible: boolean
    viewCubeVisible: boolean
    gridVisible: boolean
    axesVisible: boolean
  }
}

export interface SettingsDialogProps {
  section: SettingsSection
  onSectionChange: (section: SettingsSection) => void
  onClose: () => void
  onNotify: (message: string) => void
  iconThemes: { id: string; label: string }[]
  /** Re-read user icon packs after one is imported. */
  onReloadIconThemes: () => Promise<void>
  version: string
  metadata?: DocumentMetadata
  onMetadataChange?: (metadata: DocumentMetadata) => void
  /** Opens the voluntary PayPal donation dialog. */
  onOpenDonate: () => void
}

export default function SettingsDialog({ section, onSectionChange, onClose, onNotify, iconThemes, onReloadIconThemes, version, metadata = {}, onMetadataChange, onOpenDonate }: SettingsDialogProps) {
  const { t, i18n } = useTranslation()
  const store = useAppStore()
  const web = isWebBuild()
  const documentNameFallback = usePartStore((state) => state.documentName) || 'SymCad'
  const [busy, setBusy] = useState('')
  const [sectionQuery, setSectionQuery] = useState('')
  const [profileName, setProfileName] = useState('')
  const [materialName, setMaterialName] = useState('')
  const [materialColor, setMaterialColor] = useState('#4f8fd6')
  const [materialMetalness, setMaterialMetalness] = useState(0.35)
  const [materialRoughness, setMaterialRoughness] = useState(0.5)
  const [materialOpacity, setMaterialOpacity] = useState(1)
  const [materialDensity, setMaterialDensity] = useState(1.2)
  const [autosaves, setAutosaves] = useState<AutosaveEntry[]>([])
  const [restoring, setRestoring] = useState('')
  const [defaultFolder, setDefaultFolder] = useState('')
  /** "Pārbaudīt savienojumu" state: idle → testing → ok / failed (+ latency). */
  const [aiTest, setAiTest] = useState<{ kind: 'idle' | 'testing' | 'ok' | 'failed'; latencyMs?: number; error?: string }>({ kind: 'idle' })
  /** Update check: idle until the user presses the button. */
  const [updateCheck, setUpdateCheck] = useState<{ kind: 'idle' | 'checking' | 'done' | 'error'; result?: UpdateCheckResult }>({ kind: 'idle' })
  const [diagCopied, setDiagCopied] = useState(false)
  /** Settings → Reports: a real test message through the configured address. */
  const [reportTest, setReportTest] = useState<{ kind: 'idle' | 'testing' | 'ok' | 'failed'; delivery?: string }>({ kind: 'idle' })
  /** Settings → Reports: the support group link was copied. */
  const [groupCopied, setGroupCopied] = useState(false)
  const supportGroup = reportGroupUrl(store.supportWhatsapp, SUPPORT_WHATSAPP_URL)
  /** The renderer build time, so an old packaged copy is easy to recognise. */
  const buildStamp = typeof __BUILD_STAMP__ === 'string' ? __BUILD_STAMP__ : ''
  const copySupportGroup = () => {
    void navigator.clipboard?.writeText(supportGroup).then(() => {
      setGroupCopied(true)
      window.setTimeout(() => setGroupCopied(false), 2000)
    }).catch(() => undefined)
  }
  /** Support report: versions and hardware only, never design data. */
  const diagnostics = [
    `SymCad ${version}`,
    `platform: ${navigator.platform}`,
    `language: ${i18n.language}`,
    `userAgent: ${navigator.userAgent}`,
    `screen: ${window.screen.width}x${window.screen.height} @${window.devicePixelRatio}x`,
    `cores: ${navigator.hardwareConcurrency ?? '?'}, memory: ${(navigator as { deviceMemory?: number }).deviceMemory ?? '?'} GB`,
    `timezone: ${Intl.DateTimeFormat().resolvedOptions().timeZone}`,
    `now: ${new Date().toISOString()}`,
  ].join('\n')
  const copyDiagnostics = () => {
    void navigator.clipboard?.writeText(diagnostics).then(() => {
      setDiagCopied(true)
      window.setTimeout(() => setDiagCopied(false), 2000)
    }).catch(() => undefined)
  }
  /** Which reason text belongs to a failed delivery attempt. */
  const reportReason = (delivery?: string) => t(`ui.report_reason_${['activation', 'offline', 'blocked', 'rejected', 'http', 'rate'].includes(delivery ?? '') ? delivery : 'rejected'}`)
  const testReport = async () => {
    setReportTest({ kind: 'testing' })
    try {
      const result = await window.symcad.testProblemReport(store.reportEndpoint)
      setReportTest(result.delivery === 'sent'
        ? { kind: 'ok' }
        : { kind: 'failed', delivery: result.delivery })
    } catch (error) {
      console.error('Testing the problem report delivery failed', error)
      setReportTest({ kind: 'failed', delivery: 'rejected' })
    }
  }
  const checkUpdates = async () => {
    setUpdateCheck({ kind: 'checking' })
    try {
      // An empty field still checks the built-in download repository, so the
      // button works on a fresh install without any address to type.
      const result = await window.symcad.checkForUpdates(store.updateFeed.trim() || DEFAULT_UPDATE_FEED, store.updateChannel)
      setUpdateCheck({ kind: result.ok ? 'done' : 'error', result })
      // A manual check should behave like the automatic one: fetch the new
      // version right away instead of only showing a link.
      if (result.ok && result.latest && result.asset && versionNewer(result.latest, version)) {
        void window.symcad.downloadUpdate().catch(() => undefined)
      }
    } catch (error) {
      setUpdateCheck({ kind: 'error', result: { ok: false, current: version, error: String((error as Error)?.message ?? error) } })
    }
  }

  const needSection = sectionQuery.trim().toLowerCase()
  const visibleSections = SECTIONS.filter(({ id, labelKey }) => !needSection || `${t(labelKey)} ${sectionKeywords[id]}`.toLowerCase().includes(needSection))

  useEffect(() => {
    if (section !== 'files') return
    let active = true
    void window.symcad.listAutosaves()
      .then((entries) => { if (active) setAutosaves(entries) })
      .catch(() => undefined)
    void window.symcad.getDefaultFolder()
      .then((folder) => { if (active) setDefaultFolder(folder) })
      .catch(() => undefined)
    return () => { active = false }
  }, [section])

  const chooseDefaultFolder = async () => {
    try {
      const result = await window.symcad.chooseDefaultFolder()
      if (result.canceled || !result.folder) return
      setDefaultFolder(result.folder)
      onNotify(t('ui.files_folder_saved'))
    } catch {
      onNotify(t('app.error'))
    }
  }

  /** A real minimal completion; the honest path to a 100 % status. */
  const runAiConnectionTest = async () => {
    setAiTest({ kind: 'testing' })
    try {
      const outcome = await testAiConnection(useAppStore.getState())
      setAiTest(outcome.ok ? { kind: 'ok', latencyMs: outcome.latencyMs } : { kind: 'failed', error: outcome.error })
    } catch (caught) {
      setAiTest({ kind: 'failed', error: caught instanceof Error ? caught.message : String(caught) })
    }
  }
  // Errors from the ping are either i18n keys (`ai.noEndpoint`,
  // `ai.invalidResponse`, `ai.timeout`) or an HTTP status. The key used to be
  // printed raw in the status row.
  const aiErrorText = (error?: string) => {
    if (!error) return t('app.error')
    if (error.startsWith('ai.')) return t(error)
    if (error === 'timeout') return t('ai.timeout')
    return error
  }
  const aiStatusHelp = !store.aiEndpoint.trim()
    ? t('ui.ai_status_none')
    : aiTest.kind === 'testing'
      ? t('ui.ai_status_testing')
      : aiTest.kind === 'ok'
        ? t('ui.ai_status_ok', { latency: aiTest.latencyMs ?? 0 })
        : aiTest.kind === 'failed'
          ? t('ui.ai_status_failed', { error: aiErrorText(aiTest.error) })
          : t('ui.ai_status_configured')

  const restoreAutosave = async (file: string) => {
    setRestoring(file)
    try {
      const result = await window.symcad.readAutosave(file)
      if (!result.contents) { onNotify(t('ui.files_no_autosave')); return }
      const parsed = parseSymCadDocument(result.contents)
      usePartStore.getState().setPart(parsed.part, { history: false })
      usePartStore.getState().setDocumentName(parsed.name)
      onNotify(t('ui.files_restored'))
    } catch {
      onNotify(t('ui.toast_import_failed'))
    } finally {
      setRestoring('')
    }
  }

  const setColor = (key: keyof CustomTheme['colors'], value: string) => {
    store.setCustomTheme({ ...store.customTheme, colors: { ...store.customTheme.colors, [key]: value } })
    store.setTheme('custom')
  }

  /** Exports every string of the active language, so it can be edited outside. */
  const exportLanguagePackFile = async () => {
    try {
      const language = store.language as SupportedLanguage
      const result = await window.symcad.saveJson({
        contents: exportLanguagePack(language, mergedResources[language].translation),
        suggestedName: `symcad-${language}.json`,
      })
      if (!result.canceled) onNotify(t('ui.toast_export_ok'))
    } catch {
      onNotify(t('ui.toast_export_failed'))
    }
  }

  /** Applies an edited pack straight away; overrides are remembered locally. */
  const importLanguagePackFile = async () => {
    try {
      const file = await window.symcad.openJson()
      if (file.canceled || !file.contents) return
      const applied = applyLanguagePack(i18n, file.contents)
      if (!applied.ok) { onNotify(t('ui.language_pack_fail')); return }
      // Re-selecting the language makes i18next pick up the new strings now.
      await i18n.changeLanguage(i18n.language)
      onNotify(`${t('ui.language_pack_ok')}${applied.keys ? ` · ${applied.keys}` : ''}`)
    } catch {
      onNotify(t('ui.language_pack_fail'))
    }
  }

  const exportTheme = async () => {
    try {
      const safeName = store.customTheme.name.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '-').trim().replace(/[. ]+$/g, '') || 'SymCad-theme'
      const result = await window.symcad.saveTheme({
        contents: JSON.stringify({ format: 'symcad-theme', version: 1, theme: store.customTheme }, null, 2),
        suggestedName: `${safeName}.json`,
      })
      if (!result.canceled) onNotify(t('ui.toast_export_ok'))
    } catch {
      onNotify(t('ui.toast_export_failed'))
    }
  }

  const importTheme = async () => {
    try {
      const result = await window.symcad.openTheme()
      if (result.canceled || !result.contents) return
      const parsed = parseCustomTheme(JSON.parse(result.contents) as unknown)
      store.setCustomTheme(parsed)
      store.setTheme('custom')
      onNotify(`${t('ui.toast_import_ok')}: ${parsed.name}`)
    } catch {
      onNotify(t('ui.toast_import_failed'))
    }
  }

  const exportProfile = async () => {
    const active = store.profiles.find((profile) => profile.name === store.activeProfile) ?? store.profiles[0]
    const payload = active
      ? { format: 'symcad-profile', version: 1, name: active.name, settings: active.settings }
      : { format: 'symcad-profile', version: 1, name: 'SymCad profile', settings: profileSettingsOf(store) }
    try {
      const safeName = String(payload.name).replace(/[<>:"/\\|?*\u0000-\u001f]/g, '-').trim() || 'symcad-profile'
      const result = await window.symcad.saveJson({ contents: JSON.stringify(payload, null, 2), suggestedName: `${safeName}.json` })
      if (!result.canceled) onNotify(t('ui.toast_export_ok'))
    } catch {
      onNotify(t('ui.toast_export_failed'))
    }
  }

  const importProfile = async () => {
    try {
      const file = await window.symcad.openJson()
      if (file.canceled || !file.contents) return
      const parsed = JSON.parse(file.contents) as { format?: string; name?: string; settings?: Record<string, unknown> }
      const settings = parsed && typeof parsed === 'object' && parsed.settings && typeof parsed.settings === 'object'
        ? parsed.settings
        : (parsed as unknown as Record<string, unknown>)
      if (!settings || typeof settings !== 'object') throw new Error('invalid profile')
      const name = store.importProfile({ name: typeof parsed.name === 'string' ? parsed.name : 'SymCad profile', settings: settings as never })
      onNotify(t('ui.profile_imported', { name }))
    } catch {
      onNotify(t('ui.profile_import_failed'))
    }
  }

  const addCustomMaterial = () => {
    const name = materialName.trim()
    if (!name) { onNotify(t('ui.pro_matlib_need_name')); return }
    store.addCustomMaterial({ name, color: materialColor, metalness: materialMetalness, roughness: materialRoughness, opacity: materialOpacity, density: materialDensity })
    setMaterialName('')
    onNotify(t('ui.pro_matlib_added', { name }))
  }

  const exportMaterialLibrary = async () => {
    try {
      const result = await window.symcad.saveJson({
        contents: customMaterialsToJson(store.customMaterials),
        suggestedName: 'symcad-materials.json',
      })
      if (!result.canceled) onNotify(t('ui.toast_export_ok'))
    } catch {
      onNotify(t('ui.toast_export_failed'))
    }
  }

  const importMaterialLibrary = async () => {
    try {
      const file = await window.symcad.openJson()
      if (file.canceled || !file.contents) return
      const imported = parseCustomMaterialsJson(file.contents)
      if (!imported.length) { onNotify(t('ui.pro_matlib_import_failed')); return }
      const count = store.importCustomMaterials(imported)
      onNotify(t('ui.pro_matlib_imported', { count }))
    } catch {
      onNotify(t('ui.pro_matlib_import_failed'))
    }
  }

  const saveLayout = async () => {
    const payload: LayoutPayload = {
      format: 'symcad-layout',
      version: 1,
      layout: {
        treeVisible: store.treeVisible, propertiesVisible: store.propertiesVisible,
        treeWidth: store.treeWidth, propertiesWidth: store.propertiesWidth,
        treeDock: store.treeDock, propertiesDock: store.propertiesDock,
        ribbonVisible: store.ribbonVisible, statusBarVisible: store.statusBarVisible,
        viewCubeVisible: store.viewCubeVisible, gridVisible: store.gridVisible, axesVisible: store.axesVisible,
      },
    }
    try {
      const result = await window.symcad.saveJson({ contents: JSON.stringify(payload, null, 2), suggestedName: 'symcad-layout.json' })
      if (!result.canceled) onNotify(t('ui.toast_layout_saved'))
    } catch {
      onNotify(t('ui.toast_export_failed'))
    }
  }

  const loadLayout = async () => {
    try {
      const result = await window.symcad.openJson()
      if (result.canceled || !result.contents) return
      const parsed = JSON.parse(result.contents) as Partial<LayoutPayload>
      const layout = parsed.layout
      if (parsed.format !== 'symcad-layout' || !layout) throw new Error('invalid layout')
      store.set('treeVisible', Boolean(layout.treeVisible))
      store.set('propertiesVisible', Boolean(layout.propertiesVisible))
      if (typeof layout.treeWidth === 'number') store.setPanelWidth('tree', layout.treeWidth)
      if (typeof layout.propertiesWidth === 'number') store.setPanelWidth('properties', layout.propertiesWidth)
      if (layout.treeDock === 'left' || layout.treeDock === 'right') store.setPanelDock('tree', layout.treeDock)
      if (layout.propertiesDock === 'left' || layout.propertiesDock === 'right') store.setPanelDock('properties', layout.propertiesDock)
      store.set('ribbonVisible', Boolean(layout.ribbonVisible))
      store.set('statusBarVisible', Boolean(layout.statusBarVisible))
      store.set('viewCubeVisible', Boolean(layout.viewCubeVisible))
      store.set('gridVisible', Boolean(layout.gridVisible))
      store.set('axesVisible', Boolean(layout.axesVisible))
      onNotify(t('ui.toast_layout_loaded'))
    } catch {
      onNotify(t('ui.toast_import_failed'))
    }
  }

  const createShortcut = async (target: 'desktop' | 'startmenu') => {
    setBusy(target)
    try {
      const result = target === 'desktop' ? await window.symcad.createDesktopShortcut() : await window.symcad.createStartMenuShortcut()
      onNotify(result.success ? `${t('ui.toast_shortcut_ok')} — ${result.message}` : `${t('ui.toast_shortcut_failed')} — ${result.message}`)
    } catch {
      onNotify(t('ui.toast_shortcut_failed'))
    } finally {
      setBusy('')
    }
  }

  /** Open where designs are saved, with feedback when Explorer refuses. */
  const openDocumentsFolder = async () => {
    try {
      const opened = await window.symcad.openAppFolder('documents')
      onNotify(t(opened ? 'ui.integration_folder_ok' : 'ui.integration_folder_fail'))
    } catch {
      onNotify(t('ui.integration_folder_fail'))
    }
  }

  const sectionTitle = t(SECTIONS.find((item) => item.id === section)?.labelKey ?? 'ui.nav_general')

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <section className="settings-modal settings-modal-wide" role="dialog" aria-modal="true" aria-label={t('ui.shell_title')} onClick={(event) => event.stopPropagation()}>
        <header>
          <div>
            <span className="settings-icon"><Settings2 size={18} /></span>
            <div><strong>{t('ui.shell_title')}</strong><small>{t('ui.shell_subtitle')}</small></div>
          </div>
          <button type="button" aria-label={t('ui.shell_done')} onClick={onClose}><X size={18} /></button>
        </header>

        <div className="settings-body">
          <nav className="settings-nav" aria-label={t('ui.shell_title')}>
            <span className="su-search su-settings-search">
              <Search size={13} />
              <input
                aria-label={t('ui.settings_search')}
                placeholder={t('ui.settings_search')}
                value={sectionQuery}
                onChange={(event) => setSectionQuery(event.currentTarget.value)}
              />
            </span>
            {visibleSections.map(({ id, labelKey, icon: Icon }) => (
              <button key={id} type="button" data-section={id} className={section === id ? 'selected' : ''} onClick={() => onSectionChange(id)}>
                <Icon size={15} />
                <span>{t(labelKey)}</span>
              </button>
            ))}
            {visibleSections.length === 0 && <span className="su-nav-empty">{t('ui.settings_search_empty')}</span>}
          </nav>

          <div className="settings-content su-content">
            <h2 className="su-section-title">{sectionTitle}</h2>

            {section === 'general' && (
              <>
                <SettingsCard title={t('ui.nav_general')} icon={<Languages size={15} />}>
                  <SettingsRow label={t('ui.general_language')} help={t('ui.general_language_help')}>
                    <Select
                      label={t('ui.general_language')}
                      value={store.language}
                      options={LANGUAGES.map((item) => ({ value: item.code, label: item.label }))}
                      onChange={(value) => store.setLanguage(value as SupportedLanguage)}
                    />
                  </SettingsRow>
                  <SettingsRow label={t('ui.general_language_pack')} help={t('ui.general_language_pack_help')}>
                    <div className="settings-inline-actions">
                      <ActionButton onClick={() => void exportLanguagePackFile()}><ChevronRight size={13} />{t('ui.general_language_export')}</ActionButton>
                      <ActionButton onClick={() => void importLanguagePackFile()}><FolderOpen size={13} />{t('ui.general_language_import')}</ActionButton>
                    </div>
                  </SettingsRow>
                  <SettingsRow label={t('ui.general_language_coverage')} help={t('ui.general_language_coverage_help')}>
                    <strong>{translationCoverage(store.language as SupportedLanguage)}%</strong>
                  </SettingsRow>
                  <SettingsRow label={t('ui.general_units')} help={t('ui.general_units_help')}>
                    <Segmented<MeasurementUnit>
                      label={t('ui.general_units')}
                      value={store.measurementUnit}
                      onChange={(value) => store.setMeasurementUnit(value)}
                      options={[
                        { value: 'mm', label: 'mm' }, { value: 'cm', label: 'cm' },
                        { value: 'm', label: 'm' }, { value: 'in', label: 'in' },
                      ]}
                    />
                  </SettingsRow>
                  <SettingsRow label={t('ui.general_decimals')} help={t('ui.general_decimals_help')}>
                    <NumberField label={t('ui.general_decimals')} value={store.decimals} min={0} max={6} onChange={(value) => store.set('decimals', value)} />
                  </SettingsRow>
                  <SettingsRow label={t('ui.general_angle_decimals')} help={t('ui.general_angle_decimals_help')}>
                    <NumberField label={t('ui.general_angle_decimals')} value={store.angleDecimals} min={0} max={4} onChange={(value) => store.set('angleDecimals', value)} />
                  </SettingsRow>
                </SettingsCard>

                <SettingsCard title={t('ui.general_startup')} icon={<Cpu size={15} />}>
                  <SettingsRow label={t('ui.general_reopen')} help={t('ui.general_reopen_help')}>
                    <Switch label={t('ui.general_reopen')} checked={store.reopenLastDesign} onChange={(value) => store.set('reopenLastDesign', value)} />
                  </SettingsRow>
                  <SettingsRow label={t('ui.general_maximized')} help={t('ui.general_maximized_help')}>
                    <Switch label={t('ui.general_maximized')} checked={store.startMaximized} onChange={(value) => store.set('startMaximized', value)} />
                  </SettingsRow>
                </SettingsCard>

                <SettingsCard title={t('ui.profile_title')} icon={<UserRound size={15} />} wide>
                  <p className="su-help">{t('ui.profile_help')}</p>
                  <div className="su-theme-name">
                    <TextField
                      label={t('ui.profile_name')}
                      value={profileName}
                      onChange={setProfileName}
                      placeholder={t('ui.profile_placeholder')}
                    />
                    <ActionButton
                      tone="accent"
                      onClick={() => {
                        if (!profileName.trim()) { onNotify(t('ui.profile_need_name')); return }
                        store.saveProfile(profileName)
                        setProfileName('')
                        onNotify(t('ui.profile_saved'))
                      }}
                    >{t('ui.profile_save')}</ActionButton>
                    <ActionButton onClick={() => void exportProfile()}><Download size={13} />{t('ui.profile_export')}</ActionButton>
                    <ActionButton onClick={() => void importProfile()}><FolderOpen size={13} />{t('ui.profile_import')}</ActionButton>
                  </div>
                  {store.profiles.length > 0 ? (
                    <ul className="su-theme-list" data-profile-list>
                      {store.profiles.map((profile) => (
                        <li key={profile.id}>
                          <span className="su-theme-swatch" style={{ background: store.activeProfile === profile.name ? 'var(--accent)' : 'var(--border)' }} />
                          <span className="su-theme-label" title={profile.name}>{profile.name}{store.activeProfile === profile.name ? ` · ${t('ui.profile_active')}` : ''}</span>
                          <ActionButton onClick={() => { store.applyProfile(profile.id); onNotify(t('ui.profile_applied', { name: profile.name })) }}>{t('ui.appearance_apply')}</ActionButton>
                          <ActionButton tone="danger" onClick={() => store.deleteProfile(profile.id)}>{t('ui.appearance_delete')}</ActionButton>
                        </li>
                      ))}
                    </ul>
                  ) : <p className="su-note">{t('ui.profile_empty')}</p>}
                </SettingsCard>
              </>
            )}

            {section === 'appearance' && (
              <>
                <SettingsCard title={t('ui.appearance_theme')} icon={<Palette size={15} />}>
                  <SettingsRow label={t('ui.appearance_theme')} help={t('ui.appearance_theme_help')}>
                    <Segmented<Theme>
                      label={t('ui.appearance_theme')}
                      value={store.theme}
                      onChange={store.setTheme}
                      options={[
                        { value: 'dark', label: t('ui.appearance_dark') },
                        { value: 'light', label: t('ui.appearance_light') },
                        { value: 'high-contrast', label: t('ui.appearance_high_contrast') },
                        { value: 'custom', label: t('ui.appearance_custom') },
                      ]}
                    />
                  </SettingsRow>
                  <SettingsRow label={t('ui.appearance_density')} help={t('ui.appearance_density_help')}>
                    <Segmented<UiDensity>
                      label={t('ui.appearance_density')}
                      value={store.uiDensity}
                      onChange={(value) => store.set('uiDensity', value)}
                      options={[{ value: 'comfortable', label: t('ui.appearance_comfortable') }, { value: 'compact', label: t('ui.appearance_compact') }]}
                    />
                  </SettingsRow>
                  <SettingsRow label={t('ui.appearance_font')} help={t('ui.appearance_font_help')}>
                    <Slider label={t('ui.appearance_font')} min={0.85} max={1.6} step={0.05} value={store.fontScale} onChange={(value) => store.set('fontScale', value)} format={(value) => `${Math.round(value * 100)}%`} />
                  </SettingsRow>
                  <SettingsRow label={t('ui.appearance_ui_scale')} help={t('ui.appearance_ui_scale_help')}>
                    <Slider label={t('ui.appearance_ui_scale')} min={0.75} max={1.35} step={0.05} value={store.uiScale} onChange={(value) => store.set('uiScale', value)} format={(value) => `${Math.round(value * 100)}%`} />
                  </SettingsRow>
                  <SettingsRow label={t('ui.appearance_animations')} help={t('ui.appearance_animations_help')}>
                    <Switch label={t('ui.appearance_animations')} checked={store.animations} onChange={(value) => store.set('animations', value)} />
                  </SettingsRow>
                  <SettingsRow label={t('ui.appearance_ribbon_labels')} help={t('ui.appearance_ribbon_labels_help')}>
                    <Segmented<RibbonLabelPosition>
                      label={t('ui.appearance_ribbon_labels')}
                      value={store.ribbonLabelPosition}
                      onChange={(value) => store.set('ribbonLabelPosition', value)}
                      options={[
                        { value: 'below', label: t('ui.appearance_labels_below') },
                        { value: 'right', label: t('ui.appearance_labels_right') },
                      ]}
                    />
                  </SettingsRow>
                  <SettingsRow label={t('ui.appearance_ribbon_show_labels')} help={t('ui.appearance_ribbon_show_labels_help')}>
                    <Switch label={t('ui.appearance_ribbon_show_labels')} checked={store.ribbonShowLabels} onChange={(value) => store.set('ribbonShowLabels', value)} />
                  </SettingsRow>
                </SettingsCard>

                <SettingsCard title={t('ui.appearance_custom')} wide>
                  <p className="su-help">{t('ui.appearance_custom_help')}</p>
                  <div className="su-theme-name">
                    <TextField
                      label={t('ui.appearance_theme_name')}
                      value={store.customTheme.name}
                      onChange={(name) => store.setCustomTheme({ ...store.customTheme, name })}
                      placeholder={t('ui.appearance_theme_name')}
                    />
                    <ActionButton onClick={() => void importTheme()}><FolderOpen size={13} />{t('ui.appearance_import')}</ActionButton>
                    <ActionButton onClick={() => void exportTheme()}><ChevronRight size={13} />{t('ui.appearance_export')}</ActionButton>
                  </div>
                  <div className="su-color-grid">
                    {themeColorKeys.map((key) => (
                      <div key={key} className="su-color-cell">
                        <ColorField label={t(colorLabels[key], { defaultValue: key })} value={store.customTheme.colors[key]} onChange={(value) => setColor(key, value)} />
                        <span>{t(colorLabels[key], { defaultValue: key })}</span>
                      </div>
                    ))}
                  </div>
                  <div className="su-inline-actions">
                    <ActionButton tone="accent" onClick={store.saveCustomTheme}>{t('ui.appearance_save_theme')}</ActionButton>
                    <span className="su-help">{t('ui.appearance_saved_help')}</span>
                  </div>
                  {store.savedThemes.length > 0 && (
                    <ul className="su-theme-list">
                      {store.savedThemes.map((saved, index) => (
                        <li key={`${saved.name}-${index}`}>
                          <span className="su-theme-swatch" style={{ background: saved.colors.accent }} />
                          <span className="su-theme-label" title={saved.name}>{saved.name}</span>
                          <ActionButton onClick={() => store.applySavedTheme(index)}>{t('ui.appearance_apply')}</ActionButton>
                          <ActionButton tone="danger" onClick={() => store.deleteSavedTheme(index)}>{t('ui.appearance_delete')}</ActionButton>
                        </li>
                      ))}
                    </ul>
                  )}
                </SettingsCard>

                <SettingsCard title={t('ui.pro_matlib_title')} icon={<SquareStack size={15} />} wide>
                  <p className="su-help">{t('ui.pro_matlib_help')}</p>
                  <div className="su-theme-name">
                    <TextField label={t('ui.pro_matlib_name')} value={materialName} onChange={setMaterialName} placeholder={t('ui.pro_matlib_name')} />
                    <ColorField label={t('ui.pro_matlib_color')} value={materialColor} onChange={setMaterialColor} />
                    <ActionButton tone="accent" onClick={addCustomMaterial}>{t('ui.pro_matlib_add')}</ActionButton>
                    <ActionButton onClick={() => void exportMaterialLibrary()}><Download size={13} />{t('ui.pro_matlib_export')}</ActionButton>
                    <ActionButton onClick={() => void importMaterialLibrary()}><FolderOpen size={13} />{t('ui.pro_matlib_import')}</ActionButton>
                  </div>
                  <div className="su-matlib-grid">
                    <div className="su-matlib-cell">
                      <span>{t('ui.pro_matlib_metalness')}</span>
                      <Slider label={t('ui.pro_matlib_metalness')} min={0} max={1} step={0.05} value={materialMetalness} onChange={setMaterialMetalness} format={(value) => `${Math.round(value * 100)}%`} />
                    </div>
                    <div className="su-matlib-cell">
                      <span>{t('ui.pro_matlib_roughness')}</span>
                      <Slider label={t('ui.pro_matlib_roughness')} min={0} max={1} step={0.05} value={materialRoughness} onChange={setMaterialRoughness} format={(value) => `${Math.round(value * 100)}%`} />
                    </div>
                    <div className="su-matlib-cell">
                      <span>{t('ui.pro_matlib_opacity')}</span>
                      <Slider label={t('ui.pro_matlib_opacity')} min={0.1} max={1} step={0.05} value={materialOpacity} onChange={setMaterialOpacity} format={(value) => `${Math.round(value * 100)}%`} />
                    </div>
                    <div className="su-matlib-cell">
                      <span>{t('ui.pro_matlib_density')}</span>
                      <NumberField label={t('ui.pro_matlib_density')} value={materialDensity} min={0.01} max={30} step={0.1} suffix="g/cm³" onChange={setMaterialDensity} />
                    </div>
                  </div>
                  {store.customMaterials.length > 0 ? (
                    <ul className="su-theme-list" data-material-list>
                      {store.customMaterials.map((entry) => (
                        <li key={entry.id}>
                          <span className="su-theme-swatch" style={{ background: entry.color }} />
                          <span className="su-theme-label" title={entry.name}>{entry.name} · {Math.round(entry.metalness * 100)}% / {Math.round(entry.roughness * 100)}% / {Math.round(entry.opacity * 100)}%</span>
                          <ActionButton tone="danger" onClick={() => store.deleteCustomMaterial(entry.id)}>{t('ui.appearance_delete')}</ActionButton>
                        </li>
                      ))}
                    </ul>
                  ) : <p className="su-note">{t('ui.pro_matlib_empty')}</p>}
                </SettingsCard>
              </>
            )}

            {section === 'layout' && (
              <>
                <SettingsCard title={t('ui.layout_panels')} icon={<PanelLeftClose size={15} />}>
                  <p className="su-help">{t('ui.layout_panels_help')}</p>
                  <SettingsRow label={t('ui.layout_tree')}><Switch label={t('ui.layout_tree')} checked={store.treeVisible} onChange={store.toggleTree} /></SettingsRow>
                  <SettingsRow label={t('ui.layout_properties')}><Switch label={t('ui.layout_properties')} checked={store.propertiesVisible} onChange={store.toggleProperties} /></SettingsRow>
                  <SettingsRow label={`${t('ui.layout_tree')} · ${t('ui.layout_float')}`}>
                    <Switch label={`${t('ui.layout_tree')} · ${t('ui.layout_float')}`} checked={store.treeFloating} onChange={() => store.togglePanelFloating('tree')} />
                  </SettingsRow>
                  <SettingsRow label={`${t('ui.layout_properties')} · ${t('ui.layout_float')}`}>
                    <Switch label={`${t('ui.layout_properties')} · ${t('ui.layout_float')}`} checked={store.propertiesFloating} onChange={() => store.togglePanelFloating('properties')} />
                  </SettingsRow>
                  <SettingsRow label={t('ui.layout_ribbon')}><Switch label={t('ui.layout_ribbon')} checked={store.ribbonVisible} onChange={store.toggleRibbon} /></SettingsRow>
                  <SettingsRow label={t('ui.layout_statusbar')}><Switch label={t('ui.layout_statusbar')} checked={store.statusBarVisible} onChange={store.toggleStatusBar} /></SettingsRow>
                  <SettingsRow label={t('ui.layout_viewcube')}><Switch label={t('ui.layout_viewcube')} checked={store.viewCubeVisible} onChange={(value) => store.set('viewCubeVisible', value)} /></SettingsRow>
                  <SettingsRow label={t('ui.status_show_coords')} help={t('ui.status_show_coords_help')}>
                    <Switch label={t('ui.status_show_coords')} checked={store.statusShowCoords} onChange={(value) => store.set('statusShowCoords', value)} />
                  </SettingsRow>
                </SettingsCard>

                <SettingsCard title={t('ui.layout_widths')} icon={<SquareStack size={15} />}>
                  <p className="su-help">{t('ui.layout_widths_help')}</p>
                  <SettingsRow label={t('ui.layout_tree_width')}>
                    <NumberField label={t('ui.layout_tree_width')} value={store.treeWidth} min={180} max={420} step={4} suffix="px" onChange={(value) => store.setPanelWidth('tree', value)} />
                  </SettingsRow>
                  <SettingsRow label={t('ui.layout_properties_width')}>
                    <NumberField label={t('ui.layout_properties_width')} value={store.propertiesWidth} min={190} max={460} step={4} suffix="px" onChange={(value) => store.setPanelWidth('properties', value)} />
                  </SettingsRow>
                  <SettingsRow label={t('ui.layout_dock')} help={t('ui.layout_dock_help')}>
                    <span className="su-dock-pair">
                      <Select label={t('ui.layout_tree')} value={store.treeDock} options={[{ value: 'left', label: t('ui.layout_dock_left') }, { value: 'right', label: t('ui.layout_dock_right') }]} onChange={(value) => store.setPanelDock('tree', value as PanelDockSide)} />
                      <Select label={t('ui.layout_properties')} value={store.propertiesDock} options={[{ value: 'left', label: t('ui.layout_dock_left') }, { value: 'right', label: t('ui.layout_dock_right') }]} onChange={(value) => store.setPanelDock('properties', value as PanelDockSide)} />
                    </span>
                  </SettingsRow>
                </SettingsCard>

                <SettingsCard title={t('ui.layout_presets')} icon={<Grid2X2 size={15} />} wide>
                  <p className="su-help">{t('ui.layout_presets_help')}</p>
                  <div className="su-preset-grid">
                    {([
                      ['default', 'ui.layout_preset_default'],
                      ['compact', 'ui.layout_preset_compact'],
                      ['aiFocused', 'ui.layout_preset_ai'],
                      ['inspect', 'ui.layout_preset_inspect'],
                    ] as [LayoutPreset, string][]).map(([preset, labelKey]) => (
                      <button key={preset} type="button" className={`su-preset${store.layoutPreset === preset ? ' on' : ''}`} onClick={() => store.applyLayoutPreset(preset)}>
                        <span className="su-preset-preview" data-preset={preset}><i /><i /><i /></span>
                        <strong>{t(labelKey)}</strong>
                      </button>
                    ))}
                  </div>
                  <div className="su-inline-actions">
                    <ActionButton onClick={store.resetLayout}><RotateCcw size={13} />{t('ui.layout_reset')}</ActionButton>
                    <ActionButton onClick={() => void saveLayout()}><FolderOpen size={13} />{t('ui.layout_save')}</ActionButton>
                    <ActionButton onClick={() => void loadLayout()}><ChevronRight size={13} />{t('ui.layout_load')}</ActionButton>
                  </div>
                  <p className="su-note">{t('ui.layout_file_help')}</p>
                </SettingsCard>
              </>
            )}

            {section === 'icons' && <IconSettings iconThemes={iconThemes} onReloadIconThemes={onReloadIconThemes} />}

            {section === 'view' && (
              <>
                <SettingsCard title={t('ui.view_overlays')} icon={<Eye size={15} />}>
                  <p className="su-help">{t('ui.view_overlays_help')}</p>
                  <div className="su-chip-grid">
                    {([
                      ['ui.view_grid', store.gridVisible, store.toggleGrid],
                      ['ui.view_axes', store.axesVisible, store.toggleAxes],
                      ['ui.view_gizmo', store.gizmoVisible, () => store.set('gizmoVisible', !store.gizmoVisible)],
                      ['ui.view_viewcube', store.viewCubeVisible, () => store.set('viewCubeVisible', !store.viewCubeVisible)],
                    ] as [string, boolean, () => void][]).map(([labelKey, checked, toggle]) => (
                      <button key={labelKey} type="button" className={`su-chip${checked ? ' on' : ''}`} aria-pressed={checked} onClick={toggle}>
                        <span className="su-chip-dot" />{t(labelKey)}
                      </button>
                    ))}
                  </div>
                  <SettingsRow label={t('ui.view_shadow')} help={t('ui.view_shadow_help')}>
                    <Switch label={t('ui.view_shadow')} checked={store.groundShadow} onChange={(value) => store.set('groundShadow', value)} />
                  </SettingsRow>
                </SettingsCard>

                <SettingsCard title={t('ui.view_quality')} icon={<Gauge size={15} />}>
                  <SettingsRow label={t('ui.view_quality')} help={t('ui.view_quality_help')}>
                    <Segmented<GraphicsQuality>
                      label={t('ui.view_quality')}
                      value={store.graphicsQuality}
                      onChange={(value) => store.set('graphicsQuality', value)}
                      options={[
                        { value: 'fastest', label: t('ui.view_fast') },
                        { value: 'balanced', label: t('ui.view_balanced') },
                        { value: 'quality', label: t('ui.view_quality_highest') },
                      ]}
                    />
                  </SettingsRow>
                  <SettingsRow label={t('ui.view_antialias')} help={t('ui.view_antialias_help')}>
                    <Switch label={t('ui.view_antialias')} checked={store.antialias} onChange={(value) => store.set('antialias', value)} />
                  </SettingsRow>
                  <SettingsRow label={t('ui.view_background')} help={t('ui.view_background_help')}>
                    <Select
                      label={t('ui.view_background')}
                      value={store.viewportBackground}
                      options={[
                        { value: 'theme', label: t('ui.view_background_theme') },
                        { value: 'graphite', label: t('ui.view_background_graphite') },
                        { value: 'slate', label: t('ui.view_background_slate') },
                        { value: 'light', label: t('ui.view_background_light') },
                      ]}
                      onChange={(value) => store.set('viewportBackground', value as ViewportBackground)}
                    />
                  </SettingsRow>
                  <SettingsRow label={t('ui.view_fps')} help={t('ui.view_fps_help')}>
                    <Switch label={t('ui.view_fps')} checked={store.showFps} onChange={(value) => store.set('showFps', value)} />
                  </SettingsRow>
                  <SettingsRow label={t('ui.view_grid_spacing')} help={t('ui.view_grid_spacing_help')}>
                    <NumberField label={t('ui.view_grid_spacing')} value={store.gridSpacing} min={1} max={100} step={1} suffix="mm" onChange={(value) => store.set('gridSpacing', value)} />
                  </SettingsRow>
                  <SettingsRow label={t('ui.view_fov')} help={t('ui.view_fov_help')}>
                    <Slider label={t('ui.view_fov')} min={15} max={90} step={1} value={store.fov} onChange={(value) => store.set('fov', value)} format={(value) => `${Math.round(value)}°`} />
                  </SettingsRow>
                  <SettingsRow label={t('ui.view_color_vision')} help={t('ui.view_color_vision_help')}>
                    <Select
                      label={t('ui.view_color_vision')}
                      value={store.colorVision}
                      options={[
                        { value: 'off', label: t('ui.view_cv_off') },
                        { value: 'protan', label: t('ui.view_cv_protan') },
                        { value: 'deutan', label: t('ui.view_cv_deutan') },
                        { value: 'tritan', label: t('ui.view_cv_tritan') },
                      ]}
                      onChange={(value) => store.set('colorVision', value as ColorVisionMode)}
                    />
                  </SettingsRow>
                  <SettingsRow label={t('ui.view_scale_bar')} help={t('ui.view_scale_bar_help')}>
                    <Switch label={t('ui.view_scale_bar')} checked={store.scaleBarVisible} onChange={(value) => store.set('scaleBarVisible', value)} />
                  </SettingsRow>
                  <SettingsRow label={t('ui.view_angle_readout')} help={t('ui.view_angle_readout_help')}>
                    <Switch label={t('ui.view_angle_readout')} checked={store.angleReadoutVisible} onChange={(value) => store.set('angleReadoutVisible', value)} />
                  </SettingsRow>
                  <SettingsRow label={t('ui.view_section')} help={t('ui.view_section_help')}>
                    <Switch label={t('ui.view_section')} checked={store.sectionEnabled} onChange={(value) => store.set('sectionEnabled', value)} />
                  </SettingsRow>
                  <SettingsRow label={t('ui.view_section_offset')}>
                    <Slider label={t('ui.view_section_offset')} min={-300} max={300} step={1} value={store.sectionOffset} onChange={(value) => store.set('sectionOffset', value)} format={(value) => `${Math.round(value)} mm`} />
                  </SettingsRow>
                  <SettingsRow label={t('ui.view_section_axis')} help={t('ui.view_section_axis_help')}>
                    <Segmented<SectionAxis>
                      label={t('ui.view_section_axis')}
                      value={store.sectionAxis}
                      onChange={(value) => store.set('sectionAxis', value)}
                      options={[{ value: 'x', label: 'X' }, { value: 'y', label: 'Y' }, { value: 'z', label: 'Z' }]}
                    />
                  </SettingsRow>
                  <SettingsRow label={t('ui.view_section_flip')} help={t('ui.view_section_flip_help')}>
                    <Switch label={t('ui.view_section_flip')} checked={store.sectionFlip} onChange={(value) => store.set('sectionFlip', value)} />
                  </SettingsRow>
                </SettingsCard>

                <SettingsCard title={t('ui.view_navigation')} icon={<Cpu size={15} />}>
                  <p className="su-help">{t('ui.view_navigation_help')}</p>
                  <SettingsRow label={t('ui.view_nav_preset')} help={t('ui.view_nav_preset_help')}>
                    <Select
                      label={t('ui.view_nav_preset')}
                      value={store.navigationPreset}
                      options={[
                        { value: 'symcad', label: t('ui.view_nav_symcad') },
                        { value: 'fusion', label: t('ui.view_nav_fusion') },
                        { value: 'solidworks', label: t('ui.view_nav_solidworks') },
                        { value: 'blender', label: t('ui.view_nav_blender') },
                        { value: 'custom', label: t('ui.view_nav_custom') },
                      ]}
                      onChange={(value) => store.applyNavigationPreset(value as NavigationPreset)}
                    />
                  </SettingsRow>
                  <SettingsRow label={t('ui.view_zoom')} help={t('ui.view_zoom_help')}>
                    <Segmented<ZoomDirection>
                      label={t('ui.view_zoom')}
                      value={store.zoomDirection}
                      onChange={(value) => store.set('zoomDirection', value)}
                      options={[{ value: 'default', label: t('ui.view_zoom_default') }, { value: 'reverse', label: t('ui.view_zoom_reverse') }]}
                    />
                  </SettingsRow>
                  <SettingsRow label={t('ui.view_zoom_cursor')} help={t('ui.view_zoom_cursor_help')}>
                    <Switch label={t('ui.view_zoom_cursor')} checked={store.zoomToCursor} onChange={(value) => store.set('zoomToCursor', value)} />
                  </SettingsRow>
                  <SettingsRow label={t('ui.view_orbit')} help={t('ui.view_orbit_help')}>
                    <Slider label={t('ui.view_orbit')} min={0.4} max={2} step={0.05} value={store.orbitSensitivity} onChange={(value) => store.set('orbitSensitivity', value)} format={(value) => `${value.toFixed(2)}×`} />
                  </SettingsRow>
                </SettingsCard>

                <SettingsCard title={t('ui.view_mouse')} icon={<MousePointer2 size={15} />}>
                  <p className="su-help">{t('ui.view_mouse_help')}</p>
                  <SettingsRow label={t('ui.view_mouse_orbit')}>
                    <Select
                      label={t('ui.view_mouse_orbit')}
                      value={store.orbitButton}
                      options={[
                        { value: 'left', label: t('ui.view_mouse_left') },
                        { value: 'middle', label: t('ui.view_mouse_middle') },
                        { value: 'right', label: t('ui.view_mouse_right') },
                      ]}
                      onChange={(value) => { store.set('orbitButton', value as MouseButtonName); store.set('navigationPreset', 'custom') }}
                    />
                  </SettingsRow>
                  <SettingsRow label={t('ui.view_mouse_pan')}>
                    <Select
                      label={t('ui.view_mouse_pan')}
                      value={store.panButton}
                      options={[
                        { value: 'left', label: t('ui.view_mouse_left') },
                        { value: 'middle', label: t('ui.view_mouse_middle') },
                        { value: 'right', label: t('ui.view_mouse_right') },
                      ]}
                      onChange={(value) => { store.set('panButton', value as MouseButtonName); store.set('navigationPreset', 'custom') }}
                    />
                  </SettingsRow>
                  {store.orbitButton === store.panButton && <p className="su-note">{t('ui.view_mouse_conflict')}</p>}
                </SettingsCard>
              </>
            )}

            {section === 'geometry' && (
              <>
                <SettingsCard title={t('ui.geometry_precision')} icon={<Ruler size={15} />}>
                  <p className="su-help">{t('ui.geometry_precision_help')}</p>
                  <SettingsRow label={t('ui.general_decimals')}>
                    <NumberField label={t('ui.general_decimals')} value={store.decimals} min={0} max={6} onChange={(value) => store.set('decimals', value)} />
                  </SettingsRow>
                  <SettingsRow label={t('ui.general_angle_decimals')}>
                    <NumberField label={t('ui.general_angle_decimals')} value={store.angleDecimals} min={0} max={4} onChange={(value) => store.set('angleDecimals', value)} />
                  </SettingsRow>
                  <SettingsRow label={t('ui.geometry_tolerance')} help={t('ui.geometry_tolerance_help')}>
                    <NumberField label={t('ui.geometry_tolerance')} value={store.tolerance} min={0.001} max={1} step={0.001} suffix="mm" onChange={(value) => store.set('tolerance', value)} />
                  </SettingsRow>
                  <SettingsRow label={t('ui.geometry_snap')} help={t('ui.geometry_snap_help')}>
                    <Switch label={t('ui.geometry_snap')} checked={store.snapEnabled} onChange={(value) => store.set('snapEnabled', value)} />
                  </SettingsRow>
                  <SettingsRow label={t('ui.geometry_construction')} help={t('ui.geometry_construction_help')}>
                    <Switch label={t('ui.geometry_construction')} checked={store.constructionVisible} onChange={(value) => store.set('constructionVisible', value)} />
                  </SettingsRow>
                  <p className="su-note">{t('ui.geometry_note')}</p>
                </SettingsCard>
              </>
            )}

            {section === 'ai' && (
              <>
                <SettingsCard title={t('ui.ai_enable')} icon={<Sparkles size={15} />}>
                  <SettingsRow label={t('ui.ai_enable')} help={t('ui.ai_enable_help')}>
                    <Switch label={t('ui.ai_enable')} checked={store.aiEnabled} onChange={(value) => store.set('aiEnabled', value)} />
                  </SettingsRow>
                  <SettingsRow label={t('ui.ai_endpoint')} help={t('ui.ai_endpoint_help')}>
                    <TextField label={t('ui.ai_endpoint')} value={store.aiEndpoint} placeholder="http://127.0.0.1:11434/v1" monospace onChange={(value) => store.set('aiEndpoint', value)} />
                  </SettingsRow>
                  <SettingsRow label={t('ui.ai_model')} help={t('ui.ai_model_help')}>
                    <TextField label={t('ui.ai_model')} value={store.aiModel} placeholder="gpt-4o-mini" monospace onChange={(value) => store.set('aiModel', value)} />
                  </SettingsRow>
                  <SettingsRow label={t('ui.ai_key')} help={t('ui.ai_key_help')}>
                    <TextField label={t('ui.ai_key')} value={store.aiApiKey} type="password" placeholder="sk-…" monospace onChange={(value) => store.set('aiApiKey', value)} />
                  </SettingsRow>
                </SettingsCard>

                <SettingsCard title={t('ui.ai_request')} icon={<Rocket size={15} />}>
                  <SettingsRow label={t('ui.ai_temperature')} help={t('ui.ai_temperature_help')}>
                    <NumberField label={t('ui.ai_temperature')} value={store.aiTemperature} min={0} max={2} step={0.1} suffix="" onChange={(value) => store.set('aiTemperature', value)} />
                  </SettingsRow>
                  <SettingsRow label={t('ui.ai_max_tokens')} help={t('ui.ai_max_tokens_help')}>
                    <NumberField label={t('ui.ai_max_tokens')} value={store.aiMaxTokens} min={256} max={32000} suffix="tok" onChange={(value) => store.set('aiMaxTokens', value)} />
                  </SettingsRow>
                  <SettingsRow label={t('ui.ai_timeout')} help={t('ui.ai_timeout_help')}>
                    <NumberField label={t('ui.ai_timeout')} value={store.aiTimeoutSeconds} min={5} max={3600} suffix="s" onChange={(value) => store.set('aiTimeoutSeconds', value)} />
                  </SettingsRow>
                  <SettingsRow label={t('ui.ai_image_timeout')} help={t('ui.ai_image_timeout_help')}>
                    <NumberField label={t('ui.ai_image_timeout')} value={store.aiImageTimeoutSeconds} min={5} max={3600} suffix="s" onChange={(value) => store.set('aiImageTimeoutSeconds', value)} />
                  </SettingsRow>
                  <SettingsRow label={t('ui.ai_stream')} help={t('ui.ai_stream_help')}>
                    <Switch label={t('ui.ai_stream')} checked={store.aiStream} onChange={(value) => store.set('aiStream', value)} />
                  </SettingsRow>
                </SettingsCard>

                <SettingsCard title={t('ui.ai_status')} icon={<Activity size={15} />} wide>
                  <SettingsRow label={t('ui.ai_status')} help={aiStatusHelp}>
                    <ActionButton onClick={() => void runAiConnectionTest()}>
                      {aiTest.kind === 'testing' ? <span className="ai-spinner" /> : <Activity size={13} />}
                      {t('ui.ai_connection_test')}
                    </ActionButton>
                  </SettingsRow>
                </SettingsCard>

                <SettingsCard title={t('ui.ai_skills')} icon={<Cpu size={15} />}>
                  <p className="su-help">{t('ui.ai_skills_help')}</p>
                  <SettingsRow label={t('ui.ai_vision')} help={t('ui.ai_vision_help')}>
                    <Switch label={t('ui.ai_vision')} checked={store.visionEnabled} onChange={(value) => store.set('visionEnabled', value)} />
                  </SettingsRow>
                  <SettingsRow label={t('ui.ai_text')} help={t('ui.ai_text_help')}>
                    <Switch label={t('ui.ai_text')} checked={store.textToCadEnabled} onChange={(value) => store.set('textToCadEnabled', value)} />
                  </SettingsRow>
                  <p className="su-note">{t('ui.ai_note')}</p>
                </SettingsCard>
              </>
            )}

            {section === 'files' && (
              <>
                <SettingsCard title={t('ui.pro_docprops_title')} icon={<History size={15} />} wide>
                  <p className="su-help">{t('ui.pro_docprops_help')}</p>
                  <div className="su-color-grid">
                    {([
                      ['partNumber', 'ui.pro_docprops_part_number'],
                      ['revision', 'ui.pro_docprops_revision'],
                      ['author', 'ui.pro_docprops_author'],
                      ['organization', 'ui.pro_docprops_organization'],
                      ['description', 'ui.pro_docprops_description'],
                      ['license', 'ui.pro_docprops_license'],
                    ] as [keyof DocumentMetadata, string][]).map(([field, labelKey]) => (
                      <div key={field} className="su-color-cell">
                        <TextField
                          label={t(labelKey)}
                          value={metadata[field] ?? ''}
                          placeholder={t(labelKey)}
                          onChange={(value) => onMetadataChange?.({ ...metadata, [field]: value || undefined })}
                        />
                      </div>
                    ))}
                  </div>
                </SettingsCard>

                <SettingsCard title={t('ui.pro_export_name_title')} icon={<FolderOpen size={15} />} wide>
                  <p className="su-help">{t('ui.pro_export_name_help')}</p>
                  <SettingsRow label={t('ui.pro_export_name_template')} help={`${t('ui.pro_export_name_placeholders')}: {design} {body} {source} {part_number} {revision} {author} {organization} {description} {license}`}>
                    <TextField
                      label={t('ui.pro_export_name_template')}
                      value={store.exportNameTemplate}
                      placeholder="{design}"
                      monospace
                      onChange={(value) => store.set('exportNameTemplate', value)}
                    />
                  </SettingsRow>
                  <p className="su-note">
                    {t('ui.pro_export_name_example')}: <strong>{formatExportName(store.exportNameTemplate, { design: documentNameFallback, body: t('ui.pro_docprops_body_example'), metadata })}.stl</strong>
                  </p>
                </SettingsCard>

                <SettingsCard title={t('ui.files_default_folder')} icon={<FolderOpen size={15} />} wide>
                  <p className="su-help">{t('ui.files_default_folder_help')}</p>
                  <SettingsRow label={t('ui.files_default_folder')} help={web ? t('ui.web_desktop_only') : defaultFolder || '…'}>
                    {!web && <ActionButton data-files-choose-folder onClick={() => void chooseDefaultFolder()}><FolderOpen size={13} />{t('ui.files_choose_folder')}</ActionButton>}
                  </SettingsRow>
                </SettingsCard>

                <SettingsCard title={t('ui.files_autosave')} icon={<FolderOpen size={15} />}>
                  <SettingsRow label={t('ui.files_autosave')} help={t('ui.files_autosave_help')}>
                    <Switch label={t('ui.files_autosave')} checked={store.autosaveEnabled} onChange={(value) => store.set('autosaveEnabled', value)} />
                  </SettingsRow>
                  <SettingsRow label={t('ui.files_autosave_interval')} help={t('ui.files_autosave_interval_help')}>
                    <NumberField label={t('ui.files_autosave_interval')} value={store.autosaveMinutes} min={1} max={60} suffix="min" onChange={(value) => store.set('autosaveMinutes', value)} />
                  </SettingsRow>
                  <SettingsRow label={t('ui.files_history')} help={t('ui.files_history_help')}>
                    <NumberField label={t('ui.files_history')} value={store.autosaveHistory} min={0} max={50} onChange={(value) => store.set('autosaveHistory', value)} />
                  </SettingsRow>
                  <SettingsRow label={t('ui.files_backup')} help={t('ui.files_backup_help')}>
                    <Switch label={t('ui.files_backup')} checked={store.backupEnabled} onChange={(value) => store.set('backupEnabled', value)} />
                  </SettingsRow>
                  <SettingsRow label={t('ui.files_backup_count')} help={t('ui.files_backup_count_help')}>
                    <NumberField label={t('ui.files_backup_count')} value={store.backupCount} min={1} max={20} onChange={(value) => store.set('backupCount', value)} />
                  </SettingsRow>
                  <SettingsRow label={t('ui.files_confirm')} help={t('ui.files_confirm_help')}>
                    <Switch label={t('ui.files_confirm')} checked={store.confirmOnExit} onChange={(value) => store.set('confirmOnExit', value)} />
                  </SettingsRow>
                  <p className="su-note">{t('ui.files_note')}</p>
                </SettingsCard>

                <SettingsCard title={t('ui.files_history')} icon={<History size={15} />} wide>
                  <p className="su-help">{t('ui.files_history_note')}</p>
                  {autosaves.length === 0
                    ? <p className="su-note">{t('ui.files_no_autosave')}</p>
                    : (
                      <ul className="su-history-list">
                        {autosaves.slice(0, 6).map((entry) => (
                          <li key={entry.file} data-autosave-file={entry.file}>
                            <span className="su-history-date" data-autosave-date>{formatStamp(entry.savedAt)}</span>
                            <span className="su-history-size" data-autosave-size>{Math.max(1, Math.round(entry.size / 1024))} KB</span>
                            <ActionButton data-autosave-restore onClick={() => void restoreAutosave(entry.file)}>
                              {restoring === entry.file ? '…' : t('ui.files_restore')}
                            </ActionButton>
                          </li>
                        ))}
                      </ul>
                    )}
                  <div className="su-inline-actions">
                    <ActionButton onClick={() => void restoreAutosave('')}><RotateCcw size={13} />{t('ui.files_restore')}</ActionButton>
                    {!web && <ActionButton data-files-open-folder onClick={() => void window.symcad.openAppFolder('userData')}><FolderOpen size={13} />{t('ui.files_open_folder')}</ActionButton>}
                  </div>
                </SettingsCard>

                <SettingsCard title={t('ui.recent_title')} icon={<History size={15} />} wide>
                  <p className="su-help">{t('ui.recent_help')}</p>
                  <SettingsRow label={t('ui.recent_limit')} help={t('ui.recent_limit_help')}>
                    <NumberField label={t('ui.recent_limit')} value={store.recentLimit} min={1} max={20} onChange={(value) => store.set('recentLimit', value)} />
                  </SettingsRow>
                  {store.recentFiles.length === 0
                    ? <p className="su-note">{t('ui.recent_empty')}</p>
                    : (
                      <ul className="su-history-list">
                        {store.recentFiles.map((file) => (
                          <li key={file.path}>
                            <span className="su-history-name" title={file.path}>{file.name}</span>
                            <span className="su-history-date">{formatStamp(file.openedAt)}</span>
                            <ActionButton onClick={() => store.removeRecentFile(file.path)}><Trash2 size={13} />{t('ui.recent_remove')}</ActionButton>
                          </li>
                        ))}
                      </ul>
                    )}
                </SettingsCard>
              </>
            )}

            {section === 'integration' && (
              web ? (
                <SettingsCard title={t('ui.integration_shortcuts')} icon={<Monitor size={15} />}>
                  <p className="su-note" data-web-note>{t('ui.web_desktop_only')}</p>
                </SettingsCard>
              ) : (
              <>
                <SettingsCard title={t('ui.integration_shortcuts')} icon={<Monitor size={15} />}>
                  <p className="su-help">{t('ui.integration_shortcuts_help')}</p>
                  <SettingsRow label={t('ui.integration_desktop')} help={t('ui.integration_desktop_help')}>
                    <ActionButton onClick={() => void createShortcut('desktop')} title={t('ui.integration_desktop')}>
                      {busy === 'desktop' ? '…' : 'SymCad.lnk'}
                    </ActionButton>
                  </SettingsRow>
                  <SettingsRow label={t('ui.integration_startmenu')} help={t('ui.integration_startmenu_help')}>
                    <ActionButton onClick={() => void createShortcut('startmenu')} title={t('ui.integration_startmenu')}>
                      {busy === 'startmenu' ? '…' : t('ui.integration_startmenu_shortcut')}
                    </ActionButton>
                  </SettingsRow>
                </SettingsCard>

                <SettingsCard title={t('ui.integration_assoc')} icon={<SquareStack size={15} />}>
                  <SettingsRow label={t('ui.integration_assoc')} help={t('ui.integration_assoc_help')}>
                    <code className="su-code">.symcad · .stl · .step</code>
                  </SettingsRow>
                  <SettingsRow label={t('ui.integration_appid')} help={t('ui.integration_appid_help')}>
                    <code className="su-code">com.symcad.desktop</code>
                  </SettingsRow>
                  <p className="su-note">{t('ui.integration_assoc_note')}</p>
                </SettingsCard>

                <SettingsCard title={t('ui.integration_launcher')} icon={<Rocket size={15} />} wide>
                  <p className="su-help">{t('ui.integration_launcher_help')}</p>
                  <div className="su-inline-actions">
                    <ActionButton tone="accent" onClick={() => void createShortcut('desktop')}><Rocket size={13} />{t('ui.integration_desktop')}</ActionButton>
                    <ActionButton onClick={() => void createShortcut('startmenu')}><SquareStack size={13} />{t('ui.integration_startmenu')}</ActionButton>
                    <ActionButton onClick={() => void openDocumentsFolder()}><FolderOpen size={13} />{t('ui.integration_open_folder')}</ActionButton>
                  </div>
                  <p className="su-note">{t('ui.integration_launcher_note')}</p>
                </SettingsCard>
              </>
              )
            )}

            {section === 'reports' && (
              <>
                <SettingsCard title={t('ui.report_settings_whatsapp_title')} icon={<MessageCircle size={15} />} wide>
                  <p className="su-help">{t('ui.report_settings_whatsapp_help')}</p>
                  <SettingsRow label={t('ui.report_settings_whatsapp_title')} help={SUPPORT_WHATSAPP_URL}>
                    <TextField
                      label={t('ui.report_settings_whatsapp_title')}
                      value={store.supportWhatsapp}
                      placeholder={SUPPORT_WHATSAPP_URL}
                      monospace
                      testId="support-group"
                      onChange={(value) => store.set('supportWhatsapp', value)}
                    />
                  </SettingsRow>
                  <div className="su-inline-actions">
                    <ActionButton tone="accent" data-support-group-open onClick={() => void window.symcad.openExternalUrl(supportGroup)}>
                      <MessageCircle size={13} />{t('ui.report_settings_whatsapp_open')}
                    </ActionButton>
                    <ActionButton data-support-group-copy onClick={copySupportGroup}>
                      {groupCopied ? <Check size={13} /> : <Copy size={13} />}
                      {groupCopied ? t('ui.report_settings_whatsapp_copied') : t('ui.report_settings_whatsapp_copy')}
                    </ActionButton>
                  </div>
                </SettingsCard>

                <SettingsCard title={t('ui.report_settings_email_title')} icon={<Bug size={15} />} wide>
                  <p className="su-help">{t('ui.report_settings_email_help')}</p>
                  <SettingsRow label={t('ui.report_settings_endpoint')} help={t('ui.report_settings_endpoint_help')}>
                    <TextField
                      label={t('ui.report_settings_endpoint')}
                      value={store.reportEndpoint}
                      placeholder="https://…"
                      monospace
                      testId="report-endpoint"
                      onChange={(value) => store.set('reportEndpoint', value)}
                    />
                  </SettingsRow>
                  <div className="su-inline-actions">
                    {!web && <ActionButton tone="accent" data-report-test-button disabled={reportTest.kind === 'testing'} onClick={() => void testReport()}>
                      {reportTest.kind === 'testing' ? t('ui.report_settings_testing') : t('ui.report_settings_test')}
                    </ActionButton>}
                  </div>
                  {web && <p className="su-note" data-web-note>{t('ui.web_desktop_only')}</p>}
                  {reportTest.kind === 'ok' && (
                    <p className="su-ok-text" data-report-test="sent">{t('ui.report_settings_ok')}</p>
                  )}
                  {reportTest.kind === 'failed' && (
                    <p className="su-error-text" data-report-test={reportTest.delivery ?? 'failed'}>
                      {t('ui.report_settings_fail', { reason: reportReason(reportTest.delivery) })}
                    </p>
                  )}
                  <p className="su-note">{t('ui.report_settings_note')}</p>
                </SettingsCard>
              </>
            )}

            {section === 'privacy' && (
              <SettingsCard title={t('ui.privacy_title')} icon={<ShieldCheck size={15} />} wide>
                <p className="su-help">{t('ui.privacy_intro')}</p>
                <SettingsRow label={t('ui.privacy_telemetry')} help={t('ui.privacy_telemetry_help')}>
                  <Switch
                    label={t('ui.privacy_telemetry')}
                    checked={store.telemetryEnabled}
                    onChange={(value) => store.set('telemetryEnabled', value)}
                  />
                </SettingsRow>
                <p className="su-note">{t('ui.privacy_note')}</p>
              </SettingsCard>
            )}

            {section === 'tests' && (
              <SettingsCard title={t('ui.nav_tests')} icon={<ListChecks size={15} />}>
                <SelfTestPanel onNotify={onNotify} />
              </SettingsCard>
            )}

            {section === 'updates' && (
              <SettingsCard title={t('ui.nav_updates')} icon={<Download size={15} />} wide>
                <p className="su-help" data-current-version={version}>{t('ui.upd_current', { version })}</p>
                <p className="su-help" data-build-stamp={buildStamp}>
                  {t('ui.upd_build', { date: buildStamp ? new Date(buildStamp).toLocaleString() : '—' })}
                </p>
                {web ? (
                  <p className="su-note" data-web-note>{t('ui.web_desktop_only')}</p>
                ) : (
                <>
                <SettingsRow label={t('ui.upd_auto')} help={t('ui.upd_auto_help')}>
                  <Switch label={t('ui.upd_auto')} checked={store.autoUpdate} onChange={(value) => store.set('autoUpdate', value)} />
                </SettingsRow>
                <SettingsRow label={t('ui.upd_channel')} help={t('ui.upd_channel_help')}>
                  <Segmented<UpdateChannel>
                    label={t('ui.upd_channel')}
                    value={store.updateChannel}
                    onChange={(value) => store.set('updateChannel', value)}
                    options={[
                      { value: 'stable', label: t('ui.upd_channel_stable') },
                      { value: 'beta', label: t('ui.upd_channel_beta') },
                    ]}
                  />
                </SettingsRow>
                <TextField
                  label={t('ui.upd_source')}
                  value={store.updateFeed}
                  onChange={(value) => store.set('updateFeed', value)}
                  placeholder={DEFAULT_UPDATE_FEED}
                  monospace
                />
                <p className="su-help">{t('ui.upd_source_hint')}</p>
                <ActionButton data-update-check tone="accent" disabled={updateCheck.kind === 'checking'} onClick={() => void checkUpdates()}>
                  {updateCheck.kind === 'checking' ? t('ui.upd_checking') : t('ui.upd_check')}
                </ActionButton>
                <p className="su-note">{t('ui.upd_local_help')}</p>
                {updateCheck.kind === 'idle' && <p className="su-help">{t('ui.upd_never')}</p>}
                {updateCheck.kind === 'checking' && <p className="su-help">{t('ui.upd_checking')}</p>}
                {updateCheck.kind === 'error' && (
                  <p className="su-error-text" data-update-status="error">{t('ui.upd_error', { error: updateErrorText(t, updateCheck.result?.error) })}</p>
                )}
                {updateCheck.kind === 'done' && updateCheck.result?.checkedAt && (
                  <p className="su-help" data-update-checked>{formatStamp(updateCheck.result.checkedAt)}</p>
                )}
                {updateCheck.kind === 'done' && updateCheck.result && (
                  updateCheck.result.ok ? (
                    versionNewer(updateCheck.result.latest ?? '', version) ? (
                      <>
                        <p className="su-ok-text" data-update-status="available">{t('ui.upd_available', { version: updateCheck.result.latest })}</p>
                        {updateCheck.result.notes && (
                          <>
                            <strong className="su-note-head">{t('ui.upd_notes')}</strong>
                            <pre className="upd-notes">{updateCheck.result.notes === RELEASE_PAGE_NOTES_FALLBACK ? t('ui.upd_notes_on_page') : updateCheck.result.notes}</pre>
                          </>
                        )}
                        {updateCheck.result.url && (
                          <ActionButton tone="accent" onClick={() => void window.symcad.openExternalUrl(updateCheck.result!.url!)}>
                            {t('ui.upd_download')}
                          </ActionButton>
                        )}
                      </>
                    ) : <p className="su-ok-text" data-update-status="current">{t('ui.upd_up_to_date')}</p>
                  ) : (
                    <p className="su-error-text" data-update-status="error">{t('ui.upd_error', { error: updateErrorText(t, updateCheck.result.error) })}</p>
                  )
                )}
                </>
                )}
              </SettingsCard>
            )}

            {section === 'donate' && (
              <SettingsCard title={t('ui.donate_title')} icon={<HandHeart size={15} />}>
                <p className="su-help">{t('ui.donate_intro')}</p>
                <p className="su-help">{t('ui.donate_how')}</p>
                <div className="donate-settings-actions">
                  <ActionButton tone="accent" onClick={onOpenDonate}>{t('ui.donate_open')}</ActionButton>
                </div>
              </SettingsCard>
            )}

            {section === 'advanced' && (
              <>
                <SettingsCard title={t('ui.advanced_logging')} icon={<Gauge size={15} />}>
                  <p className="su-help">{t('ui.advanced_logging_help')}</p>
                  <SettingsRow label={t('ui.advanced_loglevel')} help={t('ui.advanced_loglevel_help')}>
                    <Select
                      label={t('ui.advanced_loglevel')}
                      value={store.logLevel}
                      options={(['error', 'warn', 'info', 'debug'] as LogLevel[]).map((level) => ({ value: level, label: level }))}
                      onChange={(value) => store.set('logLevel', value as LogLevel)}
                    />
                  </SettingsRow>
                  <SettingsRow label={t('ui.advanced_devtools')} help={t('ui.advanced_devtools_help')}>
                    <Switch label={t('ui.advanced_devtools')} checked={store.devTools} onChange={(value) => store.set('devTools', value)} />
                  </SettingsRow>
                </SettingsCard>

                <SettingsCard title={t('ui.advanced_engine')} icon={<Cpu size={15} />}>
                  <SettingsRow label={t('ui.advanced_engine')} help={t('ui.advanced_engine_help')}>
                    <code className="su-code">three.js · three-bvh-csg</code>
                  </SettingsRow>
                  <SettingsRow label={t('ui.advanced_version')}>
                    <code className="su-code">SymCad {version}</code>
                  </SettingsRow>
                  <p className="su-note">{t('ui.advanced_about_text')}</p>
                </SettingsCard>

                <SettingsCard title={t('ui.diag_title')} icon={<Activity size={15} />}>
                  <p className="su-help">{t('ui.diag_help')}</p>
                  <pre className="upd-notes" data-diagnostics>{diagnostics}</pre>
                  <div className="theme-file-actions">
                    <ActionButton onClick={copyDiagnostics}>
                      {diagCopied ? t('ui.crash_copied') : t('ui.diag_copy')}
                    </ActionButton>
                    {!web && <ActionButton onClick={() => void window.symcad.openAppFolder('userData')}>
                      {t('ui.crash_open_logs')}
                    </ActionButton>}
                  </div>
                </SettingsCard>

                <SettingsCard title={t('ui.advanced_reset')} icon={<RotateCcw size={15} />}>
                  <p className="su-help">{t('ui.advanced_reset_help')}</p>
                  <ActionButton tone="danger" onClick={() => { if (window.confirm(t('ui.advanced_reset_help'))) store.restoreDefaults() }}>
                    {t('ui.advanced_reset_button')}
                  </ActionButton>
                </SettingsCard>
              </>
            )}
          </div>
        </div>

        <footer>
          <span>SymCad · {version}</span>
          <button type="button" onClick={onClose}>{t('ui.shell_done')}</button>
        </footer>
      </section>
    </div>
  )
}
