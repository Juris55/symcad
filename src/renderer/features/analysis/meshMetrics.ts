import type { BufferGeometry } from 'three'

export interface MeshPhysicalMetrics {
  triangles: number
  /** Signed-volume magnitude in cubic centimetres. */
  volumeCm3: number
  /** Surface area in square centimetres. */
  areaCm2: number
}

/**
 * Volume and surface area of a triangle mesh in real millimetres, taking the
 * mesh object's scale and the scene's millimetres-per-unit into account.
 * Translation and rotation do not affect the result.
 */
export function meshPhysicalMetrics(
  geometry: BufferGeometry,
  scale: [number, number, number] | number[],
  mmPerSceneUnit = 25,
): MeshPhysicalMetrics {
  const position = geometry.getAttribute('position')
  const index = geometry.getIndex()
  const triangles = Math.floor((index ? index.count : position ? position.count : 0) / 3)
  if (!position || triangles === 0) return { triangles: 0, volumeCm3: 0, areaCm2: 0 }
  const sx = Math.abs(scale[0] ?? 1) * mmPerSceneUnit
  const sy = Math.abs(scale[1] ?? 1) * mmPerSceneUnit
  const sz = Math.abs(scale[2] ?? 1) * mmPerSceneUnit
  const at = (slot: number) => (index ? index.getX(slot) : slot)
  let volume = 0
  let area = 0
  const ax = { x: 0, y: 0, z: 0 }
  for (let triangle = 0; triangle < triangles; triangle += 1) {
    const ia = at(triangle * 3)
    const ib = at(triangle * 3 + 1)
    const ic = at(triangle * 3 + 2)
    ax.x = position.getX(ia) * sx; ax.y = position.getY(ia) * sy; ax.z = position.getZ(ia) * sz
    const bx = position.getX(ib) * sx, by = position.getY(ib) * sy, bz = position.getZ(ib) * sz
    const cx = position.getX(ic) * sx, cy = position.getY(ic) * sy, cz = position.getZ(ic) * sz
    volume += (ax.x * (by * cz - bz * cy) + ax.y * (bz * cx - bx * cz) + ax.z * (bx * cy - by * cx)) / 6
    const ux = bx - ax.x, uy = by - ax.y, uz = bz - ax.z
    const vx = cx - ax.x, vy = cy - ax.y, vz = cz - ax.z
    const nx = uy * vz - uz * vy
    const ny = uz * vx - ux * vz
    const nz = ux * vy - uy * vx
    area += 0.5 * Math.hypot(nx, ny, nz)
  }
  return {
    triangles,
    volumeCm3: Math.abs(volume) / 1000,
    areaCm2: area / 100,
  }
}

/** Mass in grams from a volume in cm³ and a density in g/cm³. */
export function massGrams(volumeCm3: number, density: number | undefined): number | undefined {
  if (!density || !Number.isFinite(density) || density <= 0) return undefined
  return volumeCm3 * density
}
