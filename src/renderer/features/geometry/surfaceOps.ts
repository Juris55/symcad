import { BufferGeometry, Float32BufferAttribute } from 'three'

/**
 * Mesh-level surface tools.
 *
 * SymCad works on triangle meshes, so these tools edit triangles directly:
 * delete an outer face, replace it with a parallel plane, move it along its
 * normal, flatten the body onto a plane, or trim it with a plane.
 */
export type SurfaceOpKind = 'deleteFace' | 'replaceFace' | 'moveFace' | 'flatten' | 'trim'
export type SurfaceAxis = 'x' | 'y' | 'z'
export type SurfaceSide = 'positive' | 'negative'

export interface SurfaceOpParams {
  axis: SurfaceAxis
  /** Outer face side for delete / replace / move. */
  side: SurfaceSide
  /** Offset in millimetres for Move Face. */
  distance: number
  /** Absolute plane position (along the axis) for Replace Face and Trim Surface. */
  target: number
  /** Side to keep for Trim Surface. */
  keepSide: SurfaceSide
}

export const SURFACE_AXIS_INDEX: Record<SurfaceAxis, number> = { x: 0, y: 1, z: 2 }

export interface SurfaceBounds {
  min: [number, number, number]
  max: [number, number, number]
}

/** Bounding box of a geometry in local coordinates (millimetres). */
export function surfaceBounds(geometry: BufferGeometry): SurfaceBounds {
  if (!geometry.boundingBox) geometry.computeBoundingBox()
  const box = geometry.boundingBox
  if (!box) return { min: [0, 0, 0], max: [0, 0, 0] }
  return {
    min: [box.min.x, box.min.y, box.min.z],
    max: [box.max.x, box.max.y, box.max.z],
  }
}

function readPositions(geometry: BufferGeometry): number[] {
  const readable = geometry.index ? geometry.toNonIndexed() : geometry
  const attribute = readable.getAttribute('position')
  const positions = attribute ? Array.from(attribute.array as ArrayLike<number>) : []
  if (readable !== geometry) readable.dispose()
  return positions
}

function buildGeometry(positions: number[]): BufferGeometry {
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.computeVertexNormals()
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()
  return geometry
}

function axisRange(positions: number[], axis: number): { min: number; max: number } {
  let min = Infinity
  let max = -Infinity
  for (let index = axis; index < positions.length; index += 3) {
    const value = positions[index]
    if (value < min) min = value
    if (value > max) max = value
  }
  return { min, max }
}

function planeTolerance(min: number, max: number): number {
  return Math.max(1e-4, (max - min) * 1e-4)
}

/** Move every vertex of the chosen outer face to the destination along the axis. */
function shiftFace(positions: number[], axisIndex: number, side: SurfaceSide, destination: number): number[] {
  const { min, max } = axisRange(positions, axisIndex)
  const extreme = side === 'positive' ? max : min
  const tolerance = planeTolerance(min, max)
  const minThickness = Math.max(1e-3, (max - min) * 1e-4)
  if (side === 'positive' ? destination <= min + minThickness : destination >= max - minThickness) {
    throw new Error('surface: face would cross the opposite side')
  }
  if (Math.abs(destination - extreme) <= 1e-9) return positions.slice()
  const next = positions.slice()
  for (let index = 0; index < next.length; index += 3) {
    if (Math.abs(next[index + axisIndex] - extreme) <= tolerance) {
      next[index + axisIndex] = destination
    }
  }
  return next
}

/** Delete the triangles of the chosen outer planar face; the body becomes open. */
function deleteFace(positions: number[], axisIndex: number, side: SurfaceSide): number[] {
  const { min, max } = axisRange(positions, axisIndex)
  const extreme = side === 'positive' ? max : min
  const tolerance = planeTolerance(min, max)
  const next: number[] = []
  let removed = 0
  const onPlane = (index: number) => Math.abs(positions[index + axisIndex] - extreme) <= tolerance
  for (let triangle = 0; triangle + 9 <= positions.length; triangle += 9) {
    if (onPlane(triangle) && onPlane(triangle + 3) && onPlane(triangle + 6)) {
      removed += 1
      continue
    }
    for (let offset = 0; offset < 9; offset += 1) next.push(positions[triangle + offset])
  }
  if (removed === 0) throw new Error('surface: no planar face found on that side')
  if (next.length === 0) throw new Error('surface: the face is the whole body')
  return next
}

