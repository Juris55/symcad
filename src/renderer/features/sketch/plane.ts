import type { BufferGeometry } from 'three'
import { BED_LEVEL } from '../mesh/ground'

/** Scene units per millimetre (a sketch solid is stored at 1/25 mm). */
export const SCENE_MILLIMETRES = 25

interface PlacedMesh {
  geometry: BufferGeometry
  /** Scene position; a generated part sits on the grid, not at y = 0. */
  position?: ArrayLike<number>
  /** Geometry units per millimetre: 1 for mm parts, 1/25 for sketch solids. */
  scale?: ArrayLike<number>
}

/**
 * Height of a mesh's top face above the world origin, in millimetres.
 * A new sketch plane uses it, so the next profile starts on the part.
 */
export function partTopMillimetres(mesh: PlacedMesh): number {
  mesh.geometry.computeBoundingBox()
  const box = mesh.geometry.boundingBox
  if (!box) return 0
  const scaleY = Math.abs(mesh.scale?.[1] ?? 1)
  const positionY = mesh.position?.[1] ?? 0
  const sceneTop = box.max.y * scaleY + positionY
  // Height above the bed, not above the world origin: the bed sits 10 mm low.
  return Math.max(0, Math.round((sceneTop - BED_LEVEL) * SCENE_MILLIMETRES * 100) / 100)
}
