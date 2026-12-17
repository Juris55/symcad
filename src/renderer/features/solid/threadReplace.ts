import { BufferGeometry, Float32BufferAttribute } from 'three'
import type { ThreadAxis } from '../thread/types'

/**
 * Smooth helical thread surfaces on round faces of an existing solid.
 *
 * The earlier CSG cutter was a polygonal helix: with many turns the step
 * budget dropped to 36 segments per turn, so on an 80 mm cylinder the cutter
 * chords were much longer than the pitch and the wall broke into vertical
 * strips. Here the cylindrical wall itself is replaced by a directly generated
 * helical surface r(θ, y), sampled finely around and along the axis. It works
 * for both outer cylinders (groove cut into the wall) and bores (ridge grown
 * into the hole), for any pitch, and produces a single clean closed mesh that
 * exports to STL without overlapping cutter parts.
 */

export interface ThreadReplacePlan {
  axis: ThreadAxis
  cx: number
  cy: number
  cz: number
  from: number
  to: number
  radius: number
  pitch: number
  depth: number
  kind: 'internal' | 'external'
}

interface Vec3 { x: number; y: number; z: number }

interface AxisFrame {
  origin: Vec3
  e1: Vec3
  e2: Vec3
  e3: Vec3
}

const dot = (a: Vec3, b: Vec3) => a.x * b.x + a.y * b.y + a.z * b.z
const sub = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z })
const cross = (a: Vec3, b: Vec3): Vec3 => ({
  x: a.y * b.z - a.z * b.y,
  y: a.z * b.x - a.x * b.z,
  z: a.x * b.y - a.y * b.x,
})
const lengthOf = (a: Vec3) => Math.hypot(a.x, a.y, a.z)
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))
const TWO_PI = Math.PI * 2

function frameOf(plan: ThreadReplacePlan): AxisFrame {
  if (plan.axis === 'x') {
    return {
      origin: { x: 0, y: plan.cy, z: plan.cz },
      e1: { x: 0, y: 1, z: 0 }, e2: { x: 0, y: 0, z: 1 }, e3: { x: 1, y: 0, z: 0 },
    }
  }
  if (plan.axis === 'z') {
    return {
      origin: { x: plan.cx, y: plan.cy, z: 0 },
      e1: { x: 1, y: 0, z: 0 }, e2: { x: 0, y: 1, z: 0 }, e3: { x: 0, y: 0, z: 1 },
    }
  }
  return {
    origin: { x: plan.cx, y: 0, z: plan.cz },
    e1: { x: 1, y: 0, z: 0 }, e2: { x: 0, y: 0, z: -1 }, e3: { x: 0, y: 1, z: 0 },
  }
}

const axialOf = (frame: AxisFrame, p: Vec3) => dot(p, frame.e3)

function planarOf(frame: AxisFrame, p: Vec3): { u: number; v: number } {
  const d = sub(p, frame.origin)
  return { u: dot(d, frame.e1), v: dot(d, frame.e2) }
}

function pointOf(frame: AxisFrame, axial: number, theta: number, radius: number): Vec3 {
  const c = Math.cos(theta) * radius
  const s = Math.sin(theta) * radius
  return {
    x: frame.origin.x + frame.e1.x * c + frame.e2.x * s + frame.e3.x * axial,
    y: frame.origin.y + frame.e1.y * c + frame.e2.y * s + frame.e3.y * axial,
    z: frame.origin.z + frame.e1.z * c + frame.e2.z * s + frame.e3.z * axial,
  }
}

function pointKey(p: Vec3, eps: number): string {
  return `${Math.round(p.x / eps)}|${Math.round(p.y / eps)}|${Math.round(p.z / eps)}`
}

/** Standard 60° ISO metric ridge height in [0, 1], one turn per unit phase. */
function ridgeHeight(phase: number): number {
  let u = phase - Math.round(phase)
  if (u < 0) u += 1
  const a = Math.abs(u)
  const CREST_HALF = 0.0625
  const ROOT_HALF = 0.4165
  if (a <= CREST_HALF) return 1
  if (a >= ROOT_HALF) return 0
  return 1 - (a - CREST_HALF) / (ROOT_HALF - CREST_HALF)
}

function angleOf(frame: AxisFrame, p: Vec3): number {
  const { u, v } = planarOf(frame, p)
  let angle = Math.atan2(v, u)
  if (angle < 0) angle += TWO_PI
  return angle
}

