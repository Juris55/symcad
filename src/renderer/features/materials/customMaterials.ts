/** User-defined appearances/materials kept in the local material library. */

export interface CustomMaterial {
  id: string
  name: string
  color: string
  metalness: number
  roughness: number
  opacity: number
  /** Density in g/cm³ for the mass estimate. */
  density: number
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

export function makeCustomMaterial(input: Partial<CustomMaterial> & { name: string }): CustomMaterial {
  return {
    id: input.id || `mat-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    name: input.name.trim().slice(0, 60) || 'Material',
    color: /^#[0-9a-fA-F]{6}$/.test(input.color ?? '') ? String(input.color) : '#4f8fd6',
    metalness: clamp(Number.isFinite(input.metalness) ? Number(input.metalness) : 0.35, 0, 1),
    roughness: clamp(Number.isFinite(input.roughness) ? Number(input.roughness) : 0.5, 0, 1),
    opacity: clamp(Number.isFinite(input.opacity) ? Number(input.opacity) : 1, 0.05, 1),
    density: clamp(Number.isFinite(input.density) ? Number(input.density) : 1.2, 0.01, 30),
  }
}

export function sanitizeCustomMaterials(input: unknown): CustomMaterial[] | undefined {
  if (!Array.isArray(input)) return undefined
  const list: CustomMaterial[] = []
  const seen = new Set<string>()
  for (const entry of input) {
    if (!entry || typeof entry !== 'object') continue
    const value = entry as Partial<CustomMaterial>
    if (typeof value.name !== 'string' || !value.name.trim()) continue
    const name = value.name.trim().slice(0, 60)
    if (seen.has(name)) continue
    seen.add(name)
    list.push(makeCustomMaterial({
      id: typeof value.id === 'string' && value.id ? value.id.slice(0, 80) : undefined,
      name,
      color: value.color,
      metalness: value.metalness,
      roughness: value.roughness,
      opacity: value.opacity,
      density: value.density,
    }))
    if (list.length >= 64) break
  }
  return list.length ? list : undefined
}

export function customMaterialsToJson(materials: CustomMaterial[]): string {
  return JSON.stringify({ format: 'symcad-material-library', version: 1, materials }, null, 2)
}

export function parseCustomMaterialsJson(text: string): CustomMaterial[] {
  const parsed = JSON.parse(text) as unknown
  const list = Array.isArray(parsed) ? parsed : (parsed && typeof parsed === 'object' ? (parsed as { materials?: unknown }).materials : null)
  if (!Array.isArray(list)) throw new Error('invalid material library')
  return sanitizeCustomMaterials(list) ?? []
}
