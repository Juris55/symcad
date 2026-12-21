import type { BufferGeometry } from 'three'

/**
 * Professional body inspection: mass properties, draft analysis, body compare
 * and surface-type analysis for triangle meshes. Geometry is measured in mm
 * (scale and millimetres-per-unit are applied first); results use cm², cm³
 * and mm so the numbers match the rest of the app.
 */
export type InspectAxis = 'x' | 'y' | 'z'

export interface InspectOptions {
  /** Object scale in the scene (default 1,1,1). */
  scale?: number[] | [number, number, number]
  /** Millimetres per geometry unit (default 1). */
  millimetresPerUnit?: number
}

export interface BodyMetrics {
  triangles: number
  volumeCm3: number
  areaCm2: number
  /** Volume centroid in millimetres. */
  centerOfMass: [number, number, number]
  bboxMin: [number, number, number]
  bboxMax: [number, number, number]
  bboxSize: [number, number, number]
}

interface Tri {
  a: [number, number, number]
  b: [number, number, number]
  c: [number, number, number]
  normal: [number, number, number]
  area: number
}

const AXIS_INDEX: Record<InspectAxis, 0 | 1 | 2> = { x: 0, y: 1, z: 2 }

const cross = (a: number[], b: number[]): [number, number, number] => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]

const dot = (a: number[], b: number[]): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

const sub = (a: number[], b: number[]): [number, number, number] => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]

function scaledTriangles(geometry: BufferGeometry, options: InspectOptions = {}): Tri[] {
  const position = geometry.getAttribute('position')
  if (!position || position.count < 3) return []
  const index = geometry.getIndex()
  const scale = options.scale ?? [1, 1, 1]
  const factor = options.millimetresPerUnit ?? 1
  const sx = (Math.abs(scale[0] ?? 1) || 1) * factor
  const sy = (Math.abs(scale[1] ?? 1) || 1) * factor
  const sz = (Math.abs(scale[2] ?? 1) || 1) * factor
  const at = (slot: number) => (index ? index.getX(slot) : slot)
  const vertex = (slot: number): [number, number, number] => {
    const i = at(slot)
    return [position.getX(i) * sx, position.getY(i) * sy, position.getZ(i) * sz]
  }
  const triangles = Math.floor((index ? index.count : position.count) / 3)
  const list: Tri[] = []
  for (let slot = 0; slot < triangles; slot += 1) {
    const a = vertex(slot * 3)
    const b = vertex(slot * 3 + 1)
    const c = vertex(slot * 3 + 2)
    const normal = cross(sub(b, a), sub(c, a))
    const length = Math.hypot(normal[0], normal[1], normal[2])
    const area = length / 2
    if (!Number.isFinite(length) || length < 1e-12) continue
    list.push({ a, b, c, normal: [normal[0] / length, normal[1] / length, normal[2] / length], area })
  }
  return list
}

