import { BufferGeometry, Float32BufferAttribute, Vector3 } from 'three'

/**
 * Free-form surfacing.
 *
 * A bicubic B-spline patch plus a lofted solid builder with a smooth (quintic)
 * radius profile. These are the shapes that extrusion and fillet cannot make:
 * an ergonomic grip or a fairing with continuous curvature. `surfaceReport`
 * measures the normal angle and curvature jump so the continuity claim can be
 * checked instead of assumed.
 */
export type ControlGrid = number[][][]

function knots(count: number, degree: number): number[] {
  const total = count + degree + 1
  const list: number[] = []
  const inner = total - 2 * (degree + 1)
  for (let index = 0; index < total; index += 1) {
    if (index <= degree) list.push(0)
    else if (index >= total - degree - 1) list.push(1)
    else list.push((index - degree) / (inner + 1))
  }
  return list
}

function basis(index: number, degree: number, t: number, knot: number[]): number {
  if (degree === 0) {
    const last = knot[knot.length - 1]
    if (t >= knot[index] && t < knot[index + 1]) return 1
    if (t === last && knot[index + 1] === last && t >= knot[index]) return 1
    return 0
  }
  const firstDenominator = knot[index + degree] - knot[index]
  const secondDenominator = knot[index + degree + 1] - knot[index + 1]
  const first = firstDenominator > 1e-12 ? ((t - knot[index]) / firstDenominator) * basis(index, degree - 1, t, knot) : 0
  const second = secondDenominator > 1e-12 ? ((knot[index + degree + 1] - t) / secondDenominator) * basis(index + 1, degree - 1, t, knot) : 0
  return first + second
}

/** Evaluate a bicubic B-spline patch at (u, v) in 0…1. */
export function evaluatePatch(grid: ControlGrid, u: number, v: number): number[] {
  const rows = grid.length
  const columns = grid[0]?.length ?? 0
  if (rows < 4 || columns < 4) throw new Error('A bicubic patch needs a 4×4 control grid.')
  const degree = 3
  const knotU = knots(columns, degree)
  const knotV = knots(rows, degree)
  const point = [0, 0, 0]
  for (let row = 0; row < rows; row += 1) {
    const bv = basis(row, degree, Math.min(1, Math.max(0, v)), knotV)
    if (!bv) continue
    for (let column = 0; column < columns; column += 1) {
      const bu = basis(column, degree, Math.min(1, Math.max(0, u)), knotU)
      if (!bu) continue
      const weight = bu * bv
      const control = grid[row][column]
      point[0] += control[0] * weight
      point[1] += control[1] * weight
      point[2] += control[2] * weight
    }
  }
  return point
}

/**
 * Quintic Hermite rows between two sections, matching position, tangent and
 * curvature at both ends (G2). Without the curvature vectors it reduces to a
 * smooth G1 blend.
 */
export function blendRows(
  start: number[][],
  end: number[][],
  startTangent: number[][],
  endTangent: number[][],
  startCurvature: number[][] = [],
  endCurvature: number[][] = [],
  steps = 6,
): number[][][] {
  const rows: number[][][] = []
  for (let step = 0; step <= steps; step += 1) {
    const t = step / steps
    const h0 = 1 - 10 * t ** 3 + 15 * t ** 4 - 6 * t ** 5
    const h1 = t - 6 * t ** 3 + 8 * t ** 4 - 3 * t ** 5
    const h2 = (t ** 2) / 2 - (3 * t ** 3) / 2 + (3 * t ** 4) / 2 - (t ** 5) / 2
    const h3 = 10 * t ** 3 - 15 * t ** 4 + 6 * t ** 5
    const h4 = -(4 * t ** 3) + 7 * t ** 4 - 3 * t ** 5
    const h5 = (t ** 3) / 2 - t ** 4 + (t ** 5) / 2
    rows.push(start.map((point, index) => [0, 1, 2].map((axis) => (
      h0 * point[axis]
      + h1 * (startTangent[index]?.[axis] ?? 0)
      + h2 * (startCurvature[index]?.[axis] ?? 0)
      + h3 * (end[index]?.[axis] ?? 0)
      + h4 * (endTangent[index]?.[axis] ?? 0)
      + h5 * (endCurvature[index]?.[axis] ?? 0)
    )) as number[]))
  }
  return rows
}

