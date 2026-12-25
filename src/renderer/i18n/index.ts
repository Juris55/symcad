import i18n, { type Resource } from 'i18next'
import { initReactI18next } from 'react-i18next'
import { resources, type SupportedLanguage } from './resources'
import { uiResources } from './ui'
import { aiResources } from './ai'
import { workspaceResources } from './workspace'
import { ribbonResources } from './ribbon'
import { toolResources } from './tools'
import { libraryResources } from './library'
import { assemblyResources } from './assembly'
import { materialResources } from './materials'
import { referenceResources } from './reference'
import { paramResources } from './params'
import { partResources } from './parts'
import { sketchResources } from './sketch'
import { solidResources } from './solid'
import { startResources } from './start'
import { commandResources } from './commands'
import { loadSavedLanguagePacks } from './packs'
import { tutorialResources } from './tutorial'
import { reportResources } from './report'
import { websiteResources } from './website'
import { advancedCoreResources } from './advancedCore'
import { advancedEngineeringResources } from './advancedEngineering'
import { advancedToolsResources } from './advancedTools'
import { manufacturingResources } from './manufacturing'
import { manufacturing2Resources } from './manufacturing2'
import { manufacturing3Resources } from './manufacturing3'
import { manufacturing4Resources } from './manufacturing4'
import { manufacturing5Resources } from './manufacturing5'
import { manufacturing6Resources } from './manufacturing6'
import { manufacturing7Resources } from './manufacturing7'
import { manufacturing8Resources } from './manufacturing8'
import { manufacturing9Resources } from './manufacturing9'
import { manufacturing10Resources } from './manufacturing10'
import { manufacturing11Resources } from './manufacturing11'
import { manufacturing12Resources } from './manufacturing12'
import { manufacturing13Resources } from './manufacturing13'
import { manufacturing14Resources } from './manufacturing14'
import { manufacturing15Resources } from './manufacturing15'
import { manufacturing16Resources } from './manufacturing16'
import { manufacturing17Resources } from './manufacturing17'
import { manufacturing18Resources } from './manufacturing18'
import { manufacturing19Resources } from './manufacturing19'
import { manufacturing20Resources } from './manufacturing20'
import { woodColorResources } from './woodColors'
import { sketchVideoResources } from './sketchVideo'
import { solidColorResources } from './solidColors'
import { assemblyToolResources } from './assemblyTools'
import { surfaceToolResources } from './surfaceTools'
import { sheetBomResources } from './sheetBom'
import { fileErrorResources } from './fileErrors'
import { sketchExtrasResources } from './sketchExtras'
import { advancedCommandResources } from './advancedCommands'
import { simulationResources } from './simulation'
import { proToolResources } from './proTools'
import { proTool2Resources } from './proTools2'
import { proTool3Resources } from './proTools3'
import { proTool4Resources } from './proTools4'

const supported = Object.keys(resources) as SupportedLanguage[]

/**
 * The base catalog holds the original `app.*` keys. Command labels, workspace
 * strings and AI strings are merged over it so each part can grow on its own
 * without editing the large base file. Command labels win where they overlap,
 * because they cover every ribbon button in all eight languages.
 */
