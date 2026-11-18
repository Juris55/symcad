import type { ArcEntity, LineEntity, Pt, SketchEntity, SketchTool } from './types'
import {
  angleOf, arcSweep, circleThrough, dist, entitySegments, makeGearProfile, makePolygon,
  makeSlot, mid, newId, pointInPolygon, projectOnSegment, sampleEntity, toRadians,
} from './geometry'

export { mid }

/* -------------------------------------------------------------------------- */
/* Entity creation from clicks                                                */
/* -------------------------------------------------------------------------- */

export interface ToolOptions {
  sides: number
  teeth: number
  text: string
  textHeight: number
}

const rectPoints = (a: Pt, b: Pt): Pt[] => [
  { x: a.x, y: a.y },
  { x: b.x, y: a.y },
  { x: b.x, y: b.y },
  { x: a.x, y: b.y },
]

/** Build the entity a tool describes, or null while more clicks are needed. */
export function makeEntity(tool: SketchTool, points: Pt[], options: ToolOptions, construction = false): SketchEntity | null {
  const id = newId()
  const base = construction ? { id, construction: true as const } : { id }
  switch (tool) {
    case 'line':
      if (points.length < 2) return null
      if (dist(points[0], points[1]) < 0.05) return null
      return { ...base, kind: 'line', a: { ...points[0] }, b: { ...points[1] } }
    case 'rect':
    case 'rectCenter': {
      if (points.length < 2) return null
      const [first, second] = points
      const corners = tool === 'rect'
        ? rectPoints(first, second)
        : [
          { x: first.x - Math.abs(second.x - first.x), y: first.y - Math.abs(second.y - first.y) },
          { x: first.x + Math.abs(second.x - first.x), y: first.y - Math.abs(second.y - first.y) },
          { x: first.x + Math.abs(second.x - first.x), y: first.y + Math.abs(second.y - first.y) },
          { x: first.x - Math.abs(second.x - first.x), y: first.y + Math.abs(second.y - first.y) },
        ]
      if (Math.abs(corners[0].x - corners[1].x) < 0.05 || Math.abs(corners[1].y - corners[2].y) < 0.05) return null
      return { ...base, kind: 'polyline', points: corners, closed: true, ...(tool === 'rectCenter' ? { centered: true } : {}) }
    }
    case 'square': {
      if (points.length < 2) return null
      const [first, second] = points
      const size = Math.max(Math.abs(second.x - first.x), Math.abs(second.y - first.y))
      if (size < 0.05) return null
      const signX = second.x >= first.x ? 1 : -1
      const signY = second.y >= first.y ? 1 : -1
      return { ...base, kind: 'polyline', points: rectPoints(first, { x: first.x + size * signX, y: first.y + size * signY }), closed: true }
    }
    case 'squareCenter': {
      if (points.length < 2) return null
      const [center, edge] = points
      const half = Math.max(Math.abs(edge.x - center.x), Math.abs(edge.y - center.y))
      if (half < 0.025) return null
      return {
        ...base, kind: 'polyline', closed: true, centered: true,
        points: rectPoints(
          { x: center.x - half, y: center.y - half },
          { x: center.x + half, y: center.y + half },
        ),
      }
    }
    case 'circle':
    case 'circleCenter': {
      if (points.length < 2) return null
      const radius = dist(points[0], points[1])
      if (radius < 0.05) return null
      return { ...base, kind: 'circle', center: { ...points[0] }, radius }
    }
    case 'circle3pt': {
      if (points.length < 3) return null
      const circle = circleThrough(points[0], points[1], points[2])
      if (!circle) return null
      return { ...base, kind: 'circle', center: circle.center, radius: circle.radius }
    }
    case 'arc': {
      if (points.length < 3) return null
      const circle = circleThrough(points[0], points[1], points[2])
      if (!circle) return null
      const start = angleOf(circle.center, points[0])
      const through = angleOf(circle.center, points[1])
      const end = angleOf(circle.center, points[2])
      const forward = arcSweep(start, end)
      const toThrough = arcSweep(start, through)
      return toThrough <= forward
        ? { ...base, kind: 'arc', center: circle.center, radius: circle.radius, startAngle: start, endAngle: end }
        : { ...base, kind: 'arc', center: circle.center, radius: circle.radius, startAngle: end, endAngle: start }
    }
    case 'arcCenter': {
      if (points.length < 3) return null
      const radius = dist(points[0], points[1])
      if (radius < 0.05) return null
      return { ...base, kind: 'arc', center: { ...points[0] }, radius, startAngle: angleOf(points[0], points[1]), endAngle: angleOf(points[0], points[2]) }
    }
    case 'polygon': {
      if (points.length < 2) return null
      const radius = dist(points[0], points[1])
      if (radius < 0.05) return null
      return {
        ...base, kind: 'polyline', closed: true,
        points: makePolygon(points[0], radius, options.sides, angleOf(points[0], points[1])),
      }
    }
    case 'slot': {
      if (points.length < 3) return null
      const radius = Math.abs(Math.hypot(points[2].x - points[0].x, points[2].y - points[0].y) * Math.sin(toRadians(angleOf(points[0], points[2]) - angleOf(points[0], points[1]))))
      if (radius < 0.2) return null
      return { ...base, kind: 'polyline', closed: true, points: makeSlot(points[0], points[1], Math.min(radius, dist(points[0], points[1]) * 0.9)) }
    }
    case 'ellipse': {
      if (points.length < 2) return null
      const rx = Math.abs(points[1].x - points[0].x)
      const ry = Math.abs(points[1].y - points[0].y)
      if (rx < 0.05 || ry < 0.05) return null
      return { ...base, kind: 'ellipse', center: { ...points[0] }, rx, ry, rotation: 0 }
    }
    case 'point':
      if (!points.length) return null
      return { ...base, kind: 'point', at: { ...points[0] } }
    case 'text':
      if (!points.length) return null
      return { ...base, kind: 'text', at: { ...points[0] }, text: options.text || 'TEXT', height: Math.max(1, options.textHeight) }
    case 'gear': {
      if (points.length < 2) return null
      const radius = dist(points[0], points[1])
      if (radius < 0.5) return null
      return { ...base, kind: 'polyline', closed: true, points: makeGearProfile(points[0], radius, options.teeth) }
    }
    default:
      return null
  }
}

