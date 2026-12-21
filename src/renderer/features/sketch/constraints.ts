/**
 * Sketch constraints.
 *
 * These are solved immediately (no iterative solver): the second picked entity
 * is adjusted to satisfy the relation while its length or radius is preserved,
 * so the drawing stays predictable and every edit still lands in one undo step.
 */

import type { Pt, SketchEntity } from './types'
import { angleOf, dist, mid, toRadians } from './geometry'

export type ConstraintError = 'need_lines' | 'need_line_circle' | 'need_circles' | 'invalid'

export interface ConstraintResult {
  entities?: SketchEntity[]
  error?: ConstraintError
}

const isLine = (entity: SketchEntity | undefined): entity is Extract<SketchEntity, { kind: 'line' }> =>
  !!entity && entity.kind === 'line'

const isCircle = (entity: SketchEntity | undefined): entity is Extract<SketchEntity, { kind: 'circle' }> =>
  !!entity && entity.kind === 'circle'

/** Replacement map helper: swap entities by id and keep the rest untouched. */
const replace = (entities: SketchEntity[], updates: Map<string, SketchEntity>): SketchEntity[] =>
  entities.map((entity) => updates.get(entity.id) ?? entity)

/** Direction of a line in degrees. */
const direction = (line: Extract<SketchEntity, { kind: 'line' }>): number => angleOf(line.a, line.b)

/** Direction folded into 0..180°, shared by auto-constraints and the definition check. */
const lineAngle = (line: Extract<SketchEntity, { kind: 'line' }>): number => ((direction(line) % 180) + 180) % 180

/** Snapping an already exact relation again would only inflate the applied count. */
const EXACT = 1e-6

/** Re-point a line to a direction, keeping its start point and length. */
const aimLine = (line: Extract<SketchEntity, { kind: 'line' }>, degrees: number): SketchEntity => {
  const length = dist(line.a, line.b)
  const angle = toRadians(degrees)
  return { ...line, b: { x: line.a.x + Math.cos(angle) * length, y: line.a.y + Math.sin(angle) * length } }
}

export function constrainHorizontal(entities: SketchEntity[], id: string): ConstraintResult {
  const entity = entities.find((candidate) => candidate.id === id)
  if (!isLine(entity)) return { error: 'need_lines' }
  const y = (entity.a.y + entity.b.y) / 2
  return { entities: replace(entities, new Map([[id, { ...entity, a: { x: entity.a.x, y }, b: { x: entity.b.x, y } }]])) }
}

export function constrainVertical(entities: SketchEntity[], id: string): ConstraintResult {
  const entity = entities.find((candidate) => candidate.id === id)
  if (!isLine(entity)) return { error: 'need_lines' }
  const x = (entity.a.x + entity.b.x) / 2
  return { entities: replace(entities, new Map([[id, { ...entity, a: { x, y: entity.a.y }, b: { x, y: entity.b.y } }]])) }
}

export function constrainParallel(entities: SketchEntity[], firstId: string, secondId: string): ConstraintResult {
  const first = entities.find((entity) => entity.id === firstId)
  const second = entities.find((entity) => entity.id === secondId)
  if (!isLine(first) || !isLine(second)) return { error: 'need_lines' }
  return { entities: replace(entities, new Map([[secondId, aimLine(second, direction(first))]])) }
}

export function constrainPerpendicular(entities: SketchEntity[], firstId: string, secondId: string): ConstraintResult {
  const first = entities.find((entity) => entity.id === firstId)
  const second = entities.find((entity) => entity.id === secondId)
  if (!isLine(first) || !isLine(second)) return { error: 'need_lines' }
  return { entities: replace(entities, new Map([[secondId, aimLine(second, direction(first) + 90)]])) }
}

