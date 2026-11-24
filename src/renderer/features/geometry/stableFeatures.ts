import { FEATURE_DEFAULTS, type FeatureKind, type FeatureOp } from './featureTree'

/**
 * Stable feature references ("topological naming" immunity).
 *
 * A feature tree does not store face or edge indices. Every operation refers to
 * the base solid by geometry — a normalised position on a face, an axis and a
 * depth — so changing the base size re-resolves the reference instead of
 * pointing at a body that no longer exists. That is what makes editing the
 * first sketch safe: holes stay where they belong and follow the new top face
 * or wall instead of collapsing.
 */
export interface BaseDimensions {
  length: number
  width: number
  height: number
}

export interface FeatureChange {
  id: string
  kind: FeatureKind
  field: string
  from: number
  to: number
  /** Translation key explaining why the value moved. */
  reasonKey: string
}

export interface StableReference {
  featureId: string
  /** 'plan' = position on the base plan, 'face' = a named face, 'axis'. */
  space: 'plan' | 'face' | 'axis'
  axis: 'x' | 'y' | 'z'
  /** Reference coordinate in the base's local space (0–1 on plan/height). */
  normalized: number
  labelKey: string
}

const PLAN_KINDS: FeatureKind[] = ['hole', 'boss', 'slotBoss', 'slotPocket', 'pocket', 'boxBoss', 'plate', 'pad', 'ventPattern', 'wedge']
const HEIGHT_KINDS: FeatureKind[] = ['boss', 'hole', 'pocket', 'slotBoss', 'slotPocket', 'boxBoss', 'ventPattern']

/** Base dimensions of a feature tree, from its first base operation. */
export function baseDimensions(ops: FeatureOp[]): BaseDimensions {
  const base = ops.find((op) => op.kind === 'base' || op.kind === 'plate' || op.kind === 'cylinderBase')
  const params = { ...FEATURE_DEFAULTS.base, ...(base?.params ?? {}) }
  return {
    length: Math.max(0.1, params.length),
    width: Math.max(0.1, params.width),
    height: Math.max(0.1, params.height),
  }
}

const round = (value: number) => Math.round(value * 1000) / 1000

/**
 * Re-resolve every operation against the new base size.
 *
 * Positions scale with the plan, features that sat on the old top face move to
 * the new one, through-holes stay through, and blind depths are clamped to the
 * new thickness. Nothing is rebuilt from indices, so adding or removing a
 * fillet cannot break the references.
 */
export function adaptFeatureTree(
  ops: FeatureOp[],
  previous: BaseDimensions,
  next: BaseDimensions = baseDimensions(ops),
): { ops: FeatureOp[]; changes: FeatureChange[] } {
  const changes: FeatureChange[] = []
  const planX = next.length / Math.max(0.001, previous.length)
  const planZ = next.width / Math.max(0.001, previous.width)
  const plan = (planX + planZ) / 2
  const heightRatio = next.height / Math.max(0.001, previous.height)
  const adapted = ops.map((op) => {
    if (!PLAN_KINDS.includes(op.kind)) return op
    const params = { ...op.params }
    const change = (field: string, to: number, reasonKey: string) => {
      const from = params[field] ?? 0
      if (Math.abs(from - to) < 0.0005) return
      params[field] = round(to)
      changes.push({ id: op.id, kind: op.kind, field, from, to: round(to), reasonKey })
    }
    if (params.x !== undefined) change('x', params.x * planX, 'ui.adv_tnp_plan')
    if (params.z !== undefined) change('z', params.z * planZ, 'ui.adv_tnp_plan')
    if (params.pcd !== undefined) change('pcd', params.pcd * plan, 'ui.adv_tnp_plan')
    if (params.radius !== undefined) change('radius', params.radius * plan, 'ui.adv_tnp_plan')
    if (params.length !== undefined && op.kind !== 'base') {
      // A pocket or boss length keeps its aspect ratio with the plan.
      change('length', params.length * planX, 'ui.adv_tnp_plan')
    }
    if (params.width !== undefined && op.kind !== 'base') change('width', params.width * planZ, 'ui.adv_tnp_plan')
    if (HEIGHT_KINDS.includes(op.kind) && params.y !== undefined) {
      const onTop = previous.height - params.y < Math.max(1, previous.height * 0.02)
      change('y', onTop ? next.height : params.y * heightRatio, onTop ? 'ui.adv_tnp_face' : 'ui.adv_tnp_height')
    }
    if (params.depth !== undefined) {
      const through = params.depth >= previous.height - 0.001 || params.depth >= 900
      change('depth', through ? 999 : Math.min(params.depth, next.height), through ? 'ui.adv_tnp_through' : 'ui.adv_tnp_depth')
    }
    if (op.kind === 'pocket' && params.height !== undefined) {
      change('height', Math.min(params.height, next.height - (params.y ?? 0)), 'ui.adv_tnp_depth')
    }
    if (params.cornerRadius !== undefined) {
      change('cornerRadius', Math.min(params.cornerRadius, Math.min(next.length, next.width) / 2 - 0.1), 'ui.adv_tnp_round')
    }
    return { ...op, params }
  })
  return { ops: adapted, changes }
}

