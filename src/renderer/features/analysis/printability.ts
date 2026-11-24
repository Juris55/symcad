import { BufferGeometry, Euler, Vector3 } from 'three'

/**
 * 3D-print orientation analysis.
 *
 * A face that points more than 45° below horizontal needs support. Rotating the
 * part changes which faces those are, so the best of a set of candidate
 * orientations is the one with the least overhanging area that still has enough
 * bed contact.
 */
export interface PrintOrientation {
  /** Rotation added to the body, degrees around X/Y/Z. */
  rotation: [number, number, number]
  /** Downward-facing area in mm². */
  overhangArea: number
  totalArea: number
  overhangFraction: number
  /** Area lying on the build plate, mm². */
  bedArea: number
  /** Part height along Y after rotation, mm. */
  height: number
  /** Lower is better: overhang fraction plus a stability penalty. */
  score: number
}

interface Triangle { a: number[]; b: number[]; c: number[] }

function trianglesOf(geometry: BufferGeometry): Triangle[] {
  const source = geometry.getIndex() ? geometry.toNonIndexed() : geometry
  const attribute = source.getAttribute('position')
  const list: Triangle[] = []
  for (let index = 0; index + 2 < attribute.count; index += 3) {
    list.push({
      a: [attribute.getX(index), attribute.getY(index), attribute.getZ(index)],
      b: [attribute.getX(index + 1), attribute.getY(index + 1), attribute.getZ(index + 1)],
      c: [attribute.getX(index + 2), attribute.getY(index + 2), attribute.getZ(index + 2)],
    })
  }
  if (source !== geometry) source.dispose()
  return list
}

export function analyzePrintOrientation(geometry: BufferGeometry, rotation: [number, number, number] = [0, 0, 0]): PrintOrientation {
  const triangles = trianglesOf(geometry)
  const matrix = new Euler(
    (rotation[0] * Math.PI) / 180,
    (rotation[1] * Math.PI) / 180,
    (rotation[2] * Math.PI) / 180,
  )
  let overhangArea = 0
  let totalArea = 0
  let bedArea = 0
  let minY = Infinity
  let maxY = -Infinity
  const transformed = triangles.map((triangle) => {
    const points = [triangle.a, triangle.b, triangle.c].map((point) => new Vector3(point[0], point[1], point[2]).applyEuler(matrix))
    for (const point of points) {
      minY = Math.min(minY, point.y)
      maxY = Math.max(maxY, point.y)
    }
    return points
  })
  for (const points of transformed) {
    const [a, b, c] = points
    const ux = b.x - a.x, uy = b.y - a.y, uz = b.z - a.z
    const vx = c.x - a.x, vy = c.y - a.y, vz = c.z - a.z
    const nx = uy * vz - uz * vy
    const ny = uz * vx - ux * vz
    const nz = ux * vy - uy * vx
    const area = Math.hypot(nx, ny, nz) / 2
    if (!area) continue
    totalArea += area
    const normalY = ny / (area * 2)
    if (normalY < -Math.cos((45 * Math.PI) / 180)) overhangArea += area
    if (normalY < -0.95 && Math.abs(b.y - minY) < 0.4) bedArea += area
  }
  const fraction = totalArea > 0 ? overhangArea / totalArea : 1
  const height = Number.isFinite(minY) ? maxY - minY : 0
  return {
    rotation,
    overhangArea,
    totalArea,
    overhangFraction: fraction,
    bedArea,
    height,
    score: fraction + (bedArea < 1 ? 0.25 : 0) + height / 10000,
  }
}

/** The six quarter-turn orientations plus 45° tilts, best first. */
export function recommendOrientations(geometry: BufferGeometry): PrintOrientation[] {
  const candidates: Array<[number, number, number]> = [[0, 0, 0]]
  for (const x of [0, 45, 90, 135, 180, 225, 270, 315]) {
    candidates.push([x, 0, 0])
    candidates.push([0, 0, x])
    candidates.push([x, 0, 45])
  }
  const seen = new Set<string>()
  const results: PrintOrientation[] = []
  for (const rotation of candidates) {
    const key = rotation.join(',')
    if (seen.has(key)) continue
    seen.add(key)
    results.push(analyzePrintOrientation(geometry, rotation))
  }
  return results.sort((first, second) => first.score - second.score)
}

/** Best orientation for printing without supports. */
export function bestPrintOrientation(geometry: BufferGeometry): PrintOrientation {
  return recommendOrientations(geometry)[0]
}
