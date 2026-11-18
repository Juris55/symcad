import { describe, expect, it } from 'vitest'
import { BoxGeometry, Vector3, type BufferGeometry } from 'three'
import { applyEdgeFeatures, detectEdges } from '../src/renderer/features/solid/edges'
import { edgeProfilePoint, rhoFromConicRadius } from '../src/renderer/features/solid/boxRounding'

const box = () => new BoxGeometry(40, 20, 30)

/** Sorted vertex coordinates, so two builds can be compared point by point. */
function fingerprint(geometry: BufferGeometry): string {
  const position = geometry.getAttribute('position')
  const values: number[] = []
  for (let index = 0; index < position.count; index += 1) {
    values.push(position.getX(index), position.getY(index), position.getZ(index))
  }
  return values.map((value) => value.toFixed(3)).join(',')
}

function size(geometry: BufferGeometry): [number, number, number] {
  geometry.computeBoundingBox()
  const extent = geometry.boundingBox!.getSize(new Vector3())
  return [extent.x, extent.y, extent.z]
}

describe('rounding options', () => {
  it('builds all twelve edges for every profile and keeps the part size', () => {
    const edges = detectEdges(box())
    expect(edges.length).toBe(12)
    for (const profile of ['circular', 'conic', 'conicRadius', 'continuous'] as const) {
      const result = applyEdgeFeatures(box(), edges, 'fillet', 4, {}, {}, 45, undefined, {
        profile,
        rho: 0.6,
        conicRadius: 2,
      })
      expect(result.geometry, profile).toBeDefined()
      const [x, y, z] = size(result.geometry!)
      expect(x).toBeCloseTo(40, 1)
      expect(y).toBeCloseTo(20, 1)
      expect(z).toBeCloseTo(30, 1)
    }
  })

  it('draws a different cross-section for a circular, conic and continuous profile', () => {
    const circle = edgeProfilePoint(0.5, { profile: 'circular' })
    const conic = edgeProfilePoint(0.5, { profile: 'conic', rho: 0.8 })
    const continuous = edgeProfilePoint(0.5, { profile: 'continuous' })
    // A circular round passes through (√½, √½) in leg lengths.
    expect(circle[0]).toBeCloseTo(Math.SQRT1_2, 5)
    // A fuller conic keeps more material, so its cross-section sits farther
    // from the arc centre and closer to the old sharp corner.
    expect(conic[0]).toBeGreaterThan(circle[0])
    expect(continuous[0]).toBeGreaterThan(circle[0])
    // The conic radius maps to a discriminant: a small apex distance is a
    // fuller curve (rho above 0.5), a large one flattens toward the chamfer.
    expect(rhoFromConicRadius(1, 4)).toBeGreaterThan(0.5)
    expect(rhoFromConicRadius(2.4, 4)).toBeLessThan(0.5)
  })

  it('changes the rounding along the part for a variable radius', () => {
    const edges = detectEdges(box())
    const constant = applyEdgeFeatures(box(), edges, 'fillet', 4, {}, {}, 45, undefined, { variable: false })
    const variable = applyEdgeFeatures(box(), edges, 'fillet', 4, {}, {}, 45, undefined, { variable: true, radius2: 8 })
    expect(constant.geometry && variable.geometry).toBeTruthy()
    expect(fingerprint(constant.geometry!)).not.toBe(fingerprint(variable.geometry!))
    // A variable round stays inside the same 40 × 20 × 30 outline.
    const [x, y, z] = size(variable.geometry!)
    expect(x).toBeCloseTo(40, 1)
    expect(y).toBeCloseTo(20, 1)
    expect(z).toBeCloseTo(30, 1)
  })

  it('builds asymmetric and reduced rounds as real geometry', () => {
    const edges = detectEdges(box())
    const symmetric = applyEdgeFeatures(box(), edges, 'fillet', 4, {}, {}, 45, undefined, {})
    const asymmetric = applyEdgeFeatures(box(), edges, 'fillet', 4, {}, {}, 45, undefined, { radius2: 8 })
    const reduced = applyEdgeFeatures(box(), edges, 'fillet', 4, {}, {}, 45, undefined, { reduce: 1.5 })
    expect(asymmetric.geometry).toBeDefined()
    expect(reduced.geometry).toBeDefined()
    expect(fingerprint(asymmetric.geometry!)).not.toBe(fingerprint(symmetric.geometry!))
    expect(fingerprint(reduced.geometry!)).not.toBe(fingerprint(symmetric.geometry!))
  })

  it('uses the chamfer angle for an unequal bevel', () => {
    const edges = detectEdges(box())
    const steep = applyEdgeFeatures(box(), edges, 'chamfer', 4, {}, {}, 20, undefined, { angle: 20 })
    const even = applyEdgeFeatures(box(), edges, 'chamfer', 4, {}, {}, 45, undefined, { angle: 45 })
    expect(steep.geometry && even.geometry).toBeTruthy()
    expect(fingerprint(steep.geometry!)).not.toBe(fingerprint(even.geometry!))
  })

  it('keeps the corner point when elements are kept', () => {
    const edges = detectEdges(box())
    const blended = applyEdgeFeatures(box(), edges, 'chamfer', 4, {}, {}, 45, undefined, { keepElements: false })
    const kept = applyEdgeFeatures(box(), edges, 'chamfer', 4, {}, {}, 45, undefined, { keepElements: true })
    expect(blended.geometry && kept.geometry).toBeTruthy()
    expect(fingerprint(kept.geometry!)).not.toBe(fingerprint(blended.geometry!))
  })
})
