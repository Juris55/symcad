/**
 * Numeric editing of sketch entities ("dimension driving").
 *
 * The sketch is not a constraint solver, so a value is applied geometrically:
 * a line keeps its start point and direction, a circle keeps its centre, and a
 * rectangle or polygon is scaled about its centre. Every helper returns a new
 * entity, which the store records as one undo step.
 */

import type { DimensionRef, Pt, SketchDimension, SketchEntity } from './types'
import { angleOf, arcSweep, dist, mid, pointAtAngle, toRadians, translateEntity } from './geometry'
import { entityLength, scaleEntityLength } from './videoTools'

/** Fields the selection inspector can edit, per entity kind. */
export type EntityField = 'length' | 'angle' | 'diameter' | 'width' | 'height' | 'x' | 'y'

const centreOf = (entity: SketchEntity): Pt => {
  switch (entity.kind) {
    case 'line': return mid(entity.a, entity.b)
    case 'circle':
    case 'arc':
    case 'ellipse': return entity.center
    case 'point': return entity.at
    case 'text': return entity.at
    default:
      return entity.points.reduce((accumulator, point) => ({
        x: accumulator.x + point.x / entity.points.length,
        y: accumulator.y + point.y / entity.points.length,
      }), { x: 0, y: 0 })
  }
}

const scalePoints = (points: Pt[], factorX: number, factorY: number): Pt[] => {
  const centre = points.reduce((accumulator, point) => ({
    x: accumulator.x + point.x / points.length,
    y: accumulator.y + point.y / points.length,
  }), { x: 0, y: 0 })
  return points.map((point) => ({
    x: centre.x + (point.x - centre.x) * factorX,
    y: centre.y + (point.y - centre.y) * factorY,
  }))
}

/** Which numeric fields make sense for the entity. */
export function entityFields(entity: SketchEntity): EntityField[] {
  switch (entity.kind) {
    case 'line': return ['length', 'angle', 'x', 'y']
    case 'circle': return ['diameter', 'x', 'y']
    case 'arc': return ['diameter', 'angle', 'x', 'y']
    case 'ellipse': return ['width', 'height', 'x', 'y']
    case 'point': return ['x', 'y']
    case 'text': return ['height', 'x', 'y']
    default: return ['width', 'height', 'x', 'y']
  }
}

/** Current values, in millimetres (angles in degrees). */
export function entityFieldValue(entity: SketchEntity, field: EntityField): number {
  const centre = centreOf(entity)
  switch (field) {
    case 'x': return centre.x
    case 'y': return centre.y
    case 'length': return entity.kind === 'line' ? dist(entity.a, entity.b) : 0
    // An arc's "angle" is its sweep: the field used to report the start angle,
    // so typing a new sweep appeared to be ignored.
    case 'angle': return entity.kind === 'line' ? angleOf(entity.a, entity.b) : entity.kind === 'arc' ? arcSweep(entity.startAngle, entity.endAngle) : 0
    case 'diameter': return entity.kind === 'circle' || entity.kind === 'arc' ? entity.radius * 2 : 0
    case 'width':
      if (entity.kind === 'ellipse') return entity.rx * 2
      if (entity.kind === 'text') return entity.height
      return bridgeWidth(entity)
    case 'height':
      if (entity.kind === 'ellipse') return entity.ry * 2
      if (entity.kind === 'text') return entity.height
      return bridgeHeight(entity)
    default: return 0
  }
}

const boundsOf = (entity: SketchEntity) => {
  const points = entity.kind === 'polyline' || entity.kind === 'spline'
    ? entity.points
    : entity.kind === 'line' ? [entity.a, entity.b] : []
  if (!points.length) return { width: 0, height: 0 }
  const xs = points.map((point) => point.x)
  const ys = points.map((point) => point.y)
  return { width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys) }
}

const bridgeWidth = (entity: SketchEntity): number => boundsOf(entity).width
const bridgeHeight = (entity: SketchEntity): number => boundsOf(entity).height