/* -------------------------------------------------------------------------- */
/* Trim / extend / break                                                      */
/* -------------------------------------------------------------------------- */

interface SegmentHit { t: number; point: Pt }

function segmentIntersections(line: LineEntity, others: SketchEntity[]): SegmentHit[] {
  const hits: SegmentHit[] = []
  const dx = line.b.x - line.a.x
  const dy = line.b.y - line.a.y
  for (const other of others) {
    if (other.id === line.id) continue
    for (const [c, d] of entitySegments(other)) {
      const ex = d.x - c.x
      const ey = d.y - c.y
      const denominator = dx * ey - dy * ex
      if (Math.abs(denominator) < 1e-9) continue
      const t = ((c.x - line.a.x) * ey - (c.y - line.a.y) * ex) / denominator
      const u = ((c.x - line.a.x) * dy - (c.y - line.a.y) * dx) / denominator
      if (t >= -1e-6 && t <= 1 + 1e-6 && u >= -1e-6 && u <= 1 + 1e-6) {
        hits.push({ t: Math.max(0, Math.min(1, t)), point: { x: line.a.x + dx * t, y: line.a.y + dy * t } })
      }
    }
  }
  return hits
}

function lerp(a: Pt, b: Pt, t: number): Pt {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }
}

/** Remove the clicked portion of an entity (lines and polylines are really cut). */
export function trimEntity(entities: SketchEntity[], id: string, point: Pt): SketchEntity[] {
  const target = entities.find((entity) => entity.id === id)
  if (!target) return entities
  const rest = entities.filter((entity) => entity.id !== id)

  if (target.kind === 'line') {
    const hits = segmentIntersections(target, rest)
    const tClick = projectOnSegment(point, target.a, target.b).t
    const stops = [0, ...hits.map((hit) => hit.t).sort((left, right) => left - right), 1]
    let interval = 0
    for (let index = 0; index < stops.length - 1; index += 1) {
      if (tClick >= stops[index] - 1e-6 && tClick <= stops[index + 1] + 1e-6) { interval = index; break }
    }
    const pieces: SketchEntity[] = []
    const start = stops[interval]
    const end = stops[interval + 1]
    if (start > 0.001) pieces.push({ ...target, id: newId(), b: lerp(target.a, target.b, start) })
    if (end < 0.999) pieces.push({ ...target, id: newId(), a: lerp(target.a, target.b, end) })
    return [...rest, ...pieces]
  }

  if (target.kind === 'polyline' || target.kind === 'spline') {
    const points = sampleEntity(target)
    const closed = target.closed
    let bestIndex = 0
    let bestDistance = Infinity
    for (let index = 0; index < points.length - 1; index += 1) {
      const projected = projectOnSegment(point, points[index], points[index + 1])
      if (projected.distance < bestDistance) { bestDistance = projected.distance; bestIndex = index }
    }
    if (closed) {
      const ordered = [...points.slice(bestIndex + 1), ...points.slice(0, bestIndex + 1)]
      if (ordered.length < 3) return rest
      return [...rest, { ...target, id: newId(), points: ordered, closed: false }]
    }
    const before = points.slice(0, bestIndex + 1)
    const after = points.slice(bestIndex + 1)
    const pieces: SketchEntity[] = []
    if (before.length >= 2) pieces.push({ ...target, id: newId(), points: before, closed: false })
    if (after.length >= 2) pieces.push({ ...target, id: newId(), points: after, closed: false })
    return [...rest, ...pieces]
  }

  // Curves can only be removed as a whole; refuse so nothing disappears by accident.
  return entities
}

