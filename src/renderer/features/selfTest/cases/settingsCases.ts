import { defaultSettings, useAppStore, type SettingsFields } from '../../../store/useAppStore'
import { resources, type SupportedLanguage } from '../../../i18n/resources'
import { mergedResources } from '../../../i18n/index'
import { check, type SelfTestCase } from '../kit'

const storedState = (): Record<string, unknown> | undefined => {
  const raw = window.localStorage.getItem('symcad-settings')
  return raw ? (JSON.parse(raw) as { state?: Record<string, unknown> }).state : undefined
}

/** A snapshot of every persisted setting, so a destructive check can restore it. */
const snapshotSettings = (): Partial<SettingsFields> => {
  const state = useAppStore.getState()
  return Object.fromEntries(Object.keys(defaultSettings).map((key) => [key, state[key as keyof SettingsFields]])) as Partial<SettingsFields>
}

const restoreSettings = (snapshot: Partial<SettingsFields>) => {
  useAppStore.setState(snapshot)
}

/** Every setting that is a plain value can be written and read back. */
const settingEntries = () => Object.entries(useAppStore.getState())
  .filter(([, value]) => typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean')

const languages = Object.keys(resources) as SupportedLanguage[]

const settingsCases: SelfTestCase[] = [
  {
    group: 'Iestatījumi',
    name: 'Katrs iestatījums saglabājas glabātavā',
    run: () => {
      const store = useAppStore.getState()
      const entries = settingEntries()
      const failed: string[] = []
      const before = snapshotSettings()
      try {
        for (const [key, value] of entries) {
          // Skip `language` during the persistence probe so it never writes an invalid code to symcad-language.
          if (key === 'language') continue
          const next = typeof value === 'boolean' ? !value : typeof value === 'number' ? value + 1 : `${value} `
          store.set(key as never, next as never)
          const persisted = storedState()?.[key]
          const current = (useAppStore.getState() as unknown as Record<string, unknown>)[key]
          if (JSON.stringify(persisted) !== JSON.stringify(current)) failed.push(key)
          store.set(key as never, value as never)
        }
        return check(failed.length === 0 && entries.length > 10, `${entries.length} iestatījumi saglabājas`, `netiek saglabāti: ${failed.slice(0, 8).join(', ')}`)
      } finally {
        restoreSettings(before)
      }
    },
  },
  {
    group: 'Iestatījumi',
    name: 'Paneļu platums un dokvieta saglabājas',
    run: () => {
      const store = useAppStore.getState()
      const width = store.treeWidth
      const dock = store.treeDock
      try {
        store.setPanelWidth('tree', 260)
        store.setPanelDock('tree', 'right')
        const persisted = storedState() ?? {}
        const okWidth = Number(persisted.treeWidth) === 260
        const okDock = persisted.treeDock === 'right'
        return check(okWidth && okDock, 'objektu koka platums un puse saglabājas', 'izkārtojums netiek saglabāts')
      } finally {
        store.setPanelWidth('tree', width)
        store.setPanelDock('tree', dock)
      }
    },
  },
  {
    group: 'Iestatījumi',
    name: 'Tēmas nomaiņa saglabājas',
    run: () => {
      const store = useAppStore.getState()
      const original = store.theme
      try {
        store.setTheme(original === 'dark' ? 'light' : 'dark')
        const persisted = storedState()?.theme
        return check(persisted === (original === 'dark' ? 'light' : 'dark'), 'tēma pierakstīta', 'tēmas izvēle netiek saglabāta')
      } finally {
        store.setTheme(original)
      }
    },
  },
  {
    group: 'Iestatījumi',
    name: 'Noklusējumu atjaunošana',
    run: () => {
      const store = useAppStore.getState()
      const before = snapshotSettings()
      try {
        store.setPanelWidth('tree', 400)
        store.restoreDefaults()
        const after = useAppStore.getState().treeWidth
        return check(after !== 400, `noklusējuma platums ${after} atjaunots`, 'noklusējumi neatjaunojās')
      } finally {
        // restoreDefaults resets the theme and every other preference; a test
        // must never change what the user sees.
        restoreSettings(before)
      }
    },
  },
  {
    group: 'Valodas',
    name: 'Visām valodām ir vieni un tie paši atslēgu nosaukumi',
    run: () => {
      const base = Object.keys(resources.lv.translation.app)
      const broken: string[] = []
      for (const language of languages) {
        const keys = Object.keys(resources[language].translation.app)
        const missing = base.filter((key) => !keys.includes(key))
        if (missing.length) broken.push(`${language}: ${missing.slice(0, 5).join(', ')}`)
      }
      return check(broken.length === 0, `${languages.length} valodas ar pilnu atslēgu sarakstu`, `trūkst: ${broken.join(' | ')}`)
    },
  },
  {
    group: 'Valodas',
    name: 'Nav tukšu tulkojumu',
    run: () => {
      const empty: string[] = []
      for (const language of languages) {
        for (const [key, value] of Object.entries(resources[language].translation.app)) {
          if (!String(value).trim()) empty.push(`${language}.${key}`)
        }
      }
      return check(empty.length === 0, 'visi tulkojumi aizpildīti', `tukši: ${empty.slice(0, 8).join(', ')}`)
    },
  },
  {
    group: 'Valodas',
    name: 'Visiem saskarnes tekstiem ir tulkojums visās 8 valodās',
    run: () => {
      // The base `app` catalogue is small; every panel, dialog and tool label
      // lives in the per-area dictionaries merged over it. A missing key there
      // silently falls back to English, which looks like an untranslated UI.
      const flatten = (node: unknown, prefix: string, out: Map<string, string>) => {
        if (typeof node === 'string') { out.set(prefix, node); return out }
        if (node && typeof node === 'object') {
          for (const [key, value] of Object.entries(node as Record<string, unknown>)) flatten(value, prefix ? `${prefix}.${key}` : key, out)
        }
        return out
      }
      const english = flatten(mergedResources.en.translation, '', new Map())
      const gaps: string[] = []
      for (const language of languages) {
        if (language === 'en') continue
        const catalog = flatten(mergedResources[language].translation, '', new Map())
        const missing = [...english.keys()].filter((key) => !catalog.get(key)?.trim())
        if (missing.length) gaps.push(`${language}: ${missing.slice(0, 5).join(', ')}`)
      }
      return check(gaps.length === 0, `${english.size} teksti tulkoti ${languages.length} valodās`, `netulkots: ${gaps.join(' | ')}`)
    },
  },
  {
    group: 'Valodas',
    name: 'Katrai valodai ir pilns saskarnes vārdu krājums',
    run: () => {
      const short = languages.filter((language) => Object.keys(resources[language].translation.app).length < 60)
      return check(short.length === 0, `${languages.length} valodas ar vismaz 60 vārdiem`, `nepilnīgas: ${short.join(', ')}`)
    },
  },
]

export default settingsCases