/** Named references of every operation, useful for the tree inspector. */
export function stableReferences(ops: FeatureOp[], base: BaseDimensions = baseDimensions(ops)): StableReference[] {
  const references: StableReference[] = []
  for (const op of ops) {
    if (!PLAN_KINDS.includes(op.kind)) continue
    references.push({
      featureId: op.id,
      space: 'plan',
      axis: 'x',
      normalized: round(((op.params.x ?? 0) + base.length / 2) / Math.max(0.001, base.length)),
      labelKey: 'ui.adv_tnp_plan_ref',
    })
    references.push({
      featureId: op.id,
      space: 'plan',
      axis: 'z',
      normalized: round(((op.params.z ?? 0) + base.width / 2) / Math.max(0.001, base.width)),
      labelKey: 'ui.adv_tnp_plan_ref',
    })
    if (HEIGHT_KINDS.includes(op.kind)) {
      references.push({
        featureId: op.id,
        space: 'face',
        axis: 'y',
        normalized: round((op.params.y ?? 0) / Math.max(0.001, base.height)),
        labelKey: 'ui.adv_tnp_face_ref',
      })
    }
  }
  return references
}

/**
 * Repair a broken operation tree: put a base first, replace missing or
 * non-finite parameters with their defaults, and drop operations whose kind is
 * unknown. Returns the repaired tree and a list of what was fixed.
 */
export function repairFeatureTree(ops: FeatureOp[]): { ops: FeatureOp[]; repaired: string[] } {
  const repaired: string[] = []
  const valid: FeatureOp[] = []
  for (const op of ops) {
    if (!(op.kind in FEATURE_DEFAULTS)) continue
    const defaults = FEATURE_DEFAULTS[op.kind]
    const params: Record<string, number> = { ...defaults }
    let changed = false
    for (const key of Object.keys(defaults)) {
      const value = op.params[key]
      if (typeof value === 'number' && Number.isFinite(value)) params[key] = value
      else { changed = true }
    }
    for (const [key, value] of Object.entries(op.params)) {
      if (!(key in defaults) && Number.isFinite(value)) params[key] = value
    }
    if (changed) repaired.push(`${op.kind}:${op.id}`)
    valid.push({ ...op, params })
  }
  if (!valid.length || !['base', 'plate', 'cylinderBase', 'importedBase'].includes(valid[0].kind)) {
    valid.unshift({ id: `ft-repair-base-${Date.now().toString(36)}`, kind: 'base', params: { ...FEATURE_DEFAULTS.base } })
    repaired.push('base')
  }
  return { ops: valid, repaired }
}