/** Stretch the end nearest to the click until it meets another line. */
export function extendEntity(entities: SketchEntity[], id: string, point: Pt): SketchEntity[] {
  const target = entities.find((entity) => entity.id === id)
  if (!target || target.kind !== 'line') return entities
  const rest = entities.filter((entity) => entity.id !== id)
  const nearB = dist(point, target.b) <= dist(point, target.a)
  const anchor = nearB ? target.a : target.b
  const moving = nearB ? target.b : target.a
  const direction = { x: moving.x - anchor.x, y: moving.y - anchor.y }
  const length = Math.hypot(direction.x, direction.y)
  if (length < 1e-6) return entities

  let best: { distance: number; point: Pt } | null = null
  for (const other of rest) {
    for (const [c, d] of entitySegments(other)) {
      const ex = d.x - c.x
      const ey = d.y - c.y
      const denominator = direction.x * ey - direction.y * ex
      if (Math.abs(denominator) < 1e-9) continue
      const t = ((c.x - anchor.x) * ey - (c.y - anchor.y) * ex) / denominator
      const u = ((c.x - anchor.x) * direction.y - (c.y - anchor.y) * direction.x) / denominator
      if (u < -1e-6 || u > 1 + 1e-6) continue
      if (t <= 1.001) continue
      const hitPoint = { x: anchor.x + direction.x * t, y: anchor.y + direction.y * t }
      const travel = dist(anchor, hitPoint)
      if (!best || travel < best.distance) best = { distance: travel, point: hitPoint }
    }
  }
  if (!best) return entities
  const updated: LineEntity = nearB ? { ...target, b: best.point } : { ...target, a: best.point }
  return [...rest, updated]
}

