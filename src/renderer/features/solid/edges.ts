import { Box3, BufferGeometry, ExtrudeGeometry, Float32BufferAttribute, Matrix4, Shape, ShapeUtils, Vector2, Vector3 } from 'three'
import { Brush, Evaluator, ADDITION, SUBTRACTION } from 'three-bvh-csg'
import { mergeVertices, toCreasedNormals } from 'three-stdlib'
import { analyticBoxRounding, coveBoxGeometry, loftedShellGeometry, partialBoxGeometry, plainBoxBounds, sharpBoxSkin, type BoxSkinEdges, type EdgeTreat } from './boxRounding'
import { repairStats } from '../mesh/repair'
import { buildDrawingPart } from '../geometry/drawingParts'

/**
 * Edge picking and per-edge chamfer/fillet for mesh solids.
 *
 * SymCad stores triangle meshes, so an "edge" is a chain of raw mesh segments
 * that turn smoothly (a straight box edge, or a full rim loop). Each segment
 * knows the two faces meeting along it, which is all a chamfer/fillet needs:
 * the corner profile is swept along the chain and cut from (convex) or added
 * to (concave) the solid.
 */
export type EdgeFeatureKind = 'fillet' | 'chamfer'

export interface EdgeSegmentData {
  a: Vector3
  b: Vector3
  /** Outward normals of the two adjacent faces. */
  n1: Vector3
  n2: Vector3
  /** Direction along the two adjacent faces, away from the edge. */
  f1: Vector3
  f2: Vector3
}

export interface MeshEdge {
  id: string
  label: string
  /** Polyline through the edge (mesh space, mm). */
  points: Vector3[]
  /** Per-station face directions; `points.length` entries (loop: no repeat). */
  frames: Array<{ f1: Vector3; f2: Vector3 }>
  loop: boolean
  /** Convex edges lose material, concave (inner) edges gain it. */
  convex: boolean
  /**
   * A straight edge of a hollow part that lies inside the outline on a
   * perpendicular axis — the cavity skin rather than the outside. The dialog
   * groups these as "inner" even when the edge itself is convex (the mouth of
   * an open tray is geometrically convex but belongs to the cavity).
   */
  inset?: boolean
  length: number
}

const keyOf = (point: Vector3) => `${Math.round(point.x * 1e4)},${Math.round(point.y * 1e4)},${Math.round(point.z * 1e4)}`

/**
 * Odd number of ray/triangle crossings means the point is inside the solid.
 * Done by hand because a plain Raycaster culls the back faces of a mesh.
 */
function insideGeometry(geometry: BufferGeometry, point: Vector3): boolean {
  const position = geometry.getAttribute('position')
  const index = geometry.getIndex()
  if (!position) return false
  // Scalar Moller-Trumbore: this runs once per detected edge over every
  // triangle, so per-triangle Vector3 allocations made a complex part with a
  // thousand edges crawl for several seconds.
  const direction = new Vector3(0.5773, 0.5771, 0.5775).normalize()
  const dirX = direction.x
  const dirY = direction.y
  const dirZ = direction.z
  const pointX = point.x
  const pointY = point.y
  const pointZ = point.z
  const triangles = index ? index.count / 3 : position.count / 3
  const at = (slot: number) => index ? index.getX(slot) : slot
  const crossings: number[] = []
  for (let triangle = 0; triangle < triangles; triangle += 1) {
    const idA = at(triangle * 3)
    const idB = at(triangle * 3 + 1)
    const idC = at(triangle * 3 + 2)
    const ax = position.getX(idA)
    const ay = position.getY(idA)
    const az = position.getZ(idA)
    const e1x = position.getX(idB) - ax
    const e1y = position.getY(idB) - ay
    const e1z = position.getZ(idB) - az
    const e2x = position.getX(idC) - ax
    const e2y = position.getY(idC) - ay
    const e2z = position.getZ(idC) - az
    const hx = dirY * e2z - dirZ * e2y
    const hy = dirZ * e2x - dirX * e2z
    const hz = dirX * e2y - dirY * e2x
    const determinant = e1x * hx + e1y * hy + e1z * hz
    if (Math.abs(determinant) < 1e-10) continue
    const inverse = 1 / determinant
    const sx = pointX - ax
    const sy = pointY - ay
    const sz = pointZ - az
    const u = inverse * (sx * hx + sy * hy + sz * hz)
    if (u < 0 || u > 1) continue
    const qx = sy * e1z - sz * e1y
    const qy = sz * e1x - sx * e1z
    const qz = sx * e1y - sy * e1x
    const v = inverse * (dirX * qx + dirY * qy + dirZ * qz)
    if (v < 0 || u + v > 1) continue
    const distance = inverse * (e2x * qx + e2y * qy + e2z * qz)
    if (distance > 1e-4) crossings.push(distance)
  }
  crossings.sort((left, right) => left - right)
  let unique = 0
  let previous = -Infinity
  for (const value of crossings) {
    if (value - previous > 1e-4) { unique += 1; previous = value }
  }
  return unique % 2 === 1
}

/** Raw non-coplanar mesh segments with the direction of both adjacent faces. */
function segmentsOf(geometry: BufferGeometry): EdgeSegmentData[] {
  const position = geometry.getAttribute('position')
  if (!position) return []
  const index = geometry.getIndex()
  const triangles = index ? index.count / 3 : position.count / 3
  const triangleOf = (offset: number) => index ? index.getX(offset) : offset
  const vertex = (offset: number) => new Vector3().fromBufferAttribute(position, triangleOf(offset))
  const normals: Vector3[] = []
  const corners: Vector3[][] = []
  const vertexTriangles = new Map<string, Set<number>>()
  for (let triangle = 0; triangle < triangles; triangle += 1) {
    const a = vertex(triangle * 3)
    const b = vertex(triangle * 3 + 1)
    const c = vertex(triangle * 3 + 2)
    const normal = new Vector3().subVectors(b, a).cross(new Vector3().subVectors(c, a))
    if (normal.lengthSq() < 1e-12) continue
    normals.push(normal.normalize())
    corners.push([a, b, c])
    const id = normals.length - 1
    for (const point of [a, b, c]) {
      const key = keyOf(point)
      const bucket = vertexTriangles.get(key)
      if (bucket) bucket.add(id)
      else vertexTriangles.set(key, new Set([id]))
    }
  }
  const segments: EdgeSegmentData[] = []
  const seen = new Set<string>()
  for (let triangle = 0; triangle < normals.length; triangle += 1) {
    const points = corners[triangle]
    for (let side = 0; side < 3; side += 1) {
      const a = points[side]
      const b = points[(side + 1) % 3]
      const id = [keyOf(a), keyOf(b)].sort().join('|')
      if (seen.has(id)) continue
      seen.add(id)
      const first = vertexTriangles.get(keyOf(a))
      const second = vertexTriangles.get(keyOf(b))
      const shared = [...(first ?? [])].filter((entry) => second?.has(entry))
      if (shared.length < 2) continue
      // More than two triangles can touch one segment (CSG and triangulated
      // caps do this). Taking an arbitrary pair often picked two triangles of
      // the *same* face, the segment looked smooth, and real inside edges were
      // dropped from the list — which is why they could not be picked at all.
      let i1 = shared[0]
      let i2 = shared[1]
      let flattest = Math.abs(normals[i1].dot(normals[i2]))
      for (let left = 0; left < shared.length; left += 1) {
        for (let right = left + 1; right < shared.length; right += 1) {
          const dot = Math.abs(normals[shared[left]].dot(normals[shared[right]]))
          if (dot < flattest) { flattest = dot; i1 = shared[left]; i2 = shared[right] }
        }
      }
      // Smoothly faceted walls (a cylinder side) are not edges in CAD terms.
      if (flattest > 0.94) continue
      const edge = new Vector3().subVectors(b, a).normalize()
      // Direction along each face, pointing away from the edge into the face.
      // In-face direction, perpendicular to the edge: the profile is measured
      // across the face, never along a triangulation diagonal.
      const away = (tri: number) => {
        const [p, q, r] = corners[tri]
        const opposite = [p, q, r].find((point) => keyOf(point) !== keyOf(a) && keyOf(point) !== keyOf(b)) ?? p
        const middle = new Vector3().addVectors(a, b).multiplyScalar(0.5)
        const towards = new Vector3().subVectors(opposite, middle)
        const normal = normals[tri]
        const across = new Vector3().crossVectors(edge, normal)
        if (across.lengthSq() < 1e-12) return new Vector3()
        across.normalize()
        return across.multiplyScalar(across.dot(towards) >= 0 ? 1 : -1)
      }
      segments.push({ a: a.clone(), b: b.clone(), n1: normals[i1].clone(), n2: normals[i2].clone(), f1: away(i1), f2: away(i2) })
    }
  }
  return segments
}

