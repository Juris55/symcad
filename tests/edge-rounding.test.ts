import { describe, expect, it } from 'vitest'
import { BufferGeometry, ExtrudeGeometry, Shape } from 'three'
import { applyEdgeFeature, detectEdges } from '../src/renderer/features/solid/edges'

/**
 * Edge rounding is measured by volume: a fillet of radius r along an edge of
 * length L removes (1 - π/4)·r²·L from an outside corner and adds exactly the
 * same amount to an inside corner. Anything else means the corner profile was
 * placed in the wrong wedge, which is what made inner roundings look untouched.
 */
function lShape(): ExtrudeGeometry {
  const shape = new Shape()
  shape.moveTo(0, 0)
  shape.lineTo(20, 0)
  shape.lineTo(20, 6)
  shape.lineTo(6, 6)
  shape.lineTo(6, 20)
  shape.lineTo(0, 20)
  shape.closePath()
  const geometry = new ExtrudeGeometry(shape, { depth: 8, bevelEnabled: false })
  geometry.computeVertexNormals()
  geometry.computeBoundingBox()
  return geometry
}

function volume(geometry: BufferGeometry): number {
  const position = geometry.getAttribute('position')
  const index = geometry.getIndex()
  const triangles = index ? index.count / 3 : position.count / 3
  const at = (slot: number) => index ? index.getX(slot) : slot
  let total = 0
  for (let triangle = 0; triangle < triangles; triangle += 1) {
    const a = at(triangle * 3)
    const b = at(triangle * 3 + 1)
    const c = at(triangle * 3 + 2)
    const ax = position.getX(a), ay = position.getY(a), az = position.getZ(a)
    const bx = position.getX(b), by = position.getY(b), bz = position.getZ(b)
    const cx = position.getX(c), cy = position.getY(c), cz = position.getZ(c)
    total += (ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx)) / 6
  }
  return total
}

describe('edge fillet and chamfer', () => {
  const geometry = lShape()
  const edges = detectEdges(geometry)

  it('finds the inside corner of the L as a concave edge', () => {
    expect(edges.length).toBeGreaterThan(10)
    const concave = edges.filter((edge) => !edge.convex)
    expect(concave).toHaveLength(1)
    expect(concave[0].length).toBeCloseTo(8, 1)
  })

  it('rounds an outside edge with the requested radius', () => {
    const outer = edges.find((edge) => edge.convex && edge.length > 15)!
    const result = applyEdgeFeature(geometry, outer, 'fillet', 3, 'outer')
    expect(result.geometry).toBeTruthy()
    const removed = volume(geometry) - volume(result.geometry!)
    // The arc is swept with a finite station count, so compare within 2 % of
    // the analytic quarter-cylinder volume instead of a fixed 0.5 mm³.
    const expected = (1 - Math.PI / 4) * 9 * outer.length
    expect(Math.abs(removed - expected) / expected).toBeLessThan(0.02)
  })

  it('fills an inside corner with the requested radius', () => {
    const inner = edges.find((edge) => !edge.convex)!
    const result = applyEdgeFeature(geometry, inner, 'fillet', 3, 'inner')
    expect(result.geometry).toBeTruthy()
    const added = volume(result.geometry!) - volume(geometry)
    expect(added).toBeCloseTo((1 - Math.PI / 4) * 9 * inner.length, 0)
  })

  it('chamfers an inside corner with the requested size', () => {
    const inner = edges.find((edge) => !edge.convex)!
    const result = applyEdgeFeature(geometry, inner, 'chamfer', 3, 'inner')
    expect(result.geometry).toBeTruthy()
    const added = volume(result.geometry!) - volume(geometry)
    expect(added).toBeCloseTo(4.5 * inner.length, 0)
  })
})
