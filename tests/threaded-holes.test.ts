import { describe, expect, it } from 'vitest'
import { BoxGeometry } from 'three'
import { applyMeshFeature } from '../src/renderer/features/solid/features'

/**
 * A plate with several tapped holes is the core sketch-to-solid workflow. The
 * cutters are merged into one CSG brush, so this guards both the boolean result
 * and the thread ridges merged afterwards.
 */
describe('threaded holes from a sketch', () => {
  it('cuts four holes in one pass and keeps finite geometry', () => {
    const result = applyMeshFeature(new BoxGeometry(80, 20, 60), 'hole', {
      size: 12,
      through: true,
      threaded: true,
      holeType: 'simple',
      headDiameter: 14,
      headDepth: 3,
      centers: [{ x: -20, z: -10 }, { x: 20, z: -10 }, { x: -20, z: 10 }, { x: 20, z: 10 }],
    } as never)
    expect(result.error).toBeUndefined()
    const position = result.geometry!.getAttribute('position')
    expect(position.count).toBeGreaterThan(20000)
    let bad = 0
    for (let index = 0; index < position.array.length; index += 1) if (!Number.isFinite(position.array[index])) bad += 1
    expect(bad).toBe(0)
    result.geometry!.computeBoundingBox()
    const box = result.geometry!.boundingBox!
    expect([box.min.x, box.min.y, box.min.z, box.max.x, box.max.y, box.max.z].every(Number.isFinite)).toBe(true)
  })
})