/** Chain raw segments into straight edges or rim loops. */
export function detectEdges(geometry: BufferGeometry, limit = 1000, insetDepth = 0): MeshEdge[] {
  const position = geometry.getAttribute('position')
  const index = geometry.getIndex()
  const triangles = index ? index.count / 3 : (position?.count ?? 0) / 3
  // Edge picking ray-casts per edge; very dense meshes stay untouched so the
  // command never freezes on an imported STL. Raised from 60k to 250k so a
  // detailed moulded part keeps all its edges selectable.
  if (triangles > 250_000) return []
  const segments = segmentsOf(geometry)
  geometry.computeBoundingBox()
  const bounds = geometry.boundingBox
  const remaining = new Set(segments)
  // Chain walking used to scan every remaining segment for each step, which is
  // quadratic: a screw STL with tens of thousands of triangles froze the whole
  // UI for minutes when Fillet was opened. Index segments by endpoint so the
  // walk only looks at the handful that actually touch the current vertex.
  const endpoints = new Map<string, EdgeSegmentData[]>()
  for (const segment of segments) {
    for (const point of [segment.a, segment.b]) {
      const key = keyOf(point)
      const bucket = endpoints.get(key)
      if (bucket) bucket.push(segment)
      else endpoints.set(key, [segment])
    }
  }
  const chains: EdgeSegmentData[][] = []
  const smooth = (previous: Vector3, next: Vector3) => previous.dot(next) > 0.9
  const directionOf = (segment: EdgeSegmentData, forward: boolean) =>
    new Vector3().subVectors(forward ? segment.b : segment.a, forward ? segment.a : segment.b).normalize()

  while (remaining.size && chains.length < limit) {
    const seed = remaining.values().next().value as EdgeSegmentData
    remaining.delete(seed)
    const chain = [seed]
    const advance = (start: Vector3, startDirection: Vector3, front: boolean) => {
      let from = start
      let towards = startDirection
      for (;;) {
        let match: { segment: EdgeSegmentData; forward: boolean } | null = null
        for (const candidate of endpoints.get(keyOf(from)) ?? []) {
          if (!remaining.has(candidate)) continue
          const forward = candidate.a.distanceTo(from) < 1e-3
          const backward = candidate.b.distanceTo(from) < 1e-3
          if (!forward && !backward) continue
          if (!smooth(towards, directionOf(candidate, forward))) continue
          match = { segment: candidate, forward }
          break
        }
        if (!match) return
        remaining.delete(match.segment)
        const next = match.forward ? match.segment.b : match.segment.a
        if (front) chain.push(match.segment)
        else chain.unshift(match.segment)
        from = next
        towards = directionOf(match.segment, match.forward)
      }
    }
    advance(seed.b, directionOf(seed, true), true)
    advance(seed.a, directionOf(seed, false), false)
    chains.push(chain)
  }

  const edges: MeshEdge[] = []
  for (const chain of chains) {
    const points: Vector3[] = [chain[0].a.clone()]
    const frames: Array<{ f1: Vector3; f2: Vector3 }> = []
    for (const segment of chain) {
      points.push(segment.b.clone())
    }
    const cleaned: Vector3[] = []
    for (const point of points) {
      if (!cleaned.length || cleaned[cleaned.length - 1].distanceTo(point) > 1e-3) cleaned.push(point)
    }
    if (cleaned.length < 2) continue
    let length = 0
    for (let index = 0; index < cleaned.length - 1; index += 1) length += cleaned[index].distanceTo(cleaned[index + 1])
    if (length < 0.2) continue
    const loop = cleaned.length > 2 && cleaned[0].distanceTo(cleaned[cleaned.length - 1]) < 1e-3
    if (loop) cleaned.pop()
    for (let index = 0; index < cleaned.length; index += 1) {
      const previous = chain[Math.max(0, Math.min(chain.length - 1, index - 1))]
      const next = chain[Math.min(chain.length - 1, index)]
      const f1 = new Vector3().addVectors(previous.f1, next.f1)
      const f2 = new Vector3().addVectors(previous.f2, next.f2)
      frames.push({
        f1: f1.lengthSq() > 1e-12 ? f1.normalize() : previous.f1.clone(),
        f2: f2.lengthSq() > 1e-12 ? f2.normalize() : previous.f2.clone(),
      })
    }
    const first = chain[0]
    const middle = new Vector3().addVectors(first.a, first.b).multiplyScalar(0.5)
    // `f1`/`f2` run away from the edge along each face, so stepping the other
    // way (`-(f1 + f2)`) leaves the part on an outside corner and enters the
    // material on an inside corner. Probing along `n2 - n1` instead pointed at
    // empty space on both, so outer edges were reported as inner ones and the
    // rounding had nothing to fill.
    const probe = new Vector3().addVectors(first.f1, first.f2)
    const reach = Math.max(0.05, Math.min(0.8, length * 0.02))
    const convex = probe.lengthSq() < 1e-12
      ? !insideGeometry(geometry, middle.clone().add(new Vector3(0, reach, 0)))
      : !insideGeometry(geometry, middle.clone().addScaledVector(probe.normalize().negate(), reach))
    // On a hollow part the cavity skin is inset from the outline. The detector
    // is told the wall thickness (`insetDepth`), so a straight edge that lies at
    // least half a wall inside on a perpendicular axis is the cavity — including
    // the open mouth, whose edge is convex but visually "inner".
    let inset = false
    if (!loop && insetDepth > 1e-4 && bounds) {
      const last = cleaned[cleaned.length - 1]
      const delta = new Vector3().subVectors(last, cleaned[0])
      const axis = Math.abs(delta.x) > 1e-5 ? 'x' : Math.abs(delta.y) > 1e-5 ? 'y' : 'z'
      const perpendicular = axis === 'x' ? ['y', 'z'] as const : axis === 'y' ? ['x', 'z'] as const : ['x', 'y'] as const
      const tolerance = Math.max(1e-4, insetDepth * 0.5)
      inset = cleaned.some((point) => perpendicular.some((key) => {
        const gap = Math.min(point[key] - bounds.min[key], bounds.max[key] - point[key])
        return gap > tolerance
      }))
    }
    edges.push({
      id: `edge-${edges.length + 1}`,
      label: `Edge ${edges.length + 1}`,
      points: cleaned,
      frames,
      loop,
      convex,
      inset,
      length,
    })
  }
  return edges.sort((left, right) => right.length - left.length)
}

/** Corner profile in the (f1, f2) plane of the edge: chamfer triangle or fillet quarter round. */
function profilePoints(kind: EdgeFeatureKind, size: number, segments = 24, angle = 45): Vector2[] {
  const d = Math.max(0.05, size)
  if (kind === 'chamfer') {
    // `size` is the leg measured along the first face; the second leg follows
    // the requested chamfer angle, so 45Ā° gives the familiar equal-leg bevel.
    const second = Math.max(0.05, d * Math.tan((Math.max(1, Math.min(89, angle)) * Math.PI) / 180))
    return [new Vector2(0, 0), new Vector2(d, 0), new Vector2(0, second)]
  }
  const points: Vector2[] = [new Vector2(0, 0), new Vector2(d, 0)]
  // Arc from (d,0) to (0,d) around the centre (d,d), passing near the edge.
  for (let index = 1; index <= segments; index += 1) {
    const angleStep = -Math.PI / 2 - (index / segments) * (Math.PI / 2)
    points.push(new Vector2(d + Math.cos(angleStep) * d, d + Math.sin(angleStep) * d))
  }
  return points
}

/**
 * Sweep the profile along the edge. The basis (f1, f2, along edge) is
 * right-handed, so a counter-clockwise profile gives outward-facing triangles.
 *//**
 * Resolution of a fillet/cove arc. The chord error of an arc split into N
 * segments is size·(1−cos(π/2N)); ten segments stay under 1.3 % of the radius,
 * which the creased normals hide, and keep the cutter small enough that nine
 * hole rims still subtract in about a second instead of crawling for three.
 */
const ARC_SEGMENTS = 16
/**
 * A ring cutter is revolved once per rim; six arc segments are 2 % of the
 * radius (0.06 mm on a 3 mm rim), invisible under the creased normals, and
 * keep a bolt circle of nine rims at roughly a third of the old triangle count.
 */
const RING_ARC_SEGMENTS = 10
/** Stations around a circular rim: 0.25 % chord error even on a 40 mm disc. */
const RING_STATIONS = 48

/** Which way the radius curves: `outer` rounds the corner away, `inner` curves into the material. */
export type EdgeSide = 'outer' | 'inner'

/** An inner radius is carved out with a quarter disc (fillet) or a V (chamfer). */
export const isCove = (side?: EdgeSide): boolean => side === 'inner'

/**
 * Profile for a radius that curves *into* the part: a quarter disc centred on
 * the edge itself. Subtracting it leaves a concave quarter-round groove. A
 * straight edge is extruded from this profile (robust caps); a curved edge is
 * swept along its polyline.
 */
function grooveProfile(size: number, segments = 24): Vector2[] {
  const d = Math.max(0.05, size)
  const points: Vector2[] = [new Vector2(0, 0)]
  for (let index = 0; index <= segments; index += 1) {
    const angle = (index / segments) * (Math.PI / 2)
    points.push(new Vector2(Math.cos(angle) * d, Math.sin(angle) * d))
  }
  return points
}

/**
 * Profile that turns the corner into a concave cove: the quarter disc whose
 * curved surface is tangent to both faces. Subtracting it removes a round
 * groove instead of rounding the corner off.
 */
function covePoints(kind: EdgeFeatureKind, size: number, segments = 24, angle = 45): Vector2[] {
  const d = Math.max(0.05, size)
  // The corner wedge that a radius fills: bounded by both faces from the edge
  // out to `d`, and by the arc of radius `d` centred at (d, d). An earlier
  // version used the opposite lens (between the arc and the far point (d, d)),
  // which sits away from the corner and left the edge looking untouched.
  if (kind === 'chamfer') {
    const second = Math.max(0.05, d * Math.tan((Math.max(1, Math.min(89, angle)) * Math.PI) / 180))
    return [new Vector2(0, 0), new Vector2(d, 0), new Vector2(0, second)]
  }
  const points: Vector2[] = [new Vector2(0, 0), new Vector2(d, 0)]
  for (let index = 1; index <= segments; index += 1) {
    const step = -Math.PI / 2 - (index / segments) * (Math.PI / 2)
    points.push(new Vector2(d + Math.cos(step) * d, d + Math.sin(step) * d))
  }
  return points
}

/**
 * A straight edge gets an extruded profile instead of a hand-swept one. The
 * extrude builder closes both ends with a proper triangulation, so three-bvh-csg
 * no longer leaves open black wedges where the cutter met the part's end faces.
 */
function straightCutter(profile: Vector2[], edge: MeshEdge, overshoot: number): BufferGeometry | null {
  if (edge.loop || edge.points.length !== 2) return null
  const start = edge.points[0]
  const end = edge.points[1]
  const direction = new Vector3().subVectors(end, start)
  const length = direction.length()
  if (length < 0.05) return null
  direction.normalize()
  const { f1, f2 } = edge.frames[0]
  let xAxis = f1.clone()
  const yAxis = f2.clone()
  // makeBasis needs a right-handed frame. When f1 × f2 points against the edge,
  // mirror the profile across the first face instead of building a left-handed
  // (inside-out) solid.
  if (new Vector3().crossVectors(xAxis, yAxis).dot(direction) < 0) {
    xAxis = xAxis.negate()
    profile = profile.map((point) => new Vector2(-point.x, point.y))
  }
  const shape = new Shape()
  profile.forEach((point, index) => { if (index === 0) shape.moveTo(point.x, point.y); else shape.lineTo(point.x, point.y) })
  shape.closePath()
  const geometry = new ExtrudeGeometry(shape, { depth: length + overshoot * 2, bevelEnabled: false, steps: 1, curveSegments: 16 })
  geometry.applyMatrix4(new Matrix4().makeBasis(xAxis, yAxis, direction))
  geometry.translate(
    start.x - direction.x * overshoot,
    start.y - direction.y * overshoot,
    start.z - direction.z * overshoot,
  )
  geometry.computeVertexNormals()
  geometry.computeBoundingBox()
  return geometry
}

interface CircularRim {
  centre: Vector3
  axis: Vector3
  radius: number
}

