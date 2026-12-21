import type { BufferGeometry } from 'three'
import type { ImportedMesh } from '../../store/useToolStore'
import { FEATURE_DEFAULTS, FEATURE_PARAM_KEYS, rebuildFromFeatures, type FeatureOp } from '../geometry/featureTree'
import {
  buildGeneratedPart,
  GENERATED_DEFAULTS,
  GENERATED_PARAM_KEYS,
  type GeneratedPartKind,
} from '../geometry/standardParts'
import { evaluateWithOverrides, type ParameterEvaluation, type UserParameter } from './parameters'

export interface AppliedParameterResult {
  geometry: BufferGeometry
  generator?: ImportedMesh['generator']
  features?: FeatureOp[]
  /** Mesh parameter names that were driven by a user parameter. */
  applied: string[]
}

export interface GeometryMetrics {
  triangles: number
  volumeCm3: number
  sizeMm: [number, number, number]
}

export interface SweepRow {
  value: number
  ok: boolean
  error?: string
  volumeCm3?: number
  triangles?: number
  sizeMm?: [number, number, number]
}

/** Names of the editable numeric inputs on a mesh, in a stable order. */
export function editableParamNames(mesh: ImportedMesh): string[] {
  const names: string[] = []
  const add = (name: string) => { if (name && !names.includes(name)) names.push(name) }
  if (mesh.generator) {
    const kind = mesh.generator.kind as GeneratedPartKind
    for (const name of GENERATED_PARAM_KEYS[kind] ?? []) add(name)
    for (const name of Object.keys(GENERATED_DEFAULTS[kind] ?? {})) add(name)
    for (const name of Object.keys(mesh.generator.params ?? {})) add(name)
  }
  if (mesh.features?.length) {
    for (const op of mesh.features) {
      for (const name of FEATURE_PARAM_KEYS[op.kind] ?? []) add(name)
      for (const name of Object.keys(op.params ?? {})) add(name)
    }
  }
  return names
}

/** Merge evaluated user parameters into a mesh's existing numeric inputs. */
export function mergeMeshParams(
  mesh: ImportedMesh,
  values: Record<string, number>,
): { names: string[]; applied: string[] } {
  const editable = new Set(editableParamNames(mesh))
  const applied: string[] = []
  for (const name of Object.keys(values)) {
    if (editable.has(name) && Number.isFinite(values[name])) applied.push(name)
  }
  return { names: [...editable], applied }
}

/**
 * Rebuild a parametric body with user parameter values substituted into its
 * generator or feature tree. Pure: the scene mesh is not changed.
 */
export function buildMeshWithParameters(mesh: ImportedMesh, values: Record<string, number>): AppliedParameterResult | null {
  if (mesh.generator) {
    const kind = mesh.generator.kind as GeneratedPartKind
    const base = { ...(GENERATED_DEFAULTS[kind] ?? {}), ...mesh.generator.params }
    const params = { ...base }
    const applied: string[] = []
    for (const [name, value] of Object.entries(values)) {
      if (name in params && Number.isFinite(value)) {
        params[name] = value
        applied.push(name)
      }
    }
    if (!applied.length) return null
    const geometry = buildGeneratedPart(kind, params, mesh.generator.meta ?? {})
    return {
      geometry,
      generator: { kind: mesh.generator.kind, params, meta: { ...(mesh.generator.meta ?? {}) } },
      applied,
    }
  }
  if (mesh.features?.length) {
    const applied = new Set<string>()
    const ops: FeatureOp[] = mesh.features.map((op) => {
      const params = { ...FEATURE_DEFAULTS[op.kind], ...op.params }
      let changed = false
      for (const [name, value] of Object.entries(values)) {
        if (name in params && Number.isFinite(value)) {
          params[name] = value
          applied.add(name)
          changed = true
        }
      }
      return changed ? { ...op, params } : op
    })
    if (!applied.size) return null
    return { geometry: rebuildFromFeatures(ops), features: ops, applied: [...applied] }
  }
  return null
}

/** Triangles, bounding box (mm) and signed tetrahedron volume of a geometry. */
export function geometryMetrics(geometry: BufferGeometry): GeometryMetrics {
  const position = geometry.getAttribute('position')
  const index = geometry.getIndex()
  const triangles = Math.floor((index ? index.count : position ? position.count : 0) / 3)
  geometry.computeBoundingBox()
  const box = geometry.boundingBox
  const size: [number, number, number] = box
    ? [box.max.x - box.min.x, box.max.y - box.min.y, box.max.z - box.min.z]
    : [0, 0, 0]
  let volume = 0
  if (position) {
    const at = (slot: number) => (index ? index.getX(slot) : slot)
    for (let triangle = 0; triangle < triangles; triangle += 1) {
      const a = at(triangle * 3)
      const b = at(triangle * 3 + 1)
      const c = at(triangle * 3 + 2)
      const ax = position.getX(a), ay = position.getY(a), az = position.getZ(a)
      const bx = position.getX(b), by = position.getY(b), bz = position.getZ(b)
      const cx = position.getX(c), cy = position.getY(c), cz = position.getZ(c)
      volume += (ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx)) / 6
    }
  }
  return {
    triangles,
    // Geometry from generators and feature trees is stored in millimetres.
    volumeCm3: Math.abs(volume) / 1000,
    sizeMm: size,
  }
}

