import type { Pt, SketchDimension, SketchEntity } from './types'

/* -------------------------------------------------------------------------- */
/* Basic 2D helpers                                                           */
/* -------------------------------------------------------------------------- */

export function dist(a: Pt, b: Pt): number {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

export function add(a: Pt, b: Pt): Pt {
  return { x: a.x + b.x, y: a.y + b.y }
}

export function sub(a: Pt, b: Pt): Pt {
  return { x: a.x - b.x, y: a.y - b.y }
}

export function scale(a: Pt, factor: number): Pt {
  return { x: a.x * factor, y: a.y * factor }
}

export function mid(a: Pt, b: Pt): Pt {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
}

export function normalized(a: Pt): Pt {
  const length = Math.hypot(a.x, a.y)
  return length < 1e-9 ? { x: 0, y: 0 } : { x: a.x / length, y: a.y / length }
}

export function toDegrees(radians: number): number {
  return (radians * 180) / Math.PI
}

export function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180
}

export function angleOf(center: Pt, point: Pt): number {
  return (Math.atan2(point.y - center.y, point.x - center.x) * 180) / Math.PI
}

export function normalizeAngle(angle: number): number {
  return ((angle % 360) + 360) % 360
}

/** Counter-clockwise sweep from `start` to `end`, always in [0, 360). */
export function arcSweep(start: number, end: number): number {
  return normalizeAngle(end - start)
}

export function pointAtAngle(center: Pt, radius: number, angleDegrees: number): Pt {
  const radians = toRadians(angleDegrees)
  return { x: center.x + Math.cos(radians) * radius, y: center.y + Math.sin(radians) * radius }
}

export function roundTo(value: number, step: number): number {
  if (step <= 0) return value
  return Math.round(value / step) * step
}

let sequence = 0
export function newId(prefix = 'sk'): string {
  sequence += 1
  return `${prefix}-${Date.now().toString(36)}-${sequence}`
}

/* -------------------------------------------------------------------------- */
/* Sampling                                                                   */
/* -------------------------------------------------------------------------- */

function ellipsePoints(entity: Extract<SketchEntity, { kind: 'ellipse' }>): Pt[] {
  const count = 96
  const rotation = toRadians(entity.rotation)
  const points: Pt[] = []
  for (let index = 0; index < count; index += 1) {
    const t = (index / count) * Math.PI * 2
    const x = Math.cos(t) * entity.rx
    const y = Math.sin(t) * entity.ry
    points.push({
      x: entity.center.x + x * Math.cos(rotation) - y * Math.sin(rotation),
      y: entity.center.y + x * Math.sin(rotation) + y * Math.cos(rotation),
    })
  }
  return points
}

/** Catmull-Rom sampling so splines render and extrude as smooth curves. */
function splinePoints(entity: Extract<SketchEntity, { kind: 'spline' }>): Pt[] {
  const source = entity.points
  if (source.length < 3) return [...source]
  const points = entity.closed ? [...source, source[0]] : source
  const result: Pt[] = []
  const steps = 12
  for (let index = 0; index < points.length - 1; index += 1) {
    const p0 = points[index - 1] ?? points[index]
    const p1 = points[index]
    const p2 = points[index + 1]
    const p3 = points[index + 2] ?? p2
    for (let step = 0; step < steps; step += 1) {
      const t = step / steps
      const t2 = t * t
      const t3 = t2 * t
      result.push({
        x: 0.5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
        y: 0.5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
      })
    }
  }
  const last = entity.closed ? source[0] : points[points.length - 1]
  result.push({ ...last })
  return result
}

/** Polyline approximation of an entity (used for drawing and extrusion). */
export function sampleEntity(entity: SketchEntity): Pt[] {
  switch (entity.kind) {
    case 'line':
      return [entity.a, entity.b]
    case 'polyline':
      return entity.points.map((point) => ({ ...point }))
    case 'circle': {
      const count = 72
      const points: Pt[] = []
      for (let index = 0; index < count; index += 1) {
        points.push(pointAtAngle(entity.center, entity.radius, (index / count) * 360))
      }
      return points
    }
    case 'arc': {
      const sweep = arcSweep(entity.startAngle, entity.endAngle)
      const count = Math.max(8, Math.ceil(sweep / 4))
      const points: Pt[] = []
      for (let index = 0; index <= count; index += 1) {
        points.push(pointAtAngle(entity.center, entity.radius, entity.startAngle + (sweep * index) / count))
      }
      return points
    }
    case 'ellipse':
      return ellipsePoints(entity)
    case 'spline':
      return splinePoints(entity)
    case 'point':
      return [entity.at]
    case 'text':
      return [entity.at]
    default:
      return []
  }
}