/** Fit a closed rim loop to a circle; null when it is not one. */
function circularRim(edge: MeshEdge): CircularRim | null {
  if (edge.points.length < 8) return null
  const count0 = edge.points.length
  const centre = new Vector3()
  for (const point of edge.points) centre.add(point)
  centre.multiplyScalar(1 / count0)
  // Newell normal of the loop polygon.
  const axis = new Vector3()
  for (let index = 0; index < count0; index += 1) {
    const current = edge.points[index]
    const next = edge.points[(index + 1) % count0]
    axis.x += (current.y - next.y) * (current.z + next.z)
    axis.y += (current.z - next.z) * (current.x + next.x)
    axis.z += (current.x - next.x) * (current.y + next.y)
  }
  if (axis.lengthSq() < 1e-10) return null
  axis.normalize()
  // A wheel-rim loop is a circle; a rounded-rectangle rim is not, and keeps the
  // general sweep. Circle detection avoids a twisted cutter on ExtrudeGeometry.
  const radialOf = (point: Vector3) => point.clone().sub(centre).addScaledVector(axis, -point.clone().sub(centre).dot(axis))
  const radii = edge.points.map((point) => radialOf(point).length())
  const radius = radii.reduce((sum, value) => sum + value, 0) / radii.length
  if (!(radius > 0.01)) return null
  if (radii.some((value) => Math.abs(value - radius) > radius * 0.03)) return null
  // A mirrored bore can break its rim into an open chain: one short segment is
  // chained into another edge, so the walk never marks it as a loop. The chain
  // still covers the whole circle, and the rebuild closes the last gap itself.
  // Accept it as a rim instead of falling back to a boolean on those two holes
  // (which is what left them unseated and made the export non-manifold).
  if (!edge.loop) {
    const u = radialOf(edge.points[0]).normalize()
    const v = new Vector3().crossVectors(axis, u).normalize()
    const angles = edge.points
      .map((point) => Math.atan2(radialOf(point).dot(v), radialOf(point).dot(u)))
      .sort((left, right) => left - right)
    let largestGap = angles[0] + Math.PI * 2 - angles[angles.length - 1]
    for (let index = 1; index < angles.length; index += 1) {
      largestGap = Math.max(largestGap, angles[index] - angles[index - 1])
    }
    // A 5-10° missing station is a cracked seam; a half circle is not a rim.
    if (largestGap > 0.6) return null
  }
  // Point the axis into the treated corner so the profile sits on the material.
  const first = edge.frames[0]
  const cornerSide = new Vector3().addVectors(first.f1, first.f2)
  if (axis.dot(cornerSide) > 0) axis.negate()
  return { centre, axis, radius }
}

function circularRingCutter(profile: Vector2[], edge: MeshEdge, slack: number): BufferGeometry | null {
  const rim = circularRim(edge)
  if (!rim) return null
  const { centre, axis, radius } = rim
  const count0 = edge.points.length
  const radialOf = (point: Vector3) => point.clone().sub(centre).addScaledVector(axis, -point.clone().sub(centre).dot(axis))
  const radial0 = radialOf(edge.points[0]).normalize()
  if (radial0.lengthSq() < 1e-9) return null
  const first = edge.frames[0]
  const r1 = first.f1.dot(radial0)
  const r2 = first.f2.dot(radial0)
  const a1 = first.f1.dot(axis)
  const a2 = first.f2.dot(axis)
  // A 40 mm rim split into 24 stations has 10 mm facets. Forty-eight stations
  // keep the chord error below 0.25 % of the radius at any size, which is
  // invisible on the highlight of a rounded disc edge. Never use more samples
  // than the part's own rim loop already has.
  const stations = Math.max(20, Math.min(count0, RING_STATIONS))
  const positions: number[] = []
  const radial = new Vector3()
  for (let station = 0; station < stations; station += 1) {
    radial.copy(radial0).applyAxisAngle(axis, (station / stations) * Math.PI * 2)
    for (const point of profile) {
      const ringRadius = radius + point.x * r1 + point.y * r2 - slack
      const axial = point.x * a1 + point.y * a2 - slack
      positions.push(
        centre.x + radial.x * ringRadius + axis.x * axial,
        centre.y + radial.y * ringRadius + axis.y * axial,
        centre.z + radial.z * ringRadius + axis.z * axial,
      )
    }
  }
  const count = profile.length
  const indices: number[] = []
  for (let station = 0; station < stations; station += 1) {
    const next = (station + 1) % stations
    for (let index = 0; index < count; index += 1) {
      const following = (index + 1) % count
      const a = station * count + index
      const b = station * count + following
      const c = next * count + following
      const d = next * count + index
      indices.push(a, c, b, a, d, c)
    }
  }
  // Close the profile loop around the axis and keep the winding outward: a
  // negative signed volume would make CSG treat the cutter as inside-out.
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setIndex(indices)
  const position = geometry.getAttribute('position')
  const index = geometry.getIndex()!
  const va = new Vector3(); const vb = new Vector3(); const vc = new Vector3()
  let volume = 0
  for (let offset = 0; offset < index.count; offset += 3) {
    va.fromBufferAttribute(position, index.getX(offset))
    vb.fromBufferAttribute(position, index.getX(offset + 1))
    vc.fromBufferAttribute(position, index.getX(offset + 2))
    volume += va.dot(vb.clone().cross(vc)) / 6
  }
  if (volume < 0) {
    for (let offset = 0; offset < index.count; offset += 3) {
      const b = index.getX(offset + 1)
      index.setX(offset + 1, index.getX(offset + 2))
      index.setX(offset + 2, b)
    }
  }
  geometry.computeVertexNormals()
  return geometry
}

/** One circular rim moved apart into its two boundary rings. */
interface CircularRimPlan {
  axis: Vector3
  /** Outward normal of the new rounding surface, away from its arc centre. */
  outward: Vector3
  /** Rim centre, used to recognise which cap boundary loop this plan moves. */
  centre: Vector3
  /** Original rim vertex -> its planar-face and wall endpoints. */
  keys: Map<string, { planar: Vector3; wall: Vector3; axis: Vector3 }>
  /** Arc rings from the planar face to the wall, one per rim station. */
  rings: Vector3[][]
  /** Closed circle (a bore mouth or a disc rim) rather than an open chain. */
  loop: boolean
}

/**
 * Plan the direct treatment of a convex circular rim.
 *
 * A fillet or chamfer on a hole/cylinder rim is a surface of revolution, so the
 * boolean can be skipped entirely: the face boundary moves `size` along the
 * face, the wall boundary moves `size` down the wall, and an arc joins them.
 * Nine such rims used to need nine boolean intersections (~150 ms each); this
 * is a few thousand triangles and no CSG at all.
 *
 * Rims whose two faces are not a planar cap and a wall, or that carry a concave
 * cove, keep the general CSG path.
 */
function planCircularRim(
  edge: MeshEdge,
  kind: EdgeFeatureKind,
  size: number,
  side?: EdgeSide,
  angle = 45,
  source?: BufferGeometry,
): CircularRimPlan | null {
  if (!edge.convex) return null
  const rim = circularRim(edge)
  if (!rim) return null
  const axis = rim.axis
  // An inner radius on an outside rim is a quarter-round groove cut into the
  // corner, not a rounding away from it. It is still a surface of revolution, so
  // it is rebuilt exactly like the fillet — with the arc centred on the edge
  // itself instead of at (leg, leg). The boolean cutter tore the disc apart
  // (open black wedges), so this path must never fall back to CSG.
  const groove = isCove(side)
  const leg = Math.max(1e-6, size)
  const second = kind === 'chamfer'
    ? Math.max(1e-6, leg * Math.tan((Math.max(1, Math.min(89, angle)) * Math.PI) / 180))
    : leg
  // The rounding band is flat-shaded, so too few arc segments show up as
  // creases along the highlight of a big circular rim. Scale the resolution
  // with the radius instead of using six everywhere: 3 mm gets 14 segments
  // (0.022 mm chord error), a 10 mm rim 24.
  const arcSegments = Math.max(10, Math.min(24, Math.ceil(Math.sqrt(Math.max(0.1, leg) * 36))))
  const keys = new Map<string, { planar: Vector3; wall: Vector3; axis: Vector3 }>()
  const rings: Vector3[][] = []
  const outward = new Vector3()
  /** Profile ring for one station: cap point, wall point and the arc between. */
  const ringAt = (point: Vector3, planarDir: Vector3, wallDir: Vector3): Vector3[] => {
    const planar = point.clone().addScaledVector(planarDir, leg)
    const wall = point.clone().addScaledVector(wallDir, second)
    if (kind === 'chamfer') return [planar, wall]
    if (groove) {
      // Quarter disc of radius `leg` centred on the edge point.
      const ring: Vector3[] = []
      for (let step = 0; step <= arcSegments; step += 1) {
        const theta = (step / arcSegments) * (Math.PI / 2)
        ring.push(point.clone()
          .addScaledVector(planarDir, Math.cos(theta) * leg)
          .addScaledVector(wallDir, Math.sin(theta) * leg))
      }
      return ring
    }
    const centre = planar.clone().addScaledVector(wallDir, second)
    const ring: Vector3[] = []
    for (let step = 0; step <= arcSegments; step += 1) {
      const theta = (step / arcSegments) * (Math.PI / 2)
      ring.push(centre.clone()
        .addScaledVector(wallDir, -Math.cos(theta) * leg)
        .addScaledVector(planarDir, -Math.sin(theta) * leg))
    }
    return ring
  }
  // An open chain is not a rim: bridging it would close across the missing arc
  // and tear the cap (two of the user's eight mouths arrive as chains, and they
  // broke the whole eight-rim rebuild). Weld the chain back onto the mouth
  // circle: every cap vertex on that circle becomes one station of a closed rim.
  if (!edge.loop && source) {
    const first = edge.points[0]
    const frames = edge.frames[0]
    if (!first || !frames) return null
    const { f1, f2 } = frames
    // The two faces must meet at a right angle; anything else is not a plain
    // cap-and-wall rim and falls back to CSG.
    if (Math.abs(f1.dot(f2)) > 0.15) return null
    const along1 = Math.abs(f1.dot(axis))
    const along2 = Math.abs(f2.dot(axis))
    if (Math.abs(along1 - along2) < 0.5) return null
    const planarSample = (along1 < along2 ? f1 : f2).clone().normalize()
    const wallDir = (along1 < along2 ? f2 : f1).clone().normalize()
    const capPlane = first.dot(axis)
    const radius = edge.points.reduce((sum, point) => sum + point.distanceTo(rim.centre), 0) / edge.points.length
    const tolerance = Math.max(1e-4, radius * 0.03)
    const positions = source.getAttribute('position')
    if (!positions) return null
    const seen = new Map<string, Vector3>()
    for (let index = 0; index < positions.count; index += 1) {
      const point = new Vector3().fromBufferAttribute(positions, index)
      if (Math.abs(point.dot(axis) - capPlane) > tolerance) continue
      if (Math.abs(point.distanceTo(rim.centre) - radius) > tolerance) continue
      seen.set(keyOf(point), point)
    }
    if (seen.size < 6) return null
    const u = planarSample
    const v = new Vector3().crossVectors(axis, u).normalize()
    const ordered = [...seen.values()].sort((left, right) => {
      const a = left.clone().sub(rim.centre)
      const b = right.clone().sub(rim.centre)
      return Math.atan2(a.dot(v), a.dot(u)) - Math.atan2(b.dot(v), b.dot(u))
    })
    for (const point of ordered) {
      const radial = point.clone().sub(rim.centre)
      radial.addScaledVector(axis, -radial.dot(axis))
      if (radial.lengthSq() < 1e-12) continue
      radial.normalize()
      const planar = point.clone().addScaledVector(radial, leg)
      const wall = point.clone().addScaledVector(wallDir, second)
      keys.set(keyOf(point), { planar, wall, axis: axis.clone() })
      rings.push(ringAt(point, radial, wallDir))
      outward.addScaledVector(radial, -1).addScaledVector(wallDir, -1)
    }
    if (rings.length < 6 || outward.lengthSq() < 1e-9) return null
    outward.normalize()
    return { axis, outward, centre: rim.centre.clone(), keys, rings, loop: true }
  }
  for (let index = 0; index < edge.points.length; index += 1) {
    const point = edge.points[index]
    const { f1, f2 } = edge.frames[index]
    // The two faces must meet at a right angle; anything else is not a plain
    // cap-and-wall rim and falls back to CSG.
    if (Math.abs(f1.dot(f2)) > 0.15) return null
    const along1 = Math.abs(f1.dot(axis))
    const along2 = Math.abs(f2.dot(axis))
    if (Math.abs(along1 - along2) < 0.5) return null
    // One direction runs along the loop axis (the wall), the other across the
    // planar face. Two equal values mean neither face is the cap.
    const planarDir = along1 < along2 ? f1 : f2
    const wallDir = along1 < along2 ? f2 : f1
    const planar = point.clone().addScaledVector(planarDir, leg)
    const wall = point.clone().addScaledVector(wallDir, second)
    const key = keyOf(point)
    if (keys.has(key)) return null
    keys.set(key, { planar, wall, axis: axis.clone() })
    rings.push(ringAt(point, planarDir, wallDir))
    // The arc centre sits inside the material, so the surface normal points
    // away from it: opposite to both face directions.
    outward.addScaledVector(planarDir, -1).addScaledVector(wallDir, -1)
  }
  if (!rings.length || outward.lengthSq() < 1e-9) return null
  outward.normalize()
  return { axis, outward, centre: rim.centre.clone(), keys, rings, loop: edge.loop }
}

