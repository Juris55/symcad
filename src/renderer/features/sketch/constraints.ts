/**
 * Sketch constraints.
 *
 * These are solved immediately (no iterative solver): the second picked entity
 * is adjusted to satisfy the relation while its length or radius is preserved,
 * so the drawing stays predictable and every edit still lands in one undo step.
 */

import type { Pt, SketchEntity } from './types'
import { angleOf, dist, mid, toRadians } from './geometry'

export type ConstraintError = 'need_lines' | 'need_line_circle' | 'invalid'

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
