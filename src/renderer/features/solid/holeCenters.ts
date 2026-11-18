import type { SketchEntity, SketchPlane } from '../sketch/types'
import type { HoleCenter } from './features'

/**
 * Turns a sketch into hole positions.
 *
 * A sketched circle is a hole: its centre is the position and its diameter the
 * size, which is how a plate gets "these four M8 holes" without typing every
 * coordinate. Sketch points work the same way but take the command's diameter.
 *
 * The sketch is 2D on a working plane; holes are drilled along +Y, so the top
 * (XZ) plane maps straight onto X/Z. Sketches on the other planes are still
 * projected X→X and Y→Z, which is what a user drawing on the front face means.
 */
export function sketchPlaneToPart(plane: SketchPlane, point: { x: number; y: number }): { x: number; z: number } {
  if (plane === 'xz') return { x: point.x, z: -point.y }
  return { x: point.x, z: point.y }
}

export function holeCentersFromSketch(entities: SketchEntity[], plane: SketchPlane): HoleCenter[] {
  const centers: HoleCenter[] = []
  for (const entity of entities) {
    if (entity.construction) continue
    if (entity.kind === 'circle') {
      const { x, z } = sketchPlaneToPart(plane, entity.center)
      centers.push({ x, z, diameter: Math.round(entity.radius * 2000) / 1000 })
    } else if (entity.kind === 'point') {
      const { x, z } = sketchPlaneToPart(plane, entity.at)
      centers.push({ x, z })
    }
  }
  return centers
}
