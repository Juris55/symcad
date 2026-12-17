import { describe, expect, it } from 'vitest'
import { BoxGeometry, Vector3, type BufferGeometry } from 'three'
import { applyMeshFeature } from '../src/renderer/features/solid/features'

const volumeOf = (geometry: BufferGeometry): number => {
  const position = geometry.getAttribute('position')
  const index = geometry.getIndex()
  const triangles = (index ? index.count : position.count) / 3
  const a = new Vector3()
  const b = new Vector3()
  const c = new Vector3()
  let volume = 0
  for (let triangle = 0; triangle < triangles; triangle += 1) {
    a.fromBufferAttribute(position, index ? index.getX(triangle * 3) : triangle * 3)
    b.fromBufferAttribute(position, index ? index.getX(triangle * 3 + 1) : triangle * 3 + 1)
    c.fromBufferAttribute(position, index ? index.getX(triangle * 3 + 2) : triangle * 3 + 2)
    volume += a.dot(b.clone().cross(c)) / 6
  }
  return Math.abs(volume)
}

/** Screw-head reliefs must actually remove material at the bore mouth. */
describe('hole head relief', () => {
  const base = () => new BoxGeometry(80, 20, 80)
  const options = {
    size: 10,
    angle: 5,
    through: true,
    depth: 10,
    from: 'top' as const,
    openTop: false,
    offsetX: 0,
    offsetZ: 0,
    scope: 'all' as const,
    side: 'outer' as const,
    face: 'all' as const,
    headDiameter: 20,
    headDepth: 4,
    holeRim: false,
    centers: [{ x: 0, z: 0 }],
    threaded: false,
  }
  const removed = (holeType: 'simple' | 'counterbore' | 'countersink') => {
    const geometry = base()
    const result = applyMeshFeature(geometry, 'hole', { ...options, holeType } as never)
    expect(result.geometry).toBeDefined()
    return volumeOf(geometry) - volumeOf(result.geometry!)
  }

  it('counterbore removes the head cylinder on top of the bore', () => {
    expect(removed('counterbore')).toBeGreaterThan(removed('simple') + 600)
  }, 30000)

  it('countersink removes the cone on top of the bore', () => {
    expect(removed('countersink')).toBeGreaterThan(removed('simple') + 200)
  }, 30000)

  it('cuts a triangular hole that removes less material than a round bore', () => {
    const triangular = (() => {
      const geometry = base()
      const result = applyMeshFeature(geometry, 'hole', {
        ...options,
        holeShape: 'triangle',
        holeWidth: 12,
        holeHeight: 12,
        holeRotation: 0,
        centers: [{ x: 0, z: 0 }],
      } as never)
      expect(result.geometry).toBeDefined()
      return volumeOf(geometry) - volumeOf(result.geometry!)
    })()
    // Half of the 12 x 12 box against a 12 mm circle: the corner outline cuts
    // about 800 mm³ less through a 20 mm thick plate.
    expect(triangular).toBeGreaterThan(500)
    expect(triangular).toBeLessThan(removed('simple') + 400)
  }, 30000)

  it('also countersinks a hole drilled into a side wall', () => {
    const sideRemoved = (holeType: 'simple' | 'countersink') => {
      const geometry = base()
      const result = applyMeshFeature(geometry, 'hole', {
        ...options,
        holeType,
        holeSide: 'front',
        offsetY: 5,
        centers: [{ x: 0, z: 0, side: 'front', offsetY: 5 }],
      } as never)
      expect(result.geometry).toBeDefined()
      return volumeOf(geometry) - volumeOf(result.geometry!)
    }
    expect(sideRemoved('countersink')).toBeGreaterThan(sideRemoved('simple') + 200)
  }, 30000)
})