/** Apply one numeric field, returning the updated entity (or null if unsupported). */
export function setEntityField(entity: SketchEntity, field: EntityField, value: number): SketchEntity | null {
  if (!Number.isFinite(value)) return null
  const safe = Math.abs(value)
  const centre = centreOf(entity)

  if (field === 'x' || field === 'y') {
    const delta: Pt = field === 'x' ? { x: value - centre.x, y: 0 } : { x: 0, y: value - centre.y }
    switch (entity.kind) {
      case 'line': return { ...entity, a: { x: entity.a.x + delta.x, y: entity.a.y + delta.y }, b: { x: entity.b.x + delta.x, y: entity.b.y + delta.y } }
      case 'polyline':
      case 'spline': return { ...entity, points: entity.points.map((point) => ({ x: point.x + delta.x, y: point.y + delta.y })) }
      case 'circle':
      case 'arc':
      case 'ellipse': return { ...entity, center: { x: entity.center.x + delta.x, y: entity.center.y + delta.y } }
      case 'point': return { ...entity, at: { x: entity.at.x + delta.x, y: entity.at.y + delta.y } }
      case 'text': return { ...entity, at: { x: entity.at.x + delta.x, y: entity.at.y + delta.y } }
    }
  }

  switch (entity.kind) {
    case 'line': {
      if (field === 'length') {
        if (safe < 0.01) return null
        const angle = toRadians(angleOf(entity.a, entity.b))
        return { ...entity, b: { x: entity.a.x + Math.cos(angle) * safe, y: entity.a.y + Math.sin(angle) * safe } }
      }
      if (field === 'angle') {
        const length = dist(entity.a, entity.b)
        const angle = toRadians(value)
        return { ...entity, b: { x: entity.a.x + Math.cos(angle) * length, y: entity.a.y + Math.sin(angle) * length } }
      }
      return null
    }
    case 'circle':
      if (field === 'diameter') return safe < 0.02 ? null : { ...entity, radius: safe / 2 }
      return null
    case 'arc':
      if (field === 'diameter') return safe < 0.02 ? null : { ...entity, radius: safe / 2 }
      if (field === 'angle') {
        // Arcs are always counter-clockwise from start to end, so a new sweep
        // simply moves the end angle forward from the start.
        return { ...entity, endAngle: entity.startAngle + safe }
      }
      return null
    case 'ellipse':
      if (field === 'width') return safe < 0.02 ? null : { ...entity, rx: safe / 2 }
      if (field === 'height') return safe < 0.02 ? null : { ...entity, ry: safe / 2 }
      return null
    case 'text':
      if (field === 'height') return safe < 0.5 ? null : { ...entity, height: safe }
      return null
    case 'polyline':
    case 'spline': {
      const bounds = boundsOf(entity)
      const factor = field === 'width'
        ? (bounds.width > 0.01 ? safe / bounds.width : 1)
        : (bounds.height > 0.01 ? safe / bounds.height : 1)
      if (field !== 'width' && field !== 'height') return null
      return { ...entity, points: scalePoints(entity.points, field === 'width' ? factor : 1, field === 'height' ? factor : 1) }
    }
    default:
      return null
  }
}

/* -------------------------------------------------------------------------- */
/* Dimensions                                                                 */
/* -------------------------------------------------------------------------- */

const near = (first: Pt, second: Pt, tolerance = 0.05): boolean => dist(first, second) <= tolerance

/** Point between two endpoints, `t` = 0 at `a`, 1 at `b`. */
const pointOnSegment = (a: Pt, b: Pt, t: number): Pt => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })

/** Closest point on a segment and the parameter where it sits. */
function closestOnSegment(a: Pt, b: Pt, point: Pt): { at: Pt; t: number; distance: number } {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const lengthSquared = dx * dx + dy * dy
  const t = lengthSquared < 1e-9 ? 0 : Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / lengthSquared))
  const at = pointOnSegment(a, b, t)
  return { at, t, distance: dist(point, at) }
}