export function entitySegments(entity: SketchEntity): Array<[Pt, Pt]> {
  const points = sampleEntity(entity)
  const segments: Array<[Pt, Pt]> = []
  for (let index = 0; index < points.length - 1; index += 1) segments.push([points[index], points[index + 1]])
  if ((entity.kind === 'circle' || entity.kind === 'ellipse' || ('closed' in entity && entity.closed)) && points.length > 2) {
    segments.push([points[points.length - 1], points[0]])
  }
  return segments
}

/** Closed outlines without the duplicated closing point. */
export function closedOutline(entity: SketchEntity): Pt[] | null {
  if (entity.kind === 'circle' || entity.kind === 'ellipse') return sampleEntity(entity)
  if ((entity.kind === 'polyline' || entity.kind === 'spline') && entity.closed && entity.points.length >= 3) {
    const points = sampleEntity(entity)
    if (points.length > 1 && dist(points[0], points[points.length - 1]) < 0.01) points.pop()
    return points
  }
  return null
}

export function entityCenter(entity: SketchEntity): Pt {
  switch (entity.kind) {
    case 'line': return mid(entity.a, entity.b)
    case 'circle':
    case 'arc':
    case 'ellipse': return { ...entity.center }
    case 'point': return { ...entity.at }
    case 'text': return { ...entity.at }
    default: {
      const points = sampleEntity(entity)
      const sum = points.reduce((accumulator, point) => add(accumulator, point), { x: 0, y: 0 })
      return points.length ? scale(sum, 1 / points.length) : { x: 0, y: 0 }
    }
  }
}

/**
 * Footprint of a text note: the baseline starts at `at` and the glyphs run to
 * the right, so the box covers the whole label instead of its insertion point.
 * Selection, the fit view and dragging all use it, which is what made text
 * feel unclickable before: only the first letter's origin was pickable.
 */
export function textBounds(entity: { at: Pt; text: string; height: number }): { minX: number; minY: number; maxX: number; maxY: number } {
  const height = Math.max(0.5, entity.height)
  const width = Math.max(height * 0.6, (entity.text || ' ').length * height * 0.62)
  return {
    minX: entity.at.x,
    minY: entity.at.y - height * 0.3,
    maxX: entity.at.x + width,
    maxY: entity.at.y + height,
  }
}

export function entityBounds(entity: SketchEntity): { minX: number; minY: number; maxX: number; maxY: number } {
  if (entity.kind === 'text') return textBounds(entity)
  const points = sampleEntity(entity)
  if (!points.length) return { minX: 0, minY: 0, maxX: 0, maxY: 0 }
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const point of points) {
    minX = Math.min(minX, point.x)
    minY = Math.min(minY, point.y)
    maxX = Math.max(maxX, point.x)
    maxY = Math.max(maxY, point.y)
  }
  return { minX, minY, maxX, maxY }
}

/* -------------------------------------------------------------------------- */
/* Transforms                                                                 */
/* -------------------------------------------------------------------------- */

export function translateEntity(entity: SketchEntity, delta: Pt): SketchEntity {
  if (entity.fixed) return entity
  switch (entity.kind) {
    case 'line': return { ...entity, a: add(entity.a, delta), b: add(entity.b, delta) }
    case 'polyline':
    case 'spline': return { ...entity, points: entity.points.map((point) => add(point, delta)) }
    case 'circle':
    case 'arc':
    case 'ellipse': return { ...entity, center: add(entity.center, delta) }
    case 'point': return { ...entity, at: add(entity.at, delta) }
    case 'text': return { ...entity, at: add(entity.at, delta) }
    default: return entity
  }
}

function rotatePoint(point: Pt, center: Pt, degrees: number): Pt {
  const radians = toRadians(degrees)
  const dx = point.x - center.x
  const dy = point.y - center.y
  return {
    x: center.x + dx * Math.cos(radians) - dy * Math.sin(radians),
    y: center.y + dx * Math.sin(radians) + dy * Math.cos(radians),
  }
}

