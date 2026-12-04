import { buildFurnitureProject, type FurnitureProject } from './furnitureProjects'
import { FURNITURE_SAMPLES, sampleProject } from './furnitureSamples'

/**
 * A library of finished furniture, saved with its whole bill of parts.
 *
 * A shop builds a cabinet once, adjusts a few holes and edge bands, then wants
 * the same piece again next month. Saving the project (not just its sizes)
 * keeps the manual part edits, so reopening it gives back exactly the panels
 * that were on screen.
 */
export const FURNITURE_LIBRARY_KEY = 'symcad.furnitureLibrary.v1'
export const FURNITURE_LIBRARY_LIMIT = 40

export interface FurnitureLibraryEntry extends FurnitureProject {
  id: string
  name: string
  savedAt: number
  /**
   * Builder generation of a shipped sample. An entry written by an older build
   * is rebuilt once from the current builder, so a corrected cabinet model does
   * not stay on the shop's shelf in its old shape.
   */
  version?: number
}

export interface LibraryStorage {
  getItem: (key: string) => string | null
  setItem: (key: string, value: string) => void
}

function storageOf(input?: LibraryStorage): LibraryStorage | null {
  if (input) return input
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

function isEntry(value: unknown): value is FurnitureLibraryEntry {
  if (!value || typeof value !== 'object') return false
  const entry = value as Partial<FurnitureLibraryEntry>
  return typeof entry.id === 'string' && typeof entry.name === 'string'
    && typeof entry.savedAt === 'number' && typeof entry.kind === 'string'
    && Array.isArray(entry.parts) && Boolean(entry.options)
}

/** Raw stored JSON, or null when the store is missing or unreadable. */
function storedJson(store?: LibraryStorage): string | null {
  const storage = storageOf(store)
  if (!storage) return null
  try {
    return storage.getItem(FURNITURE_LIBRARY_KEY)
  } catch {
    return null
  }
}

/** Newest first; a corrupt or missing store simply means an empty library. */
export function loadFurnitureLibrary(store?: LibraryStorage): FurnitureLibraryEntry[] {
  const raw = storedJson(store)
  if (!raw) return []
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter(isEntry).sort((a, b) => b.savedAt - a.savedAt).slice(0, FURNITURE_LIBRARY_LIMIT)
  } catch {
    return []
  }
}

function writeLibrary(list: FurnitureLibraryEntry[], store?: LibraryStorage): FurnitureLibraryEntry[] {
  const storage = storageOf(store)
  const trimmed = list.slice(0, FURNITURE_LIBRARY_LIMIT)
  if (!storage) return trimmed
  try {
    storage.setItem(FURNITURE_LIBRARY_KEY, JSON.stringify(trimmed))
  } catch {
    // A full quota must not lose the in-memory list the user just saved.
  }
  return trimmed
}

const cloneProject = (project: FurnitureProject): FurnitureProject => ({
  ...project,
  options: { ...project.options },
  parts: project.parts.map((part) => ({
    ...part,
    features: part.features.map((feature) => ({ ...feature })),
    edgeBanding: { ...part.edgeBanding },
    assembly: {
      position: [...part.assembly.position] as [number, number, number],
      size: [...part.assembly.size] as [number, number, number],
    },
  })),
})