function sortLoopByAngle(frame: AxisFrame, points: Vec3[]): { points: Vec3[]; angles: number[] } {
  const entries = points.map((p) => ({ p, angle: angleOf(frame, p) }))
  entries.sort((a, b) => a.angle - b.angle)
  return { points: entries.map((entry) => entry.p), angles: entries.map((entry) => entry.angle) }
}

function triangleNormal(a: Vec3, b: Vec3, c: Vec3): Vec3 {
  return cross(sub(b, a), sub(c, a))
}

function pushOriented(out: number[], a: Vec3, b: Vec3, c: Vec3, direction: Vec3): void {
  const n = triangleNormal(a, b, c)
  const area2 = lengthOf(n)
  if (!(area2 > 1e-12)) return
  const flipped = dot(n, direction) < 0
  const second = flipped ? c : b
  const third = flipped ? b : c
  out.push(a.x, a.y, a.z, second.x, second.y, second.z, third.x, third.y, third.z)
}

interface LoopInfo {
  points: Vec3[]
}

function appendAll(target: number[], source: number[]): void {
  for (let i = 0; i < source.length; i += 1) target.push(source[i])
}

function extractBoundaryLoops(
  kept: number[],
  eps: number,
): LoopInfo[] {
  const coords = new Map<string, Vec3>()
  const counts = new Map<string, number>()
  const ends = new Map<string, [string, string]>()
  const keyAt = (offset: number): string => {
    const p = { x: kept[offset], y: kept[offset + 1], z: kept[offset + 2] }
    const key = pointKey(p, eps)
    if (!coords.has(key)) coords.set(key, p)
    return key
  }
  const triangleCount = Math.floor(kept.length / 9)
  for (let triangle = 0; triangle < triangleCount; triangle += 1) {
    const base = triangle * 9
    const keys = [keyAt(base), keyAt(base + 3), keyAt(base + 6)]
    for (let edge = 0; edge < 3; edge += 1) {
      const a = keys[edge]
      const b = keys[(edge + 1) % 3]
      const edgeKey = a < b ? `${a}|${b}` : `${b}|${a}`
      const count = counts.get(edgeKey) ?? 0
      counts.set(edgeKey, count + 1)
      if (count === 0) ends.set(edgeKey, [a, b])
    }
  }
  const adjacency = new Map<string, string[]>()
  const boundaryEdges = new Set<string>()
  for (const [edgeKey, count] of counts) {
    if (count % 2 === 0) continue
    boundaryEdges.add(edgeKey)
    const [a, b] = ends.get(edgeKey)!
    const listA = adjacency.get(a) ?? []
    listA.push(b)
    adjacency.set(a, listA)
    const listB = adjacency.get(b) ?? []
    listB.push(a)
    adjacency.set(b, listB)
  }
  const loops: LoopInfo[] = []
  const usedEdges = new Set<string>()
  for (const edgeKey of boundaryEdges) {
    if (usedEdges.has(edgeKey)) continue
    const [startA, startB] = ends.get(edgeKey)!
    const startEdge = startA < startB ? `${startA}|${startB}` : `${startB}|${startA}`
    const points: Vec3[] = []
    let previous = startA
    let current = startB
    usedEdges.add(startEdge)
    points.push(coords.get(startA)!)
    let closed = false
    let guard = 0
    while (guard < boundaryEdges.size + 5 && guard < 100000) {
      guard += 1
      if (current === startA) { closed = true; break }
      points.push(coords.get(current)!)
      const neighbours = (adjacency.get(current) ?? []).filter((entry) => entry !== previous)
      if (neighbours.length !== 1) { closed = false; break }
      const next = neighbours[0]
      const nextEdge = current < next ? `${current}|${next}` : `${next}|${current}`
      if (usedEdges.has(nextEdge)) { closed = false; break }
      usedEdges.add(nextEdge)
      previous = current
      current = next
    }
    if (closed && points.length >= 3) {
      loops.push({ points })
    }
  }
  return loops
}