/** The point a dimension reference addresses, or null if the entity is gone. */
export function refPoint(entities: SketchEntity[], ref: DimensionRef): Pt | null {
  const entity = entities.find((entry) => entry.id === ref.entity)
  if (!entity) return null
  if (typeof ref.anchor === 'number') {
    return entity.kind === 'polyline' || entity.kind === 'spline' ? entity.points[ref.anchor] ?? null : null
  }
  switch (ref.anchor) {
    case 'a': return entity.kind === 'line' ? entity.a : null
    case 'b': return entity.kind === 'line' ? entity.b : null
    case 'center':
      return entity.kind === 'circle' || entity.kind === 'arc' || entity.kind === 'ellipse' ? entity.center : null
    case 'at':
      return entity.kind === 'point' || entity.kind === 'text' ? entity.at : null
    case 'edge': {
      const t = Math.max(0, Math.min(1, ref.t ?? 0.5))
      if (entity.kind === 'line') return pointOnSegment(entity.a, entity.b, t)
      if (entity.kind === 'polyline' || entity.kind === 'spline') {
        const last = entity.points.length - 1
        const segment = ref.segment ?? 0
        // The closing segment of a closed profile runs from the last point back.
        if (entity.closed && segment >= last) {
          const a = entity.points[last]
          const b = entity.points[0]
          return a && b ? pointOnSegment(a, b, t) : null
        }
        const index = Math.max(0, Math.min(last - 1, segment))
        const a = entity.points[index]
        const b = entity.points[index + 1]
        return a && b ? pointOnSegment(a, b, t) : null
      }
      return null
    }
    default: return null
  }
}

/** Nearest entity point or edge to a click, so a dimension binds to real geometry. */
export function pickReference(entities: SketchEntity[], point: Pt, tolerance: number): DimensionRef | null {
  let vertexRef: DimensionRef | null = null
  let vertexDistance = Infinity
  let edgeRef: DimensionRef | null = null
  let edgeDistance = Infinity
  const considerVertex = (ref: DimensionRef, at: Pt) => {
    const distance = dist(point, at)
    if (distance <= tolerance && distance < vertexDistance) { vertexRef = ref; vertexDistance = distance }
  }
  const considerEdge = (ref: DimensionRef, at: Pt) => {
    const distance = dist(point, at)
    if (distance <= tolerance && distance < edgeDistance) { edgeRef = ref; edgeDistance = distance }
  }
  for (const entity of entities) {
    if (entity.kind === 'line') {
      considerVertex({ entity: entity.id, anchor: 'a' }, entity.a)
      considerVertex({ entity: entity.id, anchor: 'b' }, entity.b)
    } else if (entity.kind === 'polyline' || entity.kind === 'spline') {
      entity.points.forEach((vertex, index) => considerVertex({ entity: entity.id, anchor: index }, vertex))
    } else if (entity.kind === 'circle' || entity.kind === 'arc' || entity.kind === 'ellipse') {
      // Clicking the rim of a circle binds its centre, so a dimension placed on
      // the visible circle never falls through to a nearby rectangle edge.
      const radius = entity.kind === 'ellipse' ? (entity.rx + entity.ry) / 2 : entity.radius
      const rimDistance = Math.abs(dist(point, entity.center) - radius)
      if (rimDistance <= tolerance && rimDistance < vertexDistance) {
        vertexRef = { entity: entity.id, anchor: 'center' }
        vertexDistance = rimDistance
      } else {
        considerVertex({ entity: entity.id, anchor: 'center' }, entity.center)
      }
    } else if (entity.kind === 'point' || entity.kind === 'text') {
      considerVertex({ entity: entity.id, anchor: 'at' }, entity.at)
    }
    // Edges: clicking a line or segment binds to that edge, so a dimension
    // between two edges drives the profile like in SolidWorks.
    if (entity.kind === 'line') {
      const hit = closestOnSegment(entity.a, entity.b, point)
      considerEdge({ entity: entity.id, anchor: 'edge', segment: 0, t: hit.t }, hit.at)
    } else if (entity.kind === 'polyline' || entity.kind === 'spline') {
      entity.points.forEach((vertex, index) => {
        const next = entity.points[index + 1]
        if (!next) return
        const hit = closestOnSegment(vertex, next, point)
        considerEdge({ entity: entity.id, anchor: 'edge', segment: index, t: hit.t }, hit.at)
      })
      // Closed profiles also have a segment from the last point back to the first.
      if (entity.closed && entity.points.length > 1) {
        const last = entity.points[entity.points.length - 1]
        const hit = closestOnSegment(last, entity.points[0], point)
        considerEdge({ entity: entity.id, anchor: 'edge', segment: entity.points.length - 1, t: hit.t }, hit.at)
      }
    }
  }
  // Corners win over the edge next to them, so vertex dimensions stay stable.
  return vertexRef ?? edgeRef
}