/** Volume, surface area, centre of mass and bounding box of a mesh. */
export function bodyMetrics(geometry: BufferGeometry, options: InspectOptions = {}): BodyMetrics {
  const triangles = scaledTriangles(geometry, options)
  if (!triangles.length) {
    return {
      triangles: 0, volumeCm3: 0, areaCm2: 0,
      centerOfMass: [0, 0, 0], bboxMin: [0, 0, 0], bboxMax: [0, 0, 0], bboxSize: [0, 0, 0],
    }
  }
  const min: number[] = [Infinity, Infinity, Infinity]
  const max: number[] = [-Infinity, -Infinity, -Infinity]
  let signedVolume = 0
  let weightedX = 0
  let weightedY = 0
  let weightedZ = 0
  let area = 0
  for (const tri of triangles) {
    area += tri.area
    for (const point of [tri.a, tri.b, tri.c]) {
      for (let axis = 0; axis < 3; axis += 1) {
        min[axis] = Math.min(min[axis], point[axis])
        max[axis] = Math.max(max[axis], point[axis])
      }
    }
    const tetra = dot(tri.a, cross(tri.b, tri.c)) / 6
    signedVolume += tetra
    weightedX += ((tri.a[0] + tri.b[0] + tri.c[0]) / 4) * tetra
    weightedY += ((tri.a[1] + tri.b[1] + tri.c[1]) / 4) * tetra
    weightedZ += ((tri.a[2] + tri.b[2] + tri.c[2]) / 4) * tetra
  }
  const volume = Math.abs(signedVolume)
  const fallbackCenter: [number, number, number] = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2]
  const centerOfMass: [number, number, number] = Math.abs(signedVolume) > 1e-9
    ? [weightedX / signedVolume, weightedY / signedVolume, weightedZ / signedVolume]
    : fallbackCenter
  return {
    triangles: triangles.length,
    volumeCm3: volume / 1000,
    areaCm2: area / 100,
    centerOfMass,
    bboxMin: [min[0], min[1], min[2]],
    bboxMax: [max[0], max[1], max[2]],
    bboxSize: [max[0] - min[0], max[1] - min[1], max[2] - min[2]],
  }
}

export interface DraftResult {
  totalAreaCm2: number
  positiveAreaCm2: number
  insufficientAreaCm2: number
  undercutAreaCm2: number
  capAreaCm2: number
  positivePct: number
  insufficientPct: number
  undercutPct: number
  counts: { positive: number; insufficient: number; undercut: number; cap: number }
  minDraftDeg: number
  maxDraftDeg: number
}

/**
 * Draft analysis relative to a pull direction. Faces whose normal points along
 * the pull axis are caps (top/bottom) and are left out of the percentages.
 * Draft angle is the angle of the face to the pull axis: a vertical wall has
 * 0°, a wall that opens towards the pull side has a positive draft, and a
 * face that leans the other way is an undercut.
 */
export function draftAnalysis(
  geometry: BufferGeometry,
  pullAxis: InspectAxis,
  minAngleDeg = 1,
  options: InspectOptions = {},
): DraftResult {
  const triangles = scaledTriangles(geometry, options)
  const index = AXIS_INDEX[pullAxis]
  const minAngle = Math.max(0, Math.min(89, minAngleDeg))
  const result: DraftResult = {
    totalAreaCm2: 0, positiveAreaCm2: 0, insufficientAreaCm2: 0, undercutAreaCm2: 0, capAreaCm2: 0,
    positivePct: 0, insufficientPct: 0, undercutPct: 0,
    counts: { positive: 0, insufficient: 0, undercut: 0, cap: 0 },
    minDraftDeg: 0, maxDraftDeg: 0,
  }
  if (!triangles.length) return result
  let minDraft = Infinity
  let maxDraft = -Infinity
  let hasSide = false
  for (const tri of triangles) {
    const areaCm2 = tri.area / 100
    result.totalAreaCm2 += areaCm2
    const component = Math.max(-1, Math.min(1, tri.normal[index]))
    const draft = (Math.asin(component) * 180) / Math.PI
    if (Math.abs(draft) >= 89.5) {
      result.capAreaCm2 += areaCm2
      result.counts.cap += 1
      continue
    }
    hasSide = true
    minDraft = Math.min(minDraft, draft)
    maxDraft = Math.max(maxDraft, draft)
    if (draft >= minAngle) {
      result.positiveAreaCm2 += areaCm2
      result.counts.positive += 1
    } else if (draft >= 0) {
      result.insufficientAreaCm2 += areaCm2
      result.counts.insufficient += 1
    } else {
      result.undercutAreaCm2 += areaCm2
      result.counts.undercut += 1
    }
  }
  const sideArea = result.positiveAreaCm2 + result.insufficientAreaCm2 + result.undercutAreaCm2
  if (sideArea > 1e-12) {
    result.positivePct = (result.positiveAreaCm2 / sideArea) * 100
    result.insufficientPct = (result.insufficientAreaCm2 / sideArea) * 100
    result.undercutPct = (result.undercutAreaCm2 / sideArea) * 100
  }
  if (hasSide) {
    result.minDraftDeg = minDraft
    result.maxDraftDeg = maxDraft
  }
  return result
}

