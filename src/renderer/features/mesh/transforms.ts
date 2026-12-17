import { Euler, Matrix4, Quaternion, Vector3, type Box3 } from 'three'
import { BED_LEVEL } from './ground'

/**
 * Position that drops a body onto the printer bed and centres it on X/Z. The
 * bed is the visible grid, not world Y = 0: grounding to the origin left every
 * "lie on the bed" command floating 10 mm above the grid. The geometry's local
 * bounding box is scaled and offset, so imported meshes with their own scale
 * still land exactly on the bed.
 */
/**
 * World-space X extent of a body's local bounding box after scale, rotation
 * (Euler XYZ in degrees) and position. A rotated part is wider along X than its
 * local box, so copy rows must use this instead of the raw box width.
 */
export function worldXBounds(
  box: Box3,
  scale: [number, number, number],
  rotation: [number, number, number],
  position: [number, number, number],
): { min: number; max: number } {
  const matrix = new Matrix4().compose(
    new Vector3(...position),
    new Quaternion().setFromEuler(new Euler(
      (rotation[0] * Math.PI) / 180,
      (rotation[1] * Math.PI) / 180,
      (rotation[2] * Math.PI) / 180,
    )),
    new Vector3(...scale),
  )
  let min = Infinity
  let max = -Infinity
  const point = new Vector3()
  for (const x of [box.min.x, box.max.x]) {
    for (const y of [box.min.y, box.max.y]) {
      for (const z of [box.min.z, box.max.z]) {
        point.set(x, y, z).applyMatrix4(matrix)
        if (point.x < min) min = point.x
        if (point.x > max) max = point.x
      }
    }
  }
  return { min, max }
}

/**
 * X centres for a row of mirrored copies to the left of the original. Every
 * copy is a reflection, so its footprint is exact and consecutive copies keep
 * the same `gap` whatever the part's rotation or offset. `gap` uses the same
 * units as `min`/`max` (scene units, where 25 = 1 mm).
 */
export function mirrorRowCentres(
  min: number,
  max: number,
  pivotX: number,
  count: number,
  gap = 2,
): number[] {
  const width = Math.max(0.5, max - min)
  const step = width + gap
  const first = min - gap + (min - pivotX)
  return Array.from({ length: Math.max(0, count - 1) }, (_, index) => first - index * step)
}

export function groundPlacement(
  box: Box3,
  scale: [number, number, number],
  position: [number, number, number],
): [number, number, number] {
  const scaleX = Math.abs(scale[0])
  const scaleY = Math.abs(scale[1])
  const scaleZ = Math.abs(scale[2])
  const centerX = ((box.min.x + box.max.x) / 2) * scaleX
  const centerZ = ((box.min.z + box.max.z) / 2) * scaleZ
  const floorY = box.min.y * scaleY + position[1]
  // Avoid returning -0 for already-centred bodies.
  const zero = (value: number) => (value === 0 ? 0 : value)
  // The lowest point goes to the bed level, which is where the grid is drawn.
  return [zero(-centerX), position[1] - floorY + BED_LEVEL, zero(-centerZ)]
}