/** Split the clicked entity at the click position. */
export function breakEntity(entities: SketchEntity[], id: string, point: Pt): SketchEntity[] {
  const target = entities.find((entity) => entity.id === id)
  if (!target) return entities
  const rest = entities.filter((entity) => entity.id !== id)
  if (target.kind === 'line') {
    const projected = projectOnSegment(point, target.a, target.b)
    if (projected.t < 0.02 || projected.t > 0.98) return entities
    return [
      ...rest,
      { ...target, id: newId(), b: projected.point },
      { ...target, id: newId(), a: projected.point },
    ]
  }
  if (target.kind === 'polyline' || target.kind === 'spline') {
    const points = sampleEntity(target)
    let bestIndex = 0
    let bestDistance = Infinity
    for (let index = 0; index < points.length - 1; index += 1) {
      const projected = projectOnSegment(point, points[index], points[index + 1])
      if (projected.distance < bestDistance) { bestDistance = projected.distance; bestIndex = index }
    }
    const split = projectOnSegment(point, points[bestIndex], points[bestIndex + 1]).point
    const before = [...points.slice(0, bestIndex + 1), split]
    const after = [split, ...points.slice(bestIndex + 1)]
    return [
      ...rest,
      { ...target, id: newId(), points: before, closed: false },
      { ...target, id: newId(), points: after, closed: false },
    ]
  }
  return entities
}

/* -------------------------------------------------------------------------- */
/* Fillet                                                                     */
/* -------------------------------------------------------------------------- */

export interface FilletResult {
  entities?: SketchEntity[]
  error?: 'parallel' | 'too_large' | 'not_lines'
}

export function filletLines(
  entities: SketchEntity[],
  firstId: string,
  secondId: string,
  radius: number,
  side: 'outer' | 'inner' = 'outer',
): FilletResult {
  const first = entities.find((entity) => entity.id === firstId)
  const second = entities.find((entity) => entity.id === secondId)
  if (!first || !second || first.kind !== 'line' || second.kind !== 'line') return { error: 'not_lines' }

  const dx1 = first.b.x - first.a.x
  const dy1 = first.b.y - first.a.y
  const dx2 = second.b.x - second.a.x
  const dy2 = second.b.y - second.a.y
  const denominator = dx1 * dy2 - dy1 * dx2
  if (Math.abs(denominator) < 1e-6) return { error: 'parallel' }

  const t = ((second.a.x - first.a.x) * dy2 - (second.a.y - first.a.y) * dx2) / denominator
  const corner = { x: first.a.x + dx1 * t, y: first.a.y + dy1 * t }

  // Far end of each line relative to the corner → the direction the fillet turns.
  const far1 = dist(corner, first.a) > dist(corner, first.b) ? first.a : first.b
  const far2 = dist(corner, second.a) > dist(corner, second.b) ? second.a : second.b
  const unit1 = { x: far1.x - corner.x, y: far1.y - corner.y }
  const unit2 = { x: far2.x - corner.x, y: far2.y - corner.y }
  const length1 = Math.hypot(unit1.x, unit1.y)
  const length2 = Math.hypot(unit2.x, unit2.y)
  if (length1 < 1e-6 || length2 < 1e-6) return { error: 'too_large' }
  const sign = side === 'inner' ? -1 : 1
  const dir1 = { x: (unit1.x / length1) * sign, y: (unit1.y / length1) * sign }
  const dir2 = { x: (unit2.x / length2) * sign, y: (unit2.y / length2) * sign }

  const cosine = Math.max(-1, Math.min(1, dir1.x * dir2.x + dir1.y * dir2.y))
  const angle = Math.acos(cosine)
  if (angle < 1e-4 || Math.abs(Math.PI - angle) < 1e-4) return { error: 'parallel' }

  const tangentDistance = Math.tan(angle / 2) > 1e-6 ? radius / Math.tan(angle / 2) : radius
  const usable = Math.min(length1, length2) * 0.98
  if (tangentDistance > usable) return { error: 'too_large' }

  const tangent1 = { x: corner.x + dir1.x * tangentDistance, y: corner.y + dir1.y * tangentDistance }
  const tangent2 = { x: corner.x + dir2.x * tangentDistance, y: corner.y + dir2.y * tangentDistance }
  const bisector = { x: dir1.x + dir2.x, y: dir1.y + dir2.y }
  const bisectorLength = Math.hypot(bisector.x, bisector.y)
  if (bisectorLength < 1e-6) return { error: 'parallel' }
  const centerDistance = radius / Math.sin(angle / 2)
  const center = {
    x: corner.x + (bisector.x / bisectorLength) * centerDistance,
    y: corner.y + (bisector.y / bisectorLength) * centerDistance,
  }

  const angle1 = angleOf(center, tangent1)
  const angle2 = angleOf(center, tangent2)
  const forward = arcSweep(angle1, angle2)
  const arc: ArcEntity = forward <= 180
    ? { id: newId(), kind: 'arc', center, radius, startAngle: angle1, endAngle: angle2 }
    : { id: newId(), kind: 'arc', center, radius, startAngle: angle2, endAngle: angle1 }

  const trimLine = (line: LineEntity, tangent: Pt): LineEntity =>
    dist(line.a, corner) <= dist(line.b, corner) ? { ...line, a: tangent } : { ...line, b: tangent }

  return {
    entities: [
      ...entities.filter((entity) => entity.id !== firstId && entity.id !== secondId),
      trimLine(first, tangent1),
      trimLine(second, tangent2),
      arc,
    ],
  }
}