/**
 * Rebuild a copy of the mesh for each value of one parameter and report what
 * holds, without touching the open design. Mirrors SolidCraft's Parameter Sweep.
 */
export function sweepMeshParameters(
  mesh: ImportedMesh,
  parameters: UserParameter[],
  targetName: string,
  values: number[],
): SweepRow[] {
  const rows: SweepRow[] = []
  for (const value of values) {
    try {
      const evaluation: ParameterEvaluation = evaluateWithOverrides(parameters, { [targetName]: value })
      const failed = Object.entries(evaluation.errors)
      if (failed.length) {
        rows.push({ value, ok: false, error: failed[0][1] })
        continue
      }
      const result = buildMeshWithParameters(mesh, evaluation.values)
      if (!result) {
        rows.push({ value, ok: false, error: 'no-parameter' })
        continue
      }
      const metrics = geometryMetrics(result.geometry)
      if (!Number.isFinite(metrics.volumeCm3) || metrics.triangles === 0) {
        rows.push({ value, ok: false, error: 'empty' })
        continue
      }
      rows.push({
        value,
        ok: true,
        volumeCm3: metrics.volumeCm3,
        triangles: metrics.triangles,
        sizeMm: metrics.sizeMm,
      })
    } catch (error) {
      rows.push({ value, ok: false, error: error instanceof Error ? error.message : 'failed' })
    }
  }
  return rows
}

/** Evenly spaced sweep values including both ends. */
export function sweepValues(from: number, to: number, steps: number): number[] {
  const count = Math.max(2, Math.min(50, Math.round(steps)))
  if (count === 2) return [from, to]
  const values: number[] = []
  for (let index = 0; index < count; index += 1) {
    const value = from + ((to - from) * index) / (count - 1)
    values.push(Math.round(value * 1e6) / 1e6)
  }
  return values
}

export interface ParameterVariant {
  name: string
  set: Record<string, number>
}

export interface VariantRow {
  name: string
  ok: boolean
  error?: string
  volumeCm3?: number
  triangles?: number
  sizeMm?: [number, number, number]
  /** Volume change against the current design, in percent. */
  deltaPct?: number
}

/**
 * Parse variant rows like `Compact: width=40, height=6` (one per line).
 * Used by the Parameters tab's variant comparison.
 */
export function parseVariantLines(text: string): ParameterVariant[] {
  const variants: ParameterVariant[] = []
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line) continue
    const split = line.indexOf(':')
    const name = (split >= 0 ? line.slice(0, split) : `V${variants.length + 1}`).trim() || `V${variants.length + 1}`
    const body = split >= 0 ? line.slice(split + 1) : line
    const set: Record<string, number> = {}
    for (const assignment of body.split(/[;,]/)) {
      const [key, value] = assignment.split('=').map((part) => part?.trim())
      if (!key || value === undefined || value === '') continue
      const parsed = Number(value)
      if (Number.isFinite(parsed)) set[key] = parsed
    }
    if (Object.keys(set).length) variants.push({ name, set })
    if (variants.length >= 12) break
  }
  return variants
}

/**
 * Rebuild a copy of the body for each named variant and compare volume and
 * size against the design as it currently stands. The open design is untouched.
 */
export function compareMeshVariants(
  mesh: ImportedMesh,
  parameters: UserParameter[],
  variants: ParameterVariant[],
): { baseline: GeometryMetrics | null; rows: VariantRow[] } {
  const baseEvaluation = evaluateWithOverrides(parameters, {})
  const baseResult = Object.keys(baseEvaluation.errors).length ? null : buildMeshWithParameters(mesh, baseEvaluation.values)
  const baseline = baseResult ? geometryMetrics(baseResult.geometry) : null
  const rows: VariantRow[] = []
  const known = new Set([...parameters.map((parameter) => parameter.name), ...editableParamNames(mesh)])
  for (const variant of variants) {
    const unknown = Object.keys(variant.set).find((key) => !known.has(key))
    if (unknown) { rows.push({ name: variant.name, ok: false, error: 'unknown' }); continue }
    try {
      const evaluation = evaluateWithOverrides(parameters, variant.set)
      const failed = Object.entries(evaluation.errors)
      if (failed.length) { rows.push({ name: variant.name, ok: false, error: failed[0][1] }); continue }
      const result = buildMeshWithParameters(mesh, evaluation.values)
      if (!result) { rows.push({ name: variant.name, ok: false, error: 'no-parameter' }); continue }
      const metrics = geometryMetrics(result.geometry)
      if (!Number.isFinite(metrics.volumeCm3) || metrics.triangles === 0) { rows.push({ name: variant.name, ok: false, error: 'empty' }); continue }
      rows.push({
        name: variant.name,
        ok: true,
        volumeCm3: metrics.volumeCm3,
        triangles: metrics.triangles,
        sizeMm: metrics.sizeMm,
        ...(baseline && baseline.volumeCm3 > 1e-9 ? { deltaPct: ((metrics.volumeCm3 - baseline.volumeCm3) / baseline.volumeCm3) * 100 } : {}),
      })
    } catch (error) {
      rows.push({ name: variant.name, ok: false, error: error instanceof Error ? error.message : 'failed' })
    }
  }
  return { baseline, rows }
}