export function constrainEqual(entities: SketchEntity[], firstId: string, secondId: string): ConstraintResult {
  const first = entities.find((entity) => entity.id === firstId)
  const second = entities.find((entity) => entity.id === secondId)
  if (isLine(first) && isLine(second)) {
    const length = dist(first.a, first.b)
    const angle = toRadians(direction(second))
    return {
      entities: replace(entities, new Map([[secondId, {
        ...second,
        b: { x: second.a.x + Math.cos(angle) * length, y: second.a.y + Math.sin(angle) * length },
      }]])),
    }
  }
  if (isCircle(first) && isCircle(second)) {
    return { entities: replace(entities, new Map([[secondId, { ...second, radius: first.radius }]])) }
  }
  return { error: isLine(first) || isCircle(first) ? 'need_lines' : 'invalid' }
}

/** Move the endpoint of `second` that is closest to `first` onto it. */
export function constrainCoincident(entities: SketchEntity[], firstId: string, secondId: string): ConstraintResult {
  const first = entities.find((entity) => entity.id === firstId)
  const second = entities.find((entity) => entity.id === secondId)
  if (!first || !second) return { error: 'invalid' }

  const anchor: Pt | null = first.kind === 'line'
    ? (first.a)
    : first.kind === 'point' ? first.at : null
  if (!anchor) return { error: 'invalid' }

  const updates = new Map<string, SketchEntity>()
  if (second.kind === 'line') {
    const toA = dist(anchor, second.a)
    const toB = dist(anchor, second.b)
    updates.set(secondId, toA <= toB
      ? { ...second, a: { ...anchor } }
      : { ...second, b: { ...anchor } })
    return { entities: replace(entities, updates) }
  }
  if (second.kind === 'polyline' || second.kind === 'spline') {
    let nearest = 0
    let best = Infinity
    second.points.forEach((point, index) => {
      const distance = dist(anchor, point)
      if (distance < best) { best = distance; nearest = index }
    })
    const points = second.points.map((point, index) => (index === nearest ? { ...anchor } : point))
    updates.set(secondId, { ...second, points })
    return { entities: replace(entities, updates) }
  }
  if (second.kind === 'point') {
    updates.set(secondId, { ...second, at: { ...anchor } })
    return { entities: replace(entities, updates) }
  }
  // Circles, arcs and text are positioned by their centre.
  updates.set(secondId, { ...second, center: { ...anchor } } as SketchEntity)
  return { entities: replace(entities, updates) }
}

/**
 * Line tangent to a circle: the line slides sideways until its distance from the
 * centre equals the radius. The line keeps its direction and length.
 */
export function constrainTangent(entities: SketchEntity[], firstId: string, secondId: string): ConstraintResult {
  const first = entities.find((entity) => entity.id === firstId)
  const second = entities.find((entity) => entity.id === secondId)
  const line = isLine(first) ? first : isLine(second) ? second : null
  const circle = isCircle(first) ? first : isCircle(second) ? second : null
  if (!line || !circle) return { error: 'need_line_circle' }

  const angle = toRadians(direction(line))
  // Normal of the line, pointing from the line towards the circle centre.
  let nx = -Math.sin(angle)
  let ny = Math.cos(angle)
  const side = (circle.center.x - line.a.x) * nx + (circle.center.y - line.a.y) * ny
  if (side < 0) { nx = -nx; ny = -ny }
  const signedDistance = Math.abs(side)
  const shift = signedDistance - circle.radius
  const delta = { x: nx * shift, y: ny * shift }
  const moved: SketchEntity = {
    ...line,
    a: { x: line.a.x + delta.x, y: line.a.y + delta.y },
    b: { x: line.b.x + delta.x, y: line.b.y + delta.y },
  }
  return { entities: replace(entities, new Map([[line.id, moved]])) }
}

/** Two circles or arcs share one centre: the second moves onto the first centre. */
export function constrainConcentric(entities: SketchEntity[], firstId: string, secondId: string): ConstraintResult {
  const first = entities.find((entity) => entity.id === firstId)
  const second = entities.find((entity) => entity.id === secondId)
  const hasCenter = (entity: SketchEntity | undefined): entity is Extract<SketchEntity, { kind: 'circle' | 'arc' }> =>
    !!entity && (entity.kind === 'circle' || entity.kind === 'arc')
  if (!hasCenter(first) || !hasCenter(second)) return { error: 'need_circles' }
  return { entities: replace(entities, new Map([[secondId, { ...second, center: { ...first.center } }]])) }
}

