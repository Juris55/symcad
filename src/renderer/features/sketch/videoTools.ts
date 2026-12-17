import type { Pt, SketchEntity } from './types'
import { arcSweep, dist, mid, newId, toRadians, translateEntity } from './geometry'

/**
 * Sketch helpers for the SolidWorks-style tricks: path length dimensions,
 * virtual sharp points, linear sketch patterns and angle-to-axis dimensions.
 * All functions are pure so they can be unit-tested without the UI.
 */

/** Full length of one entity, in millimetres. */
export function entityLength(entity: SketchEntity): number {
  switch (entity.kind) {
    case 'line':
      return dist(entity.a, entity.b)
    case 'polyline':
    case 'spline': {
      const points = entity.points
      let total = 0
      for (let index = 1; index < points.length; index += 1) total += dist(points[index - 1], points[index])
      if (entity.closed && points.length > 2) total += dist(points[points.length - 1], points[0])
      return total
    }
    case 'circle':
      return 2 * Math.PI * entity.radius
    case 'arc': {
      // Arcs run counter-clockwise from start to end, so the sweep can wrap
      // through 0° (for example 170° → -170° is a 20° arc, not 340°).
      const sweep = toRadians(arcSweep(entity.startAngle, entity.endAngle))
      return sweep * entity.radius
    }
    case 'ellipse': {
      // Ramanujan's approximation for the ellipse perimeter.
      const { rx, ry } = entity
      const h = ((rx - ry) / (rx + ry)) ** 2
      return Math.PI * (rx + ry) * (1 + (3 * h) / (10 + Math.sqrt(4 - 3 * h)))
    }
    default:
      return 0
  }
}

/** Scale one entity so its path length becomes `target` millimetres. */
export function scaleEntityLength(entity: SketchEntity, target: number): SketchEntity | null {
  if (!Number.isFinite(target) || target <= 0.01) return null
  const current = entityLength(entity)
  if (!(current > 0.01)) return null
  const factor = target / current
  switch (entity.kind) {
    case 'line':
      return {
        ...entity,
        b: { x: entity.a.x + (entity.b.x - entity.a.x) * factor, y: entity.a.y + (entity.b.y - entity.a.y) * factor },
      }
    case 'polyline':
    case 'spline': {
      const base = entity.points[0]
      if (!base) return null
      return {
        ...entity,
        points: entity.points.map((point) => ({
          x: base.x + (point.x - base.x) * factor,
          y: base.y + (point.y - base.y) * factor,
        })),
      }
    }
    case 'circle':
      return { ...entity, radius: target / (2 * Math.PI) }
    case 'arc': {
      const sweep = toRadians(arcSweep(entity.startAngle, entity.endAngle))
      return sweep > 1e-6 ? { ...entity, radius: target / sweep } : null
    }
    case 'ellipse':
      return { ...entity, rx: entity.rx * factor, ry: entity.ry * factor }
    default:
      return null
  }
}

/** A point on the entity where a path length label can sit. */
export function entityAnchor(entity: SketchEntity): Pt {
  switch (entity.kind) {
    case 'line':
      return mid(entity.a, entity.b)
    case 'circle':
    case 'arc':
    case 'ellipse':
      return { ...entity.center }
    case 'point':
    case 'text':
      return { ...entity.at }
    default: {
      const points = entity.points
      if (!points.length) return { x: 0, y: 0 }
      return {
        x: points.reduce((sum, point) => sum + point.x, 0) / points.length,
        y: points.reduce((sum, point) => sum + point.y, 0) / points.length,
      }
    }
  }
}

const lineCircleIntersections = (a: Pt, b: Pt, center: Pt, radius: number): Pt[] => {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const fx = a.x - center.x
  const fy = a.y - center.y
  const qa = dx * dx + dy * dy
  if (qa < 1e-12) return []
  const qb = 2 * (fx * dx + fy * dy)
  const qc = fx * fx + fy * fy - radius * radius
  const disc = qb * qb - 4 * qa * qc
  if (disc < -1e-9) return []
  const root = Math.sqrt(Math.max(0, disc))
  const t1 = (-qb - root) / (2 * qa)
  const t2 = (-qb + root) / (2 * qa)
  const points = [t1, t2].map((t) => ({ x: a.x + dx * t, y: a.y + dy * t }))
  return dist(points[0], points[1]) < 1e-6 ? [points[0]] : points
}