const normalAt = (grid: ControlGrid, u: number, v: number): Vector3 => {
  const delta = 0.01
  const du = new Vector3(...evaluatePatch(grid, Math.min(1, u + delta), v))
    .sub(new Vector3(...evaluatePatch(grid, Math.max(0, u - delta), v)))
  const dv = new Vector3(...evaluatePatch(grid, u, Math.min(1, v + delta)))
    .sub(new Vector3(...evaluatePatch(grid, u, Math.max(0, v - delta))))
  return du.cross(dv).normalize()
}

/**
 * Largest normal angle between neighbouring samples (degrees) and the largest
 * change of curvature magnitude between neighbouring rows (1/mm). A G2 blend
 * keeps both small across the seam.
 */
export function surfaceReport(grid: ControlGrid, samples = 12): { maxNormalAngle: number; maxCurvatureJump: number } {
  let maxNormalAngle = 0
  let maxCurvatureJump = 0
  const previousCurvature: number[] = []
  const delta = 0.02
  for (let row = 0; row <= samples; row += 1) {
    const v = row / samples
    const curvature: number[] = []
    let previousNormal: Vector3 | null = null
    for (let column = 0; column <= samples; column += 1) {
      const u = column / samples
      const normal = normalAt(grid, u, v)
      if (previousNormal) {
        maxNormalAngle = Math.max(maxNormalAngle, (Math.acos(Math.min(1, Math.max(-1, normal.dot(previousNormal)))) * 180) / Math.PI)
      }
      previousNormal = normal
      const ahead = new Vector3(...evaluatePatch(grid, Math.min(1, u + delta), v))
      const behind = new Vector3(...evaluatePatch(grid, Math.max(0, u - delta), v))
      const here = new Vector3(...evaluatePatch(grid, u, v))
      const magnitude = ahead.add(behind).sub(here.multiplyScalar(2)).length() / (delta * delta)
      curvature.push(magnitude)
      if (row > 0) maxCurvatureJump = Math.max(maxCurvatureJump, Math.abs(magnitude - (previousCurvature[column] ?? magnitude)))
    }
    previousCurvature.splice(0, previousCurvature.length, ...curvature)
  }
  return { maxNormalAngle, maxCurvatureJump }
}

export interface SurfacePatchOptions {
  uSegments?: number
  vSegments?: number
  /** Solid thickness in millimetres; 0 returns an open surface. */
  thickness?: number
}