const signedPlanarArea = (points: Vector3[], u: Vector3, v: Vector3) => {
  let area = 0
  for (let index = 0; index < points.length; index += 1) {
    const current = points[index]
    const next = points[(index + 1) % points.length]
    area += current.dot(u) * next.dot(v) - next.dot(u) * current.dot(v)
  }
  return area / 2
}

/** Boundary loops of a coplanar triangle patch, welded by position. */
function planarPatchLoops(triangles: Vector3[][]): Vector3[][] {
  const coordinates = new Map<string, Vector3>()
  const edges = new Map<string, { count: number; from: string; to: string }>()
  for (const triangle of triangles) {
    const keys = triangle.map((point) => keyOf(point))
    keys.forEach((key, index) => coordinates.set(key, triangle[index]))
    for (let edge = 0; edge < 3; edge += 1) {
      const a = keys[edge]
      const b = keys[(edge + 1) % 3]
      const id = a < b ? `${a}|${b}` : `${b}|${a}`
      const entry = edges.get(id)
      if (entry) entry.count += 1
      else edges.set(id, { count: 1, from: a, to: b })
    }
  }
  const outgoing = new Map<string, string[]>()
  for (const entry of edges.values()) {
    if (entry.count !== 1) continue
    const bucket = outgoing.get(entry.from)
    if (bucket) bucket.push(entry.to)
    else outgoing.set(entry.from, [entry.to])
  }
  const used = new Set<string>()
  const loops: Vector3[][] = []
  for (const [start, second] of [...outgoing].flatMap(([from, list]) => list.map((to) => [from, to] as const))) {
    if (used.has(`${start}>${second}`)) continue
    const keys = [start]
    let a = start
    let b = second
    for (let guard = 0; guard < 100000; guard += 1) {
      used.add(`${a}>${b}`)
      keys.push(b)
      if (b === start) break
      const options = (outgoing.get(b) ?? []).filter((next) => !used.has(`${b}>${next}`))
      if (!options.length) break
      let best = options[0]
      if (options.length > 1) {
        const p = coordinates.get(a) as Vector3
        const q = coordinates.get(b) as Vector3
        const direction = q.clone().sub(p)
        let bestDot = -Infinity
        for (const next of options) {
          const dot = direction.dot((coordinates.get(next) as Vector3).clone().sub(q))
          if (dot > bestDot) { bestDot = dot; best = next }
        }
      }
      a = b
      b = best
    }
    if (keys[keys.length - 1] === start) keys.pop()
    if (keys.length >= 3) loops.push(keys.map((key) => coordinates.get(key) as Vector3))
  }
  return loops
}

/**
 * Replace a planar cap by a fresh triangulation of its moved boundary loops.
 *
 * Moving a rim vertex inwards without re-triangulating the cap swings the few
 * huge earcut triangles across nearby holes; that was the single notch left on
 * the two mirrored countersinks. Re-triangulating the whole cap with the moved
 * loop and the untouched hole loops keeps every mouth out of the fillet band.
 */
function rebuildPlanarCaps(
  source: BufferGeometry,
  plans: CircularRimPlan[],
  consumed: Set<number>,
  positions: number[],
): boolean {
  const position = source.getAttribute('position')
  if (!position) return false
  const index = source.getIndex()
  const at = (slot: number) => index ? index.getX(slot) : slot
  const triangles = (index ? index.count : position.count) / 3
  const all: Vector3[] = []
  for (let vertex = 0; vertex < position.count; vertex += 1) {
    all.push(new Vector3().fromBufferAttribute(position, vertex))
  }
  source.computeBoundingBox()
  const epsilon = Math.max(1e-5, (source.boundingBox?.getSize(new Vector3()).length() ?? 1) * 1e-5)
  const groups = new Map<string, CircularRimPlan[]>()
  for (const plan of plans) {
    if (!plan.loop || plan.axis.lengthSq() < 1e-9) continue
    const planar = plan.keys.values().next().value?.planar
    if (!planar) continue
    const key = `${plan.axis.x.toFixed(3)}:${plan.axis.y.toFixed(3)}:${plan.axis.z.toFixed(3)}:${planar.dot(plan.axis).toFixed(3)}`
    const bucket = groups.get(key)
    if (bucket) bucket.push(plan)
    else groups.set(key, [plan])
  }
  let changed = false
  for (const group of groups.values()) {
    const axis = group[0].axis
    const plane = group[0].keys.values().next().value?.planar.dot(axis) ?? 0
    const planeTriangles: number[] = []
    const planePoints: Vector3[][] = []
    for (let triangle = 0; triangle < triangles; triangle += 1) {
      const ids = [at(triangle * 3), at(triangle * 3 + 1), at(triangle * 3 + 2)]
      if (!ids.every((id) => Math.abs(all[id].dot(axis) - plane) <= epsilon)) continue
      planeTriangles.push(triangle)
      planePoints.push(ids.map((id) => all[id].clone()))
    }
    // Two caps can share a plane without touching (a split body, two bosses);
    // rebuilding them as one polygon would bridge them. Split into components.
    for (const component of planarComponents(planeTriangles, planePoints)) {
      const patchTriangles = component.triangles
      const patchPoints = component.points
      if (patchTriangles.length < 2) continue
      if (!patchPoints.some((triangle) => triangle.some((point) => group.some((plan) => plan.keys.has(keyOf(point)))))) continue
      const loops = planarPatchLoops(patchPoints)
      if (loops.length < 2) continue
      // Face orientation comes from the existing cap, so the rebuild keeps it.
      const faceNormal = new Vector3()
      for (const triangle of patchPoints) {
        faceNormal.add(new Vector3().subVectors(triangle[1], triangle[0]).cross(new Vector3().subVectors(triangle[2], triangle[0])))
      }
      if (faceNormal.lengthSq() < 1e-12) continue
      faceNormal.normalize()
      const u = new Vector3(1, 0, 0)
      if (Math.abs(faceNormal.x) > 0.9) u.set(0, 1, 0)
      u.crossVectors(faceNormal, u).normalize()
      const v = new Vector3().crossVectors(faceNormal, u)
      const moved = loops.map((loop) => {
        // A loop is the boundary of one plan when every one of its vertices is a
        // rim vertex of that plan.
        for (const plan of group) {
          if (!loop.every((point) => plan.keys.has(keyOf(point)))) continue
          return loop.map((point) => plan.keys.get(keyOf(point))!.planar.clone())
        }
        return loop.map((point) => point.clone())
      })
      const order = moved.map((loop, index) => ({ loop, index, area: Math.abs(signedPlanarArea(loop, u, v)) }))
        .sort((left, right) => right.area - left.area)
      if (!(order[0].area > 1e-6)) continue
      const outer = order[0].loop
      const holes = order.slice(1).map((entry) => entry.loop)
      let faces: number[][]
      try {
        faces = ShapeUtils.triangulateShape(
          outer.map((point) => new Vector2(point.dot(u), point.dot(v))),
          holes.map((hole) => hole.map((point) => new Vector2(point.dot(u), point.dot(v)))),
        ) as number[][]
      } catch {
        continue
      }
      if (!faces.length) continue
      const combined = [...outer, ...holes.flat()]
      for (const face of faces) {
        const a = combined[face[0]]
        const b = combined[face[1]]
        const c = combined[face[2]]
        if (!a || !b || !c) continue
        const normal = new Vector3().subVectors(b, a).cross(new Vector3().subVectors(c, a))
        if (normal.dot(faceNormal) < 0) {
          positions.push(a.x, a.y, a.z, c.x, c.y, c.z, b.x, b.y, b.z)
        } else {
          positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z)
        }
      }
      for (const triangle of patchTriangles) consumed.add(triangle)
      changed = true
    }
  }
  return changed
}

/** Split a coplanar triangle patch into vertex-connected pieces. */
function planarComponents(triangles: number[], points: Vector3[][]): Array<{ triangles: number[]; points: Vector3[][] }> {
  const vertexOf = new Map<string, number>()
  const parent: number[] = points.map((_, index) => index)
  const find = (index: number): number => {
    let root = index
    while (parent[root] !== root) root = parent[root]
    while (parent[index] !== root) { const next = parent[index]; parent[index] = root; index = next }
    return root
  }
  const union = (left: number, right: number) => {
    const a = find(left)
    const b = find(right)
    if (a !== b) parent[b] = a
  }
  points.forEach((triangle, index) => {
    for (const point of triangle) {
      const key = keyOf(point)
      const first = vertexOf.get(key)
      if (first === undefined) vertexOf.set(key, index)
      else union(first, index)
    }
  })
  const buckets = new Map<number, number[]>()
  points.forEach((_, index) => {
    const root = find(index)
    const bucket = buckets.get(root)
    if (bucket) bucket.push(index)
    else buckets.set(root, [index])
  })
  return [...buckets.values()].map((indices) => ({
    triangles: indices.map((index) => triangles[index]),
    points: indices.map((index) => points[index]),
  }))
}

/**
 * Rebuild a triangle soup with each planned rim split into its two boundary
 * rings and bridged by the rounding band. Triangles keep their winding; the
 * band is oriented against the plan's outward direction.
 */
