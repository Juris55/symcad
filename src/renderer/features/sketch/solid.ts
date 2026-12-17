import {
  BufferGeometry, CatmullRomCurve3, ExtrudeGeometry, Float32BufferAttribute, Matrix4, Path, Shape, ShapeUtils, Vector2, Vector3,
} from 'three'
import type { Pt, SketchEntity, SketchPlane, SketchSolidOperation, SketchSolidOptions } from './types'
import { closedOutline, dist, pointInPolygon, polygonArea, sampleEntity } from './geometry'

/** Scene units per millimetre, matching the rest of the viewport. */
import { BED_LEVEL } from '../mesh/ground'

const MM_TO_SCENE = 1 / 25

export interface SketchLoop {
  points: Pt[]
  entityId: string
}

export type SketchSolidError = 'no_profile' | 'construction_only' | 'sweep_path' | 'loft_loops' | 'axis_cross' | 'build_failed'

/** Closed, non-construction outlines in creation order. */
export function sketchLoops(entities: SketchEntity[]): SketchLoop[] {
  const loops: SketchLoop[] = []
  for (const entity of entities) {
    if (entity.construction) continue
    const outline = closedOutline(entity)
    if (!outline || outline.length < 3) continue
    if (Math.abs(polygonArea(outline)) < 0.01) continue
    loops.push({ points: outline, entityId: entity.id })
  }
  return loops
}

/** First open polyline or spline — the sweep path. */
export function sketchPath(entities: SketchEntity[]): Pt[] | null {
  for (const entity of entities) {
    if (entity.construction) continue
    if (entity.kind === 'polyline' && !entity.closed && entity.points.length >= 2) return sampleEntity(entity)
    if (entity.kind === 'spline' && !entity.closed && entity.points.length >= 2) return sampleEntity(entity)
    if (entity.kind === 'line') return [entity.a, entity.b]
  }
  return null
}

interface LoopGroup {
  outer: Pt[]
  holes: Pt[][]
}

/** Nest loops: even containment depth is a body, odd depth is a hole. */
function groupLoops(loops: SketchLoop[]): LoopGroup[] {
  const depth = loops.map((loop, index) => {
    const probe = loop.points[0]
    let inside = 0
    loops.forEach((other, otherIndex) => {
      if (otherIndex === index) return
      if (pointInPolygon(probe, other.points)) inside += 1
    })
    return inside
  })

  const groups: LoopGroup[] = []
  loops.forEach((loop, index) => {
    if (depth[index] % 2 !== 0) return
    const holes: Pt[][] = []
    loops.forEach((other, otherIndex) => {
      if (otherIndex === index || depth[otherIndex] !== depth[index] + 1) return
      const probe = other.points[0]
      if (!pointInPolygon(probe, loop.points)) return
      // Skip holes that belong to a smaller outer body inside this one.
      const nested = loops.some((third, thirdIndex) =>
        thirdIndex !== index && thirdIndex !== otherIndex
        && depth[thirdIndex] % 2 === 0
        && Math.abs(polygonArea(third.points)) < Math.abs(polygonArea(loop.points))
        && pointInPolygon(third.points[0], loop.points)
        && pointInPolygon(probe, third.points))
      if (!nested) holes.push(other.points)
    })
    groups.push({ outer: loop.points, holes })
  })
  return groups
}

function toVectors(points: Pt[]): Vector2[] {
  return points.map((point) => new Vector2(point.x, point.y))
}

function shapeOf(group: LoopGroup): Shape {
  const shape = new Shape(toVectors(group.outer))
  for (const hole of group.holes) shape.holes.push(new Path(toVectors(hole)))
  return shape
}

/* -------------------------------------------------------------------------- */
/* Mesh assembly                                                              */
/* -------------------------------------------------------------------------- */