export function rotateEntity(entity: SketchEntity, center: Pt, degrees: number): SketchEntity {
  switch (entity.kind) {
    case 'line': return { ...entity, a: rotatePoint(entity.a, center, degrees), b: rotatePoint(entity.b, center, degrees) }
    case 'polyline':
    case 'spline': return { ...entity, points: entity.points.map((point) => rotatePoint(point, center, degrees)) }
    case 'circle': return { ...entity, center: rotatePoint(entity.center, center, degrees) }
    case 'arc': return { ...entity, center: rotatePoint(entity.center, center, degrees), startAngle: entity.startAngle + degrees, endAngle: entity.endAngle + degrees }
    case 'ellipse': return { ...entity, center: rotatePoint(entity.center, center, degrees), rotation: entity.rotation + degrees }
    case 'point': return { ...entity, at: rotatePoint(entity.at, center, degrees) }
    case 'text': return { ...entity, at: rotatePoint(entity.at, center, degrees) }
    default: return entity
  }
}

export function mirrorPoint(point: Pt, a: Pt, b: Pt): Pt {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const lengthSquared = dx * dx + dy * dy
  if (lengthSquared < 1e-9) return { ...point }
  const t = ((point.x - a.x) * dx + (point.y - a.y) * dy) / lengthSquared
  const projection = { x: a.x + dx * t, y: a.y + dy * t }
  return { x: 2 * projection.x - point.x, y: 2 * projection.y - point.y }
}

/** Mirrored copy; curves keep their shape, arcs and ellipses become sampled outlines. */
export function mirrorEntity(entity: SketchEntity, a: Pt, b: Pt): SketchEntity {
  switch (entity.kind) {
    case 'line': return { ...entity, id: newId(), a: mirrorPoint(entity.a, a, b), b: mirrorPoint(entity.b, a, b) }
    case 'polyline': return { ...entity, id: newId(), points: entity.points.map((point) => mirrorPoint(point, a, b)) }
    case 'spline': return { ...entity, id: newId(), points: entity.points.map((point) => mirrorPoint(point, a, b)) }
    case 'point': return { ...entity, id: newId(), at: mirrorPoint(entity.at, a, b) }
    case 'text': return { ...entity, id: newId(), at: mirrorPoint(entity.at, a, b) }
    case 'circle':
      return { ...entity, id: newId(), center: mirrorPoint(entity.center, a, b) }
    default: {
      const sampled = sampleEntity(entity).map((point) => mirrorPoint(point, a, b))
      return { id: newId(), kind: 'spline', points: sampled, closed: entity.kind === 'ellipse', construction: entity.construction }
    }
  }
}

/** Offset a line or closed outline towards (or away from) a side point. */
export function offsetEntity(entity: SketchEntity, distance: number, side: Pt): SketchEntity | null {
  const amount = Math.max(0.01, Math.abs(distance))
  if (entity.kind === 'circle') {
    const towards = dist(entity.center, side) > entity.radius
    const radius = entity.radius + (towards ? amount : -amount)
    if (radius <= 0.1) return null
    return { ...entity, id: newId(), radius }
  }
  if (entity.kind === 'arc') {
    const towards = dist(entity.center, side) > entity.radius
    const radius = entity.radius + (towards ? amount : -amount)
    if (radius <= 0.1) return null
    return { ...entity, id: newId(), radius }
  }
  if (entity.kind === 'line') {
    const direction = normalized(sub(entity.b, entity.a))
    const normal = { x: -direction.y, y: direction.x }
    const sign = Math.sign((side.x - entity.a.x) * normal.x + (side.y - entity.a.y) * normal.y) || 1
    const shift = scale(normal, amount * sign)
    return { ...entity, id: newId(), a: add(entity.a, shift), b: add(entity.b, shift) }
  }
  const outline = closedOutline(entity)
  if (!outline) return null
  const center = entityCenter(entity)
  const outward = dist(center, side) > Math.max(...outline.map((point) => dist(center, point)))
  const sign = outward ? 1 : -1
  const shifted: Pt[] = []
  for (let index = 0; index < outline.length; index += 1) {
    const previous = outline[(index - 1 + outline.length) % outline.length]
    const current = outline[index]
    const next = outline[(index + 1) % outline.length]
    const normalA = normalized({ x: -(current.y - previous.y), y: current.x - previous.x })
    const normalB = normalized({ x: -(next.y - current.y), y: next.x - current.x })
    const normal = normalized(add(normalA, normalB))
    const factor = sign * amount
    const correction = Math.max(0.4, Math.abs(normal.x * normalA.x + normal.y * normalA.y))
    shifted.push({ x: current.x + (normal.x * factor) / correction, y: current.y + (normal.y * factor) / correction })
  }
  return { id: newId(), kind: 'polyline', points: shifted, closed: true, construction: entity.construction }
}

/* -------------------------------------------------------------------------- */
/* Profiles                                                                   */
/* -------------------------------------------------------------------------- */

