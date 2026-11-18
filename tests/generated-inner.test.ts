import { describe, expect, it } from 'vitest'
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3, type BufferGeometry } from 'three'
import { repairStats } from '../src/renderer/features/mesh/repair'
import { buildGeneratedPart } from '../src/renderer/features/geometry/standardParts'

/** Radius of the geometry at a height band (max |x| among vertices near y). */
const radiusAt = (geometry: BufferGeometry, y: number, tolerance = 0.6): number => {
  const position = geometry.getAttribute('position')
  let radius = 0
  for (let index = 0; index < position.count; index += 1) {
    if (Math.abs(position.getY(index) - y) > tolerance) continue
    radius = Math.max(radius, Math.hypot(position.getX(index), position.getZ(index)))
  }
  return radius
}

/**
 * Generated parts (part builder) must show the same clean inner radius as the
 * disc: the rim is cut back by the radius and the wall returns to nominal at that
 * depth. The law used to be inverted — it scooped the wall below a sharp rim.
 */
describe('inner radius on generated parts', () => {
  it('cuts a cove at the box rim instead of a neck below it', () => {
    const geometry = buildGeneratedPart('box', { width: 80, height: 20, depth: 60, fillet: 0, edge: 3 }, {
      edge: '3', edgeRound: '1', edgeSide: 'inner', edgeScope: 'all',
    })
    const stats = repairStats(geometry, 1e-3)
    expect({ boundary: stats.boundary, degenerate: stats.degenerate }).toEqual({ boundary: 0, degenerate: 0 })
    geometry.computeBoundingBox()
    const box = geometry.boundingBox!
    // Rim cut back by the radius at the face, nominal at that depth.
    expect(radiusAt(geometry, box.max.y, 0.01)).toBeCloseTo(Math.hypot(37, 27), 1) // top face corner radius
    expect(radiusAt(geometry, box.max.y - 3, 0.5)).toBeCloseTo(50, 1)
    // A vertical ray 0.5 mm in from the wall hits the concave surface about
    // 2.96 mm below the face (a neck below a sharp rim would hit the face itself).
    const mesh = new Mesh(geometry, new MeshBasicMaterial({ side: DoubleSide }))
    const ray = new Raycaster(new Vector3(39.5, box.max.y + 10, 0), new Vector3(0, -1, 0))
    const hit = ray.intersectObject(mesh, false)[0]
    expect(hit).toBeDefined()
    expect(hit!.point.y).toBeCloseTo(box.max.y - Math.sqrt(9 - 0.25), 0)
  }, 120000)

  it('applies the same rim treatment to a cone', () => {
    const geometry = buildGeneratedPart('cone', { diameter: 40, topDiameter: 10, height: 20, edge: 3 }, {
      edge: '3', edgeRound: '1', edgeSide: 'inner', edgeScope: 'all',
    })
    const stats = repairStats(geometry, 1e-3)
    expect({ boundary: stats.boundary, degenerate: stats.degenerate }).toEqual({ boundary: 0, degenerate: 0 })
    geometry.computeBoundingBox()
    const box = geometry.boundingBox!
    // Nominal radii are 20 (bottom) and 5 (top); the rim is cut back by 3.
    expect(radiusAt(geometry, box.min.y, 0.01)).toBeCloseTo(17, 1)
    expect(radiusAt(geometry, box.max.y, 0.01)).toBeCloseTo(2, 1)
    // Mid-height keeps the nominal taper.
    expect(radiusAt(geometry, (box.min.y + box.max.y) / 2, 0.4)).toBeGreaterThan(11)
    expect(radiusAt(geometry, (box.min.y + box.max.y) / 2, 0.4)).toBeLessThan(15)
  }, 120000)

  it('keeps the outer rounding unchanged', () => {
    const geometry = buildGeneratedPart('box', { width: 80, height: 20, depth: 60, fillet: 0, edge: 3 }, {
      edge: '3', edgeRound: '1', edgeSide: 'outer', edgeScope: 'all',
    })
    const stats = repairStats(geometry, 1e-3)
    expect({ boundary: stats.boundary, degenerate: stats.degenerate }).toEqual({ boundary: 0, degenerate: 0 })
    geometry.computeBoundingBox()
    const box = geometry.boundingBox!
    expect(radiusAt(geometry, box.max.y, 0.01)).toBeCloseTo(Math.hypot(37, 27), 1)
    expect(radiusAt(geometry, box.max.y - 3, 0.5)).toBeCloseTo(50, 1)
  }, 120000)
})