function mergeGeometries(geometries: BufferGeometry[]): BufferGeometry {
  const positions: number[] = []
  for (const geometry of geometries) {
    const source = geometry.index ? geometry.toNonIndexed() : geometry
    const position = source.getAttribute('position')
    if (!position) continue
    for (let index = 0; index < position.count; index += 1) {
      positions.push(position.getX(index), position.getY(index), position.getZ(index))
    }
    if (source !== geometry) source.dispose()
    geometry.dispose()
  }
  const merged = new BufferGeometry()
  merged.setAttribute('position', new Float32BufferAttribute(positions, 3))
  merged.computeVertexNormals()
  merged.computeBoundingBox()
  merged.computeBoundingSphere()
  return merged
}

function planeBasis(plane: SketchPlane): { u: Vector3; v: Vector3; n: Vector3 } {
  if (plane === 'xy') return { u: new Vector3(1, 0, 0), v: new Vector3(0, 1, 0), n: new Vector3(0, 0, 1) }
  if (plane === 'yz') return { u: new Vector3(0, 1, 0), v: new Vector3(0, 0, 1), n: new Vector3(1, 0, 0) }
  return { u: new Vector3(1, 0, 0), v: new Vector3(0, 0, -1), n: new Vector3(0, 1, 0) }
}

export function applyPlane(geometry: BufferGeometry, plane: SketchPlane, offset: number): BufferGeometry {
  const basis = planeBasis(plane)
  geometry.applyMatrix4(new Matrix4().makeBasis(basis.u, basis.v, basis.n))
  geometry.scale(MM_TO_SCENE, MM_TO_SCENE, MM_TO_SCENE)
  // Offset 0 on the horizontal plane is the printer bed, where parts rest.
  const bed = plane === 'xz' ? BED_LEVEL : 0
  geometry.translate(
    basis.n.x * offset * MM_TO_SCENE,
    basis.n.y * offset * MM_TO_SCENE + bed,
    basis.n.z * offset * MM_TO_SCENE,
  )
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()
  return geometry
}

/* -------------------------------------------------------------------------- */
/* Extrude                                                                    */
/* -------------------------------------------------------------------------- */

function extrude(loops: SketchLoop[], options: SketchSolidOptions): BufferGeometry {
  const depth = Math.max(0.2, options.depth)
  // A body can start above the sketch plane instead of on it, so a second
  // extrusion sits on top of the first one (a 10 mm base gives a 30 mm part).
  const from = (options.start ?? 0) + (options.symmetric ? -depth / 2 : 0)
  const parts = groupLoops(loops).map((group) => {
    const geometry = new ExtrudeGeometry(shapeOf(group), { depth, bevelEnabled: false, curveSegments: 1 })
    return from ? geometry.translate(0, 0, from) : geometry
  })
  return mergeGeometries(parts)
}

/* -------------------------------------------------------------------------- */
/* Revolve                                                                    */
/* -------------------------------------------------------------------------- */