/** Two lines lie on the same infinite line: the second turns parallel and slides onto it. */
export function constrainCollinear(entities: SketchEntity[], firstId: string, secondId: string): ConstraintResult {
  const first = entities.find((entity) => entity.id === firstId)
  const second = entities.find((entity) => entity.id === secondId)
  if (!isLine(first) || !isLine(second)) return { error: 'need_lines' }
  const aimed = aimLine(second, direction(first)) as Extract<SketchEntity, { kind: 'line' }>
  const angle = toRadians(direction(first))
  const ux = Math.cos(angle)
  const uy = Math.sin(angle)
  const center = mid(aimed.a, aimed.b)
  const along = (center.x - first.a.x) * ux + (center.y - first.a.y) * uy
  const foot = { x: first.a.x + ux * along, y: first.a.y + uy * along }
  const dx = foot.x - center.x
  const dy = foot.y - center.y
  return {
    entities: replace(entities, new Map([[secondId, {
      ...aimed,
      a: { x: aimed.a.x + dx, y: aimed.a.y + dy },
      b: { x: aimed.b.x + dx, y: aimed.b.y + dy },
    }]])),
  }
}

/** Put the first entity on the midpoint of the second line (line, point or circle centre). */
export function constrainMidpoint(entities: SketchEntity[], firstId: string, secondId: string): ConstraintResult {
  const first = entities.find((entity) => entity.id === firstId)
  const second = entities.find((entity) => entity.id === secondId)
  if (!first || !isLine(second)) return { error: 'need_lines' }
  const target = mid(second.a, second.b)
  if (first.kind === 'line') {
    const center = mid(first.a, first.b)
    const dx = target.x - center.x
    const dy = target.y - center.y
    return {
      entities: replace(entities, new Map([[firstId, {
        ...first,
        a: { x: first.a.x + dx, y: first.a.y + dy },
        b: { x: first.b.x + dx, y: first.b.y + dy },
      }]])),
    }
  }
  if (first.kind === 'point') {
    return { entities: replace(entities, new Map([[firstId, { ...first, at: { ...target } }]])) }
  }
  if (first.kind === 'circle' || first.kind === 'arc' || first.kind === 'ellipse') {
    return { entities: replace(entities, new Map([[firstId, { ...first, center: { ...target } }]])) }
  }
  return { error: 'invalid' }
}

/** Lock an entity in place: dragging and moving leave it untouched. */
export function constrainFix(entities: SketchEntity[], id: string): ConstraintResult {
  const entity = entities.find((candidate) => candidate.id === id)
  if (!entity) return { error: 'invalid' }
  return { entities: replace(entities, new Map([[id, { ...entity, fixed: true }]])) }
}

/** Nearest point on the infinite line through the line's endpoints. */
function projectOnLine(line: Extract<SketchEntity, { kind: 'line' }>, point: Pt): Pt {
  const dx = line.b.x - line.a.x
  const dy = line.b.y - line.a.y
  const lengthSquared = dx * dx + dy * dy
  if (lengthSquared < 1e-12) return { ...line.a }
  const t = ((point.x - line.a.x) * dx + (point.y - line.a.y) * dy) / lengthSquared
  return { x: line.a.x + dx * t, y: line.a.y + dy * t }
}

/** Mirror a point across an axis line. */
function reflectAcross(line: Extract<SketchEntity, { kind: 'line' }>, point: Pt): Pt {
  const foot = projectOnLine(line, point)
  return { x: 2 * foot.x - point.x, y: 2 * foot.y - point.y }
}