const lineLineIntersection = (a: Pt, b: Pt, c: Pt, d: Pt): Pt | null => {
  const d1 = { x: b.x - a.x, y: b.y - a.y }
  const d2 = { x: d.x - c.x, y: d.y - c.y }
  const denom = d1.x * d2.y - d1.y * d2.x
  if (Math.abs(denom) < 1e-9) return null
  const t = ((c.x - a.x) * d2.y - (c.y - a.y) * d2.x) / denom
  return { x: a.x + d1.x * t, y: a.y + d1.y * t }
}

const circleCircleIntersections = (c1: Pt, r1: number, c2: Pt, r2: number): Pt[] => {
  const d = dist(c1, c2)
  if (d < 1e-9 || d > r1 + r2 + 1e-9 || d < Math.abs(r1 - r2) - 1e-9) return []
  const a = (r1 * r1 - r2 * r2 + d * d) / (2 * d)
  const h = Math.sqrt(Math.max(0, r1 * r1 - a * a))
  const ux = (c2.x - c1.x) / d
  const uy = (c2.y - c1.y) / d
  const base = { x: c1.x + a * ux, y: c1.y + a * uy }
  const p1 = { x: base.x - h * uy, y: base.y + h * ux }
  const p2 = { x: base.x + h * uy, y: base.y - h * ux }
  return dist(p1, p2) < 1e-6 ? [p1] : [p1, p2]
}

const nearestTo = (points: Pt[], hint: Pt): Pt | null => {
  if (!points.length) return null
  return points.reduce((best, point) => (dist(point, hint) < dist(best, hint) ? point : best), points[0])
}

/**
 * Virtual sharp point: where two entities would meet if the corner between
 * them were sharp. Supports line-line, line-circle/arc and circle-circle.
 */
export function virtualSharp(entities: SketchEntity[], firstId: string, secondId: string, hint: Pt): Pt | null {
  const first = entities.find((entity) => entity.id === firstId)
  const second = entities.find((entity) => entity.id === secondId)
  if (!first || !second || first.id === second.id) return null
  const asLine = (entity: SketchEntity): [Pt, Pt] | null => {
    if (entity.kind === 'line') return [entity.a, entity.b]
    if (entity.kind === 'polyline' || entity.kind === 'spline') {
      if (entity.points.length < 2) return null
      return [entity.points[0], entity.points[entity.points.length - 1]]
    }
    return null
  }
  const asCircle = (entity: SketchEntity): { center: Pt; radius: number } | null => {
    if (entity.kind === 'circle' || entity.kind === 'arc') return { center: entity.center, radius: entity.radius }
    return null
  }
  const firstLine = asLine(first)
  const secondLine = asLine(second)
  if (firstLine && secondLine) return lineLineIntersection(firstLine[0], firstLine[1], secondLine[0], secondLine[1])
  const firstCircle = asCircle(first)
  const secondCircle = asCircle(second)
  if (firstLine && secondCircle) return nearestTo(lineCircleIntersections(firstLine[0], firstLine[1], secondCircle.center, secondCircle.radius), hint)
  if (secondLine && firstCircle) return nearestTo(lineCircleIntersections(secondLine[0], secondLine[1], firstCircle.center, firstCircle.radius), hint)
  if (firstCircle && secondCircle) return nearestTo(circleCircleIntersections(firstCircle.center, firstCircle.radius, secondCircle.center, secondCircle.radius), hint)
  return null
}

/** Copies of the selected entities in a linear sketch pattern. */
export function linearPatternCopies(
  selected: SketchEntity[],
  origin: Pt,
  direction: Pt,
  count: number,
  spacing: number,
): SketchEntity[] {
  const length = dist(origin, direction)
  if (!(length > 0.01) || count < 2 || !(spacing > 0.01)) return []
  const ux = (direction.x - origin.x) / length
  const uy = (direction.y - origin.y) / length
  const copies: SketchEntity[] = []
  for (let step = 1; step < count; step += 1) {
    for (const entity of selected) {
      copies.push(translateEntity({ ...entity, id: newId() }, { x: ux * spacing * step, y: uy * spacing * step }))
    }
  }
  return copies
}