export interface BodyInput {
  geometry: BufferGeometry
  scale?: number[] | [number, number, number]
  millimetresPerUnit?: number
}

export interface BodyComparison {
  a: BodyMetrics
  b: BodyMetrics
  deltaVolumeCm3: number
  deltaAreaCm2: number
  /** Distance between the two centres of mass, mm. */
  deltaCenterMm: number
  /** Largest difference between bounding-box sizes, mm. */
  deltaBboxMm: number
  identical: boolean
}

/** Compare two bodies: same size, volume, area, centroid and bounding box. */
export function compareBodies(a: BodyInput, b: BodyInput, relativeTolerance = 1e-3): BodyComparison {
  const metricsA = bodyMetrics(a.geometry, { scale: a.scale, millimetresPerUnit: a.millimetresPerUnit })
  const metricsB = bodyMetrics(b.geometry, { scale: b.scale, millimetresPerUnit: b.millimetresPerUnit })
  const deltaVolumeCm3 = Math.abs(metricsA.volumeCm3 - metricsB.volumeCm3)
  const deltaAreaCm2 = Math.abs(metricsA.areaCm2 - metricsB.areaCm2)
  const deltaCenterMm = Math.hypot(
    metricsA.centerOfMass[0] - metricsB.centerOfMass[0],
    metricsA.centerOfMass[1] - metricsB.centerOfMass[1],
    metricsA.centerOfMass[2] - metricsB.centerOfMass[2],
  )
  const deltaBboxMm = Math.max(
    ...metricsA.bboxSize.map((value, axis) => Math.abs(value - metricsB.bboxSize[axis])),
  )
  const volumeOk = deltaVolumeCm3 <= Math.max(1e-6, relativeTolerance * Math.max(metricsA.volumeCm3, metricsB.volumeCm3))
  const areaOk = deltaAreaCm2 <= Math.max(1e-6, relativeTolerance * Math.max(metricsA.areaCm2, metricsB.areaCm2))
  const identical = volumeOk && areaOk && deltaCenterMm <= 1e-3 && deltaBboxMm <= 1e-3
  return { a: metricsA, b: metricsB, deltaVolumeCm3, deltaAreaCm2, deltaCenterMm, deltaBboxMm, identical }
}

export interface SurfaceResult {
  planarFaces: number
  curvedRegions: number
  planarTriangles: number
  curvedTriangles: number
  sharpEdges: number
  smoothEdges: number
}

interface CoplanarGroup {
  id: number
  triangles: number[]
  minBoundaryDeg: number
}

/**
 * Surface types: connected coplanar triangle groups become planar faces when
 * every neighbour meets them at a crease; groups whose neighbours continue at
 * a small angle are joined into curved regions. Sharp and smooth edges count
 * how many shared edges have a dihedral angle above 30°.
 */