/** Move the referenced point; null when the reference cannot be followed. */
export function moveReference(entities: SketchEntity[], ref: DimensionRef, target: Pt): SketchEntity[] | null {
  let moved = false
  const next = entities.map((entity) => {
    if (entity.id !== ref.entity) return entity
    if (typeof ref.anchor === 'number') {
      if (entity.kind !== 'polyline' && entity.kind !== 'spline') return entity
      if (!entity.points[ref.anchor]) return entity
      moved = true
      return { ...entity, points: entity.points.map((vertex, index) => (index === ref.anchor ? { ...target } : vertex)) }
    }
    if (ref.anchor === 'a' && entity.kind === 'line') { moved = true; return { ...entity, a: { ...target } } }
    if (ref.anchor === 'b' && entity.kind === 'line') { moved = true; return { ...entity, b: { ...target } } }
    if (ref.anchor === 'center' && (entity.kind === 'circle' || entity.kind === 'arc' || entity.kind === 'ellipse')) {
      moved = true
      return { ...entity, center: { ...target } }
    }
    if (ref.anchor === 'at' && (entity.kind === 'point' || entity.kind === 'text')) {
      moved = true
      return { ...entity, at: { ...target } }
    }
    return entity
  })
  return moved ? next : null
}

/**
 * Apply a typed dimension value.
 *
 * Radius and diameter dimensions own the circle whose centre they point at;
 * a linear dimension between two points moves the line that connects them.
 * Dimensions that do not resolve to geometry are simply relabelled.
 */