/** Point, endpoint, circle centre or curve point sits on a line. */
export function constrainPointOnLine(entities: SketchEntity[], firstId: string, secondId: string): ConstraintResult {
  const first = entities.find((entity) => entity.id === firstId)
  const second = entities.find((entity) => entity.id === secondId)
  if (!first || !isLine(second)) return { error: 'need_lines' }
  if (first.kind === 'point') {
    return { entities: replace(entities, new Map([[firstId, { ...first, at: projectOnLine(second, first.at) }]])) }
  }
  if (first.kind === 'line') {
    const toA = dist(first.a, projectOnLine(second, first.a))
    const toB = dist(first.b, projectOnLine(second, first.b))
    const moved = toA <= toB
      ? { ...first, a: projectOnLine(second, first.a) }
      : { ...first, b: projectOnLine(second, first.b) }
    return { entities: replace(entities, new Map([[firstId, moved]])) }
  }
  if (first.kind === 'circle' || first.kind === 'arc' || first.kind === 'ellipse') {
    return { entities: replace(entities, new Map([[firstId, { ...first, center: projectOnLine(second, first.center) }]])) }
  }
  if (first.kind === 'polyline' || first.kind === 'spline') {
    let nearest = 0
    let best = Infinity
    first.points.forEach((point, index) => {
      const distance = dist(point, projectOnLine(second, point))
      if (distance < best) { best = distance; nearest = index }
    })
    const points = first.points.map((point, index) => (index === nearest ? projectOnLine(second, point) : point))
    return { entities: replace(entities, new Map([[firstId, { ...first, points }]])) }
  }
  return { error: 'invalid' }
}

/** Mirror the second entity across the axis line, keeping its size. */
export function constrainSymmetry(entities: SketchEntity[], firstId: string, secondId: string, axisId: string): ConstraintResult {
  const first = entities.find((entity) => entity.id === firstId)
  const second = entities.find((entity) => entity.id === secondId)
  const axis = entities.find((entity) => entity.id === axisId)
  if (!first || !second || !isLine(axis)) return { error: 'invalid' }
  let moved: SketchEntity
  if (first.kind === 'line') {
    moved = { ...(second as typeof first), a: reflectAcross(axis, first.a), b: reflectAcross(axis, first.b) }
  } else if (first.kind === 'circle') {
    moved = { ...(second as typeof first), center: reflectAcross(axis, first.center) }
  } else if (first.kind === 'point') {
    moved = { ...(second as typeof first), at: reflectAcross(axis, first.at) }
  } else if (first.kind === 'polyline' || first.kind === 'spline') {
    moved = { ...(second as typeof first), points: first.points.map((point) => reflectAcross(axis, point)) }
  } else if (first.kind === 'arc') {
    const center = reflectAcross(axis, first.center)
    const axisAngle = direction(axis)
    moved = { ...(second as typeof first), center, startAngle: 2 * axisAngle - first.endAngle, endAngle: 2 * axisAngle - first.startAngle }
  } else if (first.kind === 'ellipse') {
    const center = reflectAcross(axis, first.center)
    moved = { ...(second as typeof first), center, rotation: 2 * direction(axis) - first.rotation }
  } else if (first.kind === 'text') {
    moved = { ...(second as typeof first), at: reflectAcross(axis, first.at) }
  } else {
    return { error: 'need_lines' }
  }
  return { entities: replace(entities, new Map([[secondId, moved]])) }
}

/**
 * Recognise horizontal, vertical and tangent relations that are already close
 * to true and snap them exactly. Returns the new entity list and the count.
 */
export function autoConstrain(
  entities: SketchEntity[],
  options: { angleTolerance?: number; distanceTolerance?: number } = {},
): { entities: SketchEntity[]; applied: number } {
  const angleTolerance = options.angleTolerance ?? 2
  const distanceTolerance = options.distanceTolerance ?? 0.5
  let current = entities
  let applied = 0
  for (const entity of entities) {
    if (!isLine(entity)) continue
    // Read the entity from `current`, because an earlier snap may have moved a shared endpoint.
    const live = current.find((candidate) => candidate.id === entity.id)
    if (!isLine(live)) continue
    const angle = lineAngle(live)
    const horizontalTilt = Math.min(angle, 180 - angle)
    const verticalTilt = Math.abs(angle - 90)
    if (horizontalTilt <= angleTolerance && horizontalTilt > EXACT) {
      const result = constrainHorizontal(current, live.id)
      if (result.entities) { current = result.entities; applied += 1 }
    } else if (verticalTilt <= angleTolerance && verticalTilt > EXACT) {
      const result = constrainVertical(current, live.id)
      if (result.entities) { current = result.entities; applied += 1 }
    }
  }
  const lineIds = current.filter(isLine).map((line) => line.id)
  const circles = current.filter(isCircle)
  for (const lineId of lineIds) {
    for (const circle of circles) {
      // A tangent snap moves the line, so measure the previous snap's result.
      const line = current.find((candidate) => candidate.id === lineId)
      if (!isLine(line)) continue
      const angle = toRadians(direction(line))
      const nx = -Math.sin(angle)
      const ny = Math.cos(angle)
      const distance = Math.abs((circle.center.x - line.a.x) * nx + (circle.center.y - line.a.y) * ny)
      const gap = Math.abs(distance - circle.radius)
      if (gap > distanceTolerance || gap <= EXACT) continue
      const result = constrainTangent(current, line.id, circle.id)
      if (result.entities) { current = result.entities; applied += 1 }
    }
  }
  return { entities: current, applied }
}