/** Flatten the body onto a plane through the middle of the chosen axis. */
function flattenSurface(positions: number[], axisIndex: number): number[] {
  const { min, max } = axisRange(positions, axisIndex)
  const middle = (min + max) / 2
  const next = positions.slice()
  for (let index = 0; index < next.length; index += 3) next[index + axisIndex] = middle
  return next
}

/** Clip triangles against a plane and keep the chosen side. */
function trimSurface(positions: number[], axisIndex: number, plane: number, keepSide: SurfaceSide): number[] {
  const { min, max } = axisRange(positions, axisIndex)
  if (plane <= min || plane >= max) throw new Error('surface: the trim plane is outside the body')
  const sign = keepSide === 'positive' ? 1 : -1
  const distance = (value: number) => (value - plane) * sign
  const next: number[] = []
  const vertexAt = (triangle: number, corner: number): [number, number, number] => [
    positions[triangle + corner * 3],
    positions[triangle + corner * 3 + 1],
    positions[triangle + corner * 3 + 2],
  ]
  for (let triangle = 0; triangle + 9 <= positions.length; triangle += 9) {
    const points = [vertexAt(triangle, 0), vertexAt(triangle, 1), vertexAt(triangle, 2)]
    const distances = points.map((point) => distance(point[axisIndex]))
    const inside = distances.map((value) => value >= 0)
    if (inside.every(Boolean)) {
      next.push(...points[0], ...points[1], ...points[2])
      continue
    }
    if (!inside.some(Boolean)) continue
    const polygon: Array<[number, number, number]> = []
    const pushPoint = (point: [number, number, number]) => {
      const last = polygon[polygon.length - 1]
      if (!last || last[0] !== point[0] || last[1] !== point[1] || last[2] !== point[2]) polygon.push(point)
    }
    for (let edge = 0; edge < 3; edge += 1) {
      const current = points[edge]
      const following = points[(edge + 1) % 3]
      const dCurrent = distances[edge]
      const dFollowing = distances[(edge + 1) % 3]
      if (dCurrent >= 0) pushPoint(current)
      if ((dCurrent >= 0) !== (dFollowing >= 0)) {
        const t = dCurrent / (dCurrent - dFollowing)
        const point: [number, number, number] = [
          current[0] + (following[0] - current[0]) * t,
          current[1] + (following[1] - current[1]) * t,
          current[2] + (following[2] - current[2]) * t,
        ]
        point[axisIndex] = plane
        pushPoint(point)
      }
    }
    const first = polygon[0]
    const last = polygon[polygon.length - 1]
    if (polygon.length > 1 && first[0] === last[0] && first[1] === last[1] && first[2] === last[2]) polygon.pop()
    for (let corner = 1; corner + 1 < polygon.length; corner += 1) {
      next.push(...polygon[0], ...polygon[corner], ...polygon[corner + 1])
    }
  }
  if (next.length === 0) throw new Error('surface: the trim removes the whole body')
  return next
}

/** Apply one surface operation and return the new geometry. */
export function applySurfaceOp(geometry: BufferGeometry, kind: SurfaceOpKind, params: SurfaceOpParams): BufferGeometry {
  const axisIndex = SURFACE_AXIS_INDEX[params.axis]
  const positions = readPositions(geometry)
  if (positions.length < 9) throw new Error('surface: empty geometry')
  switch (kind) {
    case 'deleteFace':
      return buildGeometry(deleteFace(positions, axisIndex, params.side))
    case 'replaceFace':
      if (!Number.isFinite(params.target)) throw new Error('surface: invalid number')
      return buildGeometry(shiftFace(positions, axisIndex, params.side, params.target))
    case 'moveFace': {
      if (!Number.isFinite(params.distance)) throw new Error('surface: invalid number')
      const range = axisRange(positions, axisIndex)
      const extreme = params.side === 'positive' ? range.max : range.min
      const delta = params.side === 'positive' ? params.distance : -params.distance
      return buildGeometry(shiftFace(positions, axisIndex, params.side, extreme + delta))
    }
    case 'flatten':
      return buildGeometry(flattenSurface(positions, axisIndex))
    case 'trim':
      if (!Number.isFinite(params.target)) throw new Error('surface: invalid number')
      return buildGeometry(trimSurface(positions, axisIndex, params.target, params.keepSide))
  }
}