export function makePolygon(center: Pt, radius: number, sides: number, rotation = 0): Pt[] {
  const count = Math.max(3, Math.round(sides))
  const points: Pt[] = []
  for (let index = 0; index < count; index += 1) {
    points.push(pointAtAngle(center, radius, rotation + (index / count) * 360))
  }
  return points
}

export function makeSlot(a: Pt, b: Pt, radius: number): Pt[] {
  const direction = normalized(sub(b, a))
  const normal = { x: -direction.y, y: direction.x }
  const start = add(a, scale(normal, radius))
  const end = add(b, scale(normal, radius))
  const points: Pt[] = [start, end]
  const endAngle = angleOf(b, start)
  for (let step = 1; step < 18; step += 1) {
    points.push(pointAtAngle(b, radius, endAngle - (180 * step) / 18))
  }
  points.push(add(a, scale(normal, -radius)))
  points.push(add(b, scale(normal, -radius)))
  const startAngle = angleOf(a, add(b, scale(normal, -radius)))
  for (let step = 1; step < 18; step += 1) {
    points.push(pointAtAngle(a, radius, startAngle - (180 * step) / 18))
  }
  return points
}

export function makeGearProfile(center: Pt, pitchRadius: number, teeth: number): Pt[] {
  const count = Math.max(6, Math.round(teeth))
  const moduleSize = (pitchRadius * 2) / count
  const tipRadius = pitchRadius + moduleSize
  const rootRadius = Math.max(moduleSize * 0.5, pitchRadius - moduleSize * 1.25)
  const step = 360 / count
  const tipHalf = step * 0.18
  const points: Pt[] = []
  for (let index = 0; index < count; index += 1) {
    const base = index * step
    points.push(pointAtAngle(center, rootRadius, base))
    points.push(pointAtAngle(center, rootRadius, base + step * 0.32))
    points.push(pointAtAngle(center, tipRadius, base + step * 0.5 - tipHalf))
    points.push(pointAtAngle(center, tipRadius, base + step * 0.5 + tipHalf))
    points.push(pointAtAngle(center, rootRadius, base + step * 0.68))
  }
  return points
}

export function circleThrough(a: Pt, b: Pt, c: Pt): { center: Pt; radius: number } | null {
  const d = 2 * (a.x * (b.y - c.y) + b.x * (c.y - a.y) + c.x * (a.y - b.y))
  if (Math.abs(d) < 1e-9) return null
  const aSquared = a.x * a.x + a.y * a.y
  const bSquared = b.x * b.x + b.y * b.y
  const cSquared = c.x * c.x + c.y * c.y
  const center = {
    x: (aSquared * (b.y - c.y) + bSquared * (c.y - a.y) + cSquared * (a.y - b.y)) / d,
    y: (aSquared * (c.x - b.x) + bSquared * (a.x - c.x) + cSquared * (b.x - a.x)) / d,
  }
  return { center, radius: dist(center, a) }
}

export function polygonArea(points: Pt[]): number {
  let area = 0
  for (let index = 0; index < points.length; index += 1) {
    const current = points[index]
    const next = points[(index + 1) % points.length]
    area += current.x * next.y - next.x * current.y
  }
  return area / 2
}

export function pointInPolygon(point: Pt, polygon: Pt[]): boolean {
  let inside = false
  for (let index = 0, previous = polygon.length - 1; index < polygon.length; previous = index, index += 1) {
    const a = polygon[index]
    const b = polygon[previous]
    if ((a.y > point.y) !== (b.y > point.y)) {
      const x = ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x
      if (point.x < x) inside = !inside
    }
  }
  return inside
}

/** Project a point onto a segment; returns the parameter and the point. */
export function projectOnSegment(point: Pt, a: Pt, b: Pt): { t: number; point: Pt; distance: number } {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const lengthSquared = dx * dx + dy * dy
  const t = lengthSquared < 1e-9 ? 0 : ((point.x - a.x) * dx + (point.y - a.y) * dy) / lengthSquared
  const clamped = Math.max(0, Math.min(1, t))
  const projected = { x: a.x + dx * clamped, y: a.y + dy * clamped }
  return { t: clamped, point: projected, distance: dist(point, projected) }
}