export type SketchDefinitionStatus = 'empty' | 'under' | 'fully' | 'over'

/** Rough degree-of-freedom check: geometry freedom minus dimensions and detected relations. */
export function sketchDefinition(
  entities: SketchEntity[],
  dimensions: unknown[],
): { status: SketchDefinitionStatus; remaining: number } {
  if (!entities.length) return { status: 'empty', remaining: 0 }
  let freedom = 0
  for (const entity of entities) {
    if (entity.fixed) continue
    if (entity.kind === 'line') freedom += 4
    else if (entity.kind === 'polyline') freedom += entity.points.length * 2
    else if (entity.kind === 'circle') freedom += 3
    else if (entity.kind === 'arc') freedom += 5
    else if (entity.kind === 'ellipse') freedom += 5
    else if (entity.kind === 'spline') freedom += entity.points.length * 2
    else freedom += 2
  }
  let fixed = dimensions.length
  const endpoints: Pt[] = []
  for (const entity of entities) {
    if (entity.fixed) continue
    if (isLine(entity)) {
      const angle = lineAngle(entity)
      if (Math.min(angle, 180 - angle) <= 0.5 || Math.abs(angle - 90) <= 0.5) fixed += 1
      endpoints.push(entity.a, entity.b)
    } else if (entity.kind === 'polyline') {
      endpoints.push(...entity.points)
    } else if (entity.kind === 'circle' || entity.kind === 'arc') {
      endpoints.push(entity.center)
    }
  }
  // Coincident endpoints: each joined pair removes two degrees of freedom.
  const used = new Set<number>()
  for (let first = 0; first < endpoints.length; first += 1) {
    if (used.has(first)) continue
    for (let second = first + 1; second < endpoints.length; second += 1) {
      if (used.has(second)) continue
      if (dist(endpoints[first], endpoints[second]) <= 0.01) {
        used.add(first)
        used.add(second)
        fixed += 2
        break
      }
    }
  }
  const lines = entities.filter(isLine)
  const circles = entities.filter(isCircle)
  for (const line of lines) {
    const angle = toRadians(direction(line))
    const nx = -Math.sin(angle)
    const ny = Math.cos(angle)
    for (const circle of circles) {
      const distance = Math.abs((circle.center.x - line.a.x) * nx + (circle.center.y - line.a.y) * ny)
      if (Math.abs(distance - circle.radius) <= 0.05) fixed += 1
    }
  }
  const remaining = freedom - fixed
  if (remaining < 0) return { status: 'over', remaining: 0 }
  if (remaining === 0) return { status: 'fully', remaining: 0 }
  return { status: 'under', remaining }
}

/** Midpoint helper exported for the inspector (length / angle of a selection). */
export function selectionInfo(entity: SketchEntity): { length: number | null; angle: number | null; center: Pt } {
  if (entity.kind === 'line') {
    return { length: dist(entity.a, entity.b), angle: direction(entity), center: mid(entity.a, entity.b) }
  }
  if (entity.kind === 'circle' || entity.kind === 'arc') {
    return { length: entity.kind === 'circle' ? Math.PI * 2 * entity.radius : null, angle: null, center: entity.center }
  }
  return { length: null, angle: null, center: mid(entity.kind === 'point' ? entity.at : { x: 0, y: 0 }, { x: 0, y: 0 }) }
}
