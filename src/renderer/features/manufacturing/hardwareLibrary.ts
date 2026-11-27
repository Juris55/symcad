import { featureSpec, type FurnitureFeature, type FurnitureKind } from './furniture'

/**
 * The shop's own fittings: a saved hole or milling size that is reused on any
 * part. A cabinetmaker drills a runner screw pattern once, saves it under a
 * name, and then drops it onto the next side panel without retyping diameters.
 */
export const HARDWARE_LIBRARY_KEY = 'symcad.hardwareLibrary.v1'
export const HARDWARE_LIBRARY_LIMIT = 60

export interface CustomFitting {
  id: string
  name: string
  kind: FurnitureKind
  /** Hole or cutter diameter, mm. */
  diameter: number
  /** Drilling or milling depth, mm. */
  depth: number
  /** Holes in one row. */
  count: number
  /** Distance between the holes, mm. */
  spacing: number
  /** Milling length, mm. */
  length?: number
  /** Milling width, mm. */
  width?: number
  angle?: number
}

export interface FittingStorage {
  getItem: (key: string) => string | null
  setItem: (key: string, value: string) => void
}

function storageOf(input?: FittingStorage): FittingStorage | null {
  if (input) return input
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

const defaults = (kind: FurnitureKind) => {
  const spec = featureSpec(kind)
  return { diameter: spec.diameter, depth: spec.depth }
}

export function newFitting(kind: FurnitureKind, name: string): Omit<CustomFitting, 'id'> {
  return { name: name.trim() || kind, kind, ...defaults(kind), count: 1, spacing: 32 }
}

function isFitting(value: unknown): value is CustomFitting {
  if (!value || typeof value !== 'object') return false
  const fitting = value as Partial<CustomFitting>
  return typeof value === 'object' && typeof fitting.id === 'string' && typeof fitting.name === 'string' && typeof fitting.kind === 'string'
}

export function loadHardwareLibrary(store?: FittingStorage): CustomFitting[] {
  const storage = storageOf(store)
  if (!storage) return []
  try {
    const raw = storage.getItem(HARDWARE_LIBRARY_KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter(isFitting).slice(0, HARDWARE_LIBRARY_LIMIT) : []
  } catch {
    return []
  }
}

function writeFittings(list: CustomFitting[], store?: FittingStorage): CustomFitting[] {
  const storage = storageOf(store)
  const trimmed = list.slice(0, HARDWARE_LIBRARY_LIMIT)
  if (!storage) return trimmed
  try {
    storage.setItem(HARDWARE_LIBRARY_KEY, JSON.stringify(trimmed))
  } catch {
    // Keep the list usable even if the quota is exhausted.
  }
  return trimmed
}

/** Add a new fitting or overwrite the one with the same id. */
export function saveFitting(fitting: Omit<CustomFitting, 'id'> & { id?: string }, store?: FittingStorage): CustomFitting[] {
  const list = loadHardwareLibrary(store)
  const entry: CustomFitting = {
    ...fitting,
    id: fitting.id ?? `fit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: fitting.name.trim() || fitting.kind,
  }
  return writeFittings([entry, ...list.filter((item) => item.id !== entry.id)], store)
}

export function removeFitting(id: string, store?: FittingStorage): CustomFitting[] {
  return writeFittings(loadHardwareLibrary(store).filter((entry) => entry.id !== id), store)
}

/** The holes or milling that one fitting puts on a part, starting at x/y. */
export function fittingFeatures(fitting: CustomFitting, x: number, y: number): FurnitureFeature[] {
  const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 5)}`
  if (fitting.kind === 'groove' || fitting.kind === 'edgeRebate' || fitting.kind === 'pocket') {
    return [{
      id: `fit-${stamp}`, kind: fitting.kind, x, y,
      length: fitting.length ?? 100, width: fitting.width ?? Math.max(fitting.diameter, 6),
      depth: fitting.depth, angle: fitting.angle ?? 0,
    }]
  }
  const count = Math.max(1, Math.round(fitting.count))
  return Array.from({ length: count }, (_, index) => ({
    id: `fit-${stamp}-${index}`, kind: fitting.kind,
    x: x + index * Math.max(1, fitting.spacing), y,
    diameter: fitting.diameter, depth: fitting.depth,
  }))
}