export function surfaceAnalysis(geometry: BufferGeometry, options: InspectOptions = {}): SurfaceResult {
  const triangles = scaledTriangles(geometry, options)
  const result: SurfaceResult = {
    planarFaces: 0, curvedRegions: 0, planarTriangles: 0, curvedTriangles: 0, sharpEdges: 0, smoothEdges: 0,
  }
  if (!triangles.length) return result
  const key = (point: number[]) => `${Math.round(point[0] * 1000)},${Math.round(point[1] * 1000)},${Math.round(point[2] * 1000)}`
  const edgeKey = (p: number[], q: number[]) => {
    const a = key(p)
    const b = key(q)
    return a < b ? `${a}|${b}` : `${b}|${a}`
  }
  const edges = new Map<string, number[]>()
  triangles.forEach((tri, index) => {
    const points = [tri.a, tri.b, tri.c]
    for (let corner = 0; corner < 3; corner += 1) {
      const p = points[corner]
      const q = points[(corner + 1) % 3]
      const id = edgeKey(p, q)
      const list = edges.get(id) ?? []
      list.push(index)
      edges.set(id, list)
    }
  })
  const COS_COPLANAR = Math.cos((0.5 * Math.PI) / 180)
  const neighbors: Array<Array<{ triangle: number; degrees: number }>> = triangles.map(() => [])
  for (const list of edges.values()) {
    if (list.length !== 2) continue
    const [first, second] = list
    if (first === second) continue
    const n1 = triangles[first].normal
    const n2 = triangles[second].normal
    const degrees = (Math.acos(Math.max(-1, Math.min(1, dot(n1, n2)))) * 180) / Math.PI
    neighbors[first].push({ triangle: second, degrees })
    neighbors[second].push({ triangle: first, degrees })
    if (degrees > 30) result.sharpEdges += 1
    else result.smoothEdges += 1
  }
  const samePlane = (one: Tri, two: Tri): boolean => {
    if (dot(one.normal, two.normal) < COS_COPLANAR) return false
    const distance = Math.abs(dot(one.normal, sub(two.a, one.a)))
    return distance < 0.01
  }
  const groupOf = new Array<number>(triangles.length).fill(-1)
  const groups: CoplanarGroup[] = []
  for (let start = 0; start < triangles.length; start += 1) {
    if (groupOf[start] !== -1) continue
    const id = groups.length
    const members: number[] = []
    const queue = [start]
    groupOf[start] = id
    while (queue.length) {
      const current = queue.pop()!
      members.push(current)
      for (const neighbor of neighbors[current]) {
        if (groupOf[neighbor.triangle] !== -1) continue
        if (!samePlane(triangles[current], triangles[neighbor.triangle])) continue
        groupOf[neighbor.triangle] = id
        queue.push(neighbor.triangle)
      }
    }
    groups.push({ id, triangles: members, minBoundaryDeg: Infinity })
  }
  const CREASE_DEG = 30
  for (let index = 0; index < triangles.length; index += 1) {
    for (const neighbor of neighbors[index]) {
      if (groupOf[index] === groupOf[neighbor.triangle]) continue
      const own = groups[groupOf[index]]
      const other = groups[groupOf[neighbor.triangle]]
      if (own) own.minBoundaryDeg = Math.min(own.minBoundaryDeg, neighbor.degrees)
      if (other) other.minBoundaryDeg = Math.min(other.minBoundaryDeg, neighbor.degrees)
    }
  }
  const curved = new Set<number>()
  for (const group of groups) {
    if (group.minBoundaryDeg > CREASE_DEG) {
      result.planarFaces += 1
      result.planarTriangles += group.triangles.length
    } else {
      curved.add(group.id)
    }
  }
  const curvedNeighbors = new Map<number, Set<number>>()
  for (let index = 0; index < triangles.length; index += 1) {
    const own = groupOf[index]
    if (!curved.has(own)) continue
    for (const neighbor of neighbors[index]) {
      const other = groupOf[neighbor.triangle]
      if (other === own || !curved.has(other)) continue
      const set = curvedNeighbors.get(own) ?? new Set<number>()
      set.add(other)
      curvedNeighbors.set(own, set)
    }
  }
  const visited = new Set<number>()
  for (const id of curved) {
    if (visited.has(id)) continue
    result.curvedRegions += 1
    const queue = [id]
    visited.add(id)
    while (queue.length) {
      const current = queue.pop()!
      for (const neighbor of curvedNeighbors.get(current) ?? []) {
        if (visited.has(neighbor)) continue
        visited.add(neighbor)
        queue.push(neighbor)
      }
    }
  }
  result.curvedTriangles = triangles.length - result.planarTriangles
  return result
}