function revolve(loops: SketchLoop[], options: SketchSolidOptions): BufferGeometry {
  const angle = Math.max(1, Math.min(360, options.angle))
  // Keep the synchronous build bounded: a dense profile with 60 steps used to
  // block the renderer for a long time and looked like a frozen window.
  const pointCount = Math.max(4, loops.reduce((sum, loop) => sum + loop.points.length, 0))
  const steps = Math.max(8, Math.min(Math.ceil(angle / 6), Math.floor(240000 / (pointCount * 6))))
  const total = (angle * Math.PI) / 180
  const positions: number[] = []

  for (const loop of groupLoops(loops)) {
    let source = loop.outer.map((point) => (options.axis === 'x' ? { x: point.y, y: point.x } : point))
    if (!source.length) continue
    const radii = source.map((point) => point.x)
    const lowest = Math.min(...radii)
    const highest = Math.max(...radii)
    // A profile that straddles the axis cannot be revolved: clamping it to a
    // tiny radius silently made a self-intersecting body. A profile fully on
    // the far side is valid — mirror it so the radius stays positive.
    if (lowest < -0.5 && highest > 0.5) throw new Error('axis_cross')
    if (highest < -0.5) source = source.map((point) => ({ x: -point.x, y: point.y }))
    const radiusAt = (point: Pt) => Math.abs(point.x)
    const yAt = (point: Pt) => point.y

    for (let index = 0; index < source.length; index += 1) {
      const current = source[index]
      const next = source[(index + 1) % source.length]
      for (let step = 0; step < steps; step += 1) {
        const a0 = (total * step) / steps
        const a1 = (total * (step + 1)) / steps
        const r0 = radiusAt(current)
        const r1 = radiusAt(next)
        const y0 = yAt(current)
        const y1 = yAt(next)
        const p = (radius: number, y: number, theta: number): [number, number, number] =>
          [Math.cos(theta) * radius, y, Math.sin(theta) * radius]
        const quad = [p(r0, y0, a0), p(r1, y1, a0), p(r1, y1, a1), p(r0, y0, a0), p(r1, y1, a1), p(r0, y0, a1)]
        for (const vertex of quad) positions.push(...vertex)
      }
    }

    if (angle < 359.9) {
      const contour = toVectors(source)
      for (const face of ShapeUtils.triangulateShape(contour, [])) {
        for (const index of face.slice().reverse()) {
          const point = source[index]
          positions.push(Math.cos(total) * radiusAt(point), yAt(point), Math.sin(total) * radiusAt(point))
        }
        for (const index of face) {
          const point = source[index]
          positions.push(radiusAt(point), yAt(point), 0)
        }
      }
    }
  }

  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.computeVertexNormals()
  return geometry
}

/* -------------------------------------------------------------------------- */
/* Sweep                                                                      */
/* -------------------------------------------------------------------------- */

function sweep(loops: SketchLoop[], path: Pt[]): BufferGeometry {
  const points = path.length >= 2 ? path : null
  if (!points) throw new Error('sweep_path')
  const curve = new CatmullRomCurve3(points.map((point) => new Vector3(point.x, point.y, 0)), false, 'catmullrom', 0.05)
  // Same budget as revolve: dense profiles along a sampled path must not
  // freeze the renderer thread.
  const outlinePoints = Math.max(4, ...loops.map((loop) => loop.points.length))
  const maxSteps = Math.max(8, Math.floor(400000 / (outlinePoints * 6)))
  const parts = groupLoops(loops).map((group) => new ExtrudeGeometry(shapeOf(group), {
    extrudePath: curve,
    steps: Math.max(8, Math.min(Math.max(32, Math.ceil(points.length * 3)), maxSteps)),
    bevelEnabled: false,
    curveSegments: 1,
  }))
  return mergeGeometries(parts)
}

/* -------------------------------------------------------------------------- */
/* Loft                                                                       */
/* -------------------------------------------------------------------------- */

function resample(points: Pt[], count: number): Pt[] {
  const closed = [...points, points[0]]
  const lengths: number[] = [0]
  for (let index = 0; index < closed.length - 1; index += 1) {
    lengths.push(lengths[index] + dist(closed[index], closed[index + 1]))
  }
  const total = lengths[lengths.length - 1]
  if (total < 1e-6) return Array.from({ length: count }, () => ({ ...points[0] }))
  const result: Pt[] = []
  let cursor = 0
  for (let index = 0; index < count; index += 1) {
    const target = (index / count) * total
    while (cursor < lengths.length - 2 && lengths[cursor + 1] < target) cursor += 1
    const span = lengths[cursor + 1] - lengths[cursor]
    const t = span < 1e-9 ? 0 : (target - lengths[cursor]) / span
    result.push({
      x: closed[cursor].x + (closed[cursor + 1].x - closed[cursor].x) * t,
      y: closed[cursor].y + (closed[cursor + 1].y - closed[cursor].y) * t,
    })
  }
  return result
}