/* -------------------------------------------------------------------------- */
/* Polyline corner fillet                                                     */
/* -------------------------------------------------------------------------- */

export interface CornerFilletResult {
  entity?: SketchEntity
  error?: 'parallel' | 'too_large' | 'not_polyline' | 'no_corner'
}

/** Points along an arc from a1 to a2 (degrees), choosing the short or long way. */
function arcSamples(center: Pt, radius: number, a1: number, a2: number, count: number, wantFar: boolean, corner: Pt): Pt[] {
  const ccw = arcSweep(a1, a2)
  const cw = 360 - ccw
  const sweepCcw = wantFar ? ccw >= cw : ccw < cw
  const sweep = sweepCcw ? ccw : cw
  const sign = sweepCcw ? 1 : -1
  const points: Pt[] = []
  for (let index = 1; index < count; index += 1) {
    const angle = toRadians(a1 + sign * (sweep * index) / count)
    points.push({ x: center.x + Math.cos(angle) * radius, y: center.y + Math.sin(angle) * radius })
  }
  // Sanity check: the midpoint must lie on the side we asked for.
  if (points.length) {
    const middle = points[Math.floor(points.length / 2)]
    const far = dist(middle, corner) > radius * 0.35
    if (far !== wantFar && points.length > 1) points.reverse()
  }
  return points
}

/**
 * Round one corner of a polyline (a rectangle, polygon or closed profile) at
 * the vertex nearest the click. `side` chooses a convex (outer) or concave
 * (inner) rounding, so both outside and inside corners can be treated.
 */