const merged = {} as Record<SupportedLanguage, { translation: Record<string, unknown> }>
for (const language of supported) {
  const base = resources[language].translation as unknown as Record<string, unknown>
  const baseApp = (base.app ?? {}) as Record<string, unknown>
  merged[language] = {
    translation: {
      ...base,
      app: {
        ...baseApp,
        ...(commandResources[language] ?? commandResources.en),
        ...(advancedCommandResources[language] ?? advancedCommandResources.en),
      },
      ui: {
        ...(uiResources[language] ?? uiResources.en),
        ...(workspaceResources[language] ?? workspaceResources.en),
        ...(ribbonResources[language] ?? ribbonResources.en),
        ...(toolResources[language] ?? toolResources.en),
        ...(libraryResources[language] ?? libraryResources.en),
        ...(assemblyResources[language] ?? assemblyResources.en),
        ...(materialResources[language] ?? materialResources.en),
        ...(referenceResources[language] ?? referenceResources.en),
        ...(paramResources[language] ?? paramResources.en),
        ...(partResources[language] ?? partResources.en),
        ...(sketchResources[language] ?? sketchResources.en),
        ...(solidResources[language] ?? solidResources.en),
        ...(reportResources[language] ?? reportResources.en),
        ...(websiteResources[language] ?? websiteResources.en),
        ...(advancedCoreResources[language] ?? advancedCoreResources.en),
        ...(advancedEngineeringResources[language] ?? advancedEngineeringResources.en),
        ...(advancedToolsResources[language] ?? advancedToolsResources.en),
        ...(manufacturingResources[language] ?? manufacturingResources.en),
        ...(manufacturing2Resources[language] ?? manufacturing2Resources.en),
        ...(manufacturing3Resources[language] ?? manufacturing3Resources.en),
        ...(manufacturing4Resources[language] ?? manufacturing4Resources.en),
        ...(manufacturing5Resources[language] ?? manufacturing5Resources.en),
        ...(manufacturing6Resources[language] ?? manufacturing6Resources.en),
        ...(manufacturing7Resources[language] ?? manufacturing7Resources.en),
        ...(manufacturing8Resources[language] ?? manufacturing8Resources.en),
        ...(manufacturing9Resources[language] ?? manufacturing9Resources.en),
        ...(manufacturing10Resources[language] ?? manufacturing10Resources.en),
        ...(manufacturing11Resources[language] ?? manufacturing11Resources.en),
        ...(manufacturing12Resources[language] ?? manufacturing12Resources.en),
        ...(manufacturing13Resources[language] ?? manufacturing13Resources.en),
        ...(manufacturing14Resources[language] ?? manufacturing14Resources.en),
        ...(manufacturing15Resources[language] ?? manufacturing15Resources.en),
        ...(manufacturing16Resources[language] ?? manufacturing16Resources.en),
        ...(manufacturing17Resources[language] ?? manufacturing17Resources.en),
        ...(manufacturing18Resources[language] ?? manufacturing18Resources.en),
        ...(manufacturing19Resources[language] ?? manufacturing19Resources.en),
        ...(manufacturing20Resources[language] ?? manufacturing20Resources.en),
        ...(woodColorResources[language] ?? woodColorResources.en),
        ...(sketchVideoResources[language] ?? sketchVideoResources.en),
        ...(solidColorResources[language] ?? solidColorResources.en),
        ...(assemblyToolResources[language] ?? assemblyToolResources.en),
        ...(surfaceToolResources[language] ?? surfaceToolResources.en),
        ...(sheetBomResources[language] ?? sheetBomResources.en),
        ...(fileErrorResources[language] ?? fileErrorResources.en),
        ...(sketchExtrasResources[language] ?? sketchExtrasResources.en),
        ...(simulationResources[language] ?? simulationResources.en),
        ...(proToolResources[language] ?? proToolResources.en),
        ...(proTool2Resources[language] ?? proTool2Resources.en),
        ...(proTool3Resources[language] ?? proTool3Resources.en),
        ...(proTool4Resources[language] ?? proTool4Resources.en),
      },
      start: startResources[language] ?? startResources.en,
      ai: aiResources[language] ?? aiResources.en,
      tutorial: tutorialResources[language] ?? tutorialResources.en,
    },
  }
}

/** Every merged catalogue, so search can match a label in all 8 languages. */
export const mergedResources = merged

const savedLanguage = typeof localStorage !== 'undefined' && typeof localStorage.getItem === 'function'
  ? localStorage.getItem('symcad-language')
  : null
const browserLanguage = typeof navigator !== 'undefined' && typeof navigator.language === 'string'
  ? navigator.language.split('-')[0]
  : 'en'
const initialLanguage = supported.includes(savedLanguage as SupportedLanguage)
  ? savedLanguage as SupportedLanguage
  : supported.includes(browserLanguage as SupportedLanguage) ? browserLanguage : 'en'

void i18n.use(initReactI18next).init({
  resources: merged as unknown as Resource,
  lng: initialLanguage,
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
})

/**
 * Tell the browser which language the interface is in. Spell check, hyphenation,
 * screen readers and the font fallback for Cyrillic versus Latin all read this
 * attribute, and until now it stayed at the language baked into index.html.
 */
const applyDocumentLanguage = (language: string | undefined) => {
  if (typeof document === 'undefined' || !language) return
  document.documentElement.lang = language
  document.documentElement.dir = 'ltr'
}

applyDocumentLanguage(i18n.language)
i18n.on('languageChanged', applyDocumentLanguage)

/** Language packs imported by the user override the built-in strings. */
loadSavedLanguagePacks(i18n)

export const changeLanguage = (language: SupportedLanguage) => {
  localStorage.setItem('symcad-language', language)
  applyDocumentLanguage(language)
  // Native dialogs, prompts and the application menu live in the main process.
  if (typeof window !== 'undefined') void window.symcad?.setLanguage?.(language)
  return i18n.changeLanguage(language)
}

export default i18n