function alignLoop(reference: Pt[], loop: Pt[]): Pt[] {
  let bestShift = 0
  let bestDistance = Infinity
  for (let shift = 0; shift < loop.length; shift += 1) {
    const distance = dist(reference[0], loop[shift])
    if (distance < bestDistance) { bestDistance = distance; bestShift = shift }
  }
  return [...loop.slice(bestShift), ...loop.slice(0, bestShift)]
}

/**
 * Loft: the first profile at the sketch plane, the second one at the given
 * depth, connected by walls with both ends capped.
 */
function loft(loops: SketchLoop[], options: SketchSolidOptions): BufferGeometry {
  if (loops.length < 2) throw new Error('loft_loops')
  const depth = Math.max(0.2, options.depth)
  const count = 96
  const first = resample(loops[0].points, count)
  const second = alignLoop(first, resample(loops[1].points, count))
  const positions: number[] = []

  for (let index = 0; index < count; index += 1) {
    const next = (index + 1) % count
    const a = first[index]
    const b = first[next]
    const c = second[next]
    const d = second[index]
    positions.push(a.x, a.y, 0, b.x, b.y, 0, c.x, c.y, depth)
    positions.push(a.x, a.y, 0, c.x, c.y, depth, d.x, d.y, depth)
  }

  const capBottom = ShapeUtils.triangulateShape(toVectors(first), [])
  for (const face of capBottom) {
    positions.push(first[face[0]].x, first[face[0]].y, 0, first[face[2]].x, first[face[2]].y, 0, first[face[1]].x, first[face[1]].y, 0)
  }
  const capTop = ShapeUtils.triangulateShape(toVectors(second), [])
  for (const face of capTop) {
    positions.push(second[face[0]].x, second[face[0]].y, depth, second[face[1]].x, second[face[1]].y, depth, second[face[2]].x, second[face[2]].y, depth)
  }

  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.computeVertexNormals()
  return geometry
}

/* -------------------------------------------------------------------------- */
/* Facade                                                                     */
/* -------------------------------------------------------------------------- */

export interface SketchSolidResult {
  geometry?: BufferGeometry
  error?: SketchSolidError
}

export function buildSketchSolid(
  entities: SketchEntity[],
  plane: SketchPlane,
  offset: number,
  operation: SketchSolidOperation,
  options: SketchSolidOptions,
): SketchSolidResult {
  const loops = sketchLoops(entities)
  const onlyConstruction = !loops.length && entities.some((entity) => entity.construction && closedOutline(entity))
  const missingProfile = onlyConstruction ? 'construction_only' as const : 'no_profile' as const
  try {
    let geometry: BufferGeometry
    if (operation === 'extrude' || operation === 'extrudeCut') {
      if (!loops.length) return { error: missingProfile }
      geometry = extrude(loops, options)
    } else if (operation === 'revolve' || operation === 'revolveCut') {
      if (!loops.length) return { error: missingProfile }
      geometry = revolve(loops, options)
    } else if (operation === 'sweep' || operation === 'sweepCut') {
      if (!loops.length) return { error: missingProfile }
      const path = sketchPath(entities)
      if (!path) return { error: 'sweep_path' }
      geometry = sweep(loops, path)
    } else {
      if (loops.length < 2) return { error: 'loft_loops' }
      geometry = loft(loops, options)
    }
    const position = geometry.getAttribute('position')
    if (!position || position.count === 0) return { error: missingProfile }
    return { geometry: applyPlane(geometry, plane, offset) }
  } catch (error) {
    console.warn('SymCad sketch solid failed', error)
    const message = error instanceof Error ? error.message : ''
    if (message === 'sweep_path' || message === 'loft_loops' || message === 'axis_cross') return { error: message }
    // A broken profile or path is not the same as a missing profile. Reporting
    // it as "no_profile" told the user to draw a rectangle they already had.
    return { error: 'build_failed' }
  }
}