export function filletPolylineCorner(
  entity: SketchEntity,
  point: Pt,
  radius: number,
  side: 'outer' | 'inner' = 'outer',
  segments = 8,
): CornerFilletResult {
  if (entity.kind !== 'polyline') return { error: 'not_polyline' }
  const points = entity.points
  if (points.length < 3 || radius <= 0.01) return { error: 'too_large' }

  let cornerIndex = 0
  let best = Infinity
  points.forEach((vertex, index) => {
    const distance = dist(vertex, point)
    if (distance < best) { best = distance; cornerIndex = index }
  })

  const last = points.length - 1
  const prevIndex = cornerIndex === 0 ? (entity.closed ? last : -1) : cornerIndex - 1
  const nextIndex = cornerIndex === last ? (entity.closed ? 0 : -1) : cornerIndex + 1
  if (prevIndex < 0 || nextIndex < 0) return { error: 'no_corner' }

  const corner = points[cornerIndex]
  const prev = points[prevIndex]
  const next = points[nextIndex]
  const lenPrev = dist(corner, prev)
  const lenNext = dist(corner, next)
  if (lenPrev < 1e-6 || lenNext < 1e-6) return { error: 'too_large' }

  const dir1 = { x: (prev.x - corner.x) / lenPrev, y: (prev.y - corner.y) / lenPrev }
  const dir2 = { x: (next.x - corner.x) / lenNext, y: (next.y - corner.y) / lenNext }
  const cosine = Math.max(-1, Math.min(1, dir1.x * dir2.x + dir1.y * dir2.y))
  const angle = Math.acos(cosine)
  if (angle < 1e-4 || Math.abs(Math.PI - angle) < 1e-4) return { error: 'parallel' }

  const tangentDistance = radius / Math.tan(angle / 2)
  const usable = Math.min(lenPrev, lenNext) * 0.98
  if (tangentDistance > usable) return { error: 'too_large' }

  const tangent1 = { x: corner.x + dir1.x * tangentDistance, y: corner.y + dir1.y * tangentDistance }
  const tangent2 = { x: corner.x + dir2.x * tangentDistance, y: corner.y + dir2.y * tangentDistance }
  const bisector = { x: dir1.x + dir2.x, y: dir1.y + dir2.y }
  const bisectorLength = Math.hypot(bisector.x, bisector.y)
  if (bisectorLength < 1e-6) return { error: 'parallel' }
  const centerDistance = radius / Math.sin(angle / 2)
  const direction = side === 'inner' ? -1 : 1
  const center = {
    x: corner.x + (bisector.x / bisectorLength) * centerDistance * direction,
    y: corner.y + (bisector.y / bisectorLength) * centerDistance * direction,
  }

  const angle1 = angleOf(center, tangent1)
  const angle2 = angleOf(center, tangent2)
  const arc = arcSamples(center, radius, angle1, angle2, Math.max(3, segments), side === 'outer', corner)
  const inserted = [tangent1, ...arc, tangent2]
  const rounded = [
    ...points.slice(0, cornerIndex),
    ...inserted,
    ...points.slice(cornerIndex + 1),
  ]
  return { entity: { ...entity, points: rounded } }
}

/**
 * Round or chamfer one or more corners of a polyline at once. The caller sends
 * the corner indices (one for a clicked corner, all for "all corners"), so a
 * rectangle can be filleted or chamfered in a single click.
 */
export function treatPolylineCorners(
  entity: SketchEntity,
  radius: number,
  kind: 'fillet' | 'chamfer',
  indices: number[],
  side: 'outer' | 'inner' = 'outer',
  segments = 8,
): CornerFilletResult {
  if (entity.kind !== 'polyline') return { error: 'not_polyline' }
  const points = entity.points
  if (points.length < 3 || radius <= 0.01) return { error: 'too_large' }
  const last = points.length - 1
  const wanted = new Set(indices)
  const output: Pt[] = []
  let treated = 0

  for (let index = 0; index <= last; index += 1) {
    const corner = points[index]
    const isClosed = entity.closed
    const skip = !wanted.has(index) || (!isClosed && (index === 0 || index === last))
    if (skip) { output.push({ ...corner }); continue }

    const prev = points[index === 0 ? last : index - 1]
    const next = points[index === last ? 0 : index + 1]
    const lenPrev = dist(corner, prev)
    const lenNext = dist(corner, next)
    if (lenPrev < 1e-6 || lenNext < 1e-6) { output.push({ ...corner }); continue }

    const dir1 = { x: (prev.x - corner.x) / lenPrev, y: (prev.y - corner.y) / lenPrev }
    const dir2 = { x: (next.x - corner.x) / lenNext, y: (next.y - corner.y) / lenNext }
    const cosine = Math.max(-1, Math.min(1, dir1.x * dir2.x + dir1.y * dir2.y))
    const angle = Math.acos(cosine)
    if (angle < 1e-4 || Math.abs(Math.PI - angle) < 1e-4) { output.push({ ...corner }); continue }

    // A fillet is tangent to both edges; a chamfer simply cuts the corner at a
    // fixed distance along each edge.
    const tangentDistance = kind === 'fillet'
      ? radius / Math.tan(angle / 2)
      : Math.min(radius, Math.min(lenPrev, lenNext) * 0.98)
    const usable = Math.min(lenPrev, lenNext) * 0.98
    if (tangentDistance > usable) { output.push({ ...corner }); continue }

    const tangent1 = { x: corner.x + dir1.x * tangentDistance, y: corner.y + dir1.y * tangentDistance }
    const tangent2 = { x: corner.x + dir2.x * tangentDistance, y: corner.y + dir2.y * tangentDistance }
    output.push(tangent1)
    if (kind === 'fillet') {
      const bisector = { x: dir1.x + dir2.x, y: dir1.y + dir2.y }
      const bisectorLength = Math.hypot(bisector.x, bisector.y)
      if (bisectorLength > 1e-6) {
        const centerDistance = radius / Math.sin(angle / 2)
        const direction = side === 'inner' ? -1 : 1
        const center = {
          x: corner.x + (bisector.x / bisectorLength) * centerDistance * direction,
          y: corner.y + (bisector.y / bisectorLength) * centerDistance * direction,
        }
        const angle1 = angleOf(center, tangent1)
        const angle2 = angleOf(center, tangent2)
        output.push(...arcSamples(center, radius, angle1, angle2, Math.max(3, segments), side === 'outer', corner))
      }
    }
    output.push(tangent2)
    treated += 1
  }

  if (!treated) return { error: 'too_large' }
  return { entity: { ...entity, points: output } }
}

