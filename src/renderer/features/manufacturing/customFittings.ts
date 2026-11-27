import type { CustomFittingLine } from './furnitureProjects'
import type { FittingKind, FittingModel } from './furnitureFittings'

/**
 * The shop's own branded fittings.
 *
 * A joiner buys Häfele, GTV and Blum — and the next job brings a maker the app
 * has never heard of. This store keeps one model with its own photo and sizes,
 * so a new manufacturer is added in the project tab in a minute and can then be
 * ordered with a piece like any catalogue fitting.
 *
 * The list lives next to the other shop settings and travels with the user's
 * profile, not with a document, so every project sees the same models.
 */
export const FITTING_MODELS_KEY = 'symcad.fittingModels.v1'
export const FITTING_MODELS_LIMIT = 40
/** A photo is shrunk before it is stored, so the profile stays far from the storage quota. */
export const FITTING_IMAGE_WIDTH = 320

export interface CustomFittingModel {
  id: string
  /** Maker, e.g. "Häfele" or a local brand the app has never seen. */
  brand: string
  /** Family or article the shop orders. */
  model: string
  kind: FittingKind
  /** Sizes as the maker prints them, e.g. "Ø35 × 12 · 110°". */
  size: string
  /** Photo or drawing as a data URL, so it travels with the saved profile. */
  image?: string
}

export interface FittingModelStorage {
  getItem: (key: string) => string | null
  setItem: (key: string, value: string) => void
}

function storageOf(input?: FittingModelStorage): FittingModelStorage | null {
  if (input) return input
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

function isModel(value: unknown): value is CustomFittingModel {
  if (!value || typeof value !== 'object') return false
  const entry = value as Partial<CustomFittingModel>
  return typeof entry.id === 'string'
    && typeof entry.brand === 'string'
    && typeof entry.model === 'string'
    && typeof entry.kind === 'string'
    && typeof entry.size === 'string'
}

export function loadFittingModels(store?: FittingModelStorage): CustomFittingModel[] {
  const storage = storageOf(store)
  if (!storage) return []
  try {
    const raw = storage.getItem(FITTING_MODELS_KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter(isModel).slice(0, FITTING_MODELS_LIMIT) : []
  } catch {
    return []
  }
}

function writeModels(list: CustomFittingModel[], store?: FittingModelStorage): CustomFittingModel[] {
  const storage = storageOf(store)
  const trimmed = list.slice(0, FITTING_MODELS_LIMIT)
  if (!storage) return trimmed
  try {
    storage.setItem(FITTING_MODELS_KEY, JSON.stringify(trimmed))
  } catch {
    // A full quota must not lose the list the shop is working with.
  }
  return trimmed
}

/** Add a model, or overwrite the one with the same id. */
export function saveFittingModel(
  input: Omit<CustomFittingModel, 'id'> & { id?: string },
  store?: FittingModelStorage,
): CustomFittingModel[] {
  const entry: CustomFittingModel = {
    ...input,
    id: input.id ?? `own-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    brand: input.brand.trim(),
    model: input.model.trim() || input.brand.trim(),
    size: input.size.trim(),
  }
  return writeModels([entry, ...loadFittingModels(store).filter((model) => model.id !== entry.id)], store)
}

export function removeFittingModel(id: string, store?: FittingModelStorage): CustomFittingModel[] {
  return writeModels(loadFittingModels(store).filter((model) => model.id !== id), store)
}

/** The same row shape the built-in catalogue uses, so one table prints both. */
export function customFittingAsModel(entry: CustomFittingModel): FittingModel {
  return { id: entry.id, brand: entry.brand, kind: entry.kind, model: entry.model, size: entry.size }
}

/**
 * Order one more of a model with the piece. The line keeps the maker's own
 * brand, model and size, so a saved piece still prints the right order after
 * the catalogue entry itself is deleted.
 */
export function attachFitting(list: CustomFittingLine[] | undefined, entry: CustomFittingModel): CustomFittingLine[] {
  const current = list ?? []
  const found = current.find((line) => line.id === entry.id)
  if (found) return current.map((line) => (line.id === entry.id ? { ...line, quantity: line.quantity + 1 } : line))
  return [...current, { id: entry.id, brand: entry.brand, model: entry.model, kind: entry.kind, size: entry.size, quantity: 1 }]
}

export function removeAttachedFitting(list: CustomFittingLine[] | undefined, id: string): CustomFittingLine[] {
  return (list ?? []).filter((line) => line.id !== id)
}

export function attachedQuantity(list: CustomFittingLine[] | undefined, id: string): number {
  return list?.find((line) => line.id === id)?.quantity ?? 0
}

/**
 * A photo from the file picker, shrunk to a thumbnail-sized JPEG before it is
 * stored. Falls back to the raw data URL when the browser has no canvas.
 */
export async function fittingImageData(file: File, width = FITTING_IMAGE_WIDTH): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result ?? ''))
    reader.onerror = () => reject(reader.error ?? new Error('read failed'))
    reader.readAsDataURL(file)
  })
  if (typeof document === 'undefined' || !dataUrl.startsWith('data:image/') || typeof Image === 'undefined') return dataUrl
  const picture = await new Promise<HTMLImageElement>((resolve, reject) => {
    const element = new Image()
    element.onload = () => resolve(element)
    element.onerror = () => reject(new Error('decode failed'))
    element.src = dataUrl
  })
  const scale = Math.min(1, width / Math.max(1, picture.width))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(picture.width * scale))
  canvas.height = Math.max(1, Math.round(picture.height * scale))
  const context = canvas.getContext('2d')
  if (!context) return dataUrl
  context.drawImage(picture, 0, 0, canvas.width, canvas.height)
  const shrunk = canvas.toDataURL('image/jpeg', 0.78)
  return shrunk.length < dataUrl.length ? shrunk : dataUrl
}