/** Mesh a bicubic patch, optionally thickening it into a solid. */
export function buildSurfacePatch(grid: ControlGrid, options: SurfacePatchOptions = {}): BufferGeometry {
  const uSegments = Math.max(4, options.uSegments ?? 24)
  const vSegments = Math.max(4, options.vSegments ?? 24)
  const thickness = Math.max(0, options.thickness ?? 0)
  const half = thickness / 2
  const points: number[][] = []
  const normals: number[][] = []
  for (let row = 0; row <= vSegments; row += 1) {
    for (let column = 0; column <= uSegments; column += 1) {
      const u = column / uSegments
      const v = row / vSegments
      const point = evaluatePatch(grid, u, v)
      const normal = normalAt(grid, u, v)
      points.push(point)
      normals.push([normal.x, normal.y, normal.z])
    }
  }
  const index = (row: number, column: number) => row * (uSegments + 1) + column
  const positions: number[] = []
  const pushVertex = (point: number[], normal: number[], offset: number) => {
    positions.push(point[0] + normal[0] * offset, point[1] + normal[1] * offset, point[2] + normal[2] * offset)
  }
  const quad = (a: number, b: number, c: number, d: number, offset: number, flip: boolean) => {
    const order = flip ? [a, d, c, a, c, b] : [a, b, c, a, c, d]
    for (const vertex of order) {
      pushVertex(points[vertex], normals[vertex], offset)
    }
  }
  const offset = half > 0 ? half : 0
  for (let row = 0; row < vSegments; row += 1) {
    for (let column = 0; column < uSegments; column += 1) {
      const a = index(row, column)
      const b = index(row, column + 1)
      const c = index(row + 1, column + 1)
      const d = index(row + 1, column)
      quad(a, b, c, d, offset, false)
      if (thickness > 0) quad(a, b, c, d, -offset, true)
    }
  }
  if (thickness > 0) {
    // Side walls close the shell along the four patch boundaries.
    const wall = (from: number, to: number, offsetA: number, offsetB: number) => {
      pushVertex(points[from], normals[from], offsetA)
      pushVertex(points[to], normals[to], offsetA)
      pushVertex(points[to], normals[to], offsetB)
      pushVertex(points[from], normals[from], offsetA)
      pushVertex(points[to], normals[to], offsetB)
      pushVertex(points[from], normals[from], offsetB)
    }
    for (let column = 0; column < uSegments; column += 1) {
      wall(index(0, column), index(0, column + 1), offset, -offset)
      wall(index(vSegments, column + 1), index(vSegments, column), offset, -offset)
    }
    for (let row = 0; row < vSegments; row += 1) {
      wall(index(row + 1, 0), index(row, 0), offset, -offset)
      wall(index(row, uSegments), index(row + 1, uSegments), offset, -offset)
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.computeVertexNormals()
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()
  return geometry
}

export interface HandleOptions {
  length?: number
  radius?: number
  bulge?: number
  wall?: number
  /** 0 = straight grip, 1 = curved ergonomic grip. */
  curvature?: number
}

/**
 * Ergonomic handle: a lofted grip whose radius and spine follow a quintic
 * smooth profile, so the surface has no curvature break along its length.
 */
export function buildErgonomicHandle(options: HandleOptions = {}): BufferGeometry {
  const length = Math.max(20, options.length ?? 120)
  const radius = Math.max(4, options.radius ?? 16)
  const bulge = Math.max(0, options.bulge ?? 0.18)
  const curvature = Math.min(1.5, Math.max(0, options.curvature ?? 0.8))
  const sections = 26
  const around = 32
  const points: number[][] = []
  const ringIndex = (section: number, angle: number) => section * around + angle
  const smooth = (t: number) => t * t * t * (t * (t * 6 - 15) + 10)
  for (let section = 0; section <= sections; section += 1) {
    const t = section / sections
    const swell = 1 + bulge * Math.sin(Math.PI * t) ** 2
    const centreY = curvature * radius * 0.8 * (smooth(t) - 0.5)
    const centreZ = curvature * radius * 0.25 * Math.sin(Math.PI * t)
    for (let angle = 0; angle < around; angle += 1) {
      const theta = (angle / around) * Math.PI * 2
      points.push([
        -length / 2 + length * t,
        centreY + Math.cos(theta) * radius * swell * 0.85,
        centreZ + Math.sin(theta) * radius * swell,
      ])
    }
  }
  const positions: number[] = []
  const push = (a: number, b: number, c: number) => {
    for (const index of [a, b, c]) positions.push(points[index][0], points[index][1], points[index][2])
  }
  for (let section = 0; section < sections; section += 1) {
    for (let angle = 0; angle < around; angle += 1) {
      const next = (angle + 1) % around
      const a = ringIndex(section, angle)
      const b = ringIndex(section, next)
      const c = ringIndex(section + 1, next)
      const d = ringIndex(section + 1, angle)
      push(a, c, b)
      push(a, d, c)
    }
  }
  const firstCentre = points.length
  const lastCentre = firstCentre + 1
  const firstAverage = [0, 0, 0]
  const lastAverage = [0, 0, 0]
  for (let section of [0, sections]) {
    for (let angle = 0; angle < around; angle += 1) {
      const point = points[ringIndex(section, angle)]
      const target = section === 0 ? firstAverage : lastAverage
      target[0] += point[0] / around
      target[1] += point[1] / around
      target[2] += point[2] / around
    }
  }
  points.push(firstAverage, lastAverage)
  for (let angle = 0; angle < around; angle += 1) {
    const next = (angle + 1) % around
    push(firstCentre, ringIndex(0, next), ringIndex(0, angle))
    push(lastCentre, ringIndex(sections, angle), ringIndex(sections, next))
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.computeVertexNormals()
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()
  return geometry
}