/** Nearest entity within the tolerance (and the distance). */
export function pickEntity(point: Pt, entities: SketchEntity[], tolerance: number): { entity: SketchEntity; distance: number } | null {
  let best: { entity: SketchEntity; distance: number } | null = null
  for (const entity of entities) {
    if (entity.kind === 'point') {
      const distance = dist(point, entity.at)
      if (distance <= tolerance && (!best || distance < best.distance)) best = { entity, distance }
      continue
    }
    if (entity.kind === 'text') {
      // Hit-test the whole label box, so a click anywhere on the words picks it.
      const box = textBounds(entity)
      const outsideX = point.x < box.minX ? box.minX - point.x : point.x > box.maxX ? point.x - box.maxX : 0
      const outsideY = point.y < box.minY ? box.minY - point.y : point.y > box.maxY ? point.y - box.maxY : 0
      const distance = Math.hypot(outsideX, outsideY)
      if (distance <= tolerance && (!best || distance < best.distance)) best = { entity, distance }
      continue
    }
    for (const [a, b] of entitySegments(entity)) {
      const projected = projectOnSegment(point, a, b)
      if (projected.distance <= tolerance && (!best || projected.distance < best.distance)) {
        best = { entity, distance: projected.distance }
      }
    }
    // Clicking inside a full circle (not only on its rim) selects and drags it;
    // a nearer line or profile edge still wins over the interior.
    if (entity.kind === 'circle' || entity.kind === 'ellipse') {
      const radius = entity.kind === 'ellipse' ? Math.max(entity.rx, entity.ry) : entity.radius
      const inside = dist(point, entity.center)
      if (inside <= radius && (!best || inside < best.distance)) best = { entity, distance: inside }
    }
  }
  return best
}

/** Snap points: grid, plus vertices, midpoints and centers of existing geometry. */
export function snapCandidates(entities: SketchEntity[]): Array<{ point: Pt; kind: 'endpoint' | 'midpoint' | 'center' }> {
  const candidates: Array<{ point: Pt; kind: 'endpoint' | 'midpoint' | 'center' }> = []
  for (const entity of entities) {
    switch (entity.kind) {
      case 'line':
        candidates.push({ point: entity.a, kind: 'endpoint' }, { point: entity.b, kind: 'endpoint' }, { point: mid(entity.a, entity.b), kind: 'midpoint' })
        break
      case 'circle':
      case 'arc':
      case 'ellipse':
        candidates.push({ point: entity.center, kind: 'center' })
        if (entity.kind !== 'ellipse') {
          candidates.push(
            { point: pointAtAngle(entity.center, entity.radius, entity.kind === 'arc' ? entity.startAngle : 0), kind: 'endpoint' },
            { point: pointAtAngle(entity.center, entity.radius, entity.kind === 'arc' ? entity.endAngle : 90), kind: 'endpoint' },
          )
        }
        break
      case 'point':
        candidates.push({ point: entity.at, kind: 'endpoint' })
        break
      case 'polyline':
      case 'spline':
        for (const point of entity.points) candidates.push({ point, kind: 'endpoint' })
        break
      default:
        break
    }
  }
  return candidates
}

export function snapPoint(
  point: Pt,
  entities: SketchEntity[],
  gridStep: number,
  options: { grid: boolean; entity: boolean },
  tolerance: number,
): { point: Pt; kind: 'free' | 'grid' | 'endpoint' | 'midpoint' | 'center' } {
  if (options.entity) {
    let best: { point: Pt; kind: 'endpoint' | 'midpoint' | 'center'; distance: number } | null = null
    for (const candidate of snapCandidates(entities)) {
      const distance = dist(point, candidate.point)
      if (distance <= tolerance && (!best || distance < best.distance)) best = { ...candidate, distance }
    }
    if (best) return { point: { ...best.point }, kind: best.kind }
  }
  if (options.grid && gridStep > 0) {
    return { point: { x: roundTo(point.x, gridStep), y: roundTo(point.y, gridStep) }, kind: 'grid' }
  }
  return { point, kind: 'free' }
}

/* -------------------------------------------------------------------------- */
/* Dimensions                                                                 */
/* -------------------------------------------------------------------------- */

export function dimensionLabel(dimension: SketchDimension, decimals: number, unitLabel: string): string {
  if (dimension.kind === 'angle') {
    const text = `${dimension.value.toFixed(Math.max(0, decimals - 1))}°`
    return dimension.doubled ? `2× ${text}` : text
  }
  if (dimension.kind === 'radius') return `R ${dimension.value.toFixed(decimals)} ${unitLabel}`
  if (dimension.kind === 'diameter') return `Ø ${dimension.value.toFixed(decimals)} ${unitLabel}`
  if (dimension.kind === 'path') return `L ${dimension.value.toFixed(decimals)} ${unitLabel}`
  return `${dimension.value.toFixed(decimals)} ${unitLabel}`
}