export function applyDimension(
  entities: SketchEntity[],
  dimension: SketchDimension,
  value: number,
): { entities: SketchEntity[]; dimension: SketchDimension } {
  const updated: SketchDimension = { ...dimension, value }

  // Path length: scale the whole entity so its length matches the typed value.
  if (dimension.kind === 'path') {
    const ref = dimension.refs?.[0]
    if (!ref) return { entities, dimension: updated }
    const entity = entities.find((entry) => entry.id === ref.entity)
    if (!entity) return { entities, dimension: updated }
    const scaled = scaleEntityLength(entity, value)
    if (!scaled) return { entities, dimension: updated }
    return { entities: entities.map((entry) => (entry.id === entity.id ? scaled : entry)), dimension: updated }
  }

  if (dimension.kind === 'radius' || dimension.kind === 'diameter') {
    const target = dimension.points[0]
    if (!target) return { entities, dimension: updated }
    const radius = dimension.kind === 'radius' ? value : value / 2
    if (!(radius > 0.01)) return { entities, dimension: updated }
    // A bound dimension owns its circle even after the centre moved.
    const boundId = dimension.refs?.[0]?.entity
    const bound = boundId ? entities.find((entity) => entity.id === boundId) : undefined
    if (bound && (bound.kind === 'circle' || bound.kind === 'arc')) {
      const center = bound.center
      return {
        entities: entities.map((entity) => (entity.id === bound.id ? { ...entity, radius } : entity)),
        dimension: { ...updated, points: [{ ...center }, { x: center.x + radius, y: center.y }] },
      }
    }
    return {
      entities: entities.map((entity) =>
        (entity.kind === 'circle' || entity.kind === 'arc') && near(entity.center, target, 0.2)
          ? { ...entity, radius }
          : entity),
      dimension: { ...updated, points: [{ ...target }, { x: target.x + radius, y: target.y }] },
    }
  }

  if (dimension.kind === 'linear') {
    // Bound linear dimensions move the referenced point, not just the label.
    const refs = dimension.refs
    if (refs?.length === 2) {
      const boundStart = refPoint(entities, refs[0])
      const boundEnd = refPoint(entities, refs[1])
      const rawDx = boundStart && boundEnd ? boundEnd.x - boundStart.x : 0
      const rawDy = boundStart && boundEnd ? boundEnd.y - boundStart.y : 0
      const lock = dimension.orientLock
      let current = boundStart && boundEnd ? dist(boundStart, boundEnd) : 0
      let dirX = current > 0.0001 ? rawDx / current : 0
      let dirY = current > 0.0001 ? rawDy / current : 0
      let target = boundStart && boundEnd && current > 0.0001
        ? { x: boundStart.x + rawDx * (value / current), y: boundStart.y + rawDy * (value / current) }
        : { x: 0, y: 0 }
      if (boundStart && boundEnd && lock) {
        if (lock === 'horizontal') {
          current = Math.abs(rawDx)
          dirX = rawDx >= 0 ? 1 : -1
          dirY = 0
          target = { x: boundStart.x + dirX * value, y: boundEnd.y }
        } else {
          current = Math.abs(rawDy)
          dirX = 0
          dirY = rawDy >= 0 ? 1 : -1
          target = { x: boundEnd.x, y: boundStart.y + dirY * value }
        }
      }
      if (boundStart && boundEnd && current > 0.01 && value > 0.001) {
        const factor = value / current
        // Both ends on the same polyline/rectangle: stretch the whole profile
        // along the measured direction instead of skewing a single corner.
        if (refs[0].entity === refs[1].entity) {
          const shared = entities.find((entity) => entity.id === refs[0].entity)
          if (shared && (shared.kind === 'polyline' || shared.kind === 'spline')) {
            const ux = dirX
            const uy = dirY
            // A rectangle created from its centre grows/shrinks around that
            // centre, so typing a size never moves it off the origin.
            const polylinePoints = shared.kind === 'polyline' ? shared.points : []
            const centred = shared.kind === 'polyline' && shared.centered
            const pivot = centred && polylinePoints.length
              ? {
                x: polylinePoints.reduce((sum, point) => sum + point.x, 0) / polylinePoints.length,
                y: polylinePoints.reduce((sum, point) => sum + point.y, 0) / polylinePoints.length,
              }
              : boundStart
            const stretched = entities.map((entity) => entity.id !== shared.id ? entity : {
              ...shared,
              points: shared.points.map((vertex) => {
                const along = (vertex.x - pivot.x) * ux + (vertex.y - pivot.y) * uy
                const shift = along * factor - along
                return { x: vertex.x + ux * shift, y: vertex.y + uy * shift }
              }),
            })
            return { entities: stretched, dimension: { ...updated, points: [boundStart, target] } }
          }
          // A line measured edge-to-edge: stretch it along the dimension axis.
          if (shared && shared.kind === 'line') {
            const ux = dirX
            const uy = dirY
            const stretch = (vertex: Pt): Pt => {
              const along = (vertex.x - boundStart.x) * ux + (vertex.y - boundStart.y) * uy
              const shift = along * factor - along
              return { x: vertex.x + ux * shift, y: vertex.y + uy * shift }
            }
            return {
              entities: entities.map((entity) => entity.id === shared.id
                ? { ...shared, a: stretch(shared.a), b: stretch(shared.b) }
                : entity),
              dimension: { ...updated, points: [boundStart, target] },
            }
          }
        }
        const moved = moveReference(entities, refs[1], target)
        if (moved) return { entities: moved, dimension: { ...updated, points: [boundStart, target] } }
        // An edge reference has no single movable point (two faces of different
        // bodies), so the whole referenced body shifts along the measured axis —
        // except round geometry: a circle keeps its size and slides along the
        // axis instead, which keeps a centred rectangle centred.
        if (refs[0].entity !== refs[1].entity) {
          const circular = dimensionCircularEntity(entities, refs as [DimensionRef, DimensionRef])
          if (circular) {
            const fixed = circular.index === 0 ? boundEnd : boundStart
            const moving = circular.index === 0 ? boundStart : boundEnd
            // Slide along the dominant axis, so a size typed from a rectangle
            // edge lands exactly on that axis and never drags the circle away
            // diagonally (which also keeps the rectangle centred).
            const dx = moving.x - fixed.x
            const dy = moving.y - fixed.y
            const useHorizontal = lock ? lock === 'horizontal' : Math.abs(dx) >= Math.abs(dy)
            const targetPoint = useHorizontal
              ? { x: fixed.x + Math.sign(dx || 1) * value, y: fixed.y }
              : { x: fixed.x, y: fixed.y + Math.sign(dy || 1) * value }
            const adjusted = moveReference(entities, refs[circular.index], targetPoint)
            if (adjusted) {
              return {
                entities: adjusted,
                dimension: {
                  ...updated,
                  points: circular.index === 0 ? [targetPoint, boundEnd] : [boundStart, targetPoint],
                },
              }
            }
          }
          const ux = dirX
          const uy = dirY
          const shift = value - current
          const shifted = entities.map((entity) => entity.id === refs[1].entity
            ? translateEntity(entity, { x: ux * shift, y: uy * shift })
            : entity)
          return {
            entities: shifted,
            dimension: { ...updated, points: [boundStart, { x: boundEnd.x + ux * shift, y: boundEnd.y + uy * shift }] },
          }
        }
      }
    }
    const [start, end] = dimension.points
    if (!start || !end) return { entities, dimension: updated }
    const lock = dimension.orientLock
    const current = lock === 'horizontal' ? Math.abs(end.x - start.x)
      : lock === 'vertical' ? Math.abs(end.y - start.y) : dist(start, end)
    if (!(current > 0.01) || !(value > 0.001)) return { entities, dimension: updated }
    const factor = value / current
    const scaled: Pt = lock === 'horizontal'
      ? { x: start.x + Math.sign(end.x - start.x || 1) * value, y: start.y }
      : lock === 'vertical'
        ? { x: start.x, y: start.y + Math.sign(end.y - start.y || 1) * value }
        : { x: start.x + (end.x - start.x) * factor, y: start.y + (end.y - start.y) * factor }
    const line = entities.find((entity): entity is Extract<SketchEntity, { kind: 'line' }> =>
      entity.kind === 'line' && (near(entity.a, start) && near(entity.b, end) || near(entity.a, end) && near(entity.b, start)))
    if (line) {
      const flip = near(line.a, end)
      const updatedLine = flip ? { ...line, a: { ...scaled } } : { ...line, b: { ...scaled } }
      return {
        entities: entities.map((entity) => (entity.id === line.id ? updatedLine : entity)),
        dimension: { ...updated, points: [start, scaled] },
      }
    }
    return { entities, dimension: { ...updated, points: [start, scaled] } }
  }

  // Angle: rotate the third point around the vertex to the requested opening.
  // refs = [vertex, third] when the dimension was bound to geometry.
  const angleRefs = dimension.refs
  // Angle to the horizontal axis: refs = [line]. The line turns about the
  // vertex so its angle from +X matches the typed value (half angle when doubled).
  if (dimension.kind === 'angle' && angleRefs?.length === 1) {
    const entity = entities.find((entry) => entry.id === angleRefs[0].entity)
    if (entity?.kind === 'line') {
      const vertex = dimension.points[1] ?? entity.a
      const other = near(vertex, entity.a) ? entity.b : entity.a
      const length = dist(vertex, other)
      if (length > 0.01) {
        const target = toRadians(Math.abs(value))
        const moved = { x: vertex.x + Math.cos(target) * length, y: vertex.y + Math.sin(target) * length }
        const updatedLine = near(entity.a, vertex) ? { ...entity, b: moved } : { ...entity, a: moved }
        const axis = { x: vertex.x + length, y: vertex.y }
        return {
          entities: entities.map((entry) => (entry.id === entity.id ? updatedLine : entry)),
          dimension: { ...updated, points: [axis, vertex, moved] },
        }
      }
    }
  }
  if (angleRefs?.length === 2) {
    const boundVertex = refPoint(entities, angleRefs[0])
    const boundThird = refPoint(entities, angleRefs[1])
    const first = dimension.points[0]
    if (boundVertex && boundThird && first) {
      const length = dist(boundVertex, boundThird)
      const base = angleOf(boundVertex, first)
      const direction = Math.sign(angleOf(boundVertex, boundThird) - base) || 1
      const targetAngle = toRadians(base + direction * Math.abs(value))
      const target = { x: boundVertex.x + Math.cos(targetAngle) * length, y: boundVertex.y + Math.sin(targetAngle) * length }
      const moved = moveReference(entities, angleRefs[1], target)
      if (moved) return { entities: moved, dimension: { ...updated, points: [first, boundVertex, target] } }
    }
  }
  const [first, vertex, third] = dimension.points
  if (!first || !vertex || !third) return { entities, dimension: updated }
  const length = dist(vertex, third)
  if (!(length > 0.01)) return { entities, dimension: updated }
  const base = angleOf(vertex, first)
  const direction = Math.sign(angleOf(vertex, third) - base) || 1
  const targetAngle = toRadians(base + direction * Math.abs(value))
  const moved = { x: vertex.x + Math.cos(targetAngle) * length, y: vertex.y + Math.sin(targetAngle) * length }
  const line = entities.find((entity): entity is Extract<SketchEntity, { kind: 'line' }> =>
    entity.kind === 'line' && (near(entity.b, vertex) || near(entity.a, vertex)))
  if (line) {
    const updatedLine = near(line.b, vertex) ? { ...line, a: { ...moved } } : { ...line, b: { ...moved } }
    return {
      entities: entities.map((entity) => (entity.id === line.id ? updatedLine : entity)),
      dimension: { ...updated, points: [first, vertex, moved] },
    }
  }
  return { entities, dimension: { ...updated, points: [first, vertex, moved] } }
}

