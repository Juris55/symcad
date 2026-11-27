import { allFeatureOps, type FurnitureFeature, type FurniturePart } from './furniture'
import type { NestPlacementPro } from './nestPro'

type Point2 = [number, number]

/**
 * The joinery as laser contours.
 *
 * A laser cuts the same panel a router drills, so the visible hinge cups,
 * shelf-pin rows, dowels, handle bores, grooves and pockets must appear in the
 * laser plan instead of an empty outline. The furniture operations are already
 * the truth for the router; here they are projected onto the nested placement,
 * including the quarter turn the nester may apply.
 */
export function furnitureLaserHoles(
  features: FurnitureFeature[],
  part: FurniturePart,
  placement: NestPlacementPro,
): Point2[][] {
  const rotated = placement.rotated
  const local = (x: number, y: number): Point2 => rotated
    ? [placement.x + y, placement.y + part.width - x]
    : [placement.x + x, placement.y + y]
  const circle = (x: number, y: number, radius: number): Point2[] => {
    const segments = Math.max(12, Math.min(36, Math.round(radius * 6)))
    return Array.from({ length: segments }, (_, index) => {
      const angle = (index / segments) * Math.PI * 2
      return local(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius)
    })
  }
  const rectangle = (x: number, y: number, length: number, width: number, angle: number): Point2[] => {
    const dx = Math.cos(angle)
    const dy = Math.sin(angle)
    const half = width / 2
    return [
      local(x - dy * half, y + dx * half),
      local(x + dx * length - dy * half, y + dy * length + dx * half),
      local(x + dx * length + dy * half, y + dy * length - dx * half),
      local(x + dy * half, y - dx * half),
    ]
  }

  const holes: Point2[][] = []
  for (const op of allFeatureOps(features, part)) {
    if (op.setup !== 'top' || op.orientation !== 'vertical') continue
    if (op.kind === 'drill') {
      const radius = op.diameter / 2
      if (radius < 0.5) continue
      holes.push(circle(op.x, op.y, radius))
    } else if (op.kind === 'pocket') {
      holes.push(rectangle(op.x, op.y, op.length ?? 80, op.width ?? 40, 0))
    } else if (op.kind === 'groove' && (op.width ?? 0) > 0) {
      holes.push(rectangle(op.x, op.y, op.length ?? 100, op.width ?? op.diameter, ((op.angle ?? 0) * Math.PI) / 180))
    }
  }
  return holes
}

/** Does this nested part have the size of the Furniture part in the dialog? */
export function matchesFurniturePart(placement: NestPlacementPro, part: FurniturePart): boolean {
  const width = placement.rotated ? placement.depth : placement.width
  const height = placement.rotated ? placement.width : placement.depth
  return Math.abs(width - part.width) <= 2 && Math.abs(height - part.height) <= 2
}
