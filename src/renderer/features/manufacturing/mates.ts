/**
 * Assembly mates with a projection solver.
 *
 * Each mate states one relationship between two bodies; the solver repeatedly
 * projects the bodies onto the constraint until the residual stops dropping.
 * It is the pragmatic version of a constraint solver: no symbolic Jacobian, but
 * it handles the mate set a mechanical assembly actually uses (coincident
 * points, concentric bores, a distance or an angle, a gear ratio) and it
 * reports the remaining freedom so the user knows what is still floating.
 */
export type MateKind = 'coincident' | 'concentric' | 'distance' | 'angle' | 'gear'
export type MateAxis = 'x' | 'y' | 'z'

export interface Mate {
  id: string
  kind: MateKind
  /** Body driven by the mate. */
  a: string
  /** Body that follows. */
  b: string
  axis?: MateAxis
  /** Distance in millimetres, angle in degrees, ratio for a gear pair. */
  value?: number
}

export interface MatePart {
  id: string
  position: [number, number, number]
  /** Degrees. */
  rotation: [number, number, number]
  /** A grounded body never moves. */
  fixed?: boolean
}

export interface MateSolveResult {
  parts: MatePart[]
  iterations: number
  residual: number
  converged: boolean
  /** Remaining degrees of freedom, 6 per body minus the constraints. */
  dof: number
  warnings: string[]
}

const AXIS_INDEX: Record<MateAxis, number> = { x: 0, y: 1, z: 2 }

const constraintCount = (mate: Mate): number => {
  switch (mate.kind) {
    case 'coincident': return 3
    case 'concentric': return 2
    default: return 1
  }
}

/** Solve the mate set; the returned parts carry the solved transforms. */
export function solveMates(parts: MatePart[], mates: Mate[], iterations = 120): MateSolveResult {
  const solved = parts.map((part) => ({
    ...part,
    position: [...part.position] as [number, number, number],
    rotation: [...part.rotation] as [number, number, number],
  }))
  const byId = new Map(solved.map((part) => [part.id, part]))
  const warnings: string[] = []

  for (const mate of mates) {
    if (!byId.has(mate.a) || !byId.has(mate.b)) warnings.push(mate.id)
    if (mate.a === mate.b) warnings.push(mate.id)
  }
  const active = mates.filter((mate) => byId.has(mate.a) && byId.has(mate.b) && mate.a !== mate.b)

  let residual = 0
  let iteration = 0
  for (; iteration < iterations; iteration += 1) {
    residual = 0
    for (const mate of active) {
      const a = byId.get(mate.a)!
      const b = byId.get(mate.b)!
      const target = b.fixed && !a.fixed ? a : b
      const source = target === b ? a : b
      const axis = AXIS_INDEX[mate.axis ?? 'z']
      const value = mate.value ?? 0
      const blend = 0.5
      if (mate.kind === 'coincident') {
        for (let index = 0; index < 3; index += 1) {
          const error = source.position[index] - target.position[index]
          residual = Math.max(residual, Math.abs(error))
          target.position[index] += error * blend
        }
      } else if (mate.kind === 'concentric') {
        for (let index = 0; index < 3; index += 1) {
          if (index === axis) continue
          const error = source.position[index] - target.position[index]
          residual = Math.max(residual, Math.abs(error))
          target.position[index] += error * blend
        }
      } else if (mate.kind === 'distance') {
        const delta = target.position[axis] - source.position[axis]
        const sign = delta >= 0 ? 1 : -1
        const error = value - Math.abs(delta)
        residual = Math.max(residual, Math.abs(error))
        target.position[axis] += error * blend * sign
      } else if (mate.kind === 'angle') {
        const error = source.rotation[axis] + value - target.rotation[axis]
        residual = Math.max(residual, Math.abs(error))
        target.rotation[axis] += error * blend
      } else if (mate.kind === 'gear') {
        const ratio = value || 1
        const error = source.rotation[axis] * ratio - target.rotation[axis]
        residual = Math.max(residual, Math.abs(error))
        target.rotation[axis] += error * blend
      }
    }
    if (residual < 1e-4) break
  }

  const constrained = new Map<string, number>()
  for (const mate of active) {
    constrained.set(mate.a, (constrained.get(mate.a) ?? 0) + constraintCount(mate))
    constrained.set(mate.b, (constrained.get(mate.b) ?? 0) + constraintCount(mate))
  }
  let dof = 0
  for (const part of solved) {
    if (part.fixed) continue
    dof += Math.max(0, 6 - (constrained.get(part.id) ?? 0))
  }
  return { parts: solved, iterations: iteration + 1, residual, converged: residual < 0.01, dof, warnings: [...new Set(warnings)] }
}