/** True when the reference addresses the centre of a circle or arc. */
export function isRoundCentreRef(entities: SketchEntity[], ref: DimensionRef): boolean {
  const entity = entities.find((entry) => entry.id === ref.entity)
  if (!entity) return false
  return ref.anchor === 'center' && (entity.kind === 'circle' || entity.kind === 'arc')
}

/**
 * Re-bind an edge reference to the perpendicular foot of `toward`, so a
 * dimension from a rectangle side to a circle centre measures the true
 * (orthogonal) distance no matter where on the side it was clicked.
 */
export function alignEdgeReference(
  entities: SketchEntity[],
  ref: DimensionRef,
  toward: Pt,
): DimensionRef {
  if (ref.anchor !== 'edge') return ref
  const entity = entities.find((entry) => entry.id === ref.entity)
  if (!entity) return ref
  if (entity.kind === 'line') {
    const hit = closestOnSegment(entity.a, entity.b, toward)
    return { ...ref, t: hit.t }
  }
  if (entity.kind === 'polyline' || entity.kind === 'spline') {
    // Keep the edge the user actually clicked; only slide along it to the
    // perpendicular foot. Choosing another edge would dimension a different side.
    const last = entity.points.length - 1
    const segment = Math.max(0, Math.min(last, ref.segment ?? 0))
    const a = entity.points[segment]
    const b = entity.points[segment + 1] ?? (entity.closed ? entity.points[0] : null)
    if (!a || !b) return ref
    const hit = closestOnSegment(a, b, toward)
    return { ...ref, segment, t: hit.t }
  }
  return ref
}