/** Save (or overwrite by id) and return the refreshed library. */
export function saveFurnitureToLibrary(project: FurnitureProject, name: string, store?: LibraryStorage, id?: string): FurnitureLibraryEntry[] {
  const list = loadFurnitureLibrary(store)
  const entry: FurnitureLibraryEntry = {
    ...cloneProject(project),
    id: id ?? `furn-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: name.trim() || project.nameKey.replace('ui.', ''),
    savedAt: Date.now(),
  }
  return writeLibrary([entry, ...list.filter((item) => item.id !== entry.id)], store)
}

export function removeFurnitureFromLibrary(id: string, store?: LibraryStorage): FurnitureLibraryEntry[] {
  return writeLibrary(loadFurnitureLibrary(store).filter((entry) => entry.id !== id), store)
}

/** Older than any user save, so the samples sit below the shop's own pieces. */
const SAMPLE_SAVED_AT = 1_700_000_000_000
/**
 * Bumped whenever the shipped sample geometry or options change. Generation 3
 * moved the drawer pulls to the middle of each front and keeps them horizontal,
 * so a sample saved by an older build is rebuilt instead of showing the old
 * off-centre bars. Generation 5 draws drawers with a horizontal bar even on a
 * knob model, moves a sliding leaf's pull to the outside edge and closes the
 * sliding front in the catalogue drawing. Generation 6 puts the middle leaf of
 * a three-leaf run on the front track, draws every leaf pull on the leaf plane
 * and mills the pull as a dark slot. A sliding piece the shop saved earlier is
 * rebuilt from its own options too, because the library keeps its stored panels
 * and no drawing change can repair them.
 */
export const FURNITURE_SAMPLE_VERSION = 7

/** The starter pieces as library entries, built on demand from the same
 * project builder, so a sample can never drift from the part list. */
export function sampleEntries(): FurnitureLibraryEntry[] {
  return FURNITURE_SAMPLES.map((sample, index) => ({
    ...sampleProject(sample),
    id: sample.id,
    name: sample.name,
    savedAt: SAMPLE_SAVED_AT - index,
    version: FURNITURE_SAMPLE_VERSION,
  }))
}

/** Add whichever samples are missing; existing rows (and edits) stay as they are. */
export function addFurnitureSamples(store?: LibraryStorage): FurnitureLibraryEntry[] {
  const list = loadFurnitureLibrary(store)
  const missing = sampleEntries().filter((entry) => !list.some((item) => item.id === entry.id))
  // Keep the library newest-first so the limit never trims the samples away.
  if (missing.length) writeLibrary([...list, ...missing].sort((a, b) => b.savedAt - a.savedAt), store)
  return refreshStaleSamples(store)
}

const SLIDING_LEAF_ROLES = new Set(['doorLeft', 'doorRight', 'upperDoorLeft', 'upperDoorRight'])

/**
 * A sliding piece whose stored parts come from a builder that had not learnt
 * to build the current sliding run yet: leaves with hinge cups, a leaf with no
 * milled pull, an old face frame fixed in front of the leaves, or inner leaves
 * named by their track. The library keeps the parts it was saved with, so no
 * drawing change can correct them: the piece is rebuilt from its options.
 */
function storedSlidingIsStale(entry: FurnitureLibraryEntry): boolean {
  if (entry.options.doorStyle !== 'sliding') return false
  const leaves = entry.parts.filter((part) => SLIDING_LEAF_ROLES.has(part.role))
  if (!leaves.length) return true
  if (leaves.some((leaf) => leaf.features.some((feature) => feature.kind === 'hingeCup'))) return true
  if (leaves.some((leaf) => !leaf.features.some((feature) => feature.kind === 'pocket'))) return true
  // The current run has no frame: the leaves themselves close the opening. A
  // piece saved with a face frame in front of them is rebuilt without it.
  if (entry.parts.some((part) => part.role === 'doorFrame')) return true
  // A row of three or more leaves names its inner leaves by their place; a
  // piece stored while they were named by track still calls the middle leaf
  // "left".
  for (const upper of [false, true]) {
    const row = leaves.filter((leaf) => leaf.role.startsWith('upper') === upper)
    if (row.length >= 3 && !row.some((leaf) => leaf.nameKey.endsWith('_door_middle'))) return true
  }
  return false
}

/** Rebuild a stale stored piece from its own options, keeping its identity. */
function rebuildLibraryEntry(entry: FurnitureLibraryEntry): FurnitureLibraryEntry | null {
  try {
    return {
      ...buildFurnitureProject(entry.kind, entry.options),
      id: entry.id,
      name: entry.name,
      savedAt: entry.savedAt,
    }
  } catch {
    return null
  }
}

/**
 * A sample saved before a new option existed is rebuilt once from the current
 * builder, keeping its name and place. Samples the shop deleted stay deleted.
 * A piece the shop saved itself keeps its own identity, but a sliding run it
 * saved with the old leaves is rebuilt from its own options: the parts it was
 * stored with cannot be corrected by any drawing change.
 */
export function refreshStaleSamples(store?: LibraryStorage): FurnitureLibraryEntry[] {
  const list = loadFurnitureLibrary(store)
  const fresh = new Map(sampleEntries().map((entry) => [entry.id, entry]))
  let changed = false
  const next = list.map((entry) => {
    const current = fresh.get(entry.id)
    if (!current) {
      const rebuilt = storedSlidingIsStale(entry) ? rebuildLibraryEntry(entry) : null
      if (!rebuilt) return entry
      changed = true
      return rebuilt
    }
    // The oldest saved samples predate the hanging rail; later ones may simply
    // be from an older builder generation.
    const needsRail = entry.options.hangingRail === undefined
    if (!needsRail && (entry.version ?? 0) >= FURNITURE_SAMPLE_VERSION) return entry
    changed = true
    return { ...current, name: entry.name, savedAt: entry.savedAt }
  })
  return changed ? writeLibrary(next, store) : list
}

/** A first-run library starts with the samples instead of an empty table. */
export function seedFurnitureLibrary(store?: LibraryStorage): FurnitureLibraryEntry[] {
  if (storedJson(store) === null) return addFurnitureSamples(store)
  const list = loadFurnitureLibrary(store)
  return list.length === 0 ? list : refreshStaleSamples(store)
}
