import { create } from 'zustand'
import type { LibraryCategory, LibraryItem } from '../../shared/ipc'
import i18n from '../i18n'
import { LIBRARY_SEED } from '../features/geometry/librarySeed'
import { GENERATED_DEFAULTS, GENERATED_META_DEFAULTS as GENERATED_DEFAULTS_META } from '../features/geometry/standardParts'

export interface LibraryState {
  loaded: boolean
  categories: LibraryCategory[]
  items: LibraryItem[]
  status: { file: string; exists: boolean; size: number } | null
  saveError: string | null
  hydrate: () => Promise<void>
  addCategory: (name: string) => void
  renameCategory: (id: string, name: string) => void
  deleteCategory: (id: string) => void
  addItem: (name: string, categoryId: string, dataBase64: string, spec?: LibraryItem['spec']) => void
  /** Re-adds the built-in parametric catalogue, keeping user items. */
  restoreDefaults: () => void
  renameItem: (id: string, name: string) => void
  deleteItem: (id: string) => void
}

const newId = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `id-${Date.now()}-${Math.round(Math.random() * 1e6)}`)
const BACKUP_KEY = 'symcad-library-backup'

/** Older saved libraries stored built-in parts without translation keys; patch
 *  them once so every built-in part again follows the interface language. */
function patchSeedKeys(items: LibraryItem[]): LibraryItem[] {
  const seeds = new Map(LIBRARY_SEED.map((seed) => [`seed-${seed.id}`, seed]))
  return items.map((item) => {
    const seed = seeds.get(item.id)
    if (!seed || item.labelKey) return item
    return { ...item, labelKey: seed.labelKey, detail: seed.detail }
  })
}

/**
 * Built-in parts: each one is a generator recipe, so it can be inserted and
 * then edited, instead of a frozen mesh. Names are translated, which is why
 * the catalogue is built when the library is first hydrated.
 */
function seedItems(categoryId: string): LibraryItem[] {
  return LIBRARY_SEED.map((seed) => ({
    id: `seed-${seed.id}`,
    name: [i18n.t(seed.labelKey, { defaultValue: seed.id }), seed.detail].filter(Boolean).join(' · '),
    // Kept on the item: the library shows the name in the CURRENT language.
    labelKey: seed.labelKey,
    detail: seed.detail,
    categoryId,
    createdAt: 0,
    dataBase64: '',
    // Full defaults are stored: a recipe with empty params would show zeroes in
    // the Properties panel and in the build-step list.
    spec: {
      kind: seed.kind,
      params: { ...(GENERATED_DEFAULTS[seed.kind] ?? {}), ...seed.params },
      meta: { ...(GENERATED_DEFAULTS_META[seed.kind] ?? {}), ...(seed.meta ?? {}) },
    },
  }))
}

function readBackup(): { categories: LibraryCategory[]; items: LibraryItem[] } | null {
  try {
    const raw = localStorage.getItem(BACKUP_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as { categories?: LibraryCategory[]; items?: LibraryItem[] }
    if (!Array.isArray(parsed.categories) || !Array.isArray(parsed.items)) return null
    return { categories: parsed.categories, items: parsed.items }
  } catch {
    return null
  }
}

/** Parts library stored in `<userData>/library.json`, mirrored to localStorage. */
export const useLibraryStore = create<LibraryState>((set, get) => {
  const refreshStatus = async () => {
    try {
      const status = await window.symcad.libraryStatus()
      set({ status })
    } catch {
      /* status is diagnostic only */
    }
  }

  const persist = (categories: LibraryCategory[], items: LibraryItem[]) => {
    const data = { version: 1 as const, categories, items }
    try { localStorage.setItem(BACKUP_KEY, JSON.stringify(data)) } catch { /* quota */ }
    void window.symcad.saveLibrary(data).then((result) => {
      set({ saveError: result.success ? null : i18n.t('ui.library_save_failed') })
      void refreshStatus()
    }).catch((error) => {
      console.error('Saving the part library failed', error)
      set({ saveError: i18n.t('ui.library_save_failed') })
    })
  }

  return {
    loaded: false,
    categories: [],
    items: [],
    status: null,
    saveError: null,
    hydrate: async () => {
      if (get().loaded) return
      void refreshStatus()
      const backup = readBackup()
      try {
        const data = await window.symcad.loadLibrary()
        const backupScore = (backup?.items.length ?? 0) + (backup?.categories.length ?? 0)
        const fileScore = data.items.length + data.categories.length
        const useBackup = Boolean(backup) && backupScore > 0 && backupScore >= fileScore
        const categories = useBackup && backup ? backup.categories : data.categories
        const items = useBackup && backup ? backup.items : data.items
        const finalCategories = categories.length ? categories : [{ id: newId(), name: 'General' }]
        // Built-in parts are added whenever they are missing, so gears, pulleys
        // and the drawing parts are there without the user building them first,
        // while items the user already saved are left untouched.
        const known = new Set(items.map((item) => item.id))
        const missing = seedItems(finalCategories[0].id).filter((item) => !known.has(item.id))
        const finalItems = patchSeedKeys([...items, ...missing])
        set({ loaded: true, categories: finalCategories, items: finalItems })
        if (missing.length) persist(finalCategories, finalItems)
      } catch {
        const categories = backup?.categories.length ? backup.categories : [{ id: newId(), name: 'General' }]
        const saved = backup?.items ?? []
        const known = new Set(saved.map((item) => item.id))
        const items = patchSeedKeys([...saved, ...seedItems(categories[0].id).filter((item) => !known.has(item.id))])
        set({ loaded: true, categories, items })
      }
    },
    addCategory: (name) => {
      const trimmed = name.trim()
      if (!trimmed) return
      const next = [...get().categories, { id: newId(), name: trimmed }]
      set({ categories: next })
      persist(next, get().items)
    },
    renameCategory: (id, name) => {
      const trimmed = name.trim()
      if (!trimmed) return
      const next = get().categories.map((category) => (category.id === id ? { ...category, name: trimmed } : category))
      set({ categories: next })
      persist(next, get().items)
    },
    deleteCategory: (id) => {
      if (get().categories.length <= 1) return
      const categories = get().categories.filter((category) => category.id !== id)
      const fallback = categories[0].id
      const items = get().items.map((item) => (item.categoryId === id ? { ...item, categoryId: fallback } : item))
      set({ categories, items })
      persist(categories, items)
    },
    addItem: (name, categoryId, dataBase64, spec) => {
      const item: LibraryItem = {
        id: newId(),
        name: name.trim() || 'Part',
        categoryId,
        createdAt: Date.now(),
        dataBase64,
        ...(spec ? { spec } : {}),
      }
      const items = [item, ...get().items]
      set({ items })
      persist(get().categories, items)
    },
    restoreDefaults: () => {
      const categoryId = get().categories[0]?.id
      if (!categoryId) return
      const existing = new Set(get().items.map((item) => item.id))
      const additions = seedItems(categoryId).filter((item) => !existing.has(item.id))
      if (!additions.length) return
      const items = [...get().items, ...additions]
      set({ items })
      persist(get().categories, items)
    },
    renameItem: (id, name) => {
      const trimmed = name.trim()
      if (!trimmed) return
      const items = get().items.map((item) => (item.id === id ? { ...item, name: trimmed } : item))
      set({ items })
      persist(get().categories, items)
    },
    deleteItem: (id) => {
      const items = get().items.filter((item) => item.id !== id)
      set({ items })
      persist(get().categories, items)
    },
  }
})