function rebuildCircularRims(source: BufferGeometry, plans: CircularRimPlan[]): BufferGeometry | null {
  const position = source.getAttribute('position')
  if (!position) return null
  const index = source.getIndex()
  const at = (slot: number) => index ? index.getX(slot) : slot
  const triangles = (index ? index.count : position.count) / 3
  const lookup = new Map<string, { planar: Vector3; wall: Vector3; axis: Vector3 }>()
  for (const plan of plans) {
    for (const [key, entry] of plan.keys) {
      // Two rims sharing a vertex cannot be split independently.
      if (lookup.has(key)) return null
      lookup.set(key, entry)
    }
  }
  const positions: number[] = []
  const a = new Vector3()
  const b = new Vector3()
  const c = new Vector3()
  const ab = new Vector3()
  const ac = new Vector3()
  const normal = new Vector3()
  const push = (point: Vector3) => { positions.push(point.x, point.y, point.z) }
  // A cap fan can bridge two hole rims with one long sliver triangle. Moving the
  // rim vertices of *both* holes outward at once can swing that sliver across
  // the seat and leave it capped (the unseated sectors users saw at 12 o'clock
  // and 6 o'clock). Split any triangle whose rim vertices belong to different
  // rims before moving anything, so every piece follows one rim only.
  const ownerOf = new Map<string, number>()
  plans.forEach((plan, planIndex) => {
    for (const key of plan.keys.keys()) ownerOf.set(key, planIndex)
  })
  const work: Vector3[][] = []
  const pending: Vector3[][] = []
  // Caps are re-triangulated with their moved loops before anything else: a
  // moved rim vertex must never drag an original cap triangle across a
  // neighbouring hole (that is what capped two countersinks after a fillet).
  const consumed = new Set<number>()
  rebuildPlanarCaps(source, plans, consumed, positions)
  for (let triangle = 0; triangle < triangles; triangle += 1) {
    if (consumed.has(triangle)) continue
    pending.push([
      new Vector3().fromBufferAttribute(position, at(triangle * 3)),
      new Vector3().fromBufferAttribute(position, at(triangle * 3 + 1)),
      new Vector3().fromBufferAttribute(position, at(triangle * 3 + 2)),
    ])
  }
  while (pending.length) {
    const tri = pending.pop() as Vector3[]
    const owners = new Set<number>()
    for (const point of tri) {
      const owner = ownerOf.get(keyOf(point))
      if (owner !== undefined) owners.add(owner)
    }
    if (owners.size <= 1) {
      work.push(tri)
      continue
    }
    let split = false
    for (let u = 0; u < 3 && !split; u += 1) {
      for (let v = u + 1; v < 3 && !split; v += 1) {
        const ou = ownerOf.get(keyOf(tri[u]))
        const ov = ownerOf.get(keyOf(tri[v]))
        if (ou === undefined || ov === undefined || ou === ov) continue
        // Keep the original winding: p0 -> p1 -> p2 is the triangle cycle.
        const p0 = (u + 1) % 3 === v ? u : v
        const p1 = p0 === u ? v : u
        const p2 = (p0 + 2) % 3
        const mid = tri[p0].clone().add(tri[p1]).multiplyScalar(0.5)
        pending.push([tri[p0].clone(), mid.clone(), tri[p2].clone()])
        pending.push([mid, tri[p1].clone(), tri[p2].clone()])
        split = true
      }
    }
    if (!split) work.push(tri)
  }
  for (const tri of work) {
    a.copy(tri[0])
    b.copy(tri[1])
    c.copy(tri[2])
    const keyA = keyOf(a)
    const keyB = keyOf(b)
    const keyC = keyOf(c)
    const hit = lookup.get(keyA) ?? lookup.get(keyB) ?? lookup.get(keyC)
    if (!hit) {
      push(a); push(b); push(c)
      continue
    }
    ab.subVectors(b, a)
    ac.subVectors(c, a)
    normal.crossVectors(ab, ac)
    // A cap triangle has its non-rim vertices on the same axial plane as the
    // rim; a wall triangle does not. Checking vertex positions is robust even
    // when a malformed/mirrored face has a slanted triangle normal (which made
    // the old normal-only test move the cap vertices down the wall and left
    // the seat capped on two holes).
    const faceAxial = hit.planar.dot(hit.axis)
    let sawOther = false
    let axialMismatch = false
    for (const [point, key] of [[a, keyA], [b, keyB], [c, keyC]] as const) {
      if (lookup.has(key)) continue
      sawOther = true
      if (Math.abs(point.dot(hit.axis) - faceAxial) > 1e-3) axialMismatch = true
    }
    const onPlane = sawOther
      ? !axialMismatch
      : Math.abs(normal.normalize().dot(hit.axis)) > 0.6
    const replace = (point: Vector3, key: string) => {
      const entry = lookup.get(key)
      if (!entry) return point
      return onPlane ? entry.planar : entry.wall
    }
    push(replace(a, keyA)); push(replace(b, keyB)); push(replace(c, keyC))
  }
  for (const plan of plans) {
    const stations = plan.rings.length
    const width = plan.rings[0].length
    // One winding for the whole band: decide it from the first quad.
    const v00 = plan.rings[0][0]
    const v10 = plan.rings[1 % stations][0]
    const v11 = plan.rings[1 % stations][1]
    // Normal of the (v00, v10, v11) triangle, the unflipped winding below.
    const first = new Vector3().crossVectors(
      new Vector3().subVectors(v10, v00),
      new Vector3().subVectors(v11, v00),
    )
    const flip = first.dot(plan.outward) < 0
    for (let station = 0; station < stations; station += 1) {
      const next = (station + 1) % stations
      const left = plan.rings[station]
      const right = plan.rings[next]
      for (let step = 0; step < width - 1; step += 1) {
        const a0 = left[step]
        const a1 = left[step + 1]
        const b0 = right[step]
        const b1 = right[step + 1]
        if (flip) {
          push(a0); push(b1); push(b0)
          push(a0); push(a1); push(b1)
        } else {
          push(a0); push(b0); push(b1)
          push(a0); push(b1); push(a1)
        }
      }
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.computeVertexNormals()
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()
  return geometry
}

/** Douglas-Peucker on a chain, keeping each station's face frame. */
function simplifyChain(
  points: Vector3[],
  frames: Array<{ f1: Vector3; f2: Vector3 }>,
  tolerance: number,
): { points: Vector3[]; frames: Array<{ f1: Vector3; f2: Vector3 }> } {
  const count = points.length
  if (count <= 3) return { points, frames }
  const keep = new Uint8Array(count)
  keep[0] = 1
  keep[count - 1] = 1
  const toleranceSq = tolerance * tolerance
  const stack: Array<[number, number]> = [[0, count - 1]]
  const dx = new Vector3()
  const dy = new Vector3()
  const offset = new Vector3()
  const cross = new Vector3()
  while (stack.length) {
    const [first, last] = stack.pop()!
    if (last - first < 2) continue
    const a = points[first]
    const b = points[last]
    dx.subVectors(b, a)
    const lengthSq = dx.lengthSq()
    let worst = -1
    let worstDistance = toleranceSq
    for (let index = first + 1; index < last; index += 1) {
      offset.subVectors(points[index], a)
      let distanceSq: number
      if (lengthSq < 1e-12) distanceSq = offset.lengthSq()
      else {
        const t = Math.max(0, Math.min(1, offset.dot(dx) / lengthSq))
        dy.copy(a).addScaledVector(dx, t)
        cross.subVectors(points[index], dy)
        distanceSq = cross.lengthSq()
      }
      if (distanceSq > worstDistance) { worstDistance = distanceSq; worst = index }
    }
    if (worst > 0) {
      keep[worst] = 1
      stack.push([first, worst], [worst, last])
    }
  }
  const keptPoints: Vector3[] = []
  const keptFrames: Array<{ f1: Vector3; f2: Vector3 }> = []
  for (let index = 0; index < count; index += 1) {
    if (!keep[index]) continue
    keptPoints.push(points[index])
    keptFrames.push(frames[index])
  }
  return { points: keptPoints, frames: keptFrames }
}

export function buildEdgeCutter(edge: MeshEdge, kind: EdgeFeatureKind, size: number, side?: EdgeSide, angle = 45): BufferGeometry | null {
  // "Radius inward" only means a carved groove on an outside edge. On an inside
  // corner the material sits on the other side, so the same setting has to fill
  // the corner with the cove radius; subtracting there removed nothing and left
  // the edge looking untouched, which is what the inner rounding reported.
  const groove = isCove(side) && edge.convex
  // An inside corner is always filled with the corner wedge, whichever side is
  // chosen: the material sits on the other side there. An outside edge can be
  // rounded off (the default) or scooped inward with the same radius.
  // Small radii do not need 16 arc segments: the chord error of 6 segments on
  // a 0.8 mm round is under 0.004 mm and the smaller cutter makes batch CSG
  // much faster.
  const arc = edge.loop ? RING_ARC_SEGMENTS : Math.max(8, Math.min(ARC_SEGMENTS, Math.ceil(Math.sqrt(Math.max(0.1, size)) * 8)))
  const profile = edge.convex
    ? (groove ? grooveProfile(size, arc) : profilePoints(kind, size, arc, angle))
    : covePoints(kind, size, arc, angle)
  // A subtracted cutter must run past the end faces to avoid coplanar caps. An
  // added corner fill must stop exactly at the edge ends, otherwise it grows a
  // little tab beyond the corner (and overfills the measured volume).
  // These clearances are fractions of the trim, never absolute millimetres: a
  // sketch solid is stored at 1/25 mm, where a fixed 0.05 was 1.25 mm of extra
  // cutter and made every rim boolean fight the whole part.
  // A plain box now goes through the exact builder, so the boolean can keep its
  // small clearance; a big overshoot cut through thin shell walls.
  const overshoot = Math.max(1e-5, size * (edge.convex ? 0.15 : 0.002))
  const straight = straightCutter(profile, edge, overshoot)
  if (straight) return straight
  const originalPoints = edge.points
  if (originalPoints.length < 2) return null
  // Run the sweep a little past both ends of an open edge. The end caps were
  // exactly coplanar with the part's end faces, which made three-bvh-csg leave
  // open/black wedges at the corners of an inner cove. A small overshoot cuts
  // through the end face instead of relying on coplanar geometry.
  const points = [...originalPoints]
  const frames = [...edge.frames]
  if (!edge.loop) {
    const firstDir = new Vector3().subVectors(points[0], points[1]).normalize()
    const lastDir = new Vector3().subVectors(points[points.length - 1], points[points.length - 2]).normalize()
    points.unshift(points[0].clone().addScaledVector(firstDir, overshoot))
    frames.unshift({ f1: frames[0].f1.clone(), f2: frames[0].f2.clone() })
    points.push(points[points.length - 1].clone().addScaledVector(lastDir, overshoot))
    frames.push({ f1: frames[frames.length - 1].f1.clone(), f2: frames[frames.length - 1].f2.clone() })
    // A finely meshed curved edge can hold hundreds of stations. Sweeping the
    // full profile at every one of them built a 470k-vertex cutter for fifty
    // edges, and the boolean took 20 s. Drop stations that stay within a tiny
    // chord tolerance of the simplified polyline; the cut surface keeps its
    // shape and the cutter shrinks by several times.
    const tolerance = Math.max(0.004, Math.min(0.35, size * 0.08))
    const simplified = simplifyChain(points, frames, tolerance)
    points.length = 0
    points.push(...simplified.points)
    frames.length = 0
    frames.push(...simplified.frames)
  }
  // f1/f2 point away from the edge along both faces, so the profile sits in the
  // corner itself: cut it off on an outside edge, fill it on an inside corner.
  // Shift the loop profile a hair outside the part: a cutter whose legs lie
  // exactly on the top and side faces is coplanar with them, and three-bvh-csg
  // then leaves the deep radial notches seen on a chamfered cylinder rim.
  const loopSlack = edge.loop ? Math.max(1e-5, size * 0.02) : 0
  const sweepProfile = loopSlack > 0
    ? profile.map((point) => new Vector2(point.x - loopSlack, point.y - loopSlack))
    : profile
  if (edge.loop) {
    // A circular rim gets a true revolve: sweeping with per-vertex frames from
    // ExtrudeGeometry twisted the cutter and tore the part apart.
    const ring = circularRingCutter(sweepProfile, edge, loopSlack)
    if (ring) return ring
  }
  const sign = 1
  const count = sweepProfile.length
  const stations = points.length
  const positions: number[] = []
  for (let station = 0; station < stations; station += 1) {
    const origin = points[station]
    const { f1, f2 } = frames[station]
    for (const point of sweepProfile) {
      positions.push(
        origin.x + (f1.x * point.x + f2.x * point.y) * sign,
        origin.y + (f1.y * point.x + f2.y * point.y) * sign,
        origin.z + (f1.z * point.x + f2.z * point.y) * sign,
      )
    }
  }
  const indices: number[] = []
  const spans = edge.loop ? stations : stations - 1
  for (let span = 0; span < spans; span += 1) {
    const next = (span + 1) % stations
    for (let index = 0; index < count; index += 1) {
      const a = span * count + index
      const b = span * count + ((index + 1) % count)
      const c = next * count + ((index + 1) % count)
      const d = next * count + index
      indices.push(a, c, b, a, d, c)
    }
  }
  if (!edge.loop) {
    // Caps: the far triangle fan is star-shaped from the profile origin.
    const last = (stations - 1) * count
    for (let index = 1; index < count - 1; index += 1) {
      indices.push(0, index, index + 1)
      indices.push(last, last + index + 1, last + index)
    }
  }
  // The frame pair (f1, f2) faces opposite ways on inside and outside corners,
  // so the swept solid came out inside-out on inner edges: its signed volume
  // was negative and CSG then removed material instead of filling the corner.
  // Measure the signed volume and flip the winding when it is negative, so a
  // cutter is always a closed solid with outward faces.
  let signedVolume = 0
  for (let index = 0; index < indices.length; index += 3) {
    const a = indices[index] * 3
    const b = indices[index + 1] * 3
    const c = indices[index + 2] * 3
    const ax = positions[a], ay = positions[a + 1], az = positions[a + 2]
    const bx = positions[b], by = positions[b + 1], bz = positions[b + 2]
    const cx = positions[c], cy = positions[c + 1], cz = positions[c + 2]
    signedVolume += (ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx)) / 6
  }
  if (signedVolume < 0) {
    for (let index = 0; index < indices.length; index += 3) {
      const second = indices[index + 1]
      indices[index + 1] = indices[index + 2]
      indices[index + 2] = second
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  // CSG evaluates matching attribute sets, so keep the same layout as a mesh.
  geometry.setAttribute('uv', new Float32BufferAttribute(new Float32Array((positions.length / 3) * 2), 2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  geometry.computeBoundingBox()
  return geometry
}

const evaluator = new Evaluator()
evaluator.useGroups = false
// Cutting only needs position + normal. The brushes carry an empty UV set, and
// interpolating it through every triangle made each fillet/chamfer noticeably
// slower for no visible gain.
evaluator.attributes = ['position', 'normal']

/**
 * CSG can emit a coplanar copy of a face (the uncut remainder plus the cut
 * piece). Those duplicates z-fight: one triangle wins in some pixels and its
 * opposite winding shades black, which looked like large holes in the preview.
 * Weld the result and keep one triangle per vertex triple; degenerate slivers
 * are dropped at the same time.
 */
function cleanCsgGeometry(source: BufferGeometry): BufferGeometry {
  const merged = mergeVertices(source.clone(), 1e-4)
  const index = merged.getIndex()
  const position = merged.getAttribute('position')
  if (!index || !position) return merged
  merged.computeBoundingBox()
  const extent = merged.boundingBox?.getSize(new Vector3()).length() ?? 0
  // Slivers scale with the part, so the cutoff must too: a fixed 1e-7 kept
  // sub-micron triangles on an 80 mm box, and their normals shaded black
  // spikes at the corners.
  const minArea = Math.max(1e-7, (extent * 1e-3) ** 2)
  const kept: number[] = []
  const seen = new Set<string>()
  // Coplanar duplicates left by overlapping cutters can come out with opposite
  // winding. Keeping one of them picks a random side and shades that facet
  // black, which is what the dark spikes at every box corner were. Record the
  // winding and drop both halves of such a pair.
  const winding = new Map<string, string>()
  const cancelled = new Set<string>()
  const area = (a: number, b: number, c: number) => {
    const ax = position.getX(a), ay = position.getY(a), az = position.getZ(a)
    const bx = position.getX(b), by = position.getY(b), bz = position.getZ(b)
    const cx = position.getX(c), cy = position.getY(c), cz = position.getZ(c)
    const ux = bx - ax, uy = by - ay, uz = bz - az
    const vx = cx - ax, vy = cy - ay, vz = cz - az
    return Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2
  }
  const positionKey = (vertex: number) => `${Math.round(position.getX(vertex) * 1e4)}:${Math.round(position.getY(vertex) * 1e4)}:${Math.round(position.getZ(vertex) * 1e4)}`
  for (let offset = 0; offset < index.count; offset += 3) {
    const a = index.getX(offset)
    const b = index.getX(offset + 1)
    const c = index.getX(offset + 2)
    if (a === b || b === c || a === c) continue
    if (area(a, b, c) < minArea) continue
    const key = [a, b, c].sort((left, right) => left - right).join(',')
    if (seen.has(key)) continue
    seen.add(key)
    // The boolean can leave the same facet twice with different vertex indices
    // (the corner spikes on a box chamfer). Vertices are welded above, but the
    // split-attribute merge does not always pair them, so also compare actual
    // positions.
    const windingKey = `${positionKey(a)},${positionKey(b)},${positionKey(c)}`
    const geometric = [positionKey(a), positionKey(b), positionKey(c)].sort().join(',')
    if (cancelled.has(geometric)) continue
    const previous = winding.get(geometric)
    if (previous !== undefined) {
      if (previous !== windingKey) {
        cancelled.add(geometric)
        seen.add(geometric)
      }
      continue
    }
    winding.set(geometric, windingKey)
    seen.add(geometric)
    kept.push(a, b, c)
  }
  merged.setIndex(kept)
  merged.computeBoundingBox()
  merged.computeBoundingSphere()
  return merged
}

/**
 * The boolean can leave a few facets wound the wrong way where three cutters
 * overlap at a corner; they shade black and look like spikes. Walk the shared
 * edges and make every neighbour agree with its neighbour, then use the signed
 * volume to pick the outward orientation for the whole shell.
 */
function orientTriangles(geometry: BufferGeometry): BufferGeometry {
  const index = geometry.getIndex()
  const position = geometry.getAttribute('position')
  if (!index || !position) return geometry
  const triangles = index.count / 3
  const byEdge = new Map<string, number[]>()
  const key = (a: number, b: number) => (a < b ? `${a}|${b}` : `${b}|${a}`)
  for (let tri = 0; tri < triangles; tri += 1) {
    const a = index.getX(tri * 3)
    const b = index.getX(tri * 3 + 1)
    const c = index.getX(tri * 3 + 2)
    for (const [p, q] of [[a, b], [b, c], [c, a]]) {
      const id = key(p, q)
      const list = byEdge.get(id)
      if (list) list.push(tri)
      else byEdge.set(id, [tri])
    }
  }
  const flip = new Uint8Array(triangles)
  const seen = new Uint8Array(triangles)
  const directed = (tri: number, from: number, to: number) => {
    const a = index.getX(tri * 3)
    const b = index.getX(tri * 3 + 1)
    const c = index.getX(tri * 3 + 2)
    const vertices = [a, b, c]
    for (let i = 0; i < 3; i += 1) {
      if (vertices[i] === from && vertices[(i + 1) % 3] === to) return !flip[tri]
      if (vertices[i] === to && vertices[(i + 1) % 3] === from) return flip[tri] === 1
    }
    return false
  }
  for (let seed = 0; seed < triangles; seed += 1) {
    if (seen[seed]) continue
    seen[seed] = 1
    const queue = [seed]
    while (queue.length) {
      const tri = queue.pop()!
      const a = index.getX(tri * 3)
      const b = index.getX(tri * 3 + 1)
      const c = index.getX(tri * 3 + 2)
      for (const [p, q] of [[a, b], [b, c], [c, a]]) {
        for (const other of byEdge.get(key(p, q)) ?? []) {
          if (other === tri) continue
          if (!seen[other]) {
            seen[other] = 1
            // Neighbours must traverse the shared edge in opposite directions.
            if (directed(tri, p, q) === directed(other, p, q)) flip[other] = flip[other] ? 0 : 1
            queue.push(other)
          }
        }
      }
    }
  }
  const indices: number[] = []
  for (let tri = 0; tri < triangles; tri += 1) {
    const a = index.getX(tri * 3)
    const b = index.getX(tri * 3 + 1)
    const c = index.getX(tri * 3 + 2)
    if (flip[tri]) indices.push(a, c, b)
    else indices.push(a, b, c)
  }
  // Signed volume: negative means every facet points inward, so flip the lot.
  let volume = 0
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i], b = indices[i + 1], c = indices[i + 2]
    const ax = position.getX(a), ay = position.getY(a), az = position.getZ(a)
    const bx = position.getX(b), by = position.getY(b), bz = position.getZ(b)
    const cx = position.getX(c), cy = position.getY(c), cz = position.getZ(c)
    volume += ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx)
  }
  if (volume < 0) {
    for (let i = 0; i < indices.length; i += 3) {
      const second = indices[i + 1]
      indices[i + 1] = indices[i + 2]
      indices[i + 2] = second
    }
  }
  geometry.setIndex(indices)
  return geometry
}

/**
 * three-bvh-csg reads a `uv` attribute on both operands. A solid restored from
 * a saved document carries only positions, normals and an index, so add an
 * empty UV set instead of letting the whole operation fail.
 */
const brushOf = (geometry: BufferGeometry): Brush => {
  const source = geometry.clone()
  if (!source.getAttribute('uv')) {
    const count = source.getAttribute('position')?.count ?? 0
    source.setAttribute('uv', new Float32BufferAttribute(new Float32Array(count * 2), 2))
  }
  const brush = new Brush(source)
  brush.updateMatrixWorld(true)
  return brush
}

export interface EdgeShellContext {
  /** Wall thickness in geometry units. */
  thickness: number
  openTop: boolean
}

/**
 * Rebuild a hollow box exactly as a lofted shell.
 *
 * The cavity cross-section is lofted against the outer one, so the result is a
 * closed manifold even when the wall thickness equals the rounding radius (the
 * default), a case where the boolean leaves the two surfaces exactly tangent.
 */
/** Which edges of a box shell the selection covers, split by skin. */
interface BoxEdgePlan {
  outerEdges: BoxSkinEdges
  innerEdges: BoxSkinEdges
  outerAny: boolean
  innerAny: boolean
  outerCount: number
  outerInner: number
}

/** True when the whole edge is a straight line along one axis. */
function straightBoxEdge(edge: MeshEdge): { axis: 'x' | 'y' | 'z'; start: Vector3; end: Vector3 } | null {
  if (edge.loop || edge.points.length < 2) return null
  const start = edge.points[0]
  const end = edge.points[edge.points.length - 1]
  const delta = new Vector3().subVectors(end, start)
  const axes = [Math.abs(delta.x), Math.abs(delta.y), Math.abs(delta.z)]
  if (axes.filter((value) => value > 1e-4).length !== 1) return null
  const axis = axes[0] > 1e-4 ? 'x' : axes[1] > 1e-4 ? 'y' : 'z'
  const direction = delta.clone().normalize()
  for (const point of edge.points) {
    const offset = new Vector3().subVectors(point, start)
    if (offset.addScaledVector(direction, -offset.dot(direction)).length() > 1e-3) return null
  }
  return { axis, start, end }
}

/**
 * Map picked box edges (a solid box, or both skins of a hollow box) onto the
 * twelve edges of each skin. Returns null as soon as one edge is not such an
 * edge or asks for a treatment the exact loft cannot do (a cove carved into an
 * outside edge, or a roundoff of the cavity mouth), so the boolean path keeps
 * those cases.
 */
function planBoxSkinEdges(
  edges: MeshEdge[],
  outer: Box3,
  thickness: number,
  openTop: boolean,
  size: number,
  sizes: Record<string, number>,
  sides: Record<string, EdgeSide>,
): BoxEdgePlan | null {
  if (!edges.length) return null
  const inner = thickness > 1e-4
  const innerMinX = outer.min.x + thickness
  const innerMaxX = outer.max.x - thickness
  const innerMinZ = outer.min.z + thickness
  const innerMaxZ = outer.max.z - thickness
  const innerBottom = outer.min.y + (openTop ? thickness * 2 : thickness)
  // An open tray's cavity runs through the top face (its mouth); a closed shell
  // has its cavity ceiling one wall below the top.
  const innerTop = openTop ? outer.max.y : outer.max.y - thickness
  if (inner && (!(innerMaxX - innerMinX > 1e-3) || !(innerMaxZ - innerMinZ > 1e-3) || !(innerTop - innerBottom > 1e-3))) return null
  const span = Math.max(outer.max.x - outer.min.x, outer.max.y - outer.min.y, outer.max.z - outer.min.z)
  const tolerance = Math.max(1e-4, span * 1e-4)
  const near = (value: number, target: number) => Math.abs(value - target) < tolerance
  const lower = (edge: MeshEdge) => Math.min(...edge.points.map((point) => point.y))
  const upper = (edge: MeshEdge) => Math.max(...edge.points.map((point) => point.y))
  const minX = (edge: MeshEdge) => Math.min(...edge.points.map((point) => point.x))
  const maxX = (edge: MeshEdge) => Math.max(...edge.points.map((point) => point.x))
  const minZ = (edge: MeshEdge) => Math.min(...edge.points.map((point) => point.z))
  const maxZ = (edge: MeshEdge) => Math.max(...edge.points.map((point) => point.z))

  const outerEdges = sharpBoxSkin()
  const innerEdges = sharpBoxSkin()
  let outerAny = false
  let innerAny = false
  let outerCount = 0
  let outerInner = 0

  const setTop = (mask: BoxSkinEdges, index: number, radius: number) => {
    mask.top[index] = radius
  }
  const setBottom = (mask: BoxSkinEdges, index: number, radius: number) => {
    mask.bottom[index] = radius
  }
  const setVertical = (mask: BoxSkinEdges, index: number, radius: number) => {
    mask.vertical[index] = radius
  }
  // Top/bottom side index: [xMin, xMax, zMin, zMax].
  const sideIndex = (axis: 'x' | 'z', value: number, maskMin: number, maskMax: number): 0 | 1 | 2 | 3 | null => {
    if (near(value, maskMin)) return axis === 'x' ? 0 : 2
    if (near(value, maskMax)) return axis === 'x' ? 1 : 3
    return null
  }

  for (const edge of edges) {
    const line = straightBoxEdge(edge)
    if (!line) return null
    const radius = Math.max(0, sizes[edge.id] ?? size)
    if (!(radius > 1e-6)) return null
    const side = sides[edge.id]
    if (line.axis === 'y') {
      const x = line.start.x
      const z = line.start.z
      const vertical = (skin: 'outer' | 'inner') => {
        const xMin = skin === 'outer' ? outer.min.x : innerMinX
        const xMax = skin === 'outer' ? outer.max.x : innerMaxX
        const zMin = skin === 'outer' ? outer.min.z : innerMinZ
        const zMax = skin === 'outer' ? outer.max.z : innerMaxZ
        const bx = near(x, xMin) ? 0 : near(x, xMax) ? 1 : -1
        const bz = near(z, zMin) ? 0 : near(z, zMax) ? 1 : -1
        if (bx < 0 || bz < 0) return null
        return bx * 2 + bz
      }
      const outerIndex = vertical('outer')
      const innerIndex = inner ? vertical('inner') : null
      if (outerIndex !== null) {
        if (!near(lower(edge), outer.min.y) || !near(upper(edge), outer.max.y)) return null
        setVertical(outerEdges, outerIndex, radius)
        outerAny = true
        outerCount += 1
        if (side === 'inner') outerInner += 1
      } else if (innerIndex !== null) {
        // The cavity is always filled (a cove); the side choice does not change
        // that on a concave edge, so accept either.
        if (!near(lower(edge), innerBottom) || !near(upper(edge), innerTop)) return null
        setVertical(innerEdges, innerIndex, radius)
        innerAny = true
      } else return null
      continue
    }
    if (line.axis === 'x' || line.axis === 'z') {
      const y = line.start.y
      const across = line.axis === 'x' ? line.start.z : line.start.x
      const alongX = line.axis === 'x'
      const outerIndex = sideIndex(
        alongX ? 'z' : 'x',
        across,
        alongX ? outer.min.z : outer.min.x,
        alongX ? outer.max.z : outer.max.x,
      )
      const innerIndex = inner
        ? sideIndex(
          alongX ? 'z' : 'x',
          across,
          alongX ? innerMinZ : innerMinX,
          alongX ? innerMaxZ : innerMaxX,
        )
        : null
      const spansOuter = alongX
        ? near(minX(edge), outer.min.x) && near(maxX(edge), outer.max.x)
        : near(minZ(edge), outer.min.z) && near(maxZ(edge), outer.max.z)
      const spansInner = alongX
        ? near(minX(edge), innerMinX) && near(maxX(edge), innerMaxX)
        : near(minZ(edge), innerMinZ) && near(maxZ(edge), innerMaxZ)
      if (outerIndex !== null) {
        if (!spansOuter) return null
        const top = near(y, outer.max.y)
        if (!top && !near(y, outer.min.y)) return null
        if (top) setTop(outerEdges, outerIndex, radius)
        else setBottom(outerEdges, outerIndex, radius)
        outerAny = true
        outerCount += 1
        if (side === 'inner') outerInner += 1
      } else if (innerIndex !== null) {
        // Cavity mouth edges are convex: rounding them off removes material,
        // while "inner" carves the cove the user asked for. Only the cove can be
        // built by the exact loft; an untouched side (no explicit choice) takes
        // the natural side of a cavity edge.
        if (edge.convex && side !== undefined && side !== 'inner') return null
        if (!spansInner) return null
        const top = near(y, innerTop)
        const bottom = near(y, innerBottom)
        if (!top && !bottom) return null
        if (top) setTop(innerEdges, innerIndex, radius)
        else setBottom(innerEdges, innerIndex, radius)
        innerAny = true
      } else return null
      continue
    }
    return null
  }
  return { outerEdges, innerEdges, outerAny, innerAny, outerCount, outerInner }
}

/** Build the hollow box with exactly the selected skin edges treated. */
function exactShellBox(
  outer: Box3,
  context: EdgeShellContext,
  plan: BoxEdgePlan,
  kind: EdgeFeatureKind,
): BufferGeometry | null {
  const size = outer.getSize(new Vector3())
  const centre = outer.getCenter(new Vector3())
  // Outside coves are exact only when every picked outer-skin edge asks for
  // one; a mix of outer rounds and coves on the same skin is left to the
  // boolean path.
  const outerCove = plan.outerInner > 0 && plan.outerInner === plan.outerCount
  if (plan.outerInner > 0 && !outerCove) return null
  const shell = loftedShellGeometry({
    width: size.x,
    height: size.y,
    depth: size.z,
    thickness: context.thickness,
    size: 0,
    kind,
    openTop: context.openTop,
    outerEdges: plan.outerAny ? plan.outerEdges : sharpBoxSkin(),
    innerEdges: plan.innerAny ? plan.innerEdges : sharpBoxSkin(),
    outerCove,
  })
  if (!shell) return null
  shell.translate(centre.x, centre.y, centre.z)
  shell.computeBoundingBox()
  shell.computeBoundingSphere()
  return shell
}

/** How a build was carried out; the boolean path needs extra repair. */
export type EdgeFeaturePath = 'analytic-box' | 'cove-box' | 'partial-box' | 'rims-only' | 'exact-shell' | 'part-builder' | 'csg'

export interface EdgeFeatureResult {
  geometry?: BufferGeometry
  error?: 'empty' | 'too_small' | 'unsupported'
  /** Set by `applyEdgeFeatures`: which builder produced the geometry. */
  path?: EdgeFeaturePath
}

/** Chamfer or fillet one edge of a solid, returning new geometry. */
export function applyEdgeFeature(
  geometry: BufferGeometry,
  edge: MeshEdge,
  kind: EdgeFeatureKind,
  size: number,
  side?: EdgeSide,
  angle = 45,
): EdgeFeatureResult {
  if (!(size > 0.05)) return { error: 'too_small' }
  // A circular rim is a surface of revolution: move its two boundary rings
  // apart and bridge them, instead of a boolean that cost ~150 ms per hole.
  const plan = planCircularRim(edge, kind, size, side, angle, geometry)
  if (plan) {
    const rebuilt = rebuildCircularRims(geometry, [plan])
    if (rebuilt) return { geometry: shadeEdges(rebuilt, kind) }
  }
  const cutter = buildEdgeCutter(edge, kind, size, side, angle)
  if (!cutter) return { error: 'unsupported' }
  // A groove on an outside edge is carved out; a radius is cut away from a
  // convex edge and filled in on a concave one, whichever side was chosen.
  const subtract = edge.convex
  try {
    const result = evaluator.evaluate(brushOf(geometry), brushOf(cutter), subtract ? SUBTRACTION : ADDITION)
    // CSG output is non-indexed, so plain vertex normals shade every triangle
    // flat and the rounding looks faceted. Creased normals smooth the fillet
    // surface while keeping real part edges sharp.
    let shaded = cleanCsgGeometry(result.geometry)
    try {
      // A fillet wants a smooth arc; a chamfer must stay a flat face with
      // crisp border edges. Smoothing a chamfer across 50Ā° made it look lumpy.
      shaded = toCreasedNormals(shaded, kind === 'fillet' ? Math.PI / 3.6 : Math.PI / 7.2)
    } catch {
      shaded.computeVertexNormals()
    }
    shaded.computeBoundingBox()
    shaded.computeBoundingSphere()
    return { geometry: shaded }
  } catch {
    return { error: 'unsupported' }
  }
}

/** True when every vertex sits on the outer bounding box: a plain solid box. */
export function looksLikePlainBox(geometry: BufferGeometry): boolean {
  const position = geometry.getAttribute('position')
  if (!position) return false
  const box = geometry.boundingBox ?? (geometry.computeBoundingBox(), geometry.boundingBox)
  if (!box) return false
  const tolerance = Math.max(1e-4, box.getSize(new Vector3()).length() * 1e-5)
  for (let index = 0; index < position.count; index += 1) {
    const x = position.getX(index)
    const y = position.getY(index)
    const z = position.getZ(index)
    const onX = Math.abs(x - box.min.x) < tolerance || Math.abs(x - box.max.x) < tolerance
    const onY = Math.abs(y - box.min.y) < tolerance || Math.abs(y - box.max.y) < tolerance
    const onZ = Math.abs(z - box.min.z) < tolerance || Math.abs(z - box.max.z) < tolerance
    // A shell, a pocket or any other cut has vertices away from the outer box.
    if (!onX && !onY && !onZ) return false
  }
  return true
}

/**
 * Apply several edges in order; stops at the first failure. Each edge may carry
 * its own size (`sizes[edge.id]`), so one command can round a 10 mm outer edge
 * and a 3 mm inner edge at the same time.
 */
export function applyEdgeFeatures(
  geometry: BufferGeometry,
  edges: MeshEdge[],
  kind: EdgeFeatureKind,
  size: number,
  sizes: Record<string, number> = {},
  sides: Record<string, EdgeSide> = {},
  angle = 45,
  shellContext?: EdgeShellContext,
  treat: EdgeTreat = {},
): EdgeFeatureResult {
  // A drawing part knows its own exact profile: rounding every lathe corner and
  // cutting the holes one at a time is fast and stays closed, while 50 merged
  // cutters tore the worm pulley and took half a minute.
  const drawing = (geometry.userData as { drawingPart?: { kind?: string; params?: Record<string, number> } } | undefined)?.drawingPart
  if (drawing?.kind === 'wormPulley' && drawing.params) {
    const chosen = new Set(edges.map((edge) => edge.id))
    const uniform = edges.every((edge) => sizes[edge.id] === undefined || sizes[edge.id] === size)
    const all = detectEdges(geometry)
    if (edges.length > 0 && uniform && all.length === edges.length && all.every((edge) => chosen.has(edge.id))) {
      const built = buildDrawingPart('wormPulley', {
        ...drawing.params,
        edge: size,
        edgeRound: kind === 'fillet' ? 1 : 0,
      })
      return { geometry: built, path: 'part-builder' }
    }
  }
  // All twelve edges of a box: the rounded/chamfered solid is exact, so build
  // it directly instead of running twelve overlapping boolean cutters. The
  // builder only knows the OUTER rounding, so an inner cove (or a mixed pick)
  // must take the per-edge path below.
  const wantsCove = edges.some((edge) => isCove(sides[edge.id]))
  const treatAll: EdgeTreat = { ...treat, angle }
  const analyticBox = wantsCove ? null : analyticBoxRounding(edges, kind, size, looksLikePlainBox(geometry), treatAll)
  if (analyticBox) {
    return { geometry: analyticBox, path: 'analytic-box' }
  }
  // A plain box with only some edges picked is also exact: a solid box can be
  // lofted with per-side cap insets and per-corner arcs (outer) or notches
  // (inner). A boolean of several overlapping rim cutters is exactly where the
  // corners tore.
  const boxBounds = plainBoxBounds(geometry)
  if (boxBounds) {
    const plan = planBoxSkinEdges(edges, new Box3(boxBounds.min, boxBounds.max), 0, false, size, sizes, sides)
    if (plan?.outerAny && !plan.innerAny) {
      const size3 = new Vector3().subVectors(boxBounds.max, boxBounds.min)
      const allInner = edges.every((edge) => (sides[edge.id] ?? 'outer') === 'inner')
      const built = allInner
        ? coveBoxGeometry(size3.x, size3.y, size3.z, kind, plan.outerEdges)
        : wantsCove ? null : partialBoxGeometry(size3.x, size3.y, size3.z, kind, plan.outerEdges, treatAll)
      if (built) {
        const centre = new Vector3().addVectors(boxBounds.min, boxBounds.max).multiplyScalar(0.5)
        built.translate(centre.x, centre.y, centre.z)
        built.computeBoundingBox()
        built.computeBoundingSphere()
        return { geometry: built, path: allInner ? 'cove-box' : 'partial-box' }
      }
    }
  }
  let current = geometry
  // Circular rims (a bolt circle, a bore) are rounded directly: no boolean at
  // all. Everything else keeps the CSG path below.
  const planned: Array<{ edge: MeshEdge; plan: CircularRimPlan }> = []
  const rest: MeshEdge[] = []
  for (const edge of edges) {
    const own = sizes[edge.id]
    const plan = planCircularRim(edge, kind, typeof own === 'number' && own > 0 ? own : size, sides[edge.id], angle, current)
    if (plan) planned.push({ edge, plan })
    else rest.push(edge)
  }
  if (planned.length) {
    const rebuilt = rebuildCircularRims(current, planned.map((entry) => entry.plan))
    if (rebuilt) {
      // A rebuilt rim is only accepted when it is a closed manifold: a torn cap
      // (self-touching hole loops from an extrusion bridge) used to reach the
      // screen as spikes and missing faces. Falling back leaves the edge as it
      // was instead of shredding the part.
      const health = repairStats(rebuilt, 1e-3)
      if (health.degenerate === 0 && health.boundary === 0) current = rebuilt
      else {
        rest.push(...planned.map((entry) => entry.edge))
      }
    } else rest.push(...planned.map((entry) => entry.edge))
  }
  if (!rest.length) {
    if (!planned.length) return { error: 'unsupported' }
    return { geometry: shadeEdges(current, kind), path: 'rims-only' }
  }
  if (!planned.length && shellContext && shellContext.thickness > 1e-4) {
    // The shell feature told us the wall thickness, so the hollow box is a known
    // surface too: no boolean, no corner tabs. The plan maps every picked edge
    // to its skin and side, so only the marked edges are treated — marking the
    // top rim leaves the vertical corners sharp, and one cavity corner fills
    // only that corner.
    current.computeBoundingBox()
    const outer = current.boundingBox
    const plan = outer
      ? planBoxSkinEdges(rest, outer, shellContext.thickness, shellContext.openTop, size, sizes, sides)
      : null
    if (outer && plan) {
      const exact = exactShellBox(outer, shellContext, plan, kind)
      if (exact) {
        // The loft is already welded and watertight; only the winding needs a
        // pass. Running the boolean cleaner would delete the thin rim band.
        return { geometry: shadeExact(exact, kind), path: 'exact-shell' }
      }
    }
  }
  // Eight hole rims used to mean eight CSG passes over a mesh that grows after
  // every one of them, which stalled the window. Run the cutters as one solid
  // instead: every independent rim is subtracted (or filled) in a single pass.
  const subtracted: BufferGeometry[] = []
  const added: BufferGeometry[] = []
  for (const edge of rest) {
    const own = sizes[edge.id]
    const cutter = buildEdgeCutter(edge, kind, typeof own === 'number' && own > 0 ? own : size, sides[edge.id], angle)
    if (!cutter) continue
    ;(edge.convex ? subtracted : added).push(cutter)
  }
  if (!subtracted.length && !added.length) {
    if (!planned.length) return { error: 'unsupported' }
    return { geometry: shadeEdges(current, kind) }
  }
  let applied = 0
  const applyCutters = (base: BufferGeometry, cutters: BufferGeometry[], operation: typeof SUBTRACTION | typeof ADDITION): BufferGeometry => {
    if (!cutters.length) return base
    try {
      const merged = mergeCutterGeometries(cutters)
      const out = evaluator.evaluate(brushOf(base), brushOf(merged), operation).geometry
      merged.dispose()
      if (out.getAttribute('position')?.count) { applied += cutters.length; return out }
      out.dispose()
    } catch { /* try smaller groups below */ }
    if (cutters.length === 1) return base
    // A single merged boolean is fastest, but one bad cutter can make the
    // whole batch fail. Split in halves and keep applying what works, so one
    // awkward edge never blocks the other picked edges.
    const middle = Math.ceil(cutters.length / 2)
    const first = applyCutters(base, cutters.slice(0, middle), operation)
    return applyCutters(first, cutters.slice(middle), operation)
  }
  for (const [cutters, operation] of [[subtracted, SUBTRACTION], [added, ADDITION]] as const) {
    if (!cutters.length) continue
    current = applyCutters(current, cutters, operation)
    for (const cutter of cutters) cutter.dispose()
  }
  if (!applied && !planned.length) return { error: 'unsupported' }
  return { geometry: shadeEdges(current, kind, true), path: 'csg' }
}

/** One triangle soup from several cutter solids, ready for a single CSG pass. */
export function mergeCutterGeometries(cutters: BufferGeometry[]): BufferGeometry {
  const positions: number[] = []
  for (const cutter of cutters) {
    const source = cutter.index ? cutter.toNonIndexed() : cutter
    const position = source.getAttribute('position')
    for (let index = 0; index < position.count; index += 1) {
      positions.push(position.getX(index), position.getY(index), position.getZ(index))
    }
    if (source !== cutter) source.dispose()
  }
  const merged = new BufferGeometry()
  merged.setAttribute('position', new Float32BufferAttribute(positions, 3))
  merged.setAttribute('uv', new Float32BufferAttribute(new Float32Array((positions.length / 3) * 2), 2))
  merged.computeVertexNormals()
  merged.computeBoundingBox()
  merged.computeBoundingSphere()
  return merged
}

/** Creased shading for an exact, already-watertight rebuilt solid. */
function shadeExact(source: BufferGeometry, kind: EdgeFeatureKind): BufferGeometry {
  let shaded = orientTriangles(source)
  try {
    shaded = toCreasedNormals(shaded, kind === 'fillet' ? Math.PI / 3.6 : Math.PI / 7.2)
  } catch {
    shaded.computeVertexNormals()
  }
  shaded.computeBoundingBox()
  shaded.computeBoundingSphere()
  return shaded
}

/** Weld, dedupe and get back smooth fillet arcs / crisp chamfer faces. */
function shadeEdges(source: BufferGeometry, kind: EdgeFeatureKind, orient = false): BufferGeometry {
  // A rebuilt rim is already welded and watertight. Running it through the
  // boolean cleaner deleted its thinnest bands (the 96-station mouth wedges
  // zipped to a coarse bore ring) and tore holes into the countersinks. Clean
  // only real boolean output; winding repair is likewise boolean-only.
  let shaded = orient ? orientTriangles(cleanCsgGeometry(source)) : source
  try {
    shaded = toCreasedNormals(shaded, kind === 'fillet' ? Math.PI / 3.6 : Math.PI / 7.2)
  } catch {
    shaded.computeVertexNormals()
  }
  shaded.computeBoundingBox()
  shaded.computeBoundingSphere()
  return shaded
}