function loopMatchesPlan(loop: LoopInfo, plan: ThreadReplacePlan, frame: AxisFrame, radialTol: number, axialTol: number): { end: 'from' | 'to' } | null {
  for (const p of loop.points) {
    const planar = planarOf(frame, p)
    const radius = Math.hypot(planar.u, planar.v)
    if (Math.abs(radius - plan.radius) > radialTol * 2) return null
    const axial = axialOf(frame, p)
    const nearFrom = Math.abs(axial - plan.from) <= axialTol * 3
    const nearTo = Math.abs(axial - plan.to) <= axialTol * 3
    if (!nearFrom && !nearTo) return null
  }
  const meanAxial = loop.points.reduce((sum, p) => sum + axialOf(frame, p), 0) / loop.points.length
  if (Math.abs(meanAxial - plan.from) <= Math.abs(meanAxial - plan.to)) {
    if (Math.abs(meanAxial - plan.from) > axialTol * 3) return null
    return { end: 'from' }
  }
  if (Math.abs(meanAxial - plan.to) > axialTol * 3) return null
  return { end: 'to' }
}

function sortedLoop(frame: AxisFrame, loop: LoopInfo): { points: Vec3[]; angles: number[] } {
  return sortLoopByAngle(frame, loop.points)
}

/**
 * Replace the cylindrical walls of the selected surfaces with smooth helical
 * thread surfaces. Returns null when the base topology is not a clean pair of
 * circular rims, so the caller can fall back to the CSG method.
 */