/** Index of the polyline corner nearest to a click. */
export function nearestPolylineCorner(entity: SketchEntity, point: Pt): number {
  if (entity.kind !== 'polyline') return -1
  let best = -1
  let distance = Infinity
  entity.points.forEach((vertex, index) => {
    const current = dist(vertex, point)
    if (current < distance) { distance = current; best = index }
  })
  return best
}

/* -------------------------------------------------------------------------- */
/* Projection of 3D geometry onto the sketch plane                            */
/* -------------------------------------------------------------------------- */

function convexHull(points: Pt[]): Pt[] {
  if (points.length < 3) return points
  const sorted = [...points].sort((left, right) => (left.x === right.x ? left.y - right.y : left.x - right.x))
  const cross = (origin: Pt, a: Pt, b: Pt) => (a.x - origin.x) * (b.y - origin.y) - (a.y - origin.y) * (b.x - origin.x)
  const lower: Pt[] = []
  for (const point of sorted) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], point) <= 0) lower.pop()
    lower.push(point)
  }
  const upper: Pt[] = []
  for (const point of [...sorted].reverse()) {
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], point) <= 0) upper.pop()
    upper.push(point)
  }
  return [...lower.slice(0, -1), ...upper.slice(0, -1)]
}

/** Silhouette of projected 3D triangles, as a construction outline. */
export function projectedOutline(vertices: Pt[]): Pt[] | null {
  const hull = convexHull(vertices)
  if (hull.length < 3) return null
  const center = hull.reduce((accumulator, point) => ({ x: accumulator.x + point.x / hull.length, y: accumulator.y + point.y / hull.length }), { x: 0, y: 0 })
  if (!pointInPolygon(center, hull)) return null
  return hull
}

export function angleBetween(first: Pt, vertex: Pt, third: Pt): number {
  const a = { x: first.x - vertex.x, y: first.y - vertex.y }
  const b = { x: third.x - vertex.x, y: third.y - vertex.y }
  const lengths = Math.hypot(a.x, a.y) * Math.hypot(b.x, b.y)
  if (lengths < 1e-9) return 0
  const cosine = Math.max(-1, Math.min(1, (a.x * b.x + a.y * b.y) / lengths))
  return (Math.acos(cosine) * 180) / Math.PI
}

/** Points on a circle from an entity, used by radius dimensions. */
export function circleOf(entity: SketchEntity): { center: Pt; radius: number } | null {
  if (entity.kind === 'circle' || entity.kind === 'arc') return { center: entity.center, radius: entity.radius }
  if (entity.kind === 'ellipse') return { center: entity.center, radius: (entity.rx + entity.ry) / 2 }
  return null
}