/**
 * Which of the two dimension references sits on round geometry (circle/arc).
 * When one end is a rectangle edge and the other a circle centre, driving the
 * distance must move the circle, not the rectangle.
 */
function dimensionCircularEntity(
  entities: SketchEntity[],
  refs: [DimensionRef, DimensionRef],
): { index: 0 | 1 } | null {
  for (const index of [0, 1] as const) {
    const entity = entities.find((entry) => entry.id === refs[index].entity)
    if (!entity) continue
    if (entity.kind === 'circle' || entity.kind === 'arc') {
      // 'edge' anchors on a line cannot follow a centre move.
      if (refs[index].anchor === 'center') return { index }
    }
  }
  return null
}

/** Endpoints used when a dimension label is placed, for hit testing on screen. */
export function dimensionAnchor(dimension: SketchDimension): Pt | null {
  if (dimension.kind === 'angle') return dimension.points[1] ?? null
  if (dimension.kind === 'path') return dimension.points[0] ?? null
  const [start, end] = dimension.points
  if (!start || !end) return null
  return { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 }
}

/** Keep a dimension's numeric value in sync after the geometry moved. */
export function measureDimension(dimension: SketchDimension, entities: SketchEntity[]): SketchDimension {
  // Bound dimensions re-measure their own geometry, so the label stays true.
  const refs = dimension.refs
  if (refs?.length) {
    if (dimension.kind === 'path') {
      const entity = entities.find((entry) => entry.id === refs[0].entity)
      if (entity) return { ...dimension, value: entityLength(entity) }
    }
    if (dimension.kind === 'angle' && refs.length === 1) {
      const entity = entities.find((entry) => entry.id === refs[0].entity)
      if (entity?.kind === 'line') {
        const vertex = dimension.points[1] ?? entity.a
        const other = near(vertex, entity.a) ? entity.b : entity.a
        const length = dist(vertex, other)
        const axis = { x: vertex.x + length, y: vertex.y }
        return { ...dimension, value: Math.abs(angleOf(vertex, other)), points: [axis, vertex, other] }
      }
    }
    if (dimension.kind === 'radius' || dimension.kind === 'diameter') {
      const entity = entities.find((entry) => entry.id === refs[0].entity)
      if (entity && (entity.kind === 'circle' || entity.kind === 'arc')) {
        return {
          ...dimension,
          value: dimension.kind === 'radius' ? entity.radius : entity.radius * 2,
          points: [{ ...entity.center }, pointAtAngle(entity.center, entity.radius, 0)],
        }
      }
    }
    if (dimension.kind === 'linear' && refs.length === 2) {
      const start = refPoint(entities, refs[0])
      const end = refPoint(entities, refs[1])
      if (start && end) {
        if (dimension.orientLock) {
          const horizontal = dimension.orientLock === 'horizontal'
          const value = Math.abs(horizontal ? end.x - start.x : end.y - start.y)
          const projected = horizontal
            ? [{ x: start.x, y: start.y }, { x: end.x, y: start.y }]
            : [{ x: start.x, y: start.y }, { x: start.x, y: end.y }]
          return { ...dimension, value, points: projected }
        }
        return { ...dimension, value: dist(start, end), points: [start, end] }
      }
    }
    if (dimension.kind === 'angle' && refs.length === 2) {
      const vertex = refPoint(entities, refs[0])
      const third = refPoint(entities, refs[1])
      const first = dimension.points[0]
      if (vertex && third && first) {
        const base = angleOf(vertex, first)
        const opening = ((angleOf(vertex, third) - base) % 360 + 360) % 360
        return { ...dimension, value: opening > 180 ? 360 - opening : opening, points: [first, vertex, third] }
      }
    }
  }
  if (dimension.kind === 'radius' || dimension.kind === 'diameter') {
    const target = dimension.points[0]
    if (!target) return dimension
    const circle = entities.find((entity) =>
      (entity.kind === 'circle' || entity.kind === 'arc') && near(entity.center, target, 0.2)) as
      | Extract<SketchEntity, { kind: 'circle' | 'arc' }> | undefined
    if (!circle) return dimension
    return {
      ...dimension,
      value: dimension.kind === 'radius' ? circle.radius : circle.radius * 2,
      points: [{ ...circle.center }, pointAtAngle(circle.center, circle.radius, 0)],
    }
  }
  const [start, end] = dimension.points
  if (!start || !end) return dimension
  if (dimension.kind === 'linear') return { ...dimension, value: dist(start, end) }
  const vertex = dimension.points[1]
  const third = dimension.points[2]
  if (!vertex || !third) return dimension
  const first = dimension.points[0]
  if (!first) return dimension
  const base = angleOf(vertex, first)
  const opening = angleOf(vertex, third) - base
  return { ...dimension, value: Math.abs(((opening + 360) % 360) > 180 ? 360 - ((opening + 360) % 360) : ((opening + 360) % 360)) }
}