export function buildReplacedThreads(
  base: BufferGeometry,
  unit: number,
  plans: ThreadReplacePlan[],
): BufferGeometry | null {
  if (!plans.length) return null
  const position = base.getAttribute('position')
  if (!position) return null
  const index = base.getIndex()
  const vertexAt = (slot: number): Vec3 => {
    const i = index ? index.getX(slot) : slot
    return { x: position.getX(i), y: position.getY(i), z: position.getZ(i) }
  }
  const triangleCount = index ? Math.floor(index.count / 3) : Math.floor(position.count / 3)
  base.computeBoundingBox()
  const bbox = base.boundingBox
  if (!bbox) return null
  const diagonal = Math.hypot(bbox.max.x - bbox.min.x, bbox.max.y - bbox.min.y, bbox.max.z - bbox.min.z)
  const eps = Math.max(1e-7, diagonal * 1e-6)
  const frames = plans.map(frameOf)
  const radialTol = plans.map((plan) => Math.max(plan.radius * 0.004, 0.02 * Math.max(unit, 1e-6)))
  const axialTol = plans.map((plan) => Math.max(plan.radius * 0.004, (plan.to - plan.from) * 0.002, 0.02 * Math.max(unit, 1e-6)))

  const kept: number[] = []
  const wallTriangles = plans.map(() => 0)
  for (let triangle = 0; triangle < triangleCount; triangle += 1) {
    const a = vertexAt(triangle * 3)
    const b = vertexAt(triangle * 3 + 1)
    const c = vertexAt(triangle * 3 + 2)
    const normal = triangleNormal(a, b, c)
    const normalLength = lengthOf(normal)
    let removedPlan = -1
    if (normalLength > 1e-12) {
      for (let p = 0; p < plans.length; p += 1) {
        const plan = plans[p]
        const frame = frames[p]
        let allOnCylinder = true
        for (const vertex of [a, b, c]) {
          const planar = planarOf(frame, vertex)
          const radius = Math.hypot(planar.u, planar.v)
          const axial = axialOf(frame, vertex)
          if (Math.abs(radius - plan.radius) > radialTol[p]
            || axial < plan.from - axialTol[p] || axial > plan.to + axialTol[p]) {
            allOnCylinder = false
            break
          }
        }
        if (!allOnCylinder) continue
        const centroid = { x: (a.x + b.x + c.x) / 3, y: (a.y + b.y + c.y) / 3, z: (a.z + b.z + c.z) / 3 }
        const planar = planarOf(frame, centroid)
        const radialLength = Math.hypot(planar.u, planar.v)
        if (!(radialLength > 1e-9)) continue
        const radial = {
          x: frame.e1.x * planar.u / radialLength + frame.e2.x * planar.v / radialLength,
          y: frame.e1.y * planar.u / radialLength + frame.e2.y * planar.v / radialLength,
          z: frame.e1.z * planar.u / radialLength + frame.e2.z * planar.v / radialLength,
        }
        const axialFraction = Math.abs(dot(normal, frame.e3)) / normalLength
        const radialDot = dot(normal, radial) / normalLength
        const expected = plan.kind === 'external' ? 1 : -1
        if (axialFraction > 0.35 || radialDot * expected < 0.45) continue
        removedPlan = p
        break
      }
    }
    if (removedPlan >= 0) {
      wallTriangles[removedPlan] += 1
      continue
    }
    kept.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z)
  }
  // Every selected surface must have been found as a real cylinder wall.
  if (wallTriangles.some((count) => count === 0)) return null

  const loops = extractBoundaryLoops(kept, eps)
  if (!loops.length) return null

  const out: number[] = kept.slice()
  for (let p = 0; p < plans.length; p += 1) {
    const plan = plans[p]
    const frame = frames[p]
    let low: LoopInfo | null = null
    let high: LoopInfo | null = null
    for (const loop of loops) {
      const match = loopMatchesPlan(loop, plan, frame, radialTol[p], axialTol[p])
      if (!match) continue
      if (match.end === 'from') {
        if (!low || loop.points.length > low.points.length) low = loop
      } else if (!high || loop.points.length > high.points.length) high = loop
    }
    if (!low || !high) return null
    const lowSorted = sortedLoop(frame, low)
    const highSorted = sortedLoop(frame, high)
    const N = lowSorted.points.length
    if (N < 3 || highSorted.points.length !== N) return null
    const theta0 = lowSorted.angles[0]
    // The two rims of an extruded or turned cylinder share angular positions.
    let bestShift = 0
    for (let shift = 0; shift < N; shift += 1) {
      let worst = 0
      for (let i = 0; i < N; i += 1) {
        let delta = Math.abs(highSorted.angles[(i + shift) % N] - lowSorted.angles[i])
        if (delta > Math.PI) delta = TWO_PI - delta
        worst = Math.max(worst, delta)
      }
      if (worst < 2e-3) { bestShift = shift; break }
    }
    let aligned = false
    {
      let worst = 0
      for (let i = 0; i < N; i += 1) {
        let delta = Math.abs(highSorted.angles[(i + bestShift) % N] - lowSorted.angles[i])
        if (delta > Math.PI) delta = TWO_PI - delta
        worst = Math.max(worst, delta)
      }
      aligned = worst < 2e-3
    }
    if (!aligned) return null
    const highPoints: Vec3[] = []
    for (let i = 0; i < N; i += 1) {
      highPoints.push(highSorted.points[(i + bestShift) % N])
    }
    // The low loop must start at theta0; sorting already gives that.
    const length = plan.to - plan.from
    if (!(length > 1e-6)) return null
    const turns = length / plan.pitch
    const rows = Math.min(1200, Math.max(8, Math.ceil(turns * 10) + 1))
    const desiredM = clamp(Math.round((TWO_PI * plan.radius) / (0.9 * Math.max(unit, 1e-6))), 64, 256)
    const maxM = Math.max(48, Math.floor(160000 / (2 * rows)))
    const M = Math.min(desiredM, maxM)
    const fade = Math.min(plan.pitch * 0.65, length * 0.18)
    const grid = new Float64Array(rows * M * 3)
    const lowPoints = lowSorted.points
    for (let r = 0; r < rows; r += 1) {
      const axial = plan.from + (length * r) / (rows - 1)
      const edgeDistance = Math.min(axial - plan.from, plan.to - axial)
      const rampT = fade > 1e-9 ? clamp(edgeDistance / fade, 0, 1) : 1
      const ramp = rampT * rampT * (3 - 2 * rampT)
      for (let j = 0; j < M; j += 1) {
        const theta = theta0 + (TWO_PI * j) / M
        // Right-hand helix.
        const phase = (axial - plan.from) / plan.pitch - (theta - theta0) / TWO_PI
        const height = ridgeHeight(phase)
        const wave = plan.kind === 'external' ? 1 - height : height
        const radius = Math.max(plan.radius * 0.2, plan.radius - plan.depth * wave * ramp)
        const point = pointOf(frame, axial, theta, radius)
        if (r === 0 && j === 0) { grid[(r * M + j) * 3] = lowPoints[0].x; grid[(r * M + j) * 3 + 1] = lowPoints[0].y; grid[(r * M + j) * 3 + 2] = lowPoints[0].z } else if (r === rows - 1 && j === 0) { grid[(r * M + j) * 3] = highPoints[0].x; grid[(r * M + j) * 3 + 1] = highPoints[0].y; grid[(r * M + j) * 3 + 2] = highPoints[0].z } else { grid[(r * M + j) * 3] = point.x; grid[(r * M + j) * 3 + 1] = point.y; grid[(r * M + j) * 3 + 2] = point.z }
      }
    }
    const gridPoint = (r: number, j: number): Vec3 => {
      const offset = (r * M + ((j % M) + M) % M) * 3
      return { x: grid[offset], y: grid[offset + 1], z: grid[offset + 2] }
    }
    const wall: number[] = []
    for (let r = 0; r < rows - 1; r += 1) {
      for (let j = 0; j < M; j += 1) {
        const a = gridPoint(r, j)
        const b = gridPoint(r, j + 1)
        const c = gridPoint(r + 1, j + 1)
        const d = gridPoint(r + 1, j)
        if (plan.kind === 'external') {
          wall.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z)
          wall.push(a.x, a.y, a.z, c.x, c.y, c.z, d.x, d.y, d.z)
        } else {
          wall.push(a.x, a.y, a.z, c.x, c.y, c.z, b.x, b.y, b.z)
          wall.push(a.x, a.y, a.z, d.x, d.y, d.z, c.x, c.y, c.z)
        }
      }
    }
    appendAll(out, wall)

    const addCollar = (loopPoints: Vec3[], loopAngles: number[], row: number, endSign: 1 | -1) => {
      const finePoints: Vec3[] = []
      for (let j = 0; j < M; j += 1) finePoints.push(gridPoint(row, j))
      // Both polygons start at the same vertex (theta0) and go CCW.
      const relative: number[] = loopAngles.map((angle) => {
        let value = angle - theta0
        if (value < -1e-9) value += TWO_PI
        return value
      })
      // Keep the vertex list in increasing angular order from theta0.
      let startIndex = 0
      let smallest = Infinity
      for (let i = 0; i < relative.length; i += 1) {
        if (relative[i] < smallest) { smallest = relative[i]; startIndex = i }
      }
      const loopSeq: Vec3[] = []
      const relSeq: number[] = []
      for (let i = 0; i < N; i += 1) {
        const index = (startIndex + i) % N
        loopSeq.push(loopPoints[index])
        let angle = relative[index] - smallest
        if (i === 0) angle = 0
        relSeq.push(angle)
      }
      // Collar direction is outward from the solid along the axis.
      const direction = { x: frame.e3.x * endSign, y: frame.e3.y * endSign, z: frame.e3.z * endSign }
      const collar: number[] = []
      const coincideTol = Math.max(1e-4, plan.radius * 1e-4)
      const samePoint = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < coincideTol
      let i = 0
      let j = 0
      let guard = 0
      while ((i < N || j < M) && guard < N + M + 10) {
        guard += 1
        if (i < N && j < M) {
          if (samePoint(loopSeq[i % N], finePoints[j % M])) {
            // The rim vertex already sits on a fine grid vertex: advance the
            // fine outline without emitting a zero-area triangle.
            j += 1
            continue
          }
          if (samePoint(loopSeq[(i + 1) % N], finePoints[(j + 1) % M])) {
            // Both outlines reach the same next vertex: close the strip with
            // one triangle using the loop edge, then step both together.
            pushOriented(collar, loopSeq[i % N], finePoints[j % M], loopSeq[(i + 1) % N], direction)
            i += 1
            j += 1
            continue
          }
        }
        const nextLoop = i < N - 1 ? relSeq[i + 1] : i === N - 1 ? TWO_PI : Infinity
        const nextFine = j < M - 1 ? (TWO_PI * (j + 1)) / M : j === M - 1 ? TWO_PI : Infinity
        if (!Number.isFinite(nextLoop) && !Number.isFinite(nextFine)) break
        if (nextLoop < nextFine) {
          pushOriented(collar, loopSeq[i % N], finePoints[j % M], loopSeq[(i + 1) % N], direction)
          i += 1
        } else {
          pushOriented(collar, loopSeq[i % N], finePoints[j % M], finePoints[(j + 1) % M], direction)
          j += 1
        }
      }
      appendAll(out, collar)
    }
    addCollar(lowPoints, lowSorted.angles, 0, -1)
    // The high rim is rotated to match the low rim's angular order.
    addCollar(highPoints, lowSorted.angles, rows - 1, 1)
  }

  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(out, 3))
  geometry.computeVertexNormals()
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()
  return geometry
}
