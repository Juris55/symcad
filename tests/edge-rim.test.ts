import { describe, expect, it } from 'vitest'
import { ExtrudeGeometry, Shape, Vector3, type BufferGeometry } from 'three'
import { buildGeneratedPart } from '../src/renderer/features/geometry/standardParts'
import { applyEdgeFeature, detectEdges } from '../src/renderer/features/solid/edges'

const volumeOf = (geometry: BufferGeometry): number => {
  const position = geometry.getAttribute('position')
  const index = geometry.getIndex()
  const triangles = (index ? index.count : position.count) / 3
  const a = new Vector3()
  const b = new Vector3()
  const c = new Vector3()
  let volume = 0
  for (let triangle = 0; triangle < triangles; triangle += 1) {
    const ia = index ? index.getX(triangle * 3) : triangle * 3
    const ib = index ? index.getX(triangle * 3 + 1) : triangle * 3 + 1
    const ic = index ? index.getX(triangle * 3 + 2) : triangle * 3 + 2
    a.fromBufferAttribute(position, ia)
    b.fromBufferAttribute(position, ib)
    c.fromBufferAttribute(position, ic)
    volume += a.dot(b.clone().cross(c)) / 6
  }
  return Math.abs(volume)
}

const topRim = (geometry: BufferGeometry) => detectEdges(geometry)
  .filter((edge) => edge.loop)
  .sort((left, right) => {
    const average = (edge: typeof left) => edge.points.reduce((sum, point) => sum + point.y, 0) / edge.points.length
    return average(right) - average(left)
  })[0]

/**
 * A chamfer or fillet on a circular rim must remove the ring-shaped corner, not
 * bite radial wedges out of the wall. The old loop cutter was coplanar with the
 * part surfaces and three-bvh-csg left deep notches; the removed volume then
 * jumped far above the theoretical ring volume.
 */
describe('circular rim edge treatment', () => {
  it('chamfers a cylinder rim with the expected volume', { timeout: 30000 }, () => {
    const cylinder = buildGeneratedPart('cylinder', { diameter: 100, height: 20 })
    const rim = topRim(cylinder)
    expect(rim).toBeDefined()
    const result = applyEdgeFeature(cylinder, rim, 'chamfer', 4, 'outer', 45)
    expect(result.geometry).toBeDefined()
    const removed = volumeOf(cylinder) - volumeOf(result.geometry!)
    // 45° × 4 mm chamfer around r≈50: about 2500 mm³.
    expect(removed).toBeGreaterThan(1600)
    expect(removed).toBeLessThan(3600)
  })

  it('rounds a cylinder rim with the expected volume', { timeout: 30000 }, () => {
    const cylinder = buildGeneratedPart('cylinder', { diameter: 100, height: 20 })
    const rim = topRim(cylinder)
    expect(rim).toBeDefined()
    const result = applyEdgeFeature(cylinder, rim, 'fillet', 4, 'outer', 45)
    expect(result.geometry).toBeDefined()
    const removed = volumeOf(cylinder) - volumeOf(result.geometry!)
    // Quarter-round r=4 around r≈50: about 1080 mm³.
    expect(removed).toBeGreaterThan(600)
    expect(removed).toBeLessThan(1800)
  })

  it('a sketch solid converts the 3 mm edge size to scene units', { timeout: 30000 }, () => {
    // Sketch solids are stored at 1/25 mm; the dialog still speaks millimetres.
    // Applying 3 scene units instead of 3/25 melted the whole disc in the bug.
    const cylinder = buildGeneratedPart('cylinder', { diameter: 100, height: 20 })
    cylinder.scale(1 / 25, 1 / 25, 1 / 25)
    const rim = topRim(cylinder)
    expect(rim).toBeDefined()
    const result = applyEdgeFeature(cylinder, rim, 'fillet', 3 / 25, 'outer', 45)
    expect(result.geometry).toBeDefined()
    const ratio = (volumeOf(cylinder) - volumeOf(result.geometry!)) / volumeOf(cylinder)
    expect(ratio).toBeGreaterThan(0)
    expect(ratio).toBeLessThan(0.03)
  })

  it('rounds the rim of an ExtrudeGeometry disc without tearing it apart', { timeout: 30000 }, () => {
    // Sketch extrusion uses THREE.ExtrudeGeometry. Its rim frames are not the
    // same as the generated cylinder's; the old sweep twisted there and turned
    // the disc into a mushroom, even with a 3 mm radius.
    const shape = new Shape()
    shape.absarc(0, 0, 50, 0, Math.PI * 2, false)
    const disc = new ExtrudeGeometry(shape, { depth: 20, bevelEnabled: false, curveSegments: 64 })
    disc.rotateX(-Math.PI / 2)
    const rim = topRim(disc)
    expect(rim).toBeDefined()
    const result = applyEdgeFeature(disc, rim, 'fillet', 3, 'outer', 45)
    expect(result.geometry).toBeDefined()
    const ratio = (volumeOf(disc) - volumeOf(result.geometry!)) / volumeOf(disc)
    expect(ratio).toBeGreaterThan(0)
    expect(ratio).toBeLessThan(0.03)
  })
})


